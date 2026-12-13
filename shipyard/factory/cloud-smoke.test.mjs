// Run only the trusted fixture in a network-disabled Docker container in CI.
import test from 'node:test';
import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {randomUUID} from 'node:crypto';
const exec=promisify(execFile);
test('cloud HTTP runner builds, tests and refuses egress and a second build',{timeout:150000},async()=>{
 const name='shipyard-cloud-smoke-'+randomUUID();
 const inside=async script=>exec('docker',['exec',name,'node','-e',script],{timeout:110000,maxBuffer:100000});
 try{
  await exec('docker',['run','--detach','--name',name,'--network','none','--cap-drop','ALL','--security-opt','no-new-privileges','--memory','2g','--cpus','2','--pids-limit','256','shipyard-cloud-smoke:ci'],{timeout:30000});
  await inside("async function main(){for(let i=0;i<30;i++){try{const r=await fetch('http://127.0.0.1:8080/health');if(r.ok)return;}catch{}await new Promise(r=>setTimeout(r,250));}throw Error('health unavailable')}main().catch(e=>{console.error(e.message);process.exitCode=1})");
  const {stdout}=await inside("fetch('http://127.0.0.1:8080/smoke',{method:'POST',body:'untrusted request ignored'}).then(async r=>console.log(JSON.stringify({status:r.status,...await r.json()}))).catch(()=>{process.exitCode=1})");
  const result=JSON.parse(stdout);assert.equal(result.status,200);assert.equal(result.ok,true,JSON.stringify(result));assert.equal(result.egressProbeBlocked,true);assert.equal(result.screenshotsPresent,true);
  const second=await inside("fetch('http://127.0.0.1:8080/smoke',{method:'POST'}).then(r=>console.log(r.status))");
  assert.equal(second.stdout.trim(),'409');
 }finally{await exec('docker',['rm','-f',name],{timeout:15000}).catch(()=>{});}
});
