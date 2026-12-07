// Bounded, data-only weekly rota capability. No arbitrary code or network.
export const ROTA_VERSION='rota-v1';
export const DAYS=['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
export const PERIODS=['am','pm','eve'];
const validSlot=x=>typeof x==='string'&&/^[0-6]-(am|pm|eve)$/.test(x);
function str(x,max=80){if(typeof x!=='string'||!x.trim()||x.length>max)throw Error('Invalid rota text');return x.trim();}
function list(x,min,max){if(!Array.isArray(x)||x.length<min||x.length>max)throw Error('Invalid rota list');return x;}
function unique(x){if(new Set(x).size!==x.length)throw Error('Duplicate rota values');return x;}
function id(x){if(typeof x!=='string'||!/^[a-z][a-z0-9_]{0,23}$/.test(x))throw Error('Invalid rota id');return x;}
export function validateRota(raw){
  const skills=unique(list(raw.skills,1,8).map(x=>str(x,40)));
  const staff=list(raw.staff,1,12).map(p=>{
    const availability=unique(list(p.availability,0,21));
    if(!availability.every(validSlot))throw Error('Invalid availability slot');
    const abilities=unique(list(p.skills,1,8));
    if(!abilities.every(x=>skills.includes(x)))throw Error('Unknown staff skill');
    return {id:id(p.id),name:str(p.name,50),skills:abilities,availability};
  });
  unique(staff.map(p=>p.id));
  const shifts=list(raw.shifts,1,42).map(s=>{
    if(!validSlot(s.slot))throw Error('Invalid shift slot');
    const requires=unique(list(s.requires,1,8));
    if(!requires.every(x=>skills.includes(x)))throw Error('Unknown required skill');
    return {id:id(s.id),slot:s.slot,label:str(s.label,50),requires};
  });
  unique(shifts.map(s=>s.id));
  return {kind:'rota',title:str(raw.title),description:str(raw.description,240),skills,staff,shifts,
    assumptions:list(raw.assumptions,1,6).map(x=>str(x,240)),
    limitations:list(raw.limitations,1,6).map(x=>str(x,240))};
}
export function eligible(person,shift){
  return person.availability.includes(shift.slot)&&shift.requires.every(skill=>person.skills.includes(skill));
}
export function canAssign(staff,shifts,assignments,shiftId,personId){
  const shift=shifts.find(s=>s.id===shiftId),person=staff.find(p=>p.id===personId);
  return Boolean(shift&&person&&eligible(person,shift)&&!shifts.some(s=>s.id!==shiftId&&s.slot===shift.slot&&assignments[s.id]===personId));
}
// Maximum bipartite matching within each non-overlapping slot; prefer lower
// accumulated workloads as a tie-break, not a guarantee of overall fairness.
export function generateRota(staff,shifts){
  const assignments=Object.create(null), workload=new Map(staff.map(p=>[p.id,0]));
  for(const slot of DAYS.flatMap((_,d)=>PERIODS.map(p=>d+'-'+p))){
    const group=shifts.filter(s=>s.slot===slot);
    const candidates=s=>staff.filter(p=>eligible(p,s)).sort((a,b)=>workload.get(a.id)-workload.get(b.id)||a.id.localeCompare(b.id));
    const byPerson=new Map();
    function match(shift,seen){
      for(const p of candidates(shift)){
        if(seen.has(p.id))continue;
        seen.add(p.id);
        const prior=byPerson.get(p.id);
        if(!prior||match(prior,seen)){byPerson.set(p.id,shift);return true;}
      }
      return false;
    }
    for(const s of group.sort((a,b)=>candidates(a).length-candidates(b).length))match(s,new Set());
    for(const [person,shift] of byPerson){assignments[shift.id]=person;workload.set(person,workload.get(person)+1);}
  }
  return assignments;
}
export function renderRota(root,caveats,spec){
  const d=root.ownerDocument;
  const node=(tag,text)=>{const e=d.createElement(tag);if(text!==undefined)e.textContent=String(text);return e;};
  const staff=spec.staff.map(p=>({...p,skills:[...p.skills],availability:[...p.availability]}));
  const shifts=spec.shifts;
  let assignments=Object.create(null);
  root.replaceChildren(node('h2',spec.title),node('p',spec.description),node('p','Fictional data. Morning, afternoon and evening are assumed non-overlapping slots. Changes are local to this demonstration.'));
  const status=node('p');status.setAttribute('aria-live','polite');
  const generate=node('button','Generate rota');generate.type='button';
  const grid=node('div');grid.className='records';
  const controls=node('div');controls.append(node('h3','Edit sample staff availability and skills'));
  const availableSlots=[...new Set(shifts.map(s=>s.slot))].sort();
  const slotName=slot=>DAYS[Number(slot[0])]+' '+({am:'morning',pm:'afternoon',eve:'evening'}[slot.slice(2)]);
  function toggle(person,key,value,checked){
    person[key]=checked?[...new Set([...person[key],value])]:person[key].filter(x=>x!==value);
    for(const s of shifts)if(assignments[s.id]===person.id&&!eligible(person,s))delete assignments[s.id];
    redraw();
  }
  for(const person of staff){
    const details=node('details');details.append(node('summary',person.name));
    for(const [heading,key,values] of [['Skills','skills',spec.skills],['Availability','availability',availableSlots]]){
      const field=node('fieldset');field.append(node('legend',heading));
      for(const value of values){const label=node('label'),input=node('input');input.type='checkbox';input.checked=person[key].includes(value);input.addEventListener('change',()=>toggle(person,key,value,input.checked));label.append(input,node('span',key==='availability'?slotName(value):value));field.append(label);}
      details.append(field);
    }
    controls.append(details);
  }
  function redraw(){
    grid.replaceChildren();
    const filled=shifts.filter(s=>assignments[s.id]).length;
    status.textContent=filled+' of '+shifts.length+' shifts filled · '+(shifts.length-filled)+' unfilled';
    for(let day=0;day<7;day++){
      const dayShifts=shifts.filter(s=>Number(s.slot[0])===day);
      const section=node('section');section.className='record';section.append(node('h3',DAYS[day]));
      if(!dayShifts.length)section.append(node('p','No shifts'));
      for(const shift of dayShifts){
        const label=node('label',slotName(shift.slot).split(' ').slice(1).join(' ')+' · '+shift.label+' · '+shift.requires.join(', '));
        const select=node('select');const blank=node('option','Unfilled');blank.value='';select.append(blank);
        for(const person of staff.filter(p=>canAssign(staff,shifts,assignments,shift.id,p.id))){
          const opt=node('option',person.name);opt.value=person.id;select.append(opt);
        }
        select.value=assignments[shift.id]||'';
        select.addEventListener('change',()=>{if(!select.value)delete assignments[shift.id];else if(canAssign(staff,shifts,assignments,shift.id,select.value))assignments[shift.id]=select.value;redraw();});
        label.append(select);section.append(label);
        if(!assignments[shift.id])section.append(node('p','Unfilled — check available skills and staffing.'));
      }
      grid.append(section);
    }
  }
  generate.addEventListener('click',()=>{assignments=generateRota(staff,shifts);redraw();});
  root.append(generate,status,grid,controls);
  caveats.replaceChildren();
  for(const [heading,items] of [['Assumptions',spec.assumptions],['Limitations',spec.limitations],['Scheduling boundaries',['One person per shift position; no double booking within a slot. No working-hours, rest, legal compliance or payroll checks.']]]){
    caveats.append(node('h3',heading));const ul=node('ul');for(const item of items)ul.append(node('li',item));caveats.append(ul);
  }
  redraw();
  return {staff,shifts,get assignments(){return assignments;}};
}
