// Local suggestions are explicitly provisional, not facts extracted from an enquirer.
export function suggestConcept(text){
 const words=String(text||'');
 if(/\b(rota|roster|shift scheduling)\b/i.test(words)&&/\b(availability|available|skills?|qualified|qualifications?)\b/i.test(words)){
  return {title:'Staff rota planner',outcome:'Spend less time preparing a rota by matching available staff to the skills each shift needs.',people:'People who prepare and manage staff rotas.',demo:'A weekly rota with fictional staff, editable skills and availability, automatic allocation, manual overrides and unfilled shift warnings.',questions:['How many staff and shifts need to be scheduled?','What qualifications, staffing levels and working-hours rules apply?','How is availability collected and the rota shared?']};
 }
 if(/\b(food pantry|food bank)\b/i.test(words)&&/\b(sign.in|check.in|visits?|register)\b/i.test(words)){
  return {title:'Simple visit check-in',outcome:'Make recording visits simpler and reduce repeated data entry.',people:'People recording and managing visits.',demo:'A tablet-friendly visit log using fictional visitor references and a simple status workflow.',questions:['How do people identify themselves when visiting?','What information is essential at check-in?','Does the tool need to work without internet access?']};
 }
 return null;
}
export function conceptText(concept){
 return concept?['Possible prototype: '+concept.title,'Working interpretation: '+concept.outcome,'Demonstration: '+concept.demo,'Questions to explore after the prototype: '+concept.questions.join(' ')].join('\n'):'';
}
