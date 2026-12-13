// Local private review only. Generated JS is never hosted on the trusted
// dashboard origin; the iframe has an opaque origin and no navigation rights.
import {readFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {createHash,randomBytes} from 'node:crypto';
import {createServer} from 'node:http';
import {pathToFileURL} from 'node:url';
const files=['index.html','app.js','app.css','desktop.png','mobile.png'];
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
export async function loadReview(dir){
 const report=JSON.parse(await readFile(join(dir,'report.json'),'utf8'));
 if(report.ok!==true||report.releaseStatus!=='not_released'||!Array.isArray(report.checks)||!report.checks.length||report.checks.some(x=>x.ok!==true))throw Error('Build is not ready for private review');
 const assets={};
 for(const name of files){
  const bytes=await readFile(join(dir,name));
  if(bytes.length>3000000||sha(bytes)!==report.hashes?.[name])throw Error('Artefact integrity check failed: '+name);
  assets[name]=bytes;
 }
 const source=await readFile(join(dir,'source.json'));
 if(sha(source)!==report.sourceHash)throw Error('Source integrity check failed');
 return {report,assets};
}
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const mime={'index.html':'text/html; charset=utf-8','app.js':'text/javascript; charset=utf-8','app.css':'text/css; charset=utf-8','desktop.png':'image/png','mobile.png':'image/png'};
const APP_CSP="default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'none'; base-uri 'none'; form-action 'none'; worker-src 'none'; frame-src 'none'; object-src 'none'; sandbox allow-scripts";
function respond(res,status,body,headers={}){
 res.writeHead(status,{'cache-control':'no-store','x-content-type-options':'nosniff','referrer-policy':'no-referrer',...headers});res.end(body);
}
async function listen(handler){
 const server=createServer(handler);await new Promise((ok,no)=>{server.once('error',no);server.listen(0,'127.0.0.1',ok);});return server;
}
export async function startReview(dir){
 const {report,assets}=await loadReview(dir);
 const secret=randomBytes(24).toString('hex');
 let review;
 const app=await listen((req,res)=>{
  if(req.method!=='GET'||req.headers.host!=='127.0.0.1:'+app.address().port)return respond(res,404,'Not found');
  const match=req.url.match(/^\/([a-f0-9]{48})\/(index\.html|app\.js|app\.css)$/);
  if(!match||match[1]!==secret)return respond(res,404,'Not found');
  return respond(res,200,assets[match[2]],{'content-type':mime[match[2]],'content-security-policy':APP_CSP,'cross-origin-resource-policy':'cross-origin'});
 });
 const appOrigin='http://127.0.0.1:'+app.address().port;
 try{
  review=await listen((req,res)=>{
   if(req.method!=='GET'||req.headers.host!=='127.0.0.1:'+review.address().port)return respond(res,404,'Not found');
   if(req.url==='/'+secret+'/desktop.png'||req.url==='/'+secret+'/mobile.png'){
    const name=req.url.split('/').at(-1);return respond(res,200,assets[name],{'content-type':mime[name]});
   }
   if(req.url!=='/'+secret+'/')return respond(res,404,'Not found');
   const body='<!doctype html><html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Private factory review</title><style>body{font:16px/1.5 system-ui;background:#f8f6f0;color:#20314a;max-width:1200px;margin:auto;padding:20px}iframe{width:100%;height:720px;border:1px solid #ddd;background:white}img{max-width:100%;border:1px solid #ddd}h1,h2{font-family:Georgia,serif}details{margin:16px 0}</style></head><body><p>SHIPYARD / PRIVATE BUILD REVIEW</p><h1>'+esc(report.plan?.title||report.title)+'</h1><p>'+esc(report.plan?.concept)+'</p><p>Fictional application. Review in this isolated local browser; do not enter personal data. Passing automated checks is not approval or publication.</p><iframe title="Isolated generated prototype" sandbox="allow-scripts" referrerpolicy="no-referrer" src="'+appOrigin+'/'+secret+'/index.html"></iframe><h2>Build evidence</h2><ul>'+report.checks.map(c=>'<li>Passed: '+esc(c.name)+'</li>').join('')+'</ul><h2>Assumptions</h2><ul>'+(report.plan?.assumptions||[]).map(a=>'<li>'+esc(a)+'</li>').join('')+'</ul><details><summary>Desktop screenshot</summary><img alt="Captured desktop view" src="./desktop.png"></details><details><summary>Mobile screenshot</summary><img alt="Captured mobile view" src="./mobile.png"></details><p>Source digest: '+esc(report.sourceHash)+'</p></body></html>';
   return respond(res,200,body,{'content-type':'text/html; charset=utf-8','content-security-policy':"default-src 'none'; style-src 'unsafe-inline'; img-src 'self'; frame-src "+appOrigin+"; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"});
  });
 }catch(e){app.close();throw e;}
 return {url:'http://127.0.0.1:'+review.address().port+'/'+secret+'/',close:async()=>{await Promise.all([app,review].map(s=>new Promise(ok=>s.close(ok))));}};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 if(!process.argv[2]){console.error('Usage: node shipyard/factory/review.mjs <private-build-directory>');process.exitCode=2;}
 else startReview(resolve(process.argv[2])).then(r=>console.log('Private local review (keep this process running): '+r.url)).catch(e=>{console.error(e.message);process.exitCode=1;});
}
