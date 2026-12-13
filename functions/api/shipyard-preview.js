// Intentionally outside /api/shipyard's admin-only middleware.
// Only a high-entropy, current, explicitly issued bearer link can retrieve a demo.
import {respond,sameOriginJson,readSmallJSON} from '../_lib/shipyard.mjs';
import {redeemRelease} from '../_lib/shipyard-release.mjs';
export async function onRequestPost({request,env}){
  if(env.SHIPYARD_RELEASE_ENABLED!=='true'||!env.SHIPYARD_DB||!sameOriginJson(request))return respond({ok:false,error:'Preview unavailable'},404);
  try{
    const body=await readSmallJSON(request,500);
    const result=await redeemRelease(env.SHIPYARD_DB,body?.token);
    if(!result)return respond({ok:false,error:'Preview unavailable or expired'},404);
    return respond({ok:true,...result});
  }catch{return respond({ok:false,error:'Preview unavailable'},404);}
}
