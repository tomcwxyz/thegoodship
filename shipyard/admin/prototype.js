import {suggestConcept,conceptText} from '../start/concept.mjs';
import {buildDriftHandoff} from './drift-handoff.mjs';
import {renderPrototype} from './prototype-renderer.mjs';
const get=id=>document.getElementById(id),params=new URLSearchParams(location.search);
const id=params.get('id'),ideaId=params.get('idea');
const endpoint='/api/shipyard/admin/prototype';
let current=null,reviewBusy=false,generationBusy=false;
function status(message){get('status').textContent=message;}
function show(data){
  current=data;
  get('review-status').textContent='';
  renderPrototype(get('prototype'),get('caveats'),data.spec);
  get('artifact').hidden=false;
  get('digest').textContent='Version '+data.rendererVersion+' · SHA-256 '+data.digest;
  get('saved-link').href='?id='+encodeURIComponent(data.id);
  updateReview();
  status('Private demonstration saved. Nothing has been shared.');
}
function updateReview(){
  const decision=current?.review?.decision||'pending';
  get('review-state').textContent=decision==='approved'?'Approved for this exact version. Nothing has been shared.':decision==='revoked'?'Approval revoked.':'Awaiting human review.';
  get('release').hidden=decision!=='approved';
  get('release-button').disabled=reviewBusy||generationBusy;
  if(decision!=='approved'){get('release-url').value='';get('release-label').hidden=true;}
  get('approve').hidden=decision==='approved';
  get('revoke').hidden=decision!=='approved';
  get('approve').disabled=reviewBusy||generationBusy;get('revoke').disabled=reviewBusy||generationBusy;
  get('generate-button').disabled=reviewBusy||generationBusy;
}
async function decide(decision){
  if(!current||reviewBusy||generationBusy)return;
  if(!window.confirm(decision==='approved'?'Have you tested this exact saved version and checked its sample data and limitations? Approval does not publish or send it.':'Revoke approval for this exact version?'))return;
  reviewBusy=true;updateReview();get('review-status').textContent='Saving review…';
  try{
    const data=await call('/api/shipyard/admin/prototype-review',{method:'POST',headers:{'content-type':'application/json',accept:'application/json'},body:JSON.stringify({id:current.id,digest:current.digest,expectedRevision:current.review?.revision||0,decision,confirmed:true})});
    current.review=data.review;get('review-status').textContent='Review recorded. Nothing has been sent.';await loadHistory();
  }catch(e){get('review-status').textContent=e.message;}
  finally{reviewBusy=false;updateReview();}
}
async function loadHistory(){
  const context=current?.ideaId||ideaId;
  try{
    const result=await call(endpoint+(context?'?idea='+encodeURIComponent(context):''),{headers:{accept:'application/json'}});
    const versions=get('versions');versions.replaceChildren();
    get('history').hidden=!result.prototypes.length;
    for(const entry of result.prototypes){
      const p=document.createElement('p'),a=document.createElement('a');
      a.href='?id='+encodeURIComponent(entry.id);a.textContent=entry.title;
      const meta=document.createElement('small');
      meta.textContent=' · '+new Date(entry.createdAt).toLocaleString('en-GB')+' · '+entry.decision;
      p.append(a,meta);versions.append(p);
    }
  }catch{/* The current artefact remains available if the list fails. */}
}
get('drift-brief').addEventListener('click',async()=>{
  if(!current)return;
  try{await navigator.clipboard.writeText(buildDriftHandoff(current.spec));get('drift-brief-status').textContent='Copied. Paste into your authorised Drift MCP assistant, create a draft and review it before publishing.';}
  catch{get('drift-brief-status').textContent='Clipboard unavailable. Use the prototype title and assumptions to draft a form in Drift.';}
});
get('release-button').addEventListener('click',async()=>{
  if(!current||current.review?.decision!=='approved'||reviewBusy||generationBusy)return;
  const driftUrl=get('drift-url').value.trim();
  if(!window.confirm('Release this exact approved fictional demo as a private link?'+(driftUrl?' Confirm the Drift link is published and intended for the recipient.':'')))return;
  reviewBusy=true;updateReview();get('release-status').textContent='Creating link…';
  try{
    const data=await call('/api/shipyard/admin/release',{method:'POST',headers:{'content-type':'application/json',accept:'application/json'},body:JSON.stringify({id:current.id,digest:current.digest,revision:current.review.revision,driftUrl,confirmed:true})});
    get('release-url').value=data.url;get('release-label').hidden=false;get('release-status').textContent='Private link created. Expires '+new Date(data.expires*1000).toLocaleString('en-GB')+'. Nothing has been emailed.';
  }catch(e){get('release-status').textContent=e.message;}
  finally{reviewBusy=false;updateReview();}
});
get('approve').addEventListener('click',()=>decide('approved'));
get('revoke').addEventListener('click',()=>decide('revoked'));
async function call(url,options){
  const response=await fetch(url,options);
  const data=await response.json();
  if(!response.ok||!data.ok)throw Error(data.error||'Prototype unavailable');
  return data;
}
get('factory-export').addEventListener('click',()=>{
  const brief=get('idea').value.trim();
  if(!get('fictional').checked||brief.length<20||brief.length>7000){get('factory-status').textContent='Review the brief and confirm fictional/non-identifying data before exporting.';return;}
  const url=URL.createObjectURL(new Blob([brief],{type:'text/plain;charset=utf-8'}));
  const a=document.createElement('a');a.href=url;a.download='shipyard-reviewed-brief.txt';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
  get('factory-status').textContent='Reviewed brief downloaded. Run it in the dedicated factory; no build has started.';
});
if(id){
  get('generator').hidden=true;
  call(endpoint+'?id='+encodeURIComponent(id),{headers:{accept:'application/json'}}).then(data=>{show(data);return loadHistory();}).catch(e=>status(e.message));
}else{
  if(ideaId){
    get('linked').hidden=false;
    get('generate-button').disabled=true;get('factory-export').disabled=true;
    call('/api/shipyard/admin/ideas',{headers:{accept:'application/json'}}).then(data=>{
      const row=data.ideas.find(x=>x.id===ideaId);
      if(!row)throw Error('Enquiry not found in the current queue.');
      const concept=suggestConcept(row.problem);
      get('idea').value=concept?conceptText(concept):row.problem.slice(0,7000);
      status('Review the fictional brief before generation.');
    }).catch(e=>status(e.message+' Enter a fictional brief manually.')).finally(()=>{get('generate-button').disabled=false;get('factory-export').disabled=false;});
  }
  loadHistory();
  get('generate').addEventListener('submit',async event=>{
    event.preventDefault();
    if(reviewBusy||generationBusy)return;
    generationBusy=true;updateReview();
    status('Generating a private demonstration…');
    try{
      const data=await call(endpoint,{method:'POST',headers:{'content-type':'application/json',accept:'application/json'},body:JSON.stringify({
        idea:get('idea').value,ideaId:ideaId||null,fictional:get('fictional').checked
      })});
      show(data);
      await loadHistory();
    }catch(e){status(e.message);}
    finally{generationBusy=false;updateReview();}
  });
}
