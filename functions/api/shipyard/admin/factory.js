import {respond,authorisedAdmin,sameOriginJson,readSmallJSON} from '../../../_lib/shipyard.mjs';
import {enqueue,listJobs,cancel,isId} from '../../../_lib/shipyard-factory-queue.mjs';
const enabled=env=>env.SHIPYARD_FACTORY_ENABLED==='true'&&env.SHIPYARD_DB;
export async function onRequestGet({request,env}){
 if(!await authorisedAdmin(request,env))return respond({ok:false,error:'Not authorised'},403);
 if(!enabled(env))return respond({ok:true,enabled:false,jobs:[]});
 const idea=new URL(request.url).searchParams.get('idea');
 if(idea!==null&&!isId(idea))return respond({ok:false,error:'Invalid enquiry'},400);
 try{return respond({ok:true,enabled:true,jobs:await listJobs(env.SHIPYARD_DB,idea)});}catch{return respond({ok:false,error:'Factory queue unavailable; check migration 0004'},503);}
}
export async function onRequestPost({request,env}){
 const admin=await authorisedAdmin(request,env);
 if(!admin||!sameOriginJson(request))return respond({ok:false,error:'Not authorised'},403);
 if(!enabled(env))return respond({ok:false,error:'Factory queue disabled'},503);
 let b;try{b=await readSmallJSON(request,32000);}catch{return respond({ok:false,error:'Invalid request'},400);}
 if(!b||!isId(b.id))return respond({ok:false,error:'Invalid job'},400);
 try{
  if(b.action==='cancel')return await cancel(env.SHIPYARD_DB,b.id)?respond({ok:true}):respond({ok:false,error:'Job is no longer active'},409);
  if(b.action!=='enqueue'||b.confirmed!==true)return respond({ok:false,error:'Confirm a reviewed fictional brief'},400);
  const r=await enqueue(env.SHIPYARD_DB,{id:b.id,ideaId:b.ideaId??null,brief:b.brief,admin});
  return respond(r.status===200?{ok:true,id:r.id,state:r.state}:{ok:false,error:r.error},r.status);
 }catch{return respond({ok:false,error:'Factory queue unavailable; check migration 0004'},503);}
}
