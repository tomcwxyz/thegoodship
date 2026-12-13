import {DurableObject} from 'cloudflare:workers';
const json=(body,status=200)=>Response.json(body,{status,headers:{'cache-control':'no-store'}});
async function authorised(request,secret){
 if(typeof secret!=='string'||secret.length<32)return false;
 const value=request.headers.get('authorization')||'';
 if(value.length>1024)return false;
 const enc=new TextEncoder();
 const a=new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(value)));
 const b=new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode('Bearer '+secret)));
 let diff=0;for(let i=0;i<a.length;i++)diff|=a[i]^b[i];return diff===0;
}
export class SmokeContainer extends DurableObject {
 async fetch(request){
  if(request.method!=='POST'||new URL(request.url).pathname!=='/smoke')return json({ok:false},404);
  const today=new Date().toISOString().slice(0,10);
  // Durable reservation before boot; one fixed object, at most two attempts per day.
  const reserved=await this.ctx.storage.transaction(async tx=>{
   const old=await tx.get('reservation');
   const count=old?.day===today?old.count:0;
   if(count>=2||old?.until>Date.now())return false;
   await tx.put('reservation',{day:today,count:count+1,until:Date.now()+180000});return true;
  });
  if(!reserved)return json({ok:false,error:'Smoke quota or lease reached'},429);
  const container=this.ctx.container;
  if(!container)return json({ok:false,error:'Container binding missing'},503);
  let result={ok:false,error:'Cloud smoke failed'},status=502,destroyed=false;
  try{
   if(container.running)await container.destroy();
   container.start({enableInternet:false});
   await container.setInactivityTimeout(120000);
   const port=container.getTcpPort(8080);
   const deadline=Date.now()+45000;
   let ready=false;
   while(Date.now()<deadline){
    try{const r=await port.fetch('http://container/health',{signal:AbortSignal.timeout(2000)});if(r.ok){ready=true;break;}}catch{}
    await scheduler.wait(500);
   }
   if(!ready)throw Error('Readiness timeout');
   const response=await port.fetch('http://container/smoke',{method:'POST',signal:AbortSignal.timeout(105000)});
   const report=await response.json();
   const names=['Bundle','desktop smoke test','mobile smoke test','Reservation updates capacity'];
   const checks=Array.isArray(report.checks)?report.checks.slice(0,8).map(c=>({name:String(c.name).slice(0,100),ok:c.ok===true})):[];
   const ok=response.ok&&report.ok===true&&report.egressProbeBlocked===true&&report.screenshotsPresent===true&&names.every(n=>checks.some(c=>c.name===n&&c.ok));
   result={ok,checks,egressProbeBlocked:report.egressProbeBlocked===true,screenshotsPresent:report.screenshotsPresent===true,elapsedMs:Number(report.elapsedMs)||0};
   status=ok?200:502;
  }catch{}finally{
   try{await container.destroy();destroyed=true;}catch{}
   if(destroyed)await this.ctx.storage.transaction(async tx=>{const old=await tx.get('reservation');if(old)await tx.put('reservation',{...old,until:0});});
  }
  return json({...result,ok:result.ok&&destroyed,containerDestroyed:destroyed},destroyed?status:502);
 }
}
export default {
 async fetch(request,env){
  if(new URL(request.url).pathname!=='/smoke'||request.method!=='POST')return json({ok:false},404);
  if(!await authorised(request,env.SHIPYARD_SMOKE_SECRET))return json({ok:false},403);
  // Never forward the authorisation header or request body into the container.
  return env.SMOKE_CONTAINER.getByName('trusted-fixture').fetch('https://internal/smoke',{method:'POST'});
 }
};
