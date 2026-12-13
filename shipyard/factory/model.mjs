// Credentials are held by the host broker, never passed to the build container.
export function openAIModel({key,model,fetcher=fetch}){
 if(!key||!model)throw Error('Set SHIPYARD_FACTORY_API_KEY and SHIPYARD_FACTORY_MODEL');
 return async({system,input,phase})=>{
  const r=await fetcher('https://api.openai.com/v1/chat/completions',{method:'POST',headers:{authorization:'Bearer '+key,'content-type':'application/json'},
   body:JSON.stringify({model,messages:[{role:'system',content:system},{role:'user',content:input}],response_format:{type:'json_object'},max_completion_tokens:phase==='planning'?2500:14000}),signal:AbortSignal.timeout(120000)});
  if(!r.ok)throw Error('Model request failed (HTTP '+r.status+')');
  const result=await r.json(),choice=result.choices?.[0];
  if(choice?.finish_reason!=='stop'||typeof choice.message?.content!=='string')throw Error('Model response incomplete');
  return {output:JSON.parse(choice.message.content),usage:{model:result.model||model,inputTokens:result.usage?.prompt_tokens??null,outputTokens:result.usage?.completion_tokens??null}};
 };
}
