import {respond,authorisedAdmin,sameOriginJson,readSmallJSON} from '../../../_lib/shipyard.mjs';
import {isPrototypeId,recordDecision} from '../../../_lib/shipyard-prototype-review.mjs';

export async function onRequestPost({request,env}){
  const reviewer=await authorisedAdmin(request,env);
  if(!reviewer||!sameOriginJson(request))return respond({ok:false,error:'Not authorised'},403);
  if(!env.SHIPYARD_DB)return respond({ok:false,error:'Prototype storage unavailable'},503);
  let body;
  try{body=await readSmallJSON(request,3000);}catch{return respond({ok:false,error:'Invalid request'},400);}
  if(!body||!isPrototypeId(body.id)||typeof body.digest!=='string'||!/^[0-9a-f]{64}$/.test(body.digest)||
     !Number.isSafeInteger(body.expectedRevision)||body.expectedRevision<0||
     !['approved','revoked'].includes(body.decision)||body.confirmed!==true)
    return respond({ok:false,error:'Confirm the exact prototype and current review revision'},400);
  try{
    const result=await recordDecision(env.SHIPYARD_DB,{id:body.id,digest:body.digest,expectedRevision:body.expectedRevision,
      decision:body.decision,reviewer,at:new Date().toISOString()});
    if(result.status!==200)return respond({ok:false,error:result.error},result.status);
    return respond({ok:true,review:result.review,deliveryEnabled:false});
  }catch{return respond({ok:false,error:'Could not record the review'},503);}
}
