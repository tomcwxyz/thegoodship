import {renderPrototype} from '../admin/prototype-renderer.mjs';
const get=id=>document.getElementById(id),token=location.hash.slice(1);
async function load(){
  if(!/^[A-Za-z0-9_-]{43}$/.test(token))throw Error('Use the private link you received.');
  const response=await fetch('/api/shipyard-preview',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({token}),cache:'no-store'});
  const data=await response.json();if(!response.ok||!data.ok)throw Error('This private link is unavailable or has expired.');
  renderPrototype(get('prototype'),get('caveats'),data.spec);
  get('body').hidden=false;get('status').textContent='';
  if(data.driftUrl){get('drift').href=data.driftUrl;get('next').hidden=false;}
}
load().catch(e=>{get('status').textContent=e.message;});
