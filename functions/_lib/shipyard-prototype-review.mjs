import {validatePrototype,artefactDigest,rendererVersion} from './shipyard-prototype.mjs';

export function isPrototypeId(id){
  return typeof id==='string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id);
}
export async function verifiedSpec(row){
  const spec=validatePrototype(JSON.parse(row.spec_json));
  if(row.renderer_version!==rendererVersion(spec)||await artefactDigest(spec)!==row.digest)throw Error('Prototype integrity check failed');
  return spec;
}
export async function getDecision(db,id){
  const row=await db.prepare('SELECT revision,digest,decision,reviewer,decided_at FROM shipyard_prototype_review_events WHERE prototype_id=? ORDER BY revision DESC LIMIT 1').bind(id).first();
  return row||{revision:0,decision:'pending'};
}
export async function recordDecision(db,{id,digest,expectedRevision,decision,reviewer,at}){
  const row=await db.prepare('SELECT id,digest,spec_json,renderer_version FROM shipyard_prototypes WHERE id=?').bind(id).first();
  if(!row)return {status:404,error:'Prototype not found'};
  try{await verifiedSpec(row);}catch{return {status:409,error:'Prototype integrity check failed'};}
  if(digest!==row.digest)return {status:409,error:'The reviewed artefact does not match'};
  const result=await db.prepare(
    `INSERT INTO shipyard_prototype_review_events (prototype_id,revision,digest,decision,reviewer,decided_at)
     SELECT p.id,?+1,p.digest,?,?,? FROM shipyard_prototypes p
     WHERE p.id=? AND p.digest=?
       AND COALESCE((SELECT MAX(e.revision) FROM shipyard_prototype_review_events e WHERE e.prototype_id=p.id),0)=?
       AND COALESCE((SELECT e.decision FROM shipyard_prototype_review_events e WHERE e.prototype_id=p.id ORDER BY e.revision DESC LIMIT 1),'pending')<>?`
  ).bind(expectedRevision,decision,reviewer,at,id,digest,expectedRevision,decision).run();
  if(result.meta?.changes!==1)return {status:409,error:'Review changed or decision already recorded. Reload the prototype.'};
  return {status:200,review:{revision:expectedRevision+1,digest,decision,reviewer,decided_at:at}};
}
export async function listPrototypes(db,ideaId=null){
  const rows=await db.prepare(
    `SELECT p.id,p.idea_id,p.created_at,p.spec_json,p.digest,p.renderer_version,
      e.revision,e.decision
      FROM shipyard_prototypes p
      LEFT JOIN shipyard_prototype_review_events e ON e.prototype_id=p.id
       AND e.revision=(SELECT MAX(r.revision) FROM shipyard_prototype_review_events r WHERE r.prototype_id=p.id)
      WHERE (? IS NULL OR p.idea_id=?)
      ORDER BY p.created_at DESC,p.id DESC LIMIT 30`
  ).bind(ideaId,ideaId).all();
  const entries=[];
  for(const row of rows.results||[]){
    try{
      const spec=await verifiedSpec(row);
      entries.push({id:row.id,ideaId:row.idea_id,createdAt:row.created_at,title:spec.title,digest:row.digest,revision:row.revision||0,decision:row.decision||'pending'});
    }catch{/* Invalid artefacts cannot appear as reviewable versions. */}
  }
  return entries;
}
