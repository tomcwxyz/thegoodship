import {runFactory} from './orchestrator.mjs';
import {openAIModel} from './model.mjs';
import {dockerSandbox} from './docker-sandbox.mjs';
import {persistBuild} from './persist.mjs';
export function createWorkerClient({origin,secret,fetcher=fetch}){
 const url=new URL(origin);
 if(url.protocol!=='https:'||url.username||url.password||url.pathname!=='/'||url.search||url.hash||!secret||secret.length<32)throw Error('Configure a trusted HTTPS factory origin and worker secret');
 return async body=>{
  const response=await fetcher(new URL('/api/shipyard-factory-worker',url),{method:'POST',redirect:'error',headers:{authorization:'Bearer '+secret,'content-type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(15000)});
  if(!response.ok)throw Error('Queue request failed (HTTP '+response.status+')');
  const data=await response.json();if(!data.ok)throw Error('Queue request rejected');return data;
 };
}
export async function processNext({client,model,sandbox,root,persist=persistBuild}){
 const {job}=await client({action:'claim'});if(!job)return null;
 const {id,token}=job;
 let usage=[];
 try{
  const guardedModel=async args=>{await client({action:'progress',id,token,phase:args.phase});const r=await model(args);if(r.usage)usage.push({phase:args.phase,...r.usage});return r;};
  const result=await runFactory({brief:job.brief,model:guardedModel,sandbox,onEvent:e=>client({action:'progress',id,token,phase:e.phase,attempt:e.attempt??0})});
  const {dir,evidence}=await persist(root,id,result);
  await client({action:'finish',id,token,evidence});return {id,ok:result.ok,dir};
 }catch{
  // Do not retry a lost lease or claim. A cancelled job may leave private
  // local artefacts but can never be marked ready through this worker.
  await client({action:'finish',id,token,evidence:{ok:false,checks:[{name:'Worker',ok:false,detail:'Build interrupted; inspect the dedicated worker locally.'}],usage}}).catch(()=>{});
  await client({action:'ack_cancel',id,token}).catch(()=>{});
  return {id,ok:false};
 }
}
async function main(){
 const env=process.env;
 const client=createWorkerClient({origin:env.SHIPYARD_FACTORY_ORIGIN,secret:env.SHIPYARD_FACTORY_WORKER_SECRET});
 const model=openAIModel({key:env.SHIPYARD_FACTORY_API_KEY,model:env.SHIPYARD_FACTORY_MODEL});
 const result=await processNext({client,model,sandbox:dockerSandbox,root:env.SHIPYARD_FACTORY_OUTPUT||'.shipyard-builds'});
 console.log(result?JSON.stringify(result):'No eligible jobs');
 if(result&&!result.ok)process.exitCode=1;
}
if(process.argv[1]&&new URL(import.meta.url).pathname===process.argv[1])main().catch(()=>{console.error('Factory worker could not connect or initialise. Check configuration.');process.exitCode=1;});
