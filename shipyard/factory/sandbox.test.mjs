// Trusted CI fixture source only. Live model generation is deliberately not run
// on shared repository CI workers. The same general runner handles each fixture.
import test from 'node:test';
import assert from 'node:assert/strict';
import {dockerSandbox} from './docker-sandbox.mjs';
const fixtures=[
 {title:'Rota',button:'Assign',result:'Assigned: Alex',code:"import React,{useState} from 'react';const staff=[{name:'Jo',available:false,skill:'First aid'},{name:'Sam',available:true,skill:'Reception'},{name:'Alex',available:true,skill:'First aid'}];export default function App(){const [assigned,set]=useState('Unfilled');return <main><h1>Rota</h1><button onClick={()=>set('Assigned: '+(staff.find(p=>p.available&&p.skill==='First aid')?.name||'Nobody'))}>Assign</button><p>{assigned}</p></main>}"},
 {title:'Bookings',button:'Reserve',result:'Spaces: 2',code:"import React,{useState} from 'react';export default function App(){const [spaces,set]=useState(3);return <main><h1>Bookings</h1><button onClick={()=>set(n=>Math.max(0,n-1))}>Reserve</button><p>Spaces: {spaces}</p></main>}"},
 {title:'Survey',button:'Calculate',result:'Average: 4',code:"import React,{useState} from 'react';export default function App(){const [value,set]=useState(null);return <main><h1>Survey</h1><button onClick={()=>set([3,5].reduce((a,b)=>a+b,0)/2)}>Calculate</button><p>{value===null?'Not calculated':'Average: '+value}</p></main>}"}
];
for(const f of fixtures)test('sandbox builds and tests '+f.title,{timeout:100000},async()=>{
 const result=await dockerSandbox({source:{files:[{path:'src/App.jsx',content:f.code}]},plan:{title:f.title,concept:'Trusted synthetic fixture',assumptions:['Fictional data'],scenarios:[{title:'Functional result',steps:[{action:'click',role:'button',name:f.button},{action:'expectText',text:f.result}]}]}});
 assert.equal(result.ok,true,JSON.stringify(result.checks));assert.ok(result.artifacts['desktop.png']);assert.ok(result.artifacts['mobile.png']);
});
test('sandbox rejects unapproved imports and reports failures', {timeout:100000}, async()=>{
 const r=await dockerSandbox({source:{files:[{path:'src/App.jsx',content:"import fs from 'node:fs';export default function App(){return fs}"}]},plan:{title:'Boundary',concept:'Boundary check',assumptions:['Synthetic'],scenarios:[{title:'Test',steps:[{action:'click',role:'button',name:'Go'},{action:'expectText',text:'Done'}]}]}});
 assert.equal(r.ok,false);assert.match(r.checks[0].detail,/approved browser source/);
});

test('a rendered app with a failed interaction cannot become a review artefact',{timeout:100000},async()=>{
 const f=fixtures[1];
 const result=await dockerSandbox({source:{files:[{path:'src/App.jsx',content:f.code}]},plan:{title:f.title,concept:'Synthetic negative check',assumptions:['Fictional'],scenarios:[{title:'Impossible result',steps:[{action:'click',role:'button',name:f.button},{action:'expectText',text:'Spaces: 99'}]}]}});
 assert.equal(result.ok,false);
 assert.equal(result.artifacts,undefined);
 assert.equal(result.checks.find(x=>x.name==='Impossible result')?.ok,false);
});
