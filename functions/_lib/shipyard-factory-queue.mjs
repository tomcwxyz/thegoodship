import {randomToken,digestToken} from './shipyard-chat.mjs';
export const LEASE_SECONDS=20*60;
export const isId=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(x);
const validHash=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const nowSeconds=()=>Math.floor(Date.now()/1000);
export function dailyLimit(value){const n=Number(value||2);return Number.isSafeInteger(n)&&n>=1?Math.min(n,10):2;}
export async function enqueue(db,{id,ideaId=null,brief,admin,now=nowSeconds()}){
 if(!isId(id)||(ideaId!==null&&!isId(ideaId))||typeof brief!=='string'||brief.trim().length<20||brief.length>7000)return {status:400,error:'Invalid reviewed brief or identifier'};
 if(ideaId&&!await db.prepare('SELECT id FROM shipyard_ideas WHERE id=?').bind(ideaId).first())return {status:404,error:'Enquiry not found'};
 brief=brief.trim();
 await db.prepare("INSERT OR IGNORE INTO shipyard_factory_jobs(id,idea_id,brief,requested_by,created_at) VALUES(?,?,?,?,?)").bind(id,ideaId,brief,admin,now).run();
 const row=await db.prepare('SELECT id,idea_id,brief,requested_by,state FROM shipyard_factory_jobs WHERE id=?').bind(id).first();
 if(!row)return {status:409,error:'An active build already exists for this enquiry'};
 if(row.idea_id!==ideaId||row.brief!==brief||row.requested_by!==admin)return {status:409,error:'Request identifier already used'};
 return {status:200,id,state:row.state};
}
export async function expireJobs(db,now=nowSeconds()){
 await db.prepare("UPDATE shipyard_factory_jobs SET state='failed',phase='lease_expired',finished_at=?,lease_token_hash=NULL WHERE state='running' AND lease_until<=?").bind(now,now).run();
}
export async function listJobs(db,ideaId=null,now=nowSeconds()){
 await expireJobs(db,now);
 const result=await db.prepare('SELECT id,idea_id,created_at,state,phase,attempt,started_at,finished_at,evidence_json FROM shipyard_factory_jobs WHERE (? IS NULL OR idea_id=?) ORDER BY created_at DESC,id DESC LIMIT 50').bind(ideaId,ideaId).all();
 return (result.results||[]).map(({evidence_json,...row})=>({...row,evidence:evidence_json?JSON.parse(evidence_json):null}));
}
export async function claim(db,{limit=2,now=nowSeconds()}={}){
 await expireJobs(db,now);
 const token=randomToken(),hash=await digestToken(token),day=now-now%86400;
 // Atomic claim: one running job per pilot, and a daily cap counts starts
 // including failures/cancellations. No automatic retry of expired leases.
 const row=await db.prepare(
 "UPDATE shipyard_factory_jobs SET state='running',phase='claimed',started_at=?,lease_token_hash=?,lease_until=? WHERE id=(SELECT id FROM shipyard_factory_jobs WHERE state='queued' ORDER BY created_at,id LIMIT 1) AND state='queued' AND NOT EXISTS(SELECT 1 FROM shipyard_factory_jobs WHERE state='running' OR (state='cancelled' AND lease_until>?)) AND (SELECT COUNT(*) FROM shipyard_factory_jobs WHERE started_at>=?)<? RETURNING id,brief,lease_until"
 ).bind(now,hash,now+LEASE_SECONDS,now,day,dailyLimit(limit)).first();
 return row?{id:row.id,brief:row.brief,leaseUntil:row.lease_until,token}:null;
}
export async function cancel(db,id,now=nowSeconds()){
 const r=await db.prepare("UPDATE shipyard_factory_jobs SET state='cancelled',phase='cancelled',finished_at=? WHERE id=? AND state IN ('queued','running')").bind(now,id).run();
 return r.meta?.changes===1;
}
const phases=new Set(['planning','coding','testing','repair_needed','awaiting_human_review','failed']);
export async function progress(db,{id,token,phase,attempt=0,now=nowSeconds()}){
 if(!isId(id)||typeof token!=='string'||!/^[A-Za-z0-9_-]{43}$/.test(token)||!phases.has(phase)||!Number.isInteger(attempt)||attempt<0||attempt>3)return false;
 const r=await db.prepare("UPDATE shipyard_factory_jobs SET phase=?,attempt=MAX(attempt,?) WHERE id=? AND state='running' AND lease_token_hash=? AND lease_until>?").bind(phase,attempt,id,await digestToken(token),now).run();
 return r.meta?.changes===1;
}
// A cancelled running job holds its slot until the worker acknowledges it
// or the original lease expires. This prevents another build starting while
// the cancelled model call/container is still running.
export async function acknowledgeCancellation(db,{id,token,now=nowSeconds()}){
 if(!isId(id)||typeof token!=='string'||!/^[A-Za-z0-9_-]{43}$/.test(token))return false;
 const r=await db.prepare("UPDATE shipyard_factory_jobs SET lease_until=?,lease_token_hash=NULL WHERE id=? AND state='cancelled' AND lease_token_hash=?").bind(now,id,await digestToken(token)).run();
 return r.meta?.changes===1;
}
export function cleanEvidence(raw){
 if(!raw||typeof raw.ok!=='boolean'||!Array.isArray(raw.checks)||raw.checks.length>20||!Array.isArray(raw.usage)||raw.usage.length>4)throw Error('Invalid evidence');
 const str=(x,n)=>typeof x==='string'?x.slice(0,n):'';
 const checks=raw.checks.map(x=>({name:str(x.name,160),ok:x.ok===true,detail:str(x.detail,1000)}));
 const usage=raw.usage.map(x=>({phase:str(x.phase,30),model:str(x.model,100),inputTokens:Number.isSafeInteger(x.inputTokens)&&x.inputTokens>=0?x.inputTokens:null,outputTokens:Number.isSafeInteger(x.outputTokens)&&x.outputTokens>=0?x.outputTokens:null}));
 const hashes={};
 if(raw.ok){
  if(!checks.length||checks.some(x=>!x.ok))throw Error('Build checks failed');
  for(const key of ['index.html','app.js','app.css','desktop.png','mobile.png']){if(!validHash(raw.hashes?.[key]))throw Error('Missing artefact digest');hashes[key]=raw.hashes[key];}
  if(!validHash(raw.sourceHash))throw Error('Missing source digest');
 }
 return {ok:raw.ok,title:str(raw.title,100),checks,usage,hashes,sourceHash:validHash(raw.sourceHash)?raw.sourceHash:null};
}
export async function finish(db,{id,token,evidence,now=nowSeconds()}){
 if(!isId(id)||typeof token!=='string'||!/^[A-Za-z0-9_-]{43}$/.test(token))return false;
 const result=cleanEvidence(evidence);
 const state=result.ok?'ready':'failed';
 const r=await db.prepare("UPDATE shipyard_factory_jobs SET state=?,phase=?,finished_at=?,evidence_json=?,lease_token_hash=NULL WHERE id=? AND state='running' AND lease_token_hash=? AND lease_until>?").bind(state,result.ok?'awaiting_human_review':'failed',now,JSON.stringify(result),id,await digestToken(token),now).run();
 return r.meta?.changes===1;
}
export async function workerAuthorised(request,env){
 const expected=env.SHIPYARD_FACTORY_WORKER_SECRET;
 const actual=request.headers.get('authorization')||'';
 if(typeof expected!=='string'||expected.length<32||expected.length>256||actual.length>300)return false;
 const a=await digestToken(actual),b=await digestToken('Bearer '+expected);let diff=0;
 for(let i=0;i<a.length;i++)diff|=a.charCodeAt(i)^b.charCodeAt(i);
 return diff===0;
}
