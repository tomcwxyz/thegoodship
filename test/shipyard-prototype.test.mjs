import test from 'node:test';
import assert from 'node:assert/strict';
import {webcrypto} from 'node:crypto';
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
