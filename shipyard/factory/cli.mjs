import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {randomUUID,createHash} from 'node:crypto';
import {runFactory} from './orchestrator.mjs';
import {openAIModel} from './model.mjs';
import {dockerSandbox} from './docker-sandbox.mjs';
const [briefFile,outRoot='.shipyard-builds']=process.argv.slice(2);
if(!briefFile){console.error('Usage: node shipyard/factory/cli.mjs reviewed-fictional-brief.txt [output-directory]');process.exit(2);}
try{
 const brief=await readFile(briefFile,'utf8');
 const id=randomUUID(),dir=resolve(outRoot,id);
 await mkdir(dir,{recursive:true,mode:0o700});
 const model=openAIModel({key:process.env.SHIPYARD_FACTORY_API_KEY,model:process.env.SHIPYARD_FACTORY_MODEL});
 const result=await runFactory({brief,model,sandbox:input=>dockerSandbox(input),onEvent:e=>console.log(e.phase,e.attempt||'')});
 const {artifacts,source,...report}=result;
 const hashes={};
 if(source)await writeFile(join(dir,'source.json'),JSON.stringify(source,null,2),{mode:0o600});
 if(artifacts)for(const [name,value] of Object.entries(artifacts)){
  const bytes=Buffer.from(value,name.endsWith('.png')?'base64':'utf8');
  hashes[name]=createHash('sha256').update(bytes).digest('hex');
  await writeFile(join(dir,name),bytes,{mode:0o600,flag:'wx'});
 }
 await writeFile(join(dir,'report.json'),JSON.stringify({id,...report,sourceHash:source?createHash('sha256').update(JSON.stringify(source)).digest('hex'):null,hashes,releaseStatus:'not_released'},null,2),{mode:0o600});
 console.log('Review artefacts:',dir);
 if(!result.ok)process.exitCode=1;
}catch(e){console.error(String(e.message).slice(0,300));process.exitCode=1;}
