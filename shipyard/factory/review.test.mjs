import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {persistBuild} from './persist.mjs';
import {startReview,loadReview} from './review.mjs';
test('local review verifies artefact hashes and isolates generated JS on another origin',async()=>{
 const root=await mkdtemp(join(tmpdir(),'shipyard-review-'));let server;
 try{
  const result={ok:true,plan:{title:'<script>evil</script>',concept:'Fictional demo',assumptions:['Sample']},source:{files:[]},checks:[{name:'Browser',ok:true}],usage:[],artifacts:{'index.html':'<html>','app.js':'code','app.css':'','desktop.png':'YQ==','mobile.png':'YQ=='}};
  const {dir}=await persistBuild(root,'00000000-0000-4000-8000-000000000001',result);
  server=await startReview(dir);
  const res=await fetch(server.url),body=await res.text();
  assert.match(body,/&lt;script&gt;evil/);assert.match(body,/sandbox="allow-scripts"/);assert.doesNotMatch(body,/allow-same-origin/);
  const app=body.match(/src="(http:\/\/127\.0\.0\.1:[^"]+\/index\.html)"/)[1];
  assert.notEqual(new URL(app).origin,new URL(server.url).origin);
  const generated=await fetch(app);assert.match(generated.headers.get('content-security-policy'),/connect-src 'none'/);
  assert.equal((await fetch(new URL('app.js',server.url))).status,404);
  assert.equal((await fetch(new URL('/index.html',app))).status,404);
  await writeFile(join(dir,'app.js'),'tampered');
  await assert.rejects(loadReview(dir),/integrity/);
 }finally{if(server)await server.close();await rm(root,{recursive:true,force:true});}
});
