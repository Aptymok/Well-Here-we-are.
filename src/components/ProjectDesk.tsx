import {useEffect,useState} from 'react';
import {ArrowUpRight,FolderOpen,Plus,RefreshCw} from 'lucide-react';
import type {CommandState,FounderProject,JournalStoreState} from '../types';
import './ProjectDesk.css';

type Props={store:JournalStoreState;refresh:()=>Promise<void>;onOpenNote:(id:string)=>void;onAgents:()=>void;onMedia:()=>void;onCommand:()=>void};
const statuses={ACTIVE:'Activo',PAUSED:'En pausa',COMPLETED:'Concluido'};
const actionStatuses={OPEN:'Pendiente',BLOCKED:'Bloqueada',DONE:'Concluida',DROPPED:'Descartada'};
const blank={title:'',description:'',nextAction:'',status:'ACTIVE' as NonNullable<FounderProject['status']>};
async function request<T>(path:string,method='GET',body?:object):Promise<T>{
 const r=await fetch(path,{method,cache:'no-store',...(body?{headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})});
 const data=await r.json();if(!r.ok)throw Error(data.error||'No se pudo completar');return data;
}
export function ProjectDesk({store,refresh,onOpenNote,onAgents,onMedia,onCommand}:Props){
 const projects=store.founderProjects??[];
 const [selected,setSelected]=useState(projects[0]?.id??''),[editing,setEditing]=useState(!projects.length),[form,setForm]=useState({...blank});
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState(''),[commands,setCommands]=useState<CommandState|null>(null);
 const [note,setNote]=useState(''),[task,setTask]=useState(''),[due,setDue]=useState(''),[media,setMedia]=useState('');
 const project=projects.find(p=>p.id===selected);
 const workflows=(store.founderWorkflows??[]).filter(w=>w.projectId===selected);
 const notes=store.journeyLogs.filter(n=>!n.archivedAt&&!n.publishedAt&&workflows.some(w=>w.noteId===n.id));
 const actions=commands?.actions.filter(a=>a.projectId===selected)??[];
 const artifacts=store.mediaArtifacts.filter(m=>!m.archivedAt&&(project?.mediaIds??[]).includes(m.id));
 const loadCommands=async()=>setCommands(await request<CommandState>('/api/command/state'));
 useEffect(()=>{void loadCommands().catch(e=>setError(e.message))},[]);
 function select(id:string){setSelected(id);setEditing(false);setNote('');setTask('');setDue('');setMedia('');setError('');setNotice('')}
 function edit(p?:FounderProject){setSelected(p?.id??'');setForm(p?{title:p.title,description:p.description??'',nextAction:p.nextAction??'',status:p.status??'ACTIVE'}:{...blank});setEditing(true);setError('');setNotice('')}
 async function perform(fn:()=>Promise<void>,message:string){setBusy(true);setError('');setNotice('');try{await fn();await refresh();setNotice(message)}catch(e){setError(e instanceof Error?e.message:'No se completó')}finally{setBusy(false)}}
 const save=()=>perform(async()=>{
  const result=await request<{project:FounderProject}>('/api/founder/projects'+(project?'/'+encodeURIComponent(project.id):''),project?'PATCH':'POST',form);
  setSelected(result.project.id);setEditing(false);
 },project?'Proyecto actualizado':'Proyecto creado');
 return <section className="project-desk">
  <header className="project-head"><div><p className="well-meta">WELL · Private workspace</p><h2>Proyectos</h2><p>Organiza objetivos, notas, acciones y archivos en un solo lugar.</p></div><button type="button" className="project-primary" disabled={busy} onClick={()=>edit()}><Plus size={17}/> Nuevo proyecto</button></header>
  {error&&<p role="alert" className="project-error">{error}</p>}{notice&&<p role="status">{notice}</p>}
  <div className="project-grid"><aside className="project-list" aria-label="Mis proyectos"><h3>Mis proyectos <span>{projects.length}</span></h3>{!projects.length&&<p>Aún no tienes proyectos. Crea el primero.</p>}{projects.map(p=><button key={p.id} type="button" disabled={busy} aria-pressed={selected===p.id} onClick={()=>select(p.id)}><FolderOpen size={19}/><div><strong>{p.title}</strong><small>{statuses[p.status??'ACTIVE']}</small></div><ArrowUpRight size={15}/></button>)}</aside>
  <div className="project-work">
  {editing?<form className="project-panel" onSubmit={e=>{e.preventDefault();void save()}}><h3>{project?'Editar proyecto':'Crear proyecto'}</h3>
   <label>Nombre<input maxLength={120} required value={form.title} onChange={e=>setForm({...form,title:e.target.value})} placeholder="Nombre de la iniciativa"/></label>
   <label>Objetivo / descripción<textarea rows={4} maxLength={3000} value={form.description} onChange={e=>setForm({...form,description:e.target.value})}/></label>
   <label>Siguiente acción<input maxLength={280} value={form.nextAction} onChange={e=>setForm({...form,nextAction:e.target.value})}/></label>
   {project&&<label>Estado<select value={form.status} onChange={e=>setForm({...form,status:e.target.value as typeof form.status})}>{Object.entries(statuses).map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label>}
   <div className="project-controls"><button className="project-primary" disabled={busy||!form.title.trim()}>{project?'Guardar cambios':'Crear proyecto'}</button><button type="button" disabled={busy} onClick={()=>setEditing(false)}>Cancelar</button></div>
  </form>:project?<><header className="project-panel"><div className="project-title"><div><small>{statuses[project.status??'ACTIVE']}</small><h3>{project.title}</h3></div><button disabled={busy} onClick={()=>edit(project)}>Editar</button></div>{project.description&&<p className="project-text">{project.description}</p>}<p><strong>Siguiente acción:</strong> {project.nextAction||'Por decidir'}</p></header>
   <div className="project-panel"><div className="project-title"><h3>Acciones · {commands?actions.length:'—'}</h3><button onClick={()=>void loadCommands().catch(e=>setError(e.message))} disabled={busy}><RefreshCw size={16}/> Actualizar</button></div>
   {actions.length?actions.map(a=><div className="project-item" key={a.id}><div><strong>{a.title}</strong><small>{actionStatuses[a.status]}{a.due?' · '+a.due:''}</small></div>{a.status==='OPEN'&&<button disabled={busy} onClick={()=>void perform(async()=>{await request('/api/command/actions/'+a.id,'PATCH',{status:'DONE'});await loadCommands()},'Acción concluida')}>Concluir</button>}</div>):<p>{commands?'No hay acciones registradas.':'Cargando acciones…'}</p>}
   <form onSubmit={e=>{e.preventDefault();void perform(async()=>{await request('/api/command/actions','POST',{title:task,projectId:project.id,...(due?{due}:{})});setTask('');setDue('');await loadCommands()},'Acción registrada')}}><label>Nueva acción<input required maxLength={200} value={task} onChange={e=>setTask(e.target.value)}/></label><label>Fecha límite (opcional)<input type="date" value={due} onChange={e=>setDue(e.target.value)}/></label><button disabled={busy||!task.trim()}>Agregar acción</button></form><button onClick={onCommand}>Decisiones y RETURN <ArrowUpRight size={14}/></button></div>
   <div className="project-panel"><h3>Notas y borradores · {notes.length}</h3>{notes.map(n=><div className="project-item" key={n.id}><div><strong>{n.rawNote.slice(0,100)}</strong><small>{n.date}{workflows.find(w=>w.noteId===n.id)?.body?' · Borrador guardado':''}</small></div><button onClick={()=>onOpenNote(n.id)}>Abrir</button></div>)}<form onSubmit={e=>{e.preventDefault();void perform(async()=>{await request('/api/founder/notes','POST',{text:note,projectId:project.id});setNote('')},'Nota vinculada al proyecto')}}><label>Nueva nota privada<textarea required rows={3} maxLength={2200} value={note} onChange={e=>setNote(e.target.value)}/></label><button disabled={busy||!note.trim()}>Guardar nota</button></form></div>
   <div className="project-panel"><h3>Archivos vinculados · {artifacts.length}</h3>{artifacts.map(m=><div key={m.id} className="project-item"><div><a href={m.url} target="_blank" rel="noreferrer">{m.title}</a><small>{m.kind}</small></div><button disabled={busy} onClick={()=>void perform(async()=>{await request('/api/founder/projects/'+project.id,'PATCH',{mediaIds:(project.mediaIds??[]).filter(id=>id!==m.id)})},'Vínculo retirado; original conservado')}>Desvincular</button></div>)}<label>Vincular archivo de tu archivo privado<select value={media} onChange={e=>setMedia(e.target.value)}><option value="">Seleccionar archivo</option>{store.mediaArtifacts.filter(m=>!m.archivedAt&&!(project.mediaIds??[]).includes(m.id)).map(m=><option key={m.id} value={m.id}>{m.title}</option>)}</select></label><div className="project-controls"><button disabled={busy||!media} onClick={()=>void perform(async()=>{await request('/api/founder/projects/'+project.id,'PATCH',{mediaIds:[...(project.mediaIds??[]),media]});setMedia('')},'Archivo vinculado')}>Vincular</button><button onClick={onMedia}>Subir archivos al archivo privado <ArrowUpRight size={14}/></button></div></div>
   <div className="project-panel"><h3>Investigación y agentes</h3><p>Prepara un encargo público para FreeAI o revisa observaciones. No se enviará automáticamente el contenido de este proyecto.</p><button onClick={onAgents}>Abrir Agents / Manhattan <ArrowUpRight size={14}/></button></div>
  </>:<div className="project-panel"><h3>Selecciona un proyecto</h3><p>O crea uno nuevo sin necesidad de escribir una nota primero.</p></div>}
  </div></div></section>
}
