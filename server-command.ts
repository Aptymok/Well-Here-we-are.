import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { Express, Request, Response } from 'express';
import { RETURN_MATCHES, SFI_READ_TOOLS } from './src/types.ts';
import type { ActionStatus, CommandAction, CommandDecision, CommandOperation, CommandReturn, CommandState, ObserverSnapshot, SfiReadTool } from './src/types.ts';

const MAX_ITEMS = 2000, MAX_BYTES = 1_000_000, MAX_PAYLOAD = 60_000;
const TOOL_WITH_QUERY = new Set<SfiReadTool>(['search_concepts', 'search_methods', 'search_instruments', 'get_public_research']);
const RESEARCH_TYPES = ['METHOD','INSTRUMENT','DATASET','REPORT','PAPER','SOFTWARE','RELEASE','RETURN','PUBLICATION'];
const statuses: ActionStatus[] = ['OPEN','BLOCKED','DONE','DROPPED'];
const blank = (): CommandState => ({ actions: [], decisions: [], returns: [], operations: [] });
const now = () => new Date().toISOString();
function text(value: unknown, limit: number) { return typeof value === 'string' ? value.trim().slice(0, limit) : ''; }
function row(value: unknown): Record<string, unknown> { return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {}; }
function date(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().slice(0,10) === value;
}
function cap(value: unknown, max = 500) { return typeof value === 'string' ? value.slice(0, max) : ''; }
function safeDate(value: unknown) { return typeof value === 'string' && Number.isFinite(Date.parse(value)) ? new Date(value).toISOString() : null; }
function sourceBase() {
  // Trusted deployment configuration only. No client-controlled destinations.
  const url = new URL(process.env.SFI_COMMAND_BASE_URL || 'https://www.systemfriction.org');
  const loopback = url.protocol === 'http:' && ['localhost','127.0.0.1'].includes(url.hostname) && process.env.SFI_COMMAND_TEST_MODE === '1';
  if (!loopback && (url.protocol !== 'https:' || !['www.systemfriction.org','systemfriction.org'].includes(url.hostname) || url.port)) throw Error('SFI endpoint not permitted.');
  if (url.username || url.password || url.pathname !== '/' || url.search || url.hash) throw Error('SFI endpoint not permitted.');
  if (!loopback && url.hostname === 'systemfriction.org') url.hostname = 'www.systemfriction.org';
  return url.origin;
}

async function jsonLimited(url: string, init: RequestInit): Promise<{ status: number; body: unknown }> {
  const response = await fetch(url, { ...init, redirect: 'error', signal: AbortSignal.timeout(12_000), cache: 'no-store' });
  const reader = response.body?.getReader();
  if (!reader) throw Error('Empty SFI response.');
  let bytes = 0;
  const decoder = new TextDecoder(); let raw = '';
  try {
    while (true) {
      const chunk = await reader.read(); if (chunk.done) break;
      bytes += chunk.value.byteLength;
      if (bytes > MAX_BYTES) { await reader.cancel(); throw Error('SFI response exceeds the bounded read limit.'); }
      raw += decoder.decode(chunk.value, { stream: true });
    }
    raw += decoder.decode();
  } finally { reader.releaseLock(); }
  let body: unknown;
  try { body = JSON.parse(raw); } catch { throw Error(`SFI did not return JSON (HTTP ${response.status}).`); }
  return { status: response.status, body };
}

function summarize(value: unknown) {
  if (Array.isArray(value)) return `${value.length} resultados recibidos`;
  const data = row(value);
  for (const field of ['items','results','objects','concepts','methods','instruments']) {
    if (Array.isArray(data[field])) return `${(data[field] as unknown[]).length} resultados recibidos`;
  }
  return Object.keys(data).length ? 'Respuesta estructurada recibida' : 'Respuesta recibida';
}

