// Trusted container entrypoint. The generated source is bundled as browser code;
// it cannot replace this runner, install packages, or run shell commands.
import {build} from 'esbuild';
import {chromium} from 'playwright';
import {createServer} from 'node:http';
import {mkdtemp,mkdir,writeFile,readFile,rm} from 'node:fs/promises';
import {resolve,dirname,join} from 'node:path';
import {tmpdir} from 'node:os';
import {validatePlan,validateSource} from './protocol.mjs';
const allowed=new Set(['react','react/jsx-runtime','react-dom','react-dom/client','lucide-react','date-fns','recharts']);
const STYLE=':root{font:16px/1.5 system-ui,sans-serif;color:#20314a;background:#f8f6f0;--ink:#20314a;--paper:#f8f6f0;--surface:#fffefa;--accent:#386b57;--border:#deded6}*{box-sizing:border-box}body{margin:0}main{max-width:1120px;margin:auto;padding:24px}button,input,select,textarea{font:inherit}button{cursor:pointer}button:focus-visible,input:focus-visible,select:focus-visible{outline:3px solid #c48d36}h1,h2{font-family:Georgia,serif}';
const HTML='<!doctype html><html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'self\'; style-src \'self\' \'unsafe-inline\'; img-src \'self\' data: blob:; font-src \'self\' data:; connect-src \'none\'; base-uri \'none\'; form-action \'none\'; worker-src \'none\'"><title>Shipyard prototype</title><link rel="stylesheet" href="./app.css"></head><body><div id="root"></div><script src="./app.js"></script></body></html>';
const mime={'/':'text/html','/index.html':'text/html','/app.js':'text/javascript','/app.css':'text/css'};
async function perform(page,step){
 if(step.action==='expectText'){await page.getByText(step.text,{exact:true}).first().waitFor({state:'visible',timeout:3500});return;}
 const locator=page.getByRole(step.role,{name:step.name,exact:true});
 if(step.action==='click')await locator.click({timeout:3500});
 if(step.action==='fill')await locator.fill(step.value,{timeout:3500});
 if(step.action==='check')await locator.check({timeout:3500});
 if(step.action==='select')await locator.selectOption({label:step.value},{timeout:3500});
 if(step.action==='expectRole')await locator.waitFor({state:'visible',timeout:3500});
}
const detail=e=>String(e?.message||e).replace(/\/tmp\/shipyard-[^/]+/g,'<workspace>').slice(0,2200);
async function run({source,plan}){
 source=validateSource(source);plan=validatePlan(plan);
 const workspace=await mkdtemp(join(tmpdir(),'shipyard-')),checks=[];
 let browser,server;
 try{
  for(const f of source.files){const path=join(workspace,f.path);await mkdir(dirname(path),{recursive:true});await writeFile(path,f.content);}
  await writeFile(join(workspace,'entry.jsx'),"import React from 'react'; import {createRoot} from 'react-dom/client'; import App from './src/App.jsx'; createRoot(document.getElementById('root')).render(<App/>);");
  let bundle;
  try{
   bundle=await build({entryPoints:[join(workspace,'entry.jsx')],bundle:true,write:false,outdir:'out',entryNames:'app',platform:'browser',format:'iife',jsx:'automatic',minify:true,nodePaths:['/opt/factory/node_modules'],logLevel:'silent',define:{'process.env.NODE_ENV':'"production"'},plugins:[{name:'source-boundary',setup(b){
    b.onResolve({filter:/.*/},args=>{
     if(!args.importer||!args.importer.startsWith(workspace+'/'))return;
     if(allowed.has(args.path))return;
     if(args.path.startsWith('./')||args.path.startsWith('../')){
      const path=resolve(args.resolveDir,args.path);
      if(path.startsWith(workspace+'/src/')&&!path.includes('/node_modules/'))return;
     }
     return {errors:[{text:'Import is outside the approved browser source or library set: '+args.path.slice(0,120)}]};
    });
   }}]});
  }catch(e){return {ok:false,checks:[{name:'Bundle',ok:false,detail:detail(e)}]};}
  const script=bundle.outputFiles.find(x=>x.path.endsWith('.js'))?.text;
  const css=STYLE+'\n'+(bundle.outputFiles.find(x=>x.path.endsWith('.css'))?.text||'');
  if(!script||script.length>2000000||css.length>500000)return {ok:false,checks:[{name:'Bundle size',ok:false,detail:'Bundle missing or exceeds limit'}]};
  checks.push({name:'Bundle',ok:true});
  const assets={'/':HTML,'/index.html':HTML,'/app.js':script,'/app.css':css};
  server=createServer((req,res)=>{const asset=assets[req.url];if(typeof asset!=='string'){res.writeHead(404);res.end();return;}res.writeHead(200,{'content-type':mime[req.url],'cache-control':'no-store','x-content-type-options':'nosniff'});res.end(asset);});
  await new Promise((ok,no)=>{server.once('error',no);server.listen(0,'127.0.0.1',ok);});
  const url='http://127.0.0.1:'+server.address().port;
  browser=await chromium.launch({headless:true,args:['--disable-dev-shm-usage']});
  const screenshots={};
  async function withPage(viewport,task){
   const context=await browser.newContext({viewport,serviceWorkers:'block',acceptDownloads:false});
   const errors=[];
   try{
    await context.route('**/*',route=>{const dest=new URL(route.request().url());return dest.origin===url?route.continue():route.abort();});
    const page=await context.newPage();page.on('pageerror',e=>errors.push(detail(e)));
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,500));});
    await page.goto(url,{waitUntil:'load',timeout:10000});
    await page.locator('#root > *').first().waitFor({state:'visible',timeout:5000});
    await task(page);
    if(errors.length)throw Error(errors.slice(0,3).join('; '));
   }finally{await context.close();}
  }
  for(const [name,viewport] of [['desktop',{width:1280,height:800}],['mobile',{width:390,height:844}]]){
   try{await withPage(viewport,async page=>{
    const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+4);
    if(overflow)throw Error('Horizontal page overflow');
    screenshots[name+'.png']=(await page.screenshot({timeout:5000})).toString('base64');
   });checks.push({name:name+' smoke test',ok:true});}catch(e){checks.push({name:name+' smoke test',ok:false,detail:detail(e)});}
  }
  for(const scenario of plan.scenarios){
   try{await withPage({width:1280,height:800},async page=>{for(const step of scenario.steps)await perform(page,step);});checks.push({name:scenario.title,ok:true});}
   catch(e){checks.push({name:scenario.title,ok:false,detail:detail(e)});}
  }
  if(checks.some(x=>!x.ok))return {ok:false,checks};
  return {ok:true,checks,artifacts:{'index.html':HTML,'app.js':script,'app.css':css,...screenshots}};
 }finally{if(browser)await browser.close();if(server)await new Promise(ok=>server.close(ok));await rm(workspace,{recursive:true,force:true});}
}
let input='';for await(const part of process.stdin){input+=part;if(input.length>220000)throw Error('Input limit');}
try{const report=await run(JSON.parse(input));process.stdout.write(JSON.stringify(report));}
catch(e){process.stdout.write(JSON.stringify({ok:false,checks:[{name:'Sandbox',ok:false,detail:detail(e)}]}));}
