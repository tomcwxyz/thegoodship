// Fictional example, independent of the enquiry database and of AI generation.
export const rotaExample={kind:'rota',title:'Weekly staff rota',description:'Match available staff to the skills required on each shift.',skills:['Reception','First aid','Supervisor'],
staff:[
{id:'alex',name:'Alex (example)',skills:['Reception','First aid'],availability:['0-am','0-pm','1-am','2-am','3-pm','4-am']},
{id:'sam',name:'Sam (example)',skills:['Reception','Supervisor'],availability:['0-am','1-pm','2-am','3-am','4-pm']},
{id:'jo',name:'Jo (example)',skills:['First aid','Supervisor'],availability:['0-am','1-am','2-pm','3-am','4-am']},
{id:'lee',name:'Lee (example)',skills:['Reception'],availability:['0-pm','1-am','2-am','3-pm','4-pm']}],
shifts:[
{id:'mon1',slot:'0-am',label:'Front desk',requires:['Reception']},{id:'mon2',slot:'0-am',label:'First aider',requires:['First aid']},{id:'mon3',slot:'0-am',label:'Shift lead',requires:['Supervisor']},
{id:'tue1',slot:'1-am',label:'Front desk',requires:['Reception']},{id:'tue2',slot:'1-pm',label:'Shift lead',requires:['Supervisor']},
{id:'wed1',slot:'2-am',label:'Front desk',requires:['Reception']},{id:'wed2',slot:'2-pm',label:'First aider',requires:['First aid']},
{id:'thu1',slot:'3-am',label:'Shift lead',requires:['Supervisor']},{id:'thu2',slot:'3-pm',label:'Front desk',requires:['Reception']},
{id:'fri1',slot:'4-am',label:'First aider',requires:['First aid']},{id:'fri2',slot:'4-pm',label:'Front desk',requires:['Reception']},{id:'fri3',slot:'4-pm',label:'First aider',requires:['First aid']}],
assumptions:['Illustrative weekly shifts and skills, not a real organisation.','One person per position.'],
limitations:['No payroll, legal working-hours or rest checks.','No saved changes or real staff data.']};
