import type { JournalStoreState } from '../types';
export type ChronicleKind='dispatch'|'life'|'evidence';
export type ChronicleRecord={id:string;kind:ChronicleKind;at:string;dateType:string;title:string;excerpt:string;status:string;href:string};
export function publicChronicle(store:JournalStoreState):ChronicleRecord[]{
  const records:ChronicleRecord[]=[];
  for(const article of store.articles??[]){
    if(!article.publishedAt||!article.slug)continue;
    records.push({id:'dispatch:'+article.id,kind:'dispatch',at:article.publishedAt,dateType:'Published',title:article.title,excerpt:article.excerpt,status:article.epistemic,href:'/?article='+encodeURIComponent(article.slug)+'#journal-section'});
  }
  for(const entry of store.journeyLogs??[]){
    if(entry.archivedAt||!entry.publishedAt||!entry.publicExcerpt?.trim())continue;
    records.push({id:'life:'+entry.id,kind:'life',at:entry.publishedAt,dateType:'Published',title:entry.date?'Life note · '+entry.date:'Life note',excerpt:entry.publicExcerpt,status:entry.epistemic,href:'#life-section'});
  }
  for(const node of store.graphNodes??[]){
    if(node.access!=='PUBLIC'||node.archivedAt||!node.eventTime)continue;
    records.push({id:'evidence:'+node.id,kind:'evidence',at:node.eventTime,dateType:node.eventTime===node.createdTime?'Recorded':'Event date',title:node.label,excerpt:node.summary,status:node.epistemic,href:'#evidence-graph-section'});
  }
  return records.sort((a,b)=>{
    const x=Date.parse(a.at),y=Date.parse(b.at);
    if(Number.isFinite(x)&&Number.isFinite(y))return x-y||a.id.localeCompare(b.id);
    if(Number.isFinite(x))return -1;
    if(Number.isFinite(y))return 1;
    return a.id.localeCompare(b.id);
  });
}