export async function readPublicSfi(tool: SfiReadTool, args: CommandOperation['args']) {
  const id = crypto.randomUUID();
  const { status, body } = await jsonLimited(sourceBase() + '/api/mcp/public', {
    method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ jsonrpc:'2.0',id,method:'tools/call',params:{name:tool,arguments:args} }),
  });
  if (status < 200 || status >= 300) throw Error(`SFI HTTP ${status}`);
  const rpc = row(body), result = row(rpc.result);
  if (rpc.id !== id || rpc.error || result.isError || !rpc.result) throw Error('SFI no confirmó una respuesta de herramienta utilizable.');
  let payload: unknown = result.structuredContent;
  if (payload === undefined && Array.isArray(result.content)) {
    const first = row(result.content[0]).text;
    if (typeof first === 'string') { try { payload = JSON.parse(first); } catch { payload = first; } }
  }
  if (payload === undefined || payload === null) throw Error('SFI no retornó contenido.');
  const p = row(payload);
  const unavailable = p.available === false || p.ok === false || ['UNAVAILABLE','BLOCKED','NOT_AVAILABLE','DEFERRED','UNKNOWN','DEGRADED','MISSING','NOT_OBSERVED'].includes(String(p.state || p.status || '').toUpperCase());
  const truncated = JSON.stringify(payload).length > MAX_PAYLOAD;
  return { unavailable, result: { summary: unavailable ? 'SFI declaró la información no disponible o incompleta.' : summarize(payload),
    httpStatus: status, truncated, ...(truncated ? {} : {payload}), availability: unavailable ? 'UNAVAILABLE' as const : 'AVAILABLE' as const } };
}

export async function observeSfi(): Promise<ObserverSnapshot> {
  const token = process.env.SFI_OBSERVER_TOKEN?.trim();
  const empty: ObserverSnapshot = { status:'NOT_CONFIGURED', retrievedAt:now(), source:'SFI · Cognitive Runtime', summary:'No hay credencial de observación configurada. No se ha consultado el runtime.', agents:[],events:[],warnings:[] };
  if (!token) return empty;
  try {
    const {status, body} = await jsonLimited(sourceBase() + '/api/external/v1/cognitive-runtime', {
      method:'GET', headers:{ Accept:'application/json', Authorization:`Bearer ${token}` },
    });
    if (status === 401 || status === 403) return {...empty,status:'BLOCKED',summary:'SFI rechazó la credencial de observación.'};
    const response = row(body), runtime = row(response.runtime), graph = row(runtime.eventGraph);
    if (status < 200 || status >= 300 || response.ok !== true || !Array.isArray(runtime.agents) || !Array.isArray(graph.recentEvents)) {
      return {...empty,status:'UNAVAILABLE',summary:'No se recibió una proyección de runtime verificable.'};
    }
    const agents = runtime.agents.slice(0,200).map(item => {
      const a = row(item); return {id:cap(a.id,200),name:cap(a.name,200),status:cap(a.status,50)||'UNKNOWN',layer:cap(a.layer,100),lastExecutedAt:safeDate(row(a.evidence).lastExecutedAt)};
    }).filter(a => a.id);
    const events = graph.recentEvents.slice(0,80).map(item => {
      const e = row(item); return {eventId:cap(e.eventId,200),eventName:cap(e.eventName,200),epistemicClass:cap(e.epistemicClass,60),occurredAt:safeDate(e.occurredAt),sourceId:cap(e.sourceId,200)||null};
    }).filter(e => e.eventId);
    const warnings = Array.isArray(graph.warnings) ? graph.warnings.slice(0,15).map(w => cap(w,500)).filter(Boolean) : [];
    return {...empty,status:runtime.status === 'operational' && graph.status === 'operational' ? 'AVAILABLE':'DEGRADED',
      generatedAt:safeDate(runtime.generatedAt)||undefined, source:cap(graph.source,180)||empty.source,
      summary:cap(runtime.summary,1000)||'Proyección recibida; estado operativo no especificado.',agents,events,warnings};
  } catch { return {...empty,status:'UNAVAILABLE',summary:'No se pudo leer el runtime de SFI. Ausencia de lectura no equivale a ausencia de actividad.'}; }
}

