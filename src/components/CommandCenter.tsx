import { useEffect, useMemo, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { Activity, ArrowUpRight, CheckCircle2, ChevronRight, CircleDot, Clock3, Globe2, Layers3, Network, Plus, RefreshCw, ShieldCheck, TriangleAlert } from 'lucide-react';
import { RETURN_MATCHES, SFI_READ_TOOLS } from '../types';
import type { CommandState, JournalStoreState, ObserverSnapshot, ReturnMatch, SfiReadTool } from '../types';
import { buildField, buildTrajectory, commandSummary, FIELD, latestReturns } from '../lib/trajectory';
import type { FieldNode, TrajectoryEvent } from '../lib/trajectory';
import './CommandCenter.css';
import { DailyField } from './DailyField';

type Tab = 'field'|'actions'|'decisions'|'trajectory'|'sfi';
const initial: CommandState={actions:[],decisions:[],returns:[],operations:[]};
const labels: Record<string,string>={OPEN:'Abierta',BLOCKED:'Bloqueada',DONE:'Concluida',DROPPED:'Descartada',DECLARED:'Declarado',PENDING:'Pendiente',CONFIRMED:'Coincide',PARTIAL:'Parcial',CONTRADICTED:'Contradice',RUNNING:'En curso',FAILED:'Falló',INTERRUPTED:'Interrumpida',AVAILABLE:'Disponible',DEGRADED:'Degradado',UNAVAILABLE:'No disponible',NOT_CONFIGURED:'Sin configurar',NOT_OBSERVED:'No observado',operational:'Operativo',gated:'Sin ejecución reciente',missing:'Sin capacidad',degraded:'Degradado'};
const kindLabel:Record<string,string>={project:'Proyecto',action:'Acción',decision:'Decisión',return:'RETURN',operation:'Consulta SFI',note:'Nota',draft:'Borrador',publication:'Publicación',evidence:'Evidencia',investigation:'Investigación'};
const tools:Record<SfiReadTool,string>={get_institution:'Instituto',get_epistemic_contract:'Contrato epistémico',get_public_world_state:'Estado del mundo',search_concepts:'Conceptos',search_methods:'Métodos',search_instruments:'Instrumentos',get_public_research:'Investigación pública'};
const statusTone=(status:string)=>['BLOCKED','FAILED','CONTRADICTED','UNAVAILABLE','degraded','missing'].includes(status)?'danger':['DONE','CONFIRMED','AVAILABLE','operational'].includes(status)?'success':'neutral';
const format=(value:string|null|undefined)=>value ? (value.length===10?value:new Date(value).toLocaleString('es-MX',{ dateStyle:'medium',timeStyle:'short' })) : 'No observado';
function Status({value}:{value:string}){return <span className={'wha-status '+statusTone(value)}>{labels[value]||value}</span>}
function Panel({title,children,detail}:{title:string;children:ReactNode;detail?:string}){return <section className="wha-panel"><div className="wha-panel-title"><h3>{title}</h3>{detail&&<small>{detail}</small>}</div>{children}</section>}
function Empty({children}:{children:ReactNode}){return <div className="wha-empty">{children}</div>}
async function request<T>(path:string, method='GET', body?:unknown):Promise<T>{
  const response=await fetch('/api/command/'+path,{method,cache:'no-store',...(body===undefined?{}:{headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})});
  const result=await response.json();
  if(!response.ok)throw Error(result.error||'No fue posible realizar la operación.');
  return result;
}
const colors:Record<string,string>={project:'#D4AF70',action:'#F5F1E8',decision:'#AD9FC7',return:'#7BB28A',operation:'#8EACC8'};
function FieldGraph({nodes,edges,selected,onSelect}:{nodes:FieldNode[];edges:{from:string;to:string;dashed:boolean}[];selected:string;onSelect(id:string):void}){
  const map=new Map(nodes.map(n=>[n.id,n]));
  // Diagrammatic displacement only: localized wells around recorded nodes, not a physical or predictive model.
  const distort=(x:number,y:number)=>{
    let dx=0,dy=0; for(const n of nodes){const a=n.x-x,b=n.y-y,d=a*a+b*b;const strength=Math.min(.25,n.weight*.038*Math.exp(-d/2300));dx+=a*strength;dy+=b*strength;}
    return [x+Math.max(-12,Math.min(12,dx)),y+Math.max(-12,Math.min(12,dy))];
  };
  const grid=(vertical:boolean)=>Array.from({length:vertical?Math.floor(FIELD.width/25)+1:Math.floor(FIELD.height/25)+1},(_,i)=>{
    const parts=Array.from({length:vertical?66:96},(_,j)=>{const p=distort(vertical?i*25:j*8,vertical?j*8:i*25);return p.map(x=>x.toFixed(1)).join(',');});
    return <polyline key={i} points={parts.join(' ')} fill="none" stroke="#D4AF70" strokeOpacity=".13" strokeWidth=".65"/>;
  });
  return <svg className="wha-field-svg" viewBox="0 0 760 520" role="group" aria-label="Campo de proyectos y operaciones; selecciona un nodo">
    <defs><radialGradient id="wha-field-light"><stop offset="0%" stopColor="#2b2721"/><stop offset="100%" stopColor="#0b0c0e"/></radialGradient></defs>
    <rect width="760" height="520" fill="url(#wha-field-light)"/>
    {grid(true)}{grid(false)}
    {[75,121,166,204,235].map(r=><ellipse key={r} cx="380" cy="260" rx={r*1.35} ry={r} stroke="#d4af70" strokeOpacity=".14" strokeDasharray="2 9" fill="none"/>)}
    {edges.map(e=>{const a=map.get(e.from),b=map.get(e.to);return a&&b?<line key={e.from+e.to} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#d4af70" strokeOpacity={selected===a.id||selected===b.id?1:.42} strokeWidth={1.2} strokeDasharray={e.dashed?'5 4':undefined}/>:null;})}
    <circle cx="380" cy="260" r="33" fill="#111214" stroke="#D4AF70" strokeWidth="1"/>
    <circle cx="380" cy="260" r="26" fill="none" stroke="#D4AF70" strokeOpacity=".32" strokeDasharray="2 4"/>
    <text x="380" y="263" fill="#E8D6B3" textAnchor="middle" fontFamily="monospace" fontSize="10">ORIGIN</text>
    {nodes.map(n=>{const color=statusTone(n.status)==='danger'?'#D47872':colors[n.kind];let radius=4+n.weight;
      return <g key={n.id} tabIndex={0} role="button" aria-label={kindLabel[n.kind]+': '+n.label} onClick={()=>onSelect(n.id)} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();onSelect(n.id)}}} className="wha-node" transform={`translate(${n.x},${n.y})`}>
        <title>{n.label}</title><circle r={radius+9} fill={color} opacity={selected===n.id?0.17:0.045}/><circle r={radius+5} fill="none" stroke={color} strokeOpacity={selected===n.id?1:.25}/>
        {n.kind==='project'?<rect x={-radius} y={-radius} width={radius*2} height={radius*2} transform="rotate(45)" fill="#17191D" stroke={color}/>:<circle r={radius} fill={selected===n.id?color:'#111214'} stroke={color} strokeWidth="1.5"/>}
        <circle r="18" fill="transparent"/>{selected===n.id&&<text y={radius+18} fill="#F5F1E8" fontSize="10" textAnchor="middle">{n.label.slice(0,32)}</text>}
      </g>})}
  </svg>;
}
export function CommandCenter({store}:{store:JournalStoreState}){
  const [tab,setTab]=useState<Tab>('field'),[state,setState]=useState<CommandState>(initial),[loading,setLoading]=useState(true),[loaded,setLoaded]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
  const [selected,setSelected]=useState(''),[trajectoryFilter,setTrajectoryFilter]=useState('all');
  const [title,setTitle]=useState(''),[project,setProject]=useState(''),[due,setDue]=useState('');
  const [blockId,setBlockId]=useState(''),[blockReason,setBlockReason]=useState('');
  const [decisionTitle,setDecisionTitle]=useState(''),[rationale,setRationale]=useState(''),[decisionAction,setDecisionAction]=useState('');
  const [subject,setSubject]=useState(''),[expected,setExpected]=useState(''),[observed,setObserved]=useState(''),[match,setMatch]=useState<ReturnMatch>('PENDING');
  const [tool,setTool]=useState<SfiReadTool>('get_public_world_state'),[query,setQuery]=useState(''),[purpose,setPurpose]=useState('');
  const [observer,setObserver]=useState<ObserverSnapshot|null>(null),[observing,setObserving]=useState(false);
  const [autoObserve,setAutoObserve]=useState(false);
  const [dailyRevision,bumpDaily]=useState(0);
  const refresh=async()=>{setState(await request<CommandState>('state'));setLoaded(true);bumpDaily(n=>n+1);};
  useEffect(()=>{let active=true;request<CommandState>('state').then(s=>{if(active){setState(s);setLoaded(true)}}).catch(e=>{if(active)setError(e.message)}).finally(()=>{if(active)setLoading(false)});return()=>{active=false};},[]);
  useEffect(()=>{if(!autoObserve||tab!=='sfi')return;let active=true;
    const load=async()=>{try{const s=await request<ObserverSnapshot>('observer');if(active)setObserver(s)}catch(e){if(active)setError(e instanceof Error?e.message:'Error de observación');}};
    const timer=window.setInterval(()=>{if(document.visibilityState==='visible')void load()},30000);return()=>{active=false;window.clearInterval(timer)};
  },[autoObserve,tab]);
  const mutate=async (fn:()=>Promise<unknown>,success:string)=>{setBusy(true);setError('');setNotice('');try{await fn();await refresh();setNotice(success)}catch(e){setError(e instanceof Error?e.message:'No se pudo completar.')}finally{setBusy(false)}};
  const field=useMemo(()=>buildField(store,state),[store,state]);
  const trajectory=useMemo(()=>buildTrajectory(store,state),[store,state]);
  const summary=commandSummary(state),current=field.nodes.find(n=>n.id===selected),returns=latestReturns(state);
  const selection=subject.split(':');const previous=returns.find(r=>r.subject.kind===selection[0]&&r.subject.id===selection[1]);
  const searchTool=tool.startsWith('search_')||tool==='get_public_research';
  const saveAction=(e:FormEvent)=>{e.preventDefault();void mutate(async()=>{await request('actions','POST',{title,projectId:project,due});setTitle('');setDue('')},'Acción guardada.');};
  const saveDecision=(e:FormEvent)=>{e.preventDefault();void mutate(async()=>{await request('decisions','POST',{title:decisionTitle,rationale,actionId:decisionAction});setDecisionTitle('');setRationale('')},'Decisión registrada como declaración personal.');};
  const saveReturn=(e:FormEvent)=>{e.preventDefault();void mutate(async()=>{await request('returns','POST',{subject:{kind:selection[0],id:selection[1]},expected:previous?.expected||expected,observed,match});setObserved('');setExpected('');setSubject('');setMatch('PENDING')},'Contraste personal registrado.');};
  const run=(e:FormEvent)=>{e.preventDefault();void mutate(async()=>{await request('operations','POST',{requestId:crypto.randomUUID(),tool,purpose,args:searchTool?{q:query,limit:15}:{}});setPurpose('');setQuery('')},'Consulta registrada. Revisa el resultado y su estado.');};
  async function observe(){setObserving(true);setError('');try{setObserver(await request<ObserverSnapshot>('observer'));}catch(e){setError(e instanceof Error?e.message:'No se pudo observar');}finally{setObserving(false)}}
  const tabs:[Tab,string,ReactNode][]=[['field','Campo',<Network size={15}/>],['actions','Acciones',<Layers3 size={15}/>],['decisions','Decisiones & RETURN',<CircleDot size={15}/>],['trajectory','Trayectoria',<Clock3 size={15}/>],['sfi','Observatorio SFI',<Activity size={15}/>]];
  return <section className="wha-command" aria-labelledby="command-title">
    <header className="wha-command-head">
      <div><div className="wha-kicker"><ShieldCheck size={13}/> ESPACIO PRIVADO <span> / </span> WELL, HERE WE ARE.</div><h2 id="command-title">Founder's <em>Command</em></h2><p>Acciones, decisiones y contraste con la realidad.</p></div>
      <button className="wha-btn quiet" disabled={busy||loading} onClick={()=>void mutate(async()=>{},'Estado actualizado.')}><RefreshCw size={14}/> Actualizar</button>
    </header>
    <DailyField revision={dailyRevision}/>
    {error&&<div role="alert" className="wha-alert"><TriangleAlert size={15}/>{error}</div>}
    {notice&&<div role="status" className="wha-notice"><CheckCircle2 size={15}/>{notice}</div>}
    {loading?<Empty>Leyendo el archivo privado…</Empty>:!loaded?<Empty>No se pudo observar el archivo. Los indicadores permanecerán desconocidos hasta recuperar el estado.</Empty>:<>
      <div className="wha-metrics">{[['En curso',summary.open,'actions'],['Bloqueos',summary.blocked,'actions'],['Vencidas',summary.overdue,'actions'],['RETURN pendientes',summary.returnsPending,'decisions']].map(([label,value,t])=><button className="wha-metric" key={label} type="button" onClick={()=>setTab(t as Tab)}><span>{label}</span><strong>{value}</strong><ArrowUpRight size={14}/></button>)}</div>
      <nav className="wha-tabs" aria-label="Consola privada">{tabs.map(([id,label,icon])=><button key={id} type="button" aria-current={tab===id?'page':undefined} onClick={()=>setTab(id)}>{icon}{label}</button>)}</nav>
      {tab==='field'&&<div className="wha-field-layout">
        <div className="wha-field"><div className="wha-field-bar"><span>CAMPO COGNITIVO · {field.nodes.length}/{field.total} NODOS</span><span>DERIVADO</span></div>
          <FieldGraph nodes={field.nodes} edges={field.edges} selected={selected} onSelect={setSelected}/>
          {!field.nodes.length&&<div className="wha-field-empty"><p>No hay registros todavía.</p><button className="wha-btn gold" onClick={()=>setTab('actions')}><Plus size={14}/> Registrar primera acción</button></div>}
          <div className="wha-legend">{Object.keys(colors).map(k=><span key={k}><i style={{background:colors[k]}}/>{kindLabel[k]}</span>)}</div>
          <p className="wha-caption">Posiciones y deformación diagramáticas derivadas de registros. No son mediciones de un campo físico.</p></div>
        <div className="wha-field-side"><Panel title="Nodo seleccionado">
          {current?<><p className="wha-kicker">{kindLabel[current.kind]}</p><h4 className="wha-node-title">{current.label}</h4><Status value={current.status}/><p className="wha-text">{current.detail||'Sin detalle registrado.'}</p></>:<Empty>Selecciona un nodo para observar su origen y estado.</Empty>}
          <div className="wha-node-list">{field.nodes.map(n=><button key={n.id} onClick={()=>setSelected(n.id)} className={n.id===selected?'selected':''}><i style={{background:colors[n.kind]}}/><span>{n.label}</span><ChevronRight size={13}/></button>)}</div>
        </Panel><Panel title="Siguiente acción">{state.actions.filter(a=>['OPEN','BLOCKED'].includes(a.status)).slice(0,4).map(a=><div className="wha-row" key={a.id}><span>{a.title}</span><Status value={a.status}/></div>)}{!summary.open&&<Empty>No hay acciones abiertas.</Empty>}<button className="wha-btn quiet" onClick={()=>setTab('actions')}>Administrar acciones <ArrowUpRight size={14}/></button></Panel></div>
      </div>}
      {tab==='actions'&&<div className="wha-two-col"><Panel title="Pendientes" detail={state.actions.length+' registros'}>
        {!state.actions.length&&<Empty>Aún no has registrado acciones.</Empty>}
        {state.actions.map(a=><article className="wha-record" key={a.id}><div className="wha-record-head"><h4>{a.title}</h4><Status value={a.status}/></div><small>{store.founderProjects?.find(p=>p.id===a.projectId)?.title||'Sin proyecto'}{a.due?' · Fecha límite '+a.due:''}</small>{a.blockedReason&&<p>{a.blockedReason}</p>}
          <div className="wha-controls">{a.status!=='DONE'&&<button disabled={busy} onClick={()=>void mutate(()=>request('actions/'+a.id,'PATCH',{status:'DONE'}),'Acción concluida.')}>Concluir</button>}{a.status!=='OPEN'&&<button disabled={busy} onClick={()=>void mutate(()=>request('actions/'+a.id,'PATCH',{status:'OPEN'}),'Acción reabierta.')}>Reabrir</button>}{a.status==='OPEN'&&<button disabled={busy} onClick={()=>{setBlockId(a.id);setBlockReason('')}}>Bloquear</button>}{a.status!=='DROPPED'&&<button disabled={busy} onClick={()=>void mutate(()=>request('actions/'+a.id,'PATCH',{status:'DROPPED'}),'Acción descartada; se conserva su registro.')}>Descartar</button>}</div>
          {blockId===a.id&&<form onSubmit={e=>{e.preventDefault();void mutate(async()=>{await request('actions/'+a.id,'PATCH',{status:'BLOCKED',blockedReason:blockReason});setBlockId('')},'Bloqueo registrado.')}}><label>Motivo<input required maxLength={280} value={blockReason} onChange={e=>setBlockReason(e.target.value)}/></label><button className="wha-btn" disabled={busy}>Guardar bloqueo</button></form>}</article>)}
      </Panel><Panel title="Nueva acción"><form className="wha-form" onSubmit={saveAction}><label>¿Qué se hará?<input required value={title} maxLength={200} onChange={e=>setTitle(e.target.value)}/></label><label>Proyecto<select value={project} onChange={e=>setProject(e.target.value)}><option value="">Sin proyecto</option>{(store.founderProjects??[]).map(p=><option key={p.id} value={p.id}>{p.title}</option>)}</select></label><label>Fecha límite (opcional)<input type="date" value={due} onChange={e=>setDue(e.target.value)}/></label><button className="wha-btn gold" disabled={busy||!title.trim()}><Plus size={15}/> Registrar acción</button></form></Panel></div>}
      {tab==='decisions'&&<div className="wha-two-col"><div className="wha-stack"><Panel title="Decisiones tomadas">{!state.decisions.length&&<Empty>Registra una decisión y explica por qué la tomaste.</Empty>}{state.decisions.map(d=><article className="wha-record" key={d.id}><h4>{d.title}</h4><small>{d.decidedAt} · DECLARADO</small><p>{d.rationale}</p></article>)}</Panel><Panel title="RETURN · contraste personal">{!returns.length&&<Empty>Aún no hay contrastes registrados.</Empty>}{returns.map(r=><article className="wha-record" key={r.id}><div className="wha-record-head"><h4>{r.expected}</h4><Status value={r.match}/></div><p>{r.observed||'Resultado pendiente.'}</p><small>{format(r.recordedAt)} · Declaración del fundador, no RETURN canónico</small></article>)}</Panel></div>
      <div className="wha-stack"><Panel title="Registrar decisión"><form className="wha-form" onSubmit={saveDecision}><label>Decisión<input required maxLength={200} value={decisionTitle} onChange={e=>setDecisionTitle(e.target.value)}/></label><label>Por qué<textarea required rows={4} maxLength={2000} value={rationale} onChange={e=>setRationale(e.target.value)}/></label><label>Vincular acción<select value={decisionAction} onChange={e=>setDecisionAction(e.target.value)}><option value="">Sin vínculo</option>{state.actions.map(a=><option key={a.id} value={a.id}>{a.title}</option>)}</select></label><button className="wha-btn gold" disabled={busy}>Registrar decisión</button></form></Panel>
      <Panel title="Registrar contraste"><form className="wha-form" onSubmit={saveReturn}><label>Acción o decisión<select required value={subject} onChange={e=>{setSubject(e.target.value);setExpected('');setObserved('');setMatch('PENDING')}}><option value="">Seleccionar</option>{state.actions.map(a=><option key={a.id} value={'action:'+a.id}>{a.title}</option>)}{state.decisions.map(d=><option key={d.id} value={'decision:'+d.id}>{d.title}</option>)}</select></label><label>Expectativa anterior al resultado<textarea required rows={2} maxLength={1000} value={previous?.expected||expected} readOnly={!!previous} onChange={e=>setExpected(e.target.value)}/></label><label>Qué pasó<textarea required={match!=='PENDING'} rows={3} maxLength={2000} value={observed} onChange={e=>setObserved(e.target.value)}/></label><label>Contraste<select value={match} onChange={e=>setMatch(e.target.value as ReturnMatch)}>{RETURN_MATCHES.map(m=><option key={m} value={m}>{labels[m]}</option>)}</select></label><button className="wha-btn gold" disabled={busy}>Guardar contraste</button></form></Panel></div></div>}
      {tab==='trajectory'&&<Panel title="Trayectoria longitudinal" detail={trajectory.length+' eventos registrados'}><div className="wha-filter"><label>Observar<select value={trajectoryFilter} onChange={e=>setTrajectoryFilter(e.target.value)}><option value="all">Todo</option>{Object.entries(kindLabel).filter(([k])=>k!=='project').map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label></div>{!trajectory.length&&<Empty>La trayectoria aparecerá cuando guardes acciones, notas, proyectos o publicaciones.</Empty>}<div className="wha-timeline">{trajectory.filter(e=>trajectoryFilter==='all'||e.kind===trajectoryFilter).map((event:TrajectoryEvent)=><article key={event.id}><div className="wha-timeline-dot"/><time>{format(event.at)}</time><small>{kindLabel[event.kind]}</small><h4>{event.label}</h4>{event.detail&&<p>{event.detail}</p>}</article>)}</div></Panel>}
      {tab==='sfi'&&<div className="wha-stack"><div className="wha-two-col"><Panel title="Observación institucional" detail="CANONICAL GATEWAY · READ ONLY">
        <div className="wha-observer-head"><Status value={observer?.status||'NOT_OBSERVED'}/><button className="wha-btn gold" disabled={observing} onClick={()=>void observe()}><RefreshCw size={14}/>{observing?'Consultando…':'Observar runtime'}</button></div>
        <label className="wha-auto"><input type="checkbox" checked={autoObserve} onChange={e=>setAutoObserve(e.target.checked)}/> Actualizar cada 30 s mientras esta vista esté visible</label>
        <p className="wha-text">{observer?.summary||'Aún no se consultó el runtime. Una credencial de observación dedicada permite leer los agentes y sus recibos sin intervenir.'}</p>
        {observer&&<><small className="wha-caption">{observer.source} · leído {format(observer.retrievedAt)}{observer.generatedAt?' · generado '+format(observer.generatedAt):''}</small>{observer.warnings.map((w,i)=><p className="wha-warning" key={i}>{w}</p>)}<div className="wha-agent-list">{observer.agents.map(a=><article className="wha-record" key={a.id}><div className="wha-record-head"><h4>{a.name||a.id}</h4><Status value={a.status}/></div><small>{a.layer} · Última ejecución: {format(a.lastExecutedAt)}</small></article>)}</div></>}
      </Panel><Panel title="Consulta pública a SFI" detail="MCP · SIN ESCRITURA"><form className="wha-form" onSubmit={run}><label>Instrumento<select value={tool} onChange={e=>{setTool(e.target.value as SfiReadTool);setQuery('')}}>{SFI_READ_TOOLS.map(t=><option key={t} value={t}>{tools[t]}</option>)}</select></label>{searchTool&&<label>Término público de búsqueda<input value={query} maxLength={120} onChange={e=>setQuery(e.target.value)} placeholder="No incluyas datos privados"/></label>}<label>Propósito (permanece privado)<textarea required rows={3} maxLength={300} value={purpose} onChange={e=>setPurpose(e.target.value)}/></label><p className="wha-caption">Solo se envía el nombre de la herramienta y el término público explícito. No se envían tus notas, decisiones ni borradores.</p><button className="wha-btn gold" disabled={busy||!purpose.trim()}><Globe2 size={15}/> Consultar SFI</button></form></Panel></div>
      <Panel title="Eventos de agentes" detail="OBSERVACIÓN DEL RUNTIME">{!observer?.events.length&&<Empty>No hay eventos recuperados. Esto no implica ausencia de actividad.</Empty>}{observer?.events.map(event=><div className="wha-row" key={event.eventId}><div><strong>{event.eventName}</strong><small>{event.sourceId||'Origen no disponible'} · {format(event.occurredAt)}</small></div><span className="wha-kicker">{event.epistemicClass}</span></div>)}</Panel>
      <Panel title="Historial de consultas">{!state.operations.length&&<Empty>No se han realizado consultas.</Empty>}{state.operations.map(op=><article className="wha-record" key={op.id}><div className="wha-record-head"><h4>{op.purpose}</h4><Status value={op.status}/></div><small>{tools[op.tool]} · {format(op.createdAt)} · Recuperación no equivale a validación</small><p>{op.result?.summary||'No hay resultado verificable.'}</p>{op.result?.truncated&&<p>Contenido omitido por límite de tamaño.</p>}{op.result?.payload!==undefined&&<details><summary>Ver respuesta de SFI</summary><pre className="wha-payload">{JSON.stringify(op.result.payload,null,2)}</pre></details>}</article>)}</Panel></div>}
    </>}
    <footer className="wha-command-foot"><span><ShieldCheck size={12}/> Archivo separado del diario público.</span><a className="wha-btn quiet" href="/api/backup/archive" download>Descargar respaldo privado (registros)</a></footer>
  </section>;
}
