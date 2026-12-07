import test from 'node:test';
import assert from 'node:assert/strict';
import {validatePlan,validateSource} from './protocol.mjs';
import {runFactory} from './orchestrator.mjs';
const plan={title:'Sample',concept:'A working browser tool',assumptions:['Fictional data'],scenarios:[{title:'An interaction changes the result',steps:[{action:'click',role:'button',name:'Calculate'},{action:'expectText',text:'Result: 3'}]}]};
const source={files:[{path:'src/App.jsx',content:'export default function App(){return null}'}]};
test('source boundary rejects traversal, package changes and missing app',()=>{
 for(const path of ['../package.json','src/../App.jsx','src/.hidden.js','src/node_modules/x.js','src/App.html']){
  assert.throws(()=>validateSource({files:[...source.files,{path,content:'abc'}]}));
 }
 assert.throws(()=>validateSource({files:[{path:'package.json',content:'{}'}]}));
 assert.throws(()=>validatePlan({...plan,scenarios:[{title:'Fake',steps:[{action:'expectText',text:'Hi'},{action:'expectText',text:'Hi'}]}]}));
});
test('one independent plan, bounded repair and exact passing artefact',async()=>{
 let calls=0,attempts=0;const passed={ok:true,checks:[{name:'Functional test',ok:true}],artifacts:{'index.html':'<html>','app.js':'code','app.css':'','desktop.png':'YQ==','mobile.png':'YQ=='}};
 const result=await runFactory({brief:'A fictional test of a useful workflow.',model:async x=>{
  calls++;if(x.phase==='planning')return {output:plan};
  if(calls===3){assert.match(x.input,/Syntax error/);assert.match(x.input,/An interaction changes the result/);}
  return {output:source};
 },sandbox:async input=>{attempts++;assert.deepEqual(input.plan,plan);return attempts===1?{ok:false,checks:[{name:'Bundle',ok:false,detail:'Syntax error'}]}:passed;}});
 assert.equal(calls,3);assert.equal(attempts,2);assert.equal(result.ok,true);
 assert.equal(result.events.at(-1).phase,'awaiting_human_review');
});
test('fails closed after three attempts and never returns release artefacts',async()=>{
 let n=0;const result=await runFactory({brief:'A fictional test of another workflow.',model:async x=>({output:x.phase==='planning'?plan:source}),sandbox:async()=>{n++;return {ok:false,checks:[{name:'Browser',ok:false,detail:'Failed'}]};}});
 assert.equal(n,3);assert.equal(result.ok,false);assert.equal(result.artifacts,undefined);
});
