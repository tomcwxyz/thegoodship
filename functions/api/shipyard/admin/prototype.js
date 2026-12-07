import {respond,authorisedAdmin,sameOriginJson,readSmallJSON} from '../../../_lib/shipyard.mjs';
import {validatePrototype,buildPrototypePrompt,artefactDigest,rendererVersion,wantsRota} from '../../../_lib/shipyard-prototype.mjs';
import {isPrototypeId,verifiedSpec,getDecision,listPrototypes} from '../../../_lib/shipyard-prototype-review.mjs';

export async function onRequestGet({request,env}){
  if(!await authorisedAdmin(request,env))return respond({ok:false,error:'Not authorised'},403);
  const params=new URL(request.url).searchParams;
  const id=params.get('id')||'',ideaId=params.get('idea');
  if(!id){
    if(ideaId!==null&&!isPrototypeId(ideaId))return respond({ok:false,error:'Invalid idea'},400);
    try{return respond({ok:true,prototypes:await listPrototypes(env.SHIPYARD_DB,ideaId)});}
    catch{return respond({ok:false,error:'Prototype storage unavailable'},503);}
  }
  if(!isPrototypeId(id))return respond({ok:false,error:'Invalid prototype'},400);
  try{
    const row=await env.SHIPYARD_DB.prepare('SELECT id,idea_id,spec_json,digest,renderer_version FROM shipyard_prototypes WHERE id=?').bind(id).first();
    if(!row)return respond({ok:false,error:'Prototype not found'},404);
    let spec;
    try{spec=await verifiedSpec(row);}catch{return respond({ok:false,error:'Prototype version or integrity check failed'},409);}
    return respond({ok:true,id:row.id,ideaId:row.idea_id,spec,digest:row.digest,rendererVersion:row.renderer_version,review:await getDecision(env.SHIPYARD_DB,id)});
  }catch{return respond({ok:false,error:'Prototype storage unavailable'},503);}
}
export async function onRequestPost({request,env}){
  const admin=await authorisedAdmin(request,env);
  if(!admin||!sameOriginJson(request))return respond({ok:false,error:'Not authorised'},403);
  if(env.SHIPYARD_PROTOTYPE_ENABLED!=='true'||!env.SHIPYARD_DB||!env.SHIPYARD_CHAT_API_KEY)
    return respond({ok:false,error:'Prototype generation is not enabled'},503);
  let body;
  try{body=await readSmallJSON(request,16000);}catch{return respond({ok:false,error:'Invalid request'},400);}
  if(!body||body.fictional!==true)return respond({ok:false,error:'Confirm fictional test data only'},400);
  const ideaId=body.ideaId||null;
  if(ideaId!==null&&!isPrototypeId(ideaId))return respond({ok:false,error:'Invalid idea'},400);
  let idea=typeof body.idea==='string'?body.idea.trim():'';
  const db=env.SHIPYARD_DB;
  try{
    // Check the migration before spending a provider call.
    await db.prepare('SELECT id FROM shipyard_prototypes LIMIT 1').first();
    await db.prepare('SELECT prototype_id FROM shipyard_prototype_review_events LIMIT 1').first();
    if(ideaId){
      const row=await db.prepare('SELECT problem,people,current_approach,outcome,conversation_json FROM shipyard_ideas WHERE id=?').bind(ideaId).first();
      if(!row)return respond({ok:false,error:'Idea not found'},404);
      const words=JSON.parse(row.conversation_json||'[]').filter(m=>m.role==='user').map(m=>m.content).join('\n');
      idea=[row.problem,row.people,row.current_approach,row.outcome,words].filter(Boolean).join('\n');
    }
    if(idea.length<20)return respond({ok:false,error:'Describe a fictional idea first'},400);
    const now=Math.floor(Date.now()/1000),date=new Date(now*1000).toISOString().slice(0,10);
    const key='prototype-budget:'+date,expires=Math.floor(Date.parse(date+'T00:00:00Z')/1000)+86400;
    const changes=await db.batch([
      db.prepare('INSERT OR IGNORE INTO shipyard_chat_tickets (token_hash,issued_epoch,expires_epoch,turns_used,last_call_epoch) VALUES (?,?,?,?,?)').bind(key,now,expires,0,0),
      db.prepare('UPDATE shipyard_chat_tickets SET turns_used=turns_used+1,last_call_epoch=? WHERE token_hash=? AND turns_used<5 AND expires_epoch>?').bind(now,key,now)
    ]);
    if(changes[1]?.meta?.changes!==1)return respond({ok:false,error:'Daily prototype limit reached (five attempts)'},429);
  }catch{return respond({ok:false,error:'Prototype storage unavailable'},503);}
  let spec;
  const model=String(env.SHIPYARD_CHAT_MODEL||'gpt-4o-mini');
  try{
    const r=await fetch('https://api.openai.com/v1/chat/completions',{
      method:'POST',headers:{authorization:'Bearer '+env.SHIPYARD_CHAT_API_KEY,'content-type':'application/json'},
      body:JSON.stringify({model,messages:buildPrototypePrompt(idea),response_format:{type:'json_object'},max_tokens:4000,temperature:0.4}),
      signal:AbortSignal.timeout(30000)
    });
    if(!r.ok)throw Error('Provider failed');
    const data=await r.json();
    spec=validatePrototype(JSON.parse(data.choices[0].message.content));
    if(wantsRota(idea)&&spec.kind!=='rota')throw Error('Rota capability required');
  }catch{return respond({ok:false,error:'Could not generate a valid demonstration. No prototype saved.'},502);}
  try{
    const id=crypto.randomUUID(),digest=await artefactDigest(spec),at=new Date().toISOString();
    await db.prepare('INSERT INTO shipyard_prototypes (id,idea_id,created_at,created_by,spec_json,digest,model,renderer_version) VALUES (?,?,?,?,?,?,?,?)')
      .bind(id,ideaId,at,admin,JSON.stringify(spec),digest,model,rendererVersion(spec)).run();
    return respond({ok:true,id,ideaId,digest,spec,rendererVersion:rendererVersion(spec),review:{revision:0,decision:'pending'}},201);
  }catch{return respond({ok:false,error:'Could not save the prototype'},503);}
}
