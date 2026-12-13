import test from 'node:test';
import assert from 'node:assert/strict';
import {webcrypto} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {DatabaseSync} from 'node:sqlite';
import {getDecision,recordDecision,listPrototypes} from '../functions/_lib/shipyard-prototype-review.mjs';
import {onRequestPost as reviewPrototype} from '../functions/api/shipyard/admin/prototype-review.js';
import {validatePrototype,artefactDigest,buildPrototypePrompt} from '../functions/_lib/shipyard-prototype.mjs';
import {renderPrototype} from '../shipyard/admin/prototype-renderer.mjs';
import {onRequestGet,onRequestPost} from '../functions/api/shipyard/admin/prototype.js';
globalThis.crypto ??= webcrypto;
const sample={title:'Pantry check-in',description:'Fictional visits',addLabel:'Record visit',recordLabel:'Visits',
fields:[{id:'code',label:'Visitor code',kind:'text'},{id:'visit',label:'Visit type',kind:'choice',options:['First visit','Returning']}],
statuses:['Checked in','Complete'],records:[{status:'Checked in',values:{code:'Sample A',visit:'Returning'}}],
assumptions:['Volunteer-operated tablet'],limitations:['No live identity matching or offline persistence']};
test('prototype schema rejects unsupported actions and strips untrusted extra properties',()=>{
  const spec=validatePrototype({...sample,html:'<script>bad()</script>'});
  assert.deepEqual(spec,sample);
  assert.throws(()=>validatePrototype({...sample,fields:[{id:'x',kind:'html',label:'x'}]}));
  assert.throws(()=>validatePrototype({...sample,fields:[{id:'__proto__',kind:'text',label:'x'}]}));
  assert.throws(()=>validatePrototype({...sample,records:[{status:'Complete',values:{code:'A',visit:'Unknown'}}]}));
  assert.throws(()=>validatePrototype({...sample,statuses:['Complete','Complete']}));
});
test('artefact digest is deterministic and binds changes in content',async()=>{
  const hash=await artefactDigest(validatePrototype(sample));
  assert.match(hash,/^[0-9a-f]{64}$/);
  assert.equal(await artefactDigest(validatePrototype(sample)),hash);
  assert.notEqual(await artefactDigest(validatePrototype({...sample,title:'New title'})),hash);
  assert.match(buildPrototypePrompt('Untrusted idea')[0].content,/fictional/i);
});
test('anonymous callers cannot generate or retrieve prototypes',async()=>{
  const request=new Request('https://thegoodship.pages.dev/api/shipyard/admin/prototype');
  assert.equal((await onRequestGet({request,env:{}})).status,403);
  assert.equal((await onRequestPost({request,env:{}})).status,403);
});
function element(tag,doc){
  return {tag,ownerDocument:doc,children:[],listeners:{},value:'',textContent:'',
    append(...items){this.children.push(...items);},replaceChildren(...items){this.children=items;},
    setAttribute(){},addEventListener(name,fn){this.listeners[name]=fn;},reset(){}};
}
const document={createElement(tag){return element(tag,this);}};
test('renderer supports adding records, filtering and status changes with text-only content',()=>{
  const root=document.createElement('div'),caveats=document.createElement('div');
  const state=renderPrototype(root,caveats,validatePrototype({...sample,title:'<img onerror=bad()>'}));
  assert.equal(root.children[0].textContent,'<img onerror=bad()>');
  assert.equal(state.records.length,1);
  const list=root.children[4],form=root.children[5];
  const select=list.children[0].children.at(-1).children[0];
  select.value='Complete';select.listeners.change();
  assert.equal(state.records[0].status,'Complete');
  form.children[1].children[0].value='Sample B';
  form.children[2].children[0].value='First visit';
  form.listeners.submit({preventDefault(){}});
  assert.equal(state.records.length,2);
  const filter=root.children[3].children[0];
  filter.value='Complete';filter.listeners.change();
  assert.equal(list.children.length,1);
  assert.equal(caveats.children.length,4);
});


