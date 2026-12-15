export const DAILY_TAGS=['perspective','waiting','building','movement','opportunity','transition','reflection','interdependence','institution','unseen'] as const;
export type DailyTag=typeof DAILY_TAGS[number];
export type DailyMode='contextual'|'random'|'temporal';
export type DailyImage={id:string;title:string;caption:string;tags:DailyTag[];url:string;mimeType:string;sourceName:string;origin:'ARTISTIC_INTERPRETATION';addedAt:string};
export type DailyField={date:string;mode:DailyMode;reason:string;total:number;images:DailyImage[]};
export const DAILY_TAG_LABELS:Record<DailyTag,string>={perspective:'Perspectiva',waiting:'Espera',building:'Construcción',movement:'Movimiento',opportunity:'Oportunidad',transition:'Transición',reflection:'Reflexión',interdependence:'Interdependencia',institution:'Institución',unseen:'Trabajo invisible'};
export function dayContext(at=new Date()){
  const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Mexico_City',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',hourCycle:'h23'}).formatToParts(at);
  const p=Object.fromEntries(parts.map(x=>[x.type,x.value]));return {date:p.year+'-'+p.month+'-'+p.day,hour:Number(p.hour)};
}
export function chooseDailyField(images:DailyImage[],mode:DailyMode,actions:{status:string;due?:string;updatedAt?:string}[],at=new Date(),count=2):DailyField{
  const {date,hour}=dayContext(at);
  const ordinal=Math.floor(Date.parse(date)/86400000);
  const ordered=[...images].sort((a,b)=>a.id.localeCompare(b.id));
  let tags:DailyTag[]=[],reason='Rotación diaria de tu colección, sin interpretar tu estado personal.';
  if(mode==='contextual'){
    if(actions.some(a=>a.status==='BLOCKED'||(a.status==='OPEN'&&a.due&&a.due<date))){tags=['waiting','institution','transition'];reason='Hay acciones bloqueadas o vencidas. Selección editorial sobre espera y fricción registrada.';}
    else if(actions.some(a=>a.status==='DONE'&&a.updatedAt&&dayContext(new Date(a.updatedAt)).date===date)){tags=['opportunity','reflection','perspective'];reason='Hay acciones concluidas hoy. Selección editorial sobre avance y perspectiva.';}
    else if(actions.some(a=>a.status==='OPEN')){tags=['building','movement','unseen'];reason='Hay acciones abiertas. Selección editorial sobre construcción y trabajo cotidiano.';}
    else reason='No hay fricción operativa registrada que justifique una selección contextual; se utiliza rotación diaria.';
  }else if(mode==='temporal'){
    tags=hour<12?['perspective','opportunity','building']:hour<18?['movement','interdependence','institution']:['reflection','transition','unseen'];
    reason=hour<12?'Inicio del día · perspectiva y posibilidad.':hour<18?'Transcurso del día · movimiento y trabajo.':'Cierre del día · reflexión y transición.';
  }
  const pool=ordered.filter(im=>im.tags.some(tag=>tags.includes(tag)));
  const selected:DailyImage[]=[];
  if(ordered.length){
    const primary=pool.length?pool:ordered;
    if(tags.length&&!pool.length)reason+=' No hay imágenes con esa categoría; se utiliza rotación.';
    selected.push(primary[ordinal%primary.length]);
    if(count>1&&ordered.length>1){const remaining=ordered.filter(x=>x.id!==selected[0].id);selected.push(remaining[(ordinal+Math.floor(remaining.length/2))%remaining.length]);}
  }
  return {date,mode,reason,total:ordered.length,images:selected};
}
