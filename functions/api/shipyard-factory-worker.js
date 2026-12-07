// Separate machine endpoint, outside admin Access middleware. No public access.
import {respond,readSmallJSON} from '../_lib/shipyard.mjs';
import {workerAuthorised,claim,progress,finish,acknowledgeCancellation} from '../_lib/shipyard-factory-queue.mjs';
export async function onRequestPost({request,env}){
 if(env.SHIPYARD_FACTORY_ENABLED!=='true'||!env.SHIPYARD_DB||!await workerAuthorised(request,env))return respond({ok:false,error:'Not authorised'},403);
 let b;try{b=await readSmallJSON(request,40000);}catch{return respond({ok:false,error:'Invalid request'},400);}
 try{
  if(b?.action==='claim')return respond({ok:true,job:await claim(env.SHIPYARD_DB,{limit:env.SHIPYARD_FACTORY_DAILY_JOBS})});
  if(b?.action==='progress')return await progress(env.SHIPYARD_DB,{id:b.id,token:b.token,phase:b.phase,attempt:b.attempt??0})?respond({ok:true}):respond({ok:false,error:'Job lease no longer active'},409);
  if(b?.action==='ack_cancel')return respond({ok:await acknowledgeCancellation(env.SHIPYARD_DB,{id:b.id,token:b.token})});
  if(b?.action==='finish')return await finish(env.SHIPYARD_DB,{id:b.id,token:b.token,evidence:b.evidence})?respond({ok:true}):respond({ok:false,error:'Job lease no longer active'},409);
  return respond({ok:false,error:'Invalid action'},400);
 }catch{return respond({ok:false,error:'Factory request failed'},503);}
}