test('anonymous callers cannot approve or revoke prototypes',async()=>{
  const request=new Request('https://thegoodship.pages.dev/api/shipyard/admin/prototype-review',{method:'POST'});
  assert.equal((await reviewPrototype({request,env:{}})).status,403);
});
test('real SQLite migration supports independent version-bound approval, history and revocation',async()=>{
  const db=new DatabaseSync(':memory:');
  try{
    db.exec(await readFile(new URL('../shipyard/schema.sql',import.meta.url),'utf8'));
    const migration=await readFile(new URL('../shipyard/migrations/0002_private_prototypes.sql',import.meta.url),'utf8');
    db.exec(migration);db.exec(migration);
    const d1={prepare(sql){return {bind(...params){return {
      async first(){return db.prepare(sql).get(...params)||null;},
      async all(){return {results:db.prepare(sql).all(...params)};},
      async run(){return {meta:{changes:Number(db.prepare(sql).run(...params).changes)}};}
    };}};}};
    const id='11111111-1111-4111-8111-111111111111';
    const other='22222222-2222-4222-8222-222222222222';
    const spec=validatePrototype(sample),digest=await artefactDigest(spec);
    const at='2026-12-04T12:00:00Z',reviewer='owner@example.test';
    const insert=db.prepare('INSERT INTO shipyard_prototypes(id,idea_id,created_at,created_by,spec_json,digest,model,renderer_version) VALUES (?,NULL,?,?,?,?,?,?)');
    insert.run(id,at,reviewer,JSON.stringify(spec),digest,'test','records-v1');
    insert.run(other,at,reviewer,JSON.stringify(spec),digest,'test','records-v1');
    const decide=(revision,decision,hash=digest)=>recordDecision(d1,{id,digest:hash,expectedRevision:revision,decision,reviewer,at});
    assert.deepEqual(await getDecision(d1,id),{revision:0,decision:'pending'});
    assert.equal((await decide(0,'approved','0'.repeat(64))).status,409);
    assert.equal((await decide(0,'approved')).status,200);
    assert.equal((await decide(0,'revoked')).status,409);
    assert.equal((await decide(1,'approved')).status,409);
    assert.equal((await getDecision(d1,id)).decision,'approved');
    assert.equal((await getDecision(d1,other)).decision,'pending');
    const versions=await listPrototypes(d1);
    assert.equal(versions.length,2);
    assert.equal(versions.find(x=>x.id===id).decision,'approved');
    assert.equal((await listPrototypes(d1,'33333333-3333-4333-8333-333333333333')).length,0);
    assert.equal((await decide(1,'revoked')).status,200);
    assert.equal((await decide(2,'approved')).status,200);
    assert.equal(db.prepare('SELECT count(*) AS n FROM shipyard_prototype_review_events').get().n,3);
    assert.equal(db.prepare('SELECT count(*) AS n FROM shipyard_reviews').get().n,0,'prototype review requires no pricing row');
    db.prepare('UPDATE shipyard_prototypes SET spec_json=? WHERE id=?').run(JSON.stringify({...spec,title:'Tampered title'}),id);
    assert.equal((await decide(3,'revoked')).status,409);
    assert.equal((await listPrototypes(d1)).length,1);
  }finally{db.close();}
});

import {generateRota,canAssign} from '../shipyard/admin/rota.mjs';
import {rendererVersion,wantsRota} from '../functions/_lib/shipyard-prototype.mjs';
const rotaSample={kind:'rota',title:'Weekly rota',description:'Fictional staff',skills:['First aid','Reception'],
staff:[{id:'a',name:'Sample A',skills:['First aid','Reception'],availability:['0-am']},{id:'b',name:'Sample B',skills:['Reception'],availability:['0-am']}],
shifts:[{id:'s1',slot:'0-am',label:'Reception',requires:['Reception']},{id:'s2',slot:'0-am',label:'First aider',requires:['First aid']},{id:'s3',slot:'1-pm',label:'Reception',requires:['Reception']}],
assumptions:['Fictional staff'],limitations:['No working hours checks']};
test('rota enquiry selects functional scheduling and retains explicit assumptions',async()=>{
  assert.equal(wantsRota('We really struggle to create a staff rota, which assigns people based on their availability and skills.'),true);
  const spec=validatePrototype(rotaSample);
  assert.equal(rendererVersion(spec),'rota-v1');
  assert.equal(rendererVersion(validatePrototype(sample)),'records-v1');
  assert.match(await artefactDigest(spec),/^[0-9a-f]{64}$/);
  assert.throws(()=>validatePrototype({...rotaSample,shifts:[{...rotaSample.shifts[0],slot:'8-am'}]}));
  assert.throws(()=>validatePrototype({...rotaSample,staff:[{...rotaSample.staff[0],skills:['Unknown']}]}));
  const plan=generateRota(spec.staff,spec.shifts);
  assert.equal(plan.s1,'b');assert.equal(plan.s2,'a');assert.equal(plan.s3,undefined);
  assert.equal(canAssign(spec.staff,spec.shifts,plan,'s1','a'),false);
  assert.equal(canAssign(spec.staff,spec.shifts,plan,'s2','b'),false);
  assert.equal(canAssign(spec.staff,spec.shifts,plan,'s3','a'),false);
  const root=document.createElement('div'),caveats=document.createElement('div');
  const state=renderPrototype(root,caveats,spec);
  root.children.find(e=>e.tag==='button').listeners.click();
  assert.equal(state.assignments.s2,'a');
  assert.match(root.children[4].textContent,/2 of 3 shifts filled/);
});

