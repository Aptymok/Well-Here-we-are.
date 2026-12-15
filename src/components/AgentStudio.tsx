import {useState} from 'react';
const agents=[
 ['Discovery Mesh','Find institutions, calls, events and relevant contacts.',27],
 ['The Curator','Organize creative work into editorial collections.',28],
 ['The Publisher','Prepare platform-specific drafts and track publication.',29],
 ['Connections','Propose evidence-linked relationships for review.',30],
 ['Manhattan Navigator','Identify feasible routes to New York.',31]
] as const;
export function AgentStudio({refresh}:{refresh:()=>Promise<void>}){
 const [selected,setSelected]=useState<string>(agents[0][0]),[brief,setBrief]=useState(''),[status,setStatus]=useState(''),[busy,setBusy]=useState(false);
 async function save(){setBusy(true);setStatus('');try{const r=await fetch('/api/founder/notes',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text:'Agent brief: '+selected+'\n'+brief.trim()})});if(!r.ok)throw Error('Could not save brief');await refresh();setBrief('');setStatus('Private brief saved. Agent execution not connected.')}catch(e){setStatus(e instanceof Error?e.message:'Save failed')}finally{setBusy(false)}}
 return <section className="space-y-6"><header><p className="uppercase tracking-widest text-xs">Private studio / Manhattan</p><h2 className="font-display text-5xl">The agents.</h2><p>Prepare work for Frictionaut. Execution and external publishing are not connected yet.</p></header><div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{agents.map(([name,description,n])=><button type="button" key={name} onClick={()=>setSelected(name)} aria-pressed={selected===name} className={'text-left border p-2 '+(selected===name?'border-amber-700':'border-stone-300')}><img className="w-full aspect-video object-cover" loading="lazy" src={'/images/Designer%20('+n+').png'} alt=""/><h3 className="text-2xl mt-2">{name}</h3><p>{description}</p><small>Runtime not connected</small></button>)}</div><form className="space-y-3" onSubmit={e=>{e.preventDefault();void save()}}><h3 className="text-2xl">{selected} / Work brief</h3><textarea className="w-full border p-3" rows={5} required maxLength={1900} value={brief} onChange={e=>setBrief(e.target.value)} placeholder="Objective, evidence, constraints and expected result"/><button disabled={busy||!brief.trim()} className="border px-5 py-2" type="submit">Save private brief</button><p role="status">{status}</p></form></section>
}
