import {randomToken,digestToken} from './shipyard-chat.mjs';
import {verifiedSpec} from './shipyard-prototype-review.mjs';
export const RELEASE_SECONDS=7*24*60*60;
export function driftLink(raw){
  if(raw==null||raw==='')return '';
  if(typeof raw!=='string'||raw.length>500)throw Error('Invalid Drift link');
  const u=new URL(raw);
  if(u.protocol!=='https:'||u.hostname!=='driftforms.app'||u.port||u.username||u.password||u.hash||u.pathname==='/')throw Error('Use a published HTTPS Drift link');
  return u.toString();
}
export async function issueRelease(db,{id,digest,revision,admin,driftUrl='',now=Math.floor(Date.now()/1000)}){
  const url=driftLink(driftUrl);
  const row=await db.prepare('SELECT id,spec_json,digest,renderer_version FROM shipyard_prototypes WHERE id=?').bind(id).first();
  if(!row||row.digest!==digest)return null;
  try{await verifiedSpec(row);}catch{return null;}
  const token=randomToken(),hash=await digestToken(token),expires=now+RELEASE_SECONDS;
  // Only issue against the current approved revision; a replacement invalidates
  // the previous bearer link. No enquirer identity or transcript is released.
  const write=await db.prepare(
    'INSERT INTO shipyard_prototype_releases (prototype_id,token_hash,review_revision,digest,issued_by,issued_at,expires_at,drift_url) '+
    'SELECT p.id,?,e.revision,p.digest,?,?,?,? FROM shipyard_prototypes p JOIN shipyard_prototype_review_events e ON e.prototype_id=p.id AND e.revision=(SELECT MAX(r.revision) FROM shipyard_prototype_review_events r WHERE r.prototype_id=p.id) '+
    "WHERE p.id=? AND p.digest=? AND e.digest=p.digest AND e.revision=? AND e.decision='approved' "+
    'ON CONFLICT(prototype_id) DO UPDATE SET token_hash=excluded.token_hash,review_revision=excluded.review_revision,digest=excluded.digest,issued_by=excluded.issued_by,issued_at=excluded.issued_at,expires_at=excluded.expires_at,drift_url=excluded.drift_url'
  ).bind(hash,admin,now,expires,url,id,digest,revision).run();
  return write.meta?.changes===1?{token,expires}:null;
}
export async function redeemRelease(db,token,now=Math.floor(Date.now()/1000)){
  if(typeof token!=='string'||!/^[A-Za-z0-9_-]{43}$/.test(token))return null;
  const hash=await digestToken(token);
  const row=await db.prepare(
    'SELECT p.id,p.spec_json,p.digest,p.renderer_version,l.drift_url,l.expires_at FROM shipyard_prototype_releases l JOIN shipyard_prototypes p ON p.id=l.prototype_id '+
    'JOIN shipyard_prototype_review_events e ON e.prototype_id=p.id AND e.revision=(SELECT MAX(r.revision) FROM shipyard_prototype_review_events r WHERE r.prototype_id=p.id) '+
    "WHERE l.token_hash=? AND l.expires_at>? AND l.digest=p.digest AND e.digest=p.digest AND l.review_revision=e.revision AND e.decision='approved'"
  ).bind(hash,now).first();
  if(!row)return null;
  try{return {spec:await verifiedSpec(row),driftUrl:driftLink(row.drift_url),expires:row.expires_at};}catch{return null;}
}