import {issueRelease,redeemRelease,driftLink} from '../functions/_lib/shipyard-release.mjs';
import {onRequestPost as redeemEndpoint} from '../functions/api/shipyard-preview.js';
test('private release requires latest approval and expires or revokes; no enquiry data is returned',async()=>{
 const db=new DatabaseSync(':memory:');
 try{
  db.exec(await readFile(new URL('../shipyard/schema.sql',import.meta.url),'utf8'));
  db.exec(await readFile(new URL('../shipyard/migrations/0003_private_releases.sql',import.meta.url),'utf8'));
  const d1={prepare(sql){return {bind(...p){return {async first(){return db.prepare(sql).get(...p)||null;},async run(){return {meta:{changes:Number(db.prepare(sql).run(...p).changes)}};}};}};}};
  const spec=validatePrototype(rotaSample),digest=await artefactDigest(spec),id='11111111-1111-4111-8111-111111111111',admin='owner@example.test',at='2026-12-04T12:00:00Z';
  db.prepare('INSERT INTO shipyard_prototypes(id,idea_id,created_at,created_by,spec_json,digest,model,renderer_version) VALUES (?,NULL,?,?,?,?,?,?)').run(id,at,admin,JSON.stringify(spec),digest,'test','rota-v1');
  const issue=()=>issueRelease(d1,{id,digest,revision:1,admin,now:100,driftUrl:'https://driftforms.app/example'});
  assert.equal(await issue(),null);
  assert.equal((await recordDecision(d1,{id,digest,expectedRevision:0,decision:'approved',reviewer:admin,at})).status,200);
  const first=await issue(),second=await issue();
  assert.ok(first.token&&second.token&&first.token!==second.token);
  assert.equal(await redeemRelease(d1,first.token,101),null);
  const result=await redeemRelease(d1,second.token,101);
  assert.deepEqual(Object.keys(result).sort(),['driftUrl','expires','spec']);
  assert.equal(result.spec.kind,'rota');
  assert.equal(await redeemRelease(d1,second.token,second.expires),null);
  assert.notEqual(db.prepare('SELECT token_hash FROM shipyard_prototype_releases').get().token_hash,second.token);
  assert.equal((await recordDecision(d1,{id,digest,expectedRevision:1,decision:'revoked',reviewer:admin,at})).status,200);
  assert.equal(await redeemRelease(d1,second.token,101),null);
  assert.throws(()=>driftLink('https://driftforms.app.evil.example/'));
  assert.equal((await redeemEndpoint({request:new Request('https://example.test/api/shipyard-preview',{method:'POST'}),env:{}})).status,404);
 }finally{db.close();}
});

import {rotaExample} from '../shipyard/admin/rota-example.mjs';
import {buildDriftHandoff} from '../shipyard/admin/drift-handoff.mjs';
test('standalone example has real coverage and a meaningful staffing gap; Drift handoff stays draft-only',()=>{
 const spec=validatePrototype(rotaExample),plan=generateRota(spec.staff,spec.shifts);
 assert.equal(Object.keys(plan).length,spec.shifts.length-1);
 assert.equal(plan.fri3,undefined);
 const brief=buildDriftHandoff(spec);
 assert.match(brief,/unpublished form draft/);
 assert.match(brief,/Do not publish/);
 assert.match(brief,/Do not ask for staff names/);
});
