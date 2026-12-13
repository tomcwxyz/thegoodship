import {respond,authorisedAdmin,sameOriginJson,readSmallJSON} from '../../../_lib/shipyard.mjs';
import {issueRelease,driftLink} from '../../../_lib/shipyard-release.mjs';
import {isPrototypeId} from '../../../_lib/shipyard-prototype-review.mjs';
export async function onRequestPost({request,env}){
  const admin=await authorisedAdmin(request,env);
  if(!admin||!sameOriginJson(request))return respond({ok:false,error:'Not authorised'},403);
  if(env.SHIPYARD_RELEASE_ENABLED!=='true'||!env.SHIPYARD_DB)return respond({ok:false,error:'Private link release is disabled'},503);
  let b;
  try{b=await readSmallJSON(request,3000);driftLink(b?.driftUrl);}catch{return respond({ok:false,error:'Invalid release or Drift URL'},400);}
  if(!b||b.confirmed!==true||!isPrototypeId(b.id)||!/^[a-f0-9]{64}$/.test(b.digest)||!Number.isSafeInteger(b.revision)||b.revision<1)return respond({ok:false,error:'Confirm the exact approved version'},400);
  try{
    const result=await issueRelease(env.SHIPYARD_DB,{id:b.id,digest:b.digest,revision:b.revision,driftUrl:b.driftUrl,admin});
    if(!result)return respond({ok:false,error:'Approval changed or prototype unavailable'},409);
    return respond({ok:true,url:new URL('/shipyard/try/#'+result.token,request.url).href,expires:result.expires},201);
  }catch{return respond({ok:false,error:'Release storage unavailable'},503);}
}
