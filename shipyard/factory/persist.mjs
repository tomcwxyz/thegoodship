import {mkdir,writeFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {createHash} from 'node:crypto';
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
export async function persistBuild(root,id,result){
 if(!/^[0-9a-f-]{36}$/.test(id))throw Error('Invalid build ID');
 const dir=resolve(root,id);await mkdir(resolve(root),{recursive:true,mode:0o700});await mkdir(dir,{mode:0o700});
 const {artifacts,source,...report}=result,hashes={};
 let sourceHash=null;
 if(source){const bytes=JSON.stringify(source);sourceHash=digest(bytes);await writeFile(join(dir,'source.json'),bytes,{mode:0o600,flag:'wx'});}
 if(result.ok&&artifacts)for(const name of ['index.html','app.js','app.css','desktop.png','mobile.png']){
  const bytes=Buffer.from(artifacts[name],name.endsWith('.png')?'base64':'utf8');
  hashes[name]=digest(bytes);await writeFile(join(dir,name),bytes,{mode:0o600,flag:'wx'});
 }
 const evidence={ok:result.ok,title:result.plan?.title||'',checks:result.checks||[],usage:result.usage||[],sourceHash,hashes};
 await writeFile(join(dir,'report.json'),JSON.stringify({id,...report,...evidence,releaseStatus:'not_released'},null,2),{mode:0o600,flag:'wx'});
 return {dir,evidence};
}
