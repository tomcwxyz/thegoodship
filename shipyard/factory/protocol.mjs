// Model output is an untrusted data contract. Only browser source files and
// declarative acceptance tests are supported; no model-controlled shell commands.
const roleSet=new Set(['button','textbox','checkbox','radio','combobox','heading','link','status','row','cell','spinbutton','tab']);
function text(x,max){if(typeof x!=='string'||!x.trim()||x.length>max)throw Error('Invalid text');return x.trim();}
function list(x,min,max){if(!Array.isArray(x)||x.length<min||x.length>max)throw Error('Invalid list');return x;}
export function validatePlan(raw){
 if(!raw||typeof raw!=='object')throw Error('Missing plan');
 const scenarios=list(raw.scenarios,1,5).map(s=>{
  const steps=list(s.steps,2,10).map(a=>{
   if(!['click','fill','check','select','expectText','expectRole'].includes(a.action))throw Error('Unsupported test action');
   if(a.action==='expectText')return {action:a.action,text:text(a.text,160)};
   if(!roleSet.has(a.role))throw Error('Unsupported role');
   const step={action:a.action,role:a.role,name:text(a.name,120)};
   if(['fill','select'].includes(a.action))step.value=text(a.value,160);
   return step;
  });
  if(!steps.some(s=>['click','fill','check','select'].includes(s.action))||!steps.some(s=>s.action.startsWith('expect')))throw Error('Require interaction and assertion');
  if(!steps.at(-1).action.startsWith('expect'))throw Error('Final step must assert an outcome');
  return {title:text(s.title,120),steps};
 });
 return {title:text(raw.title,100),concept:text(raw.concept,1000),assumptions:list(raw.assumptions,1,8).map(x=>text(x,250)),scenarios};
}
export function validateSource(raw){
 if(!raw||!Array.isArray(raw.files)||raw.files.length<1||raw.files.length>16)throw Error('Invalid source files');
 const files=[],seen=new Set();let size=0;
 for(const f of raw.files){
  const path=f.path;
  if(typeof path!=='string'||!/^src\/[A-Za-z][A-Za-z0-9_-]*(?:\/[A-Za-z][A-Za-z0-9_-]*){0,3}\.(?:jsx|js|css)$/.test(path)||path.split('/').includes('node_modules')||seen.has(path))throw Error('Invalid source path');
  if(typeof f.content!=='string'||!f.content.trim()||f.content.length>60000)throw Error('Invalid source content');
  seen.add(path);size+=Buffer.byteLength(f.content);files.push({path,content:f.content});
 }
 if(size>180000||!seen.has('src/App.jsx'))throw Error('Missing App.jsx or source too large');
 return {files};
}
export function validateReport(raw){
 if(!raw||typeof raw.ok!=='boolean'||!Array.isArray(raw.checks)||raw.checks.length>20)throw Error('Invalid sandbox report');
 const checks=raw.checks.map(x=>({name:text(x.name,160),ok:x.ok===true,detail:typeof x.detail==='string'?x.detail.slice(0,2500):''}));
 if(raw.ok&&(!checks.length||checks.some(x=>!x.ok)))throw Error('Inconsistent sandbox report');
 if(!raw.ok)return {ok:false,checks};
 const artifacts={};
 for(const name of ['index.html','app.js','app.css','desktop.png','mobile.png']){
  const value=raw.artifacts?.[name];
  if(typeof value!=='string'||value.length>3500000||(!value&&name!=='app.css'))throw Error('Invalid artefact');
  if(name.endsWith('.png')&&!/^[A-Za-z0-9+/]+={0,2}$/.test(value))throw Error('Invalid screenshot encoding');
  artifacts[name]=value;
 }
 return {ok:true,checks,artifacts};
}
