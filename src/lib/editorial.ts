// The public destinations describe forms of material; topics describe dispatch content.
export const PUBLIC_SECTIONS = [
  {label:'Chronology',href:'#chronicle-section'},
  {label:'The Life',href:'#life-section'},
  {label:'The Work',href:'#investigations-section'},
  {label:'The Experiments',href:'#experiments-section'},
  {label:'The Dispatches',href:'#journal-section'},
  {label:'The Wall',href:'#evidence-graph-section'},
  {label:'Open, With Context',href:'#contract-section'},
] as const;
export const EDITORIAL_TOPICS = [
  'Life & Personal Reflections',
  'Manhattan & Institutions',
  'Systems & Governance',
  'Research & Methods',
  'Culture & Creative Work',
  'Other',
] as const;
export type EditorialTopic = typeof EDITORIAL_TOPICS[number];
export const DEFAULT_TOPIC:EditorialTopic = 'Life & Personal Reflections';
const legacy:Record<string,EditorialTopic> = {
  'Founder Chronicles':DEFAULT_TOPIC,
  'Civic & Transit':'Manhattan & Institutions',
  'Cultural Institutions':'Manhattan & Institutions',
  'Housing & Urban Form':'Manhattan & Institutions',
  'Methodology':'Research & Methods',
};
export function isEditorialTopic(value:unknown):value is EditorialTopic {
  return typeof value==='string' && EDITORIAL_TOPICS.includes(value as EditorialTopic);
}
// Preserve older categories as searchable original tags without rewriting the archive.
export function editorialTopic(value:unknown):EditorialTopic {
  if(isEditorialTopic(value))return value;
  return typeof value==='string' && Object.hasOwn(legacy,value) ? legacy[value] : 'Other';
}
