import {spawn,execFile} from 'node:child_process';
import {randomUUID} from 'node:crypto';
import {promisify} from 'node:util';
const exec=promisify(execFile);
export async function dockerSandbox(input,{image='shipyard-factory:pilot',timeout=90000}={}){
 if(!/^[a-zA-Z0-9][a-zA-Z0-9./:@_-]{0,180}$/.test(image))throw Error('Invalid trusted image');
 const name='shipyard-'+randomUUID();
 const args=['run','--rm','--pull=never','--name',name,'--interactive','--init','--network','none','--read-only','--tmpfs','/tmp:rw,nosuid,nodev,size=256m','--cap-drop','ALL','--security-opt','no-new-privileges','--user','1000:1000','--pids-limit','256','--memory','1g','--cpus','2','--shm-size','256m',image];
 let child,timer;
 try{
  const output=await new Promise((resolve,reject)=>{
   child=spawn('docker',args,{stdio:['pipe','pipe','pipe'],env:{PATH:process.env.PATH||'/usr/bin:/bin',HOME:process.env.HOME||'/tmp',...(process.env.DOCKER_HOST?{DOCKER_HOST:process.env.DOCKER_HOST}:{})}});
   let bytes=0;const chunks=[];
   timer=setTimeout(()=>{child.kill('SIGKILL');reject(Error('Isolated build timed out'));},timeout);
   child.stdout.on('data',c=>{bytes+=c.length;if(bytes>10000000){child.kill('SIGKILL');reject(Error('Sandbox output limit exceeded'));}else chunks.push(c);});
   child.stderr.on('data',()=>{}); // No uncontrolled logs or secrets are forwarded.
   child.on('error',reject);
   child.stdin.on('error',()=>{});
   child.on('close',code=>code===0?resolve(Buffer.concat(chunks).toString('utf8')):reject(Error('Sandbox exited with code '+code)));
   child.stdin.end(JSON.stringify(input));
  });
  return JSON.parse(output);
 }finally{clearTimeout(timer);if(child&&!child.killed&&child.exitCode===null)child.kill('SIGKILL');await exec('docker',['rm','-f',name],{timeout:10000}).catch(()=>{});}
}
