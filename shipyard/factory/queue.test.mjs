import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFile} from 'node:fs/promises';
import {enqueue,claim,progress,finish,cancel,listJobs,workerAuthorised,acknowledgeCancellation} from '../../functions/_lib/shipyard-factory-queue.mjs';
import {onRequestPost} from '../../functions/api/shipyard-factory-worker.js';
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
test('D1 queue is idempotent, leased, capped, cancellable and fail closed',async()=>{
 const db=new DatabaseSync(':memory:');
 try{
  db.exec(await readFile(new URL('../schema.sql',import.meta.url),'utf8'));
  db.exec(await readFile(new URL('../migrations/0004_factory_jobs.sql',import.meta.url),'utf8'));
  const d1={prepare(sql){return {bind(...p){return {async first(){return db.prepare(sql).get(...p)||null;},async all(){return {results:db.prepare(sql).all(...p)};},async run(){return {meta:{changes:Number(db.prepare(sql).run(...p).changes)}};}};}};}};
  const add=n=>enqueue(d1,{id:id(n),brief:'A useful synthetic application.',admin:'owner@example.test',now:100+n});
  assert.equal((await add(1)).status,200);assert.equal((await add(1)).status,200);await add(2);await add(3);
  assert.equal((await listJobs(d1,null,110)).length,3);
  const first=await claim(d1,{limit:2,now:110});assert.equal(first.id,id(1));
  assert.equal(await claim(d1,{limit:2,now:111}),null);
  assert.equal(await progress(d1,{id:first.id,token:'a'.repeat(43),phase:'coding',now:111}),false);
  assert.equal(await progress(d1,{id:first.id,token:first.token,phase:'coding',attempt:1,now:111}),true);
  assert.equal(await cancel(d1,first.id,112),true);
  assert.equal(await finish(d1,{id:first.id,token:first.token,evidence:{ok:false,checks:[],usage:[]},now:113}),false);
  assert.equal(await claim(d1,{limit:2,now:113}),null);
  assert.equal(await acknowledgeCancellation(d1,{id:first.id,token:'a'.repeat(43),now:113}),false);
  assert.equal(await acknowledgeCancellation(d1,{id:first.id,token:first.token,now:113}),true);
  const second=await claim(d1,{limit:2,now:113});assert.equal(second.id,id(2));
  const h='a'.repeat(64),evidence={ok:true,title:'Sample',checks:[{name:'Functional',ok:true}],usage:[],sourceHash:h,hashes:Object.fromEntries(['index.html','app.js','app.css','desktop.png','mobile.png'].map(k=>[k,h]))};
  assert.equal(await finish(d1,{id:second.id,token:second.token,evidence,now:114}),true);
  assert.equal(await claim(d1,{limit:2,now:115}),null);
  const rows=await listJobs(d1,null,115);assert.equal(rows.find(x=>x.id===second.id).state,'ready');assert.ok(!JSON.stringify(rows).includes(second.token));assert.ok(!JSON.stringify(rows).includes('synthetic application'));
  const third=await claim(d1,{limit:2,now:86410});assert.equal(third.id,id(3));
  assert.equal((await listJobs(d1,null,third.leaseUntil)).find(x=>x.id===third.id).phase,'lease_expired');
  assert.equal(await claim(d1,{limit:2,now:third.leaseUntil+1}),null);
 }finally{db.close();}
});
test('worker requires enabled queue and independently configured high-entropy secret',async()=>{
 const secret='x'.repeat(40),request=new Request('https://example.test/api/shipyard-factory-worker',{method:'POST',headers:{authorization:'Bearer '+secret}});
 assert.equal(await workerAuthorised(request,{}),false);
 assert.equal(await workerAuthorised(request,{SHIPYARD_FACTORY_WORKER_SECRET:secret}),true);
 assert.equal((await onRequestPost({request,env:{SHIPYARD_FACTORY_WORKER_SECRET:secret}})).status,403);
});
