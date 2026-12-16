import { useMemo,useState } from 'react';
import { ArrowUpRight, BookOpen, CircleDot, Network } from 'lucide-react';
import type { JournalStoreState } from '../types';
import { publicChronicle } from '../lib/publicChronicle';
import type { ChronicleKind } from '../lib/publicChronicle';

const categories=[['all','All records'],['life','Life'],['dispatch','Dispatches'],['evidence','Evidence']] as const;
const types={life:{label:'Life note',icon:CircleDot},dispatch:{label:'Dispatch',icon:BookOpen},evidence:{label:'Evidence',icon:Network}};
export function PublicChronicle({store,availability}:{store:JournalStoreState;availability:'loading'|'available'|'unavailable'}){
  const records=useMemo(()=>publicChronicle(store),[store]);
  const [filter,setFilter]=useState<'all'|ChronicleKind>('all');
  const [descending,setDescending]=useState(false);
  const visible=records.filter(r=>filter==='all'||r.kind===filter);
  const ordered=descending?[...visible].reverse():visible;
  return <section id="chronicle-section" className="well-chronicle well-frame">
    <div className="well-section-heading"><div><span className="well-meta">Public record · the unfolding story</span><h2>One life, in chronology.</h2><p>Follow the released entries, dispatches and evidence through time. Publication dates and event dates remain distinct.</p></div><span className="well-meta">{availability==='available'?records.length+' public records':availability==='loading'?'Reading archive…':'Archive unavailable'}</span></div>
    <div className="well-chronicle-controls">
      <div role="group" aria-label="Record type">{categories.map(([id,label])=><button key={id} type="button" aria-pressed={filter===id} onClick={()=>setFilter(id)}>{label}</button>)}</div>
      <label>Order <select value={descending?'newest':'oldest'} onChange={e=>setDescending(e.target.value==='newest')}><option value="oldest">Oldest first</option><option value="newest">Newest first</option></select></label>
    </div>
    {availability==='loading'&&<p role="status" className="well-chronicle-empty">Reading the released archive…</p>}
    {availability==='unavailable'&&<p role="status" className="well-chronicle-empty">The public archive could not be read. No absence of activity is inferred.</p>}
    {availability==='available'&&!ordered.length&&<p className="well-chronicle-empty">No released records in this view yet. Private notes and drafts are not included.</p>}
    {availability==='available'&&<ol className="well-timeline">{ordered.map(r=>{const meta=types[r.kind];const Icon=meta.icon;const date=Date.parse(r.at);return <li key={r.id}><div className="well-timeline-date"><time dateTime={Number.isFinite(date)?r.at:undefined}>{Number.isFinite(date)?r.at.slice(0,10):'Undated'}</time><span className="well-meta">{r.dateType}</span></div><article className="well-timeline-artifact"><div className="well-meta well-timeline-type"><Icon size={15}/>{meta.label}<span>{r.status}</span></div><h3>{r.title}</h3><p>{r.excerpt}</p><a href={r.href}>Read record <ArrowUpRight size={14}/></a></article></li>})}</ol>}
  </section>;
}
