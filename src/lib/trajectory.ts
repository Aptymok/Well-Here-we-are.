import type { CommandState, JournalStoreState } from '../types';
export interface TrajectoryEvent {
  id: string; at: string; kind: 'note'|'draft'|'publication'|'action'|'decision'|'return'|'operation'|'evidence'|'investigation';
  label: string; detail?: string; projectId?: string;
}
export function buildTrajectory(store: JournalStoreState, command: CommandState): TrajectoryEvent[] {
  const events: TrajectoryEvent[] = [];
  const push=(item:TrajectoryEvent)=>{if(Number.isFinite(Date.parse(item.at))) events.push(item);};
  for(const note of store.journeyLogs) if(!note.archivedAt) push({id:'note:'+note.id,at:note.timestamp||note.date,kind:'note',label:note.rawNote.slice(0,120)||'Nota'});
  for(const w of store.founderWorkflows??[])push({id:'draft:'+w.noteId,at:w.updatedAt,kind:'draft',label:w.title||'Borrador sin título',projectId:w.projectId});
  for(const a of store.articles)push({id:'pub:'+a.id,at:a.publishedAt,kind:'publication',label:a.title,detail:a.category});
  for(const a of command.actions){push({id:'action:'+a.id,at:a.createdAt,kind:'action',label:a.title,projectId:a.projectId}); if(a.updatedAt!==a.createdAt)push({id:'action-state:'+a.id,at:a.updatedAt,kind:'action',label:a.title,detail:a.status,projectId:a.projectId});}
  for(const d of command.decisions)push({id:'decision:'+d.id,at:d.decidedAt,kind:'decision',label:d.title,detail:d.rationale});
  for(const r of command.returns)push({id:'return:'+r.id,at:r.recordedAt,kind:'return',label:r.expected,detail:r.match+': '+r.observed});
  for(const op of command.operations)push({id:'operation:'+op.id,at:op.endedAt||op.createdAt,kind:'operation',label:op.purpose,detail:op.status+' · '+(op.result?.summary||'')});
  for(const node of store.graphNodes)if(!node.archivedAt)push({id:'evidence:'+node.id,at:node.eventTime||node.createdTime,kind:'evidence',label:node.label,detail:node.epistemic+' · '+node.validation});
  for(const inv of store.investigations)push({id:'inv:'+inv.id,at:inv.updatedAt,kind:'investigation',label:inv.headline||inv.organization,detail:inv.epistemic+' · '+inv.validation});
  return events.sort((a,b)=>Date.parse(b.at)-Date.parse(a.at)||a.id.localeCompare(b.id));
}
export type FieldKind = 'project'|'action'|'decision'|'return'|'operation';
export interface FieldNode { id:string;kind:FieldKind;label:string;status:string;x:number;y:number;weight:number;detail?:string }
export interface FieldEdge { from:string;to:string;dashed:boolean }
export const FIELD={width:760,height:520,cx:380,cy:260};
function hash(id:string){let n=2166136261;for(const c of id)n=Math.imul(n^c.charCodeAt(0),16777619);return (n>>>0)/4294967296;}
export function latestReturns(command:CommandState){const ids=new Set<string>();return command.returns.filter(r=>{const k=r.subject.kind+':'+r.subject.id;if(ids.has(k))return false;ids.add(k);return true;});}
export function buildField(store:JournalStoreState,command:CommandState){
  const nodes:FieldNode[]=[],edges:FieldEdge[]=[];
  const projects=(store.founderProjects??[]).slice(0,12),actions=command.actions.slice(0,20),decisions=command.decisions.slice(0,10),returns=latestReturns(command).slice(0,10),operations=command.operations.slice(0,8);
  const groups:[FieldKind,number][]=[['project',75],['action',121],['decision',166],['return',204],['operation',235]];
  const radius=Object.fromEntries(groups) as Record<FieldKind,number>;
  const angles=new Map<string,number>(); const bucket:Record<FieldKind,number>={project:0,action:0,decision:0,return:0,operation:0};
  const total:Record<FieldKind,number>={project:projects.length,action:actions.length,decision:decisions.length,return:returns.length,operation:operations.length};
  function insert(id:string,kind:FieldKind,label:string,status:string,weight:number,parent?:string,detail?:string){
    const parentAngle=parent?angles.get(parent):undefined;
    const index=bucket[kind]++;
    const angle=parentAngle===undefined?(index/Math.max(1,total[kind]))*Math.PI*2-Math.PI/2+hash(kind)*0.55:parentAngle+(hash(id)-0.5)*0.84;
    angles.set(id,angle);
    const r=radius[kind]+(hash(id+'radius')-.5)*12;
    nodes.push({id,kind,label,status,weight,x:FIELD.cx+Math.cos(angle)*r*1.35,y:FIELD.cy+Math.sin(angle)*r,detail});
    if(parent&&angles.has(parent))edges.push({from:id,to:parent,dashed:kind==='return'});
  }
  for(const p of projects)insert('project:'+p.id,'project',p.title,'DECLARED',3,undefined,p.nextAction);
  for(const a of actions)insert('action:'+a.id,'action',a.title,a.status,a.status==='BLOCKED'?4:2,a.projectId?'project:'+a.projectId:undefined,a.blockedReason||a.due);
  for(const d of decisions)insert('decision:'+d.id,'decision',d.title,'DECLARED',2,d.actionId?'action:'+d.actionId:undefined,d.rationale);
  for(const r of returns)insert('return:'+r.id,'return',r.expected,r.match,r.match==='CONTRADICTED'?4:2,r.subject.kind+':'+r.subject.id,r.observed);
  for(const o of operations)insert('operation:'+o.id,'operation',o.purpose,o.status,2,undefined,o.result?.summary);
  return {nodes,edges,total:(store.founderProjects??[]).length+command.actions.length+command.decisions.length+latestReturns(command).length+command.operations.length};
}
export function commandSummary(command:CommandState,today=new Date().toISOString().slice(0,10)){
  const open=command.actions.filter(a=>a.status==='OPEN'||a.status==='BLOCKED');
  return {open:open.length,blocked:open.filter(a=>a.status==='BLOCKED').length,overdue:open.filter(a=>a.due&&a.due<today).length,returnsPending:latestReturns(command).filter(r=>r.match==='PENDING').length};
}
