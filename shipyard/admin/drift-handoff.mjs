export function buildDriftHandoff(spec){
 const sections=[
  'Using the authorised Drift MCP connection, create an unpublished form draft for follow-up after a Shipyard prototype.',
  'Do not publish, send, collect responses, book a meeting or accept a proposal. Use British English. Keep it short and optional where possible.',
  'Prototype: '+spec.title,
  'Demonstration: '+spec.description,
  'Assumptions to confirm: '+spec.assumptions.join('; '),
  'Limitations to explore: '+spec.limitations.join('; '),
  'Ask what worked, what should change, and what they want next (refine, get a price, arrange a conversation, or leave it).',
  spec.kind==='rota'?'Ask about number of staff, shift coverage, skills, availability, working-hour constraints and current workflow. Do not ask for staff names, actual rotas or sensitive data.':'Ask only for details that materially change the proposed tool. Do not ask for personal or confidential data.',
  'If useful, request an optional contact email for follow-up, with privacy and retention review. Validate the draft and return the editor link. Booking and proposal acceptance must be separately configured and confirmed.'
 ];return sections.join('\n\n');
}
