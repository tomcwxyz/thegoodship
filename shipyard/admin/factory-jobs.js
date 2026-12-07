const get=id=>document.getElementById(id),params=new URLSearchParams(location.search),ideaId=params.get('idea');
const endpoint='/api/shipyard/admin/factory';
let busy=false,requestId=null,lastBrief='';
const node=(tag,value)=>{const n=document.createElement(tag);if(value!==undefined)n.textContent=value;return n;};
async function call(body){
 const response=await fetch(endpoint+(body?'':ideaId?'?idea='+encodeURIComponent(ideaId):''),body?{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)}:{headers:{accept:'application/json'}});
 const data=await response.json();if(!response.ok||!data.ok)throw Error(data.error||'Factory unavailable');return data;
}
async function refresh(){
 const result=await call();
 get('factory-queue').hidden=!result.enabled||params.has('id');
 get('factory-jobs').hidden=!result.enabled;
 if(!result.enabled)return;
 const list=get('factory-list');list.replaceChildren();
 if(!result.jobs.length)list.append(node('p','No builds yet.'));
 for(const job of result.jobs){
  const section=node('section'),heading=node('h3',job.evidence?.title||'Build '+job.id.slice(0,8));
  section.append(heading,node('p',job.state.replaceAll('_',' ')+' · '+job.phase.replaceAll('_',' ')+' · attempt '+job.attempt),node('small',job.id));
  if(job.evidence){
   const ul=node('ul');for(const check of job.evidence.checks)ul.append(node('li',(check.ok?'Passed: ':'Failed: ')+check.name));section.append(ul);
   const tokens=job.evidence.usage.reduce((a,u)=>a+(u.inputTokens||0)+(u.outputTokens||0),0);
   section.append(node('p','Reported model tokens: '+tokens.toLocaleString('en-GB')));
   if(job.state==='ready')section.append(node('p','Review files on the dedicated worker. No customer link has been issued.'));
  }
  if(['queued','running'].includes(job.state)){
   const b=node('button','Cancel build');b.type='button';b.addEventListener('click',async()=>{if(!window.confirm('Cancel this build? A model call already in flight may still incur cost.'))return;b.disabled=true;try{await call({action:'cancel',id:job.id});await refresh();}catch(e){get('factory-status').textContent=e.message;b.disabled=false;}});section.append(b);
  }
  list.append(section);
 }
}
get('factory-queue').addEventListener('click',async()=>{
 if(busy)return;
 const brief=get('idea').value.trim();
 if(!get('fictional').checked||brief.length<20||brief.length>7000){get('factory-status').textContent='Review and confirm the fictional brief first.';return;}
 if(!requestId||lastBrief!==brief){requestId=crypto.randomUUID();lastBrief=brief;}
 busy=true;get('factory-queue').disabled=true;
 try{const data=await call({action:'enqueue',id:requestId,ideaId:ideaId||null,brief,confirmed:true});get('factory-status').textContent='Build recorded: '+data.state+'. No application has been released.';requestId=null;lastBrief='';await refresh();}
 catch(e){get('factory-status').textContent=e.message;}
 finally{busy=false;get('factory-queue').disabled=false;}
});
get('factory-refresh').addEventListener('click',()=>refresh().catch(e=>{get('factory-status').textContent=e.message;}));
refresh().catch(()=>{get('factory-status').textContent='Factory queue not available in this environment. The reviewed brief can still be downloaded.';});
