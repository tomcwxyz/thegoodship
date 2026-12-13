// Trusted fixture only. No request-supplied source, secrets or model calls.
import {createServer} from 'node:http';
import {spawn} from 'node:child_process';
const fixture={
 source:{files:[{path:'src/App.jsx',content:"import React,{useState} from 'react';export default function App(){const [n,set]=useState(3);return <main><h1>Room bookings</h1><button onClick={()=>set(v=>Math.max(0,v-1))}>Reserve</button><p>Spaces: {n}</p></main>}"}]},
 plan:{title:'Room bookings',concept:'Trusted synthetic smoke fixture',assumptions:['Fictional data'],scenarios:[{title:'Reservation updates capacity',steps:[{action:'click',role:'button',name:'Reserve'},{action:'expectText',text:'Spaces: 2'}]}]}
};
export async function runFixture({spawnChild=spawn}={}){
 return new Promise((resolve,reject)=>{
  const child=spawnChild(process.execPath,['/opt/factory/sandbox-runner.mjs'],{stdio:['pipe','pipe','ignore'],env:{PATH:process.env.PATH,HOME:'/tmp',PLAYWRIGHT_BROWSERS_PATH:process.env.PLAYWRIGHT_BROWSERS_PATH||'/ms-playwright'}});
  let bytes=0,finished=false;const chunks=[];
  const timer=setTimeout(()=>finish(Error('Fixture timed out')),90000);
  function finish(error,result){if(finished)return;finished=true;clearTimeout(timer);if(error){child.kill('SIGKILL');reject(error);}else resolve(result);}
  child.on('error',finish);
  child.stdout.on('data',part=>{bytes+=part.length;if(bytes>10000000)finish(Error('Fixture output exceeded limit'));else if(!finished)chunks.push(part);});
  child.on('close',code=>{
   if(finished)return;
   if(code!==0)return finish(Error('Fixture process failed'));
   try{
    const report=JSON.parse(Buffer.concat(chunks).toString('utf8'));
    const checks=report.checks?.map(c=>({name:c.name,ok:c.ok===true}));
    const required=['Bundle','desktop smoke test','mobile smoke test','Reservation updates capacity'];
    const success=report.ok===true&&required.every(n=>checks?.some(c=>c.name===n&&c.ok))&&['desktop.png','mobile.png'].every(n=>typeof report.artifacts?.[n]==='string'&&report.artifacts[n].length>0);
    finish(null,{ok:success,checks:checks||[],screenshotsPresent:success});
   }catch{finish(Error('Invalid fixture report'));}
  });
  child.stdin.on('error',()=>{});child.stdin.end(JSON.stringify(fixture));
 });
}
let started=false;
export function createSmokeServer({run=runFixture}={}){
 return createServer(async(req,res)=>{
  res.setHeader('content-type','application/json');res.setHeader('cache-control','no-store');
  if(req.method==='GET'&&req.url==='/health'){res.end(JSON.stringify({ok:true}));return;}
  if(req.method!=='POST'||req.url!=='/smoke'){res.writeHead(404);res.end('{}');return;}
  if(started){res.writeHead(409);res.end('{}');return;}
  started=true;req.resume();
  const start=Date.now();
  try{
   // A successful HTTPS response is a failure. A blocked/failed probe is
   // evidence only, not proof that all egress is denied.
   let egressReachable=false;
   try{await fetch('https://example.com/',{redirect:'manual',signal:AbortSignal.timeout(4000)});egressReachable=true;}catch{}
   const result=await run();
   res.end(JSON.stringify({...result,ok:result.ok&&!egressReachable,egressProbeBlocked:!egressReachable,elapsedMs:Date.now()-start}));
  }catch{res.writeHead(500);res.end(JSON.stringify({ok:false,error:'Fixture execution failed'}));}
 });
}
if(process.argv[1]&&new URL(import.meta.url).pathname===process.argv[1])createSmokeServer().listen(8080,'0.0.0.0');