interface Options { dataDir: string; projectExists(id: string): boolean }
export function registerCommandRoutes(app: Express, options: Options) {
  const file = path.join(options.dataDir, 'command-store.json');
  const running = new Set<string>();
  function load(): CommandState {
    if (!fs.existsSync(file)) return blank();
    const parsed = JSON.parse(fs.readFileSync(file,'utf8'));
    if (!parsed || !['actions','decisions','returns','operations'].every(key => Array.isArray(parsed[key]))) throw Error('Archivo de comando ilegible; se conserva sin modificaciones.');
    return parsed;
  }
  function save(state: CommandState) {
    fs.mkdirSync(options.dataDir,{recursive:true});
    const temporary = file + '.' + crypto.randomUUID() + '.tmp';
    fs.writeFileSync(temporary,JSON.stringify(state,null,2),{encoding:'utf8',mode:0o600});
    try { fs.renameSync(temporary,file); } finally { if (fs.existsSync(temporary)) fs.unlinkSync(temporary); }
  }
  // A prior process could not verify its outcome after restart. Never fabricate a result.
  function stateForRead() {
    const state = load();
    let changed = false;
    for (const op of state.operations) if (op.status === 'RUNNING' && !running.has(op.id)) {
      op.status = 'INTERRUPTED'; op.endedAt=now(); changed=true;
    }
    if (changed) save(state);
    return state;
  }
  const wrap = (fn:(req:Request,res:Response)=>unknown) => async (req:Request,res:Response) => {
    // Existing /api middleware validates the same author session. Do not permit cross-origin mutations.
    if (req.method !== 'GET' && !req.is('application/json')) return res.status(415).json({error:'Se requiere JSON.'});
    if (req.get('Sec-Fetch-Site') === 'cross-site') return res.status(403).json({error:'Operación entre orígenes no permitida.'});
    try { await fn(req,res); } catch { if(!res.headersSent) res.status(500).json({error:'No se pudo completar o persistir la operación. El archivo original no se reemplaza si es ilegible.'}); }
  };
  function limit(items: unknown[], res: Response) {
    if (items.length < MAX_ITEMS) return true;
    res.status(409).json({error:'Límite de registros alcanzado; requiere revisión del archivo.'}); return false;
  }
  app.get('/api/command/state',wrap((_req,res)=>res.json(stateForRead())));
  app.get('/api/command/observer',wrap(async (_req,res)=>res.json(await observeSfi())));
  app.post('/api/command/actions',wrap((req,res)=>{
    const title=text(req.body?.title,200), projectId=text(req.body?.projectId,100), due=req.body?.due;
    if(!title) return res.status(400).json({error:'Escribe la acción.'});
    if(projectId&&!options.projectExists(projectId)) return res.status(404).json({error:'Proyecto inexistente.'});
    if(due && !date(due)) return res.status(400).json({error:'Fecha inválida.'});
    const state=stateForRead(); if(!limit(state.actions,res))return;
    const at=now(); const action:CommandAction={id:crypto.randomUUID(),title,status:'OPEN',createdAt:at,updatedAt:at,...(projectId?{projectId}:{}),...(due?{due}:{})};
    state.actions.unshift(action); save(state); return res.status(201).json({action});
  }));
  app.patch('/api/command/actions/:id',wrap((req,res)=>{
    const state=stateForRead(), action=state.actions.find(x=>x.id===req.params.id), status=req.body?.status as ActionStatus;
    if(!action)return res.status(404).json({error:'Acción inexistente.'});
    if(!statuses.includes(status))return res.status(400).json({error:'Estado inválido.'});
    const blockedReason=text(req.body?.blockedReason,280);
    if(status==='BLOCKED'&&!blockedReason)return res.status(400).json({error:'Indica el bloqueo.'});
    action.status=status; action.updatedAt=now();
    if(status==='BLOCKED')action.blockedReason=blockedReason; else delete action.blockedReason;
    if(status==='DONE'||status==='DROPPED')action.closedAt=action.updatedAt; else delete action.closedAt;
    save(state); return res.json({action});
  }));
  app.post('/api/command/decisions',wrap((req,res)=>{
    const title=text(req.body?.title,200),rationale=text(req.body?.rationale,2000),actionId=text(req.body?.actionId,100),decidedAt=req.body?.decidedAt;
    if(!title||!rationale)return res.status(400).json({error:'Escribe decisión y motivo.'});
    if(decidedAt&&!date(decidedAt))return res.status(400).json({error:'Fecha inválida.'});
    const state=stateForRead();
    if(actionId&&!state.actions.some(x=>x.id===actionId))return res.status(404).json({error:'Acción vinculada inexistente.'});
    if(!limit(state.decisions,res))return;
    const decision:CommandDecision={id:crypto.randomUUID(),title,rationale,createdAt:now(),decidedAt:decidedAt||now().slice(0,10),...(actionId?{actionId}:{})};
    state.decisions.unshift(decision); save(state); return res.status(201).json({decision});
  }));
  app.post('/api/command/returns',wrap((req,res)=>{
    const kind=req.body?.subject?.kind,id=text(req.body?.subject?.id,100),expected=text(req.body?.expected,1000),observed=text(req.body?.observed,2000),match=req.body?.match;
    const state=stateForRead(), pool=kind==='action'?state.actions:kind==='decision'?state.decisions:null;
    if(!pool?.some(x=>x.id===id))return res.status(404).json({error:'Selecciona una acción o decisión existente.'});
    if(!expected||!RETURN_MATCHES.includes(match)||(match!=='PENDING'&&!observed))return res.status(400).json({error:'Registra expectativa, estado y, al cerrar, observación.'});
    const previous=state.returns.find(x=>x.subject.kind===kind&&x.subject.id===id);
    if(previous&&previous.expected!==expected)return res.status(409).json({error:'La expectativa original se conserva. Crea otra acción o decisión para una nueva expectativa.'});
    if(!limit(state.returns,res))return;
    const entry:CommandReturn={id:crypto.randomUUID(),subject:{kind,id},expected,observed,match,recordedAt:now(),epistemic:'DECLARED',...(previous?{supersedes:previous.id}:{})};
    state.returns.unshift(entry); save(state); return res.status(201).json({return:entry});
  }));
  app.post('/api/command/operations',wrap(async (req,res)=>{
    const tool=req.body?.tool as SfiReadTool,purpose=text(req.body?.purpose,300),id=text(req.body?.requestId,64);
    if(!SFI_READ_TOOLS.includes(tool)||!purpose||!(/^[a-f0-9-]{36}$/i.test(id)))return res.status(400).json({error:'Consulta no permitida, sin propósito o sin identificador.'});
    const args:CommandOperation['args']={};
    if(TOOL_WITH_QUERY.has(tool)){
      const q=text(req.body?.args?.q,120); if(q)args.q=q;
      const n=req.body?.args?.limit;if(n!==undefined){if(!Number.isInteger(n)||n<1||n>25)return res.status(400).json({error:'Límite inválido.'});args.limit=n;}
    }
    if(tool==='get_public_research'&&req.body?.args?.type){
      const t=text(req.body.args.type,30);if(!RESEARCH_TYPES.includes(t))return res.status(400).json({error:'Tipo inválido.'});args.type=t;
    }
    const state=stateForRead(), existing=state.operations.find(x=>x.id===id);
    if(existing){
      if(existing.tool!==tool||existing.purpose!==purpose||JSON.stringify(existing.args)!==JSON.stringify(args))return res.status(409).json({error:'El identificador pertenece a otra consulta.'});
      return res.status(existing.status==='RUNNING'?202:200).json({operation:existing,idempotent:true});
    }
    if(!limit(state.operations,res))return;
    const op:CommandOperation={id,tool,args,purpose,actor:'founder',status:'RUNNING',createdAt:now()};
    state.operations.unshift(op); running.add(id);
    try { save(state); } catch(e){running.delete(id);throw e;}
    let outcome:Pick<CommandOperation,'status'|'result'>;
    try {const r=await readPublicSfi(tool,args); outcome={status:r.unavailable?'BLOCKED':'DONE',result:r.result};}
    catch {outcome={status:'FAILED',result:{summary:'No se obtuvo una respuesta utilizable de SFI.',truncated:false,availability:'UNKNOWN'}};}
    try {
      const latest=load(), target=latest.operations.find(x=>x.id===id);
      if(!target)throw Error('Missing persisted operation');
      Object.assign(target,outcome,{endedAt:now()});
      save(latest); return res.status(201).json({operation:target});
    } finally { running.delete(id); }
  }));
}
