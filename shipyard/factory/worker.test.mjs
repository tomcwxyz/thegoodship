import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {processNext,createWorkerClient} from './worker.mjs';
const job={id:'00000000-0000-4000-8000-000000000001',brief:'A useful fictional tool for calculating a result.',token:'a'.repeat(43)};
const plan={title:'Calculator',concept:'Calculate a result',assumptions:['Fictional data'],scenarios:[{title:'Calculate',steps:[{action:'click',role:'button',name:'Calculate'},{action:'expectText',text:'3'}]}]};
const source={files:[{path:'src/App.jsx',content:'export default function App(){return null}'}]};
const model=async ({phase})=>({output:phase==='planning'?plan:source,usage:{model:'test',inputTokens:10,outputTokens:20}});
const sandbox=async()=>({ok:true,checks:[{name:'Functional',ok:true}],artifacts:{'index.html':'<html>','app.js':'code','app.css':'','desktop.png':'YQ==','mobile.png':'YQ=='}});
test('worker claims, reports progress and persists exact hashed artefacts before finishing',async()=>{
 const root=await mkdtemp(join(tmpdir(),'factory-worker-')),events=[];
 try{
  const client=async b=>{events.push(b);return b.action==='claim'?{job}:{ok:true};};
  const result=await processNext({client,model,sandbox,root});
  assert.equal(result.ok,true);
  const report=JSON.parse(await readFile(join(result.dir,'report.json'),'utf8'));
  assert.equal(report.releaseStatus,'not_released');
  assert.equal(events.at(-1).action,'finish');
  assert.equal(events.at(-1).evidence.hashes['app.js'],report.hashes['app.js']);
  assert.equal(events.at(-1).evidence.usage.length,2);
  assert.ok(events.some(e=>e.phase==='testing'));
 }finally{await rm(root,{recursive:true,force:true});}
});
test('cancelled lease stops build before the next model call and acknowledges cancellation',async()=>{
 let calls=0,events=[];
 const client=async b=>{events.push(b);if(b.action==='claim')return {job};if(b.phase==='coding'||b.action==='finish')throw Error('Lease lost');return {ok:true};};
 const result=await processNext({client,model:async a=>{calls++;return model(a);},sandbox:async()=>{throw Error('Should not run');},root:'/unused'});
 assert.equal(result.ok,false);assert.equal(calls,1);assert.equal(events.at(-1).action,'ack_cancel');
});
test('worker origin requires HTTPS and does not follow redirects',async()=>{
 assert.throws(()=>createWorkerClient({origin:'http://example.test',secret:'a'.repeat(40)}));
 const client=createWorkerClient({origin:'https://example.test',secret:'a'.repeat(40),fetcher:async(url,opts)=>{
  assert.equal(url.href,'https://example.test/api/shipyard-factory-worker');assert.equal(opts.redirect,'error');assert.equal(opts.headers.authorization,'Bearer '+'a'.repeat(40));
  return new Response(JSON.stringify({ok:true,job:null}));
 }});
 assert.equal((await client({action:'claim'})).job,null);
});
