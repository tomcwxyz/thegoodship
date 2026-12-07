import {renderRota} from './rota.mjs';
// All model-controlled strings go through textContent/value, never HTML.
// This renderer has no network, persistent storage or arbitrary action support.
export function renderPrototype(root,caveats,spec){
  if(spec.kind==='rota')return renderRota(root,caveats,spec);
  const d=root.ownerDocument;
  const node=(tag,value)=>{const e=d.createElement(tag);if(value!==undefined)e.textContent=String(value);return e;};
  const records=spec.records.map(r=>({status:r.status,values:{...r.values}}));
  root.replaceChildren(node('h2',spec.title),node('p',spec.description));
  const counts=node('div');counts.className='counts';root.append(counts);
  const filter=node('select');filter.setAttribute('aria-label','Filter by status');
  const all=node('option','All statuses');all.value='';filter.append(all);
  for(const value of spec.statuses){const opt=node('option',value);opt.value=value;filter.append(opt);}
  const filterLabel=node('label','Filter '+spec.recordLabel.toLowerCase());filterLabel.append(filter);root.append(filterLabel);
  const list=node('div');list.className='records';root.append(list);
  const form=node('form');form.append(node('h3',spec.addLabel));
  const inputs=new Map();
  for(const f of spec.fields){
    const label=node('label',f.label);
    const input=node(f.kind==='choice'?'select':'input');
    if(f.kind==='choice'){for(const value of f.options){const opt=node('option',value);opt.value=value;input.append(opt);}}
    else{input.type=f.kind==='number'?'number':'text';input.maxLength=120;if(f.kind==='number'){input.min=-1000000;input.max=1000000;input.step='any';}}
    input.required=true;label.append(input);form.append(label);inputs.set(f.id,input);
  }
  const add=node('button',spec.addLabel);add.type='submit';form.append(add);root.append(form);
  const redraw=()=>{
    counts.replaceChildren();
    for(const s of spec.statuses){const c=node('div');c.className='count';c.append(node('strong',records.filter(r=>r.status===s).length),node('span',s));counts.append(c);}
    list.replaceChildren();
    for(const r of records.filter(r=>!filter.value||r.status===filter.value)){
      const card=node('article');card.className='record';
      for(const f of spec.fields){const p=node('p');p.append(node('strong',f.label+': '),node('span',r.values[f.id]));card.append(p);}
      const label=node('label','Status');const select=node('select');
      for(const s of spec.statuses){const opt=node('option',s);opt.value=s;select.append(opt);}
      select.value=r.status;select.addEventListener('change',()=>{if(spec.statuses.includes(select.value)){r.status=select.value;redraw();}});label.append(select);card.append(label);list.append(card);
    }
    if(!list.children.length)list.append(node('p','No matching example records.'));
  };
  filter.addEventListener('change',redraw);
  form.addEventListener('submit',event=>{
    event.preventDefault();
    if(records.length>=50)return;
    const values=Object.fromEntries(spec.fields.map(f=>[f.id,f.kind==='number'?Number(inputs.get(f.id).value):inputs.get(f.id).value.trim().slice(0,120)]));
    records.push({status:spec.statuses[0],values});form.reset();filter.value='';redraw();
  });
  caveats.replaceChildren();
  for(const [heading,items] of [['Assumptions',spec.assumptions],['Limitations',spec.limitations]]){
    caveats.append(node('h3',heading));const ul=node('ul');for(const item of items)ul.append(node('li',item));caveats.append(ul);
  }
  redraw();
  return {records};
}
