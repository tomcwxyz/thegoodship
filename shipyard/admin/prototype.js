import {renderPrototype} from './prototype-renderer.mjs';
const get=id=>document.getElementById(id),params=new URLSearchParams(location.search);
const id=params.get('id'),ideaId=params.get('idea');
const endpoint='/api/shipyard/admin/prototype';
function status(message){get('status').textContent=message;}
function show(data){
  renderPrototype(get('prototype'),get('caveats'),data.spec);
  get('artifact').hidden=false;
  get('digest').textContent='Version '+data.rendererVersion+' · SHA-256 '+data.digest;
  get('saved-link').href='?id='+encodeURIComponent(data.id);
  status('Private demonstration saved. Nothing has been shared.');
}
async function call(url,options){
  const response=await fetch(url,options);
  const data=await response.json();
  if(!response.ok||!data.ok)throw Error(data.error||'Prototype unavailable');
  return data;
}
if(id){
  get('generator').hidden=true;
  call(endpoint+'?id='+encodeURIComponent(id),{headers:{accept:'application/json'}}).then(show).catch(e=>status(e.message));
}else{
  if(ideaId){get('idea').hidden=true;get('idea').required=false;get('linked').hidden=false;}
  get('generate').addEventListener('submit',async event=>{
    event.preventDefault();
    get('generate-button').disabled=true;
    status('Generating a private demonstration…');
    try{
      const data=await call(endpoint,{method:'POST',headers:{'content-type':'application/json',accept:'application/json'},body:JSON.stringify({
        idea:get('idea').value,ideaId:ideaId||null,fictional:get('fictional').checked
      })});
      show(data);
    }catch(e){status(e.message);}
    finally{get('generate-button').disabled=false;}
  });
}
