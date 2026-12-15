import { useEffect,useState } from 'react';
import { ImagePlus,LockKeyhole,RefreshCw } from 'lucide-react';
import { DAILY_TAG_LABELS } from '../lib/daily-field';
import type { DailyField as Field,DailyMode,DailyTag } from '../lib/daily-field';
import './DailyField.css';
type ImportImage={title:string;caption:string;sourceName:string;tags:DailyTag[];data:string};
async function request(mode:DailyMode,count:number):Promise<Field>{
  const r=await fetch('/api/daily-field?mode='+mode+'&count='+count,{cache:'no-store'});
  if(!r.ok)throw Error('No se pudo recuperar la colección privada.');return r.json();
}
async function importOne(image:ImportImage){
  const r=await fetch('/api/daily-field/images',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(image)});
  if(!r.ok)throw Error((await r.json().catch(()=>({}))).error||'No se pudo importar la imagen.');
}
async function fileImage(file:File):Promise<ImportImage>{
  const bitmap=await createImageBitmap(file);
  try{
    const canvas=document.createElement('canvas'),ratio=Math.min(1,1536/Math.max(bitmap.width,bitmap.height));
    canvas.width=Math.max(1,Math.round(bitmap.width*ratio));canvas.height=Math.max(1,Math.round(bitmap.height*ratio));
    const ctx=canvas.getContext('2d');if(!ctx)throw Error('No se pudo preparar la imagen.');
    ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
    for(const quality of [.92,.83,.72]){
      const url=canvas.toDataURL('image/webp',quality),data=url.split(',')[1];
      if(data.length<=1_300_000)return {title:file.name.replace(/\.[^.]+$/,''),caption:'Interpretación visual de la colección personal.',sourceName:file.name,tags:[],data};
    }
    throw Error('La imagen excede el tamaño permitido.');
  }finally{bitmap.close();}
}
export function DailyField({revision}:{revision:number}){
  const [mode,setMode]=useState<DailyMode>('contextual'),[count,setCount]=useState(2),[field,setField]=useState<Field|null>(null),[error,setError]=useState(''),[message,setMessage]=useState(''),[busy,setBusy]=useState(false),[showImport,setShowImport]=useState(false),[nonce,refresh]=useState(0);
  useEffect(()=>{let active=true;setError('');const load=()=>request(mode,count).then(x=>{if(active){setField(x);setError('')}}).catch(e=>{if(active){setField(null);setError(e.message)}});void load();const timer=window.setInterval(()=>{if(document.visibilityState==='visible')void load()},60_000);return()=>{active=false;window.clearInterval(timer)};},[mode,count,revision,nonce]);
  async function upload(files:FileList|null){
    if(!files?.length)return;setBusy(true);setError('');setMessage('');
    let done=0;
    try{
      for(const file of Array.from(files)){
        if(file.name.endsWith('.json')){
          if(file.size>60_000_000)throw Error('El paquete excede el tamaño permitido.');
          const pack=JSON.parse(await file.text());
          if(pack.format!=='WHA_DAILY_FIELD_V1'||!Array.isArray(pack.images)||pack.images.length>200)throw Error('Paquete no reconocido.');
          for(const image of pack.images){await importOne(image);done++;setMessage(done+' imágenes procesadas.');}
        }else{await importOne(await fileImage(file));done++;setMessage(done+' imágenes procesadas.');}
      }
    }catch(e){setError((e as Error).message+' ('+done+' procesadas.)');}finally{setBusy(false);refresh(x=>x+1);}
  }
  return <section className="daily-field" aria-label="The Daily Field">
    <header><div><div className="wha-kicker"><LockKeyhole size={12}/> THE DAILY FIELD · {field?.date||'Colección privada'}</div><h3>Manhattan, <em>another day.</em></h3></div><div className="daily-actions"><button className="wha-btn quiet" onClick={()=>setShowImport(x=>!x)}><ImagePlus size={14}/> Colección</button><button className="wha-btn quiet" aria-label="Actualizar imágenes" onClick={()=>refresh(x=>x+1)}><RefreshCw size={14}/></button></div></header>
    <div className="daily-setting"><div className="daily-mode" role="group" aria-label="Selección"><button aria-pressed={mode==='contextual'} onClick={()=>setMode('contextual')}>Contextual</button><button aria-pressed={mode==='random'} onClick={()=>setMode('random')}>Diaria</button><button aria-pressed={mode==='temporal'} onClick={()=>setMode('temporal')}>Temporal</button></div><div className="daily-mode" role="group" aria-label="Cantidad de imágenes"><button aria-pressed={count===1} onClick={()=>setCount(1)}>1 imagen</button><button aria-pressed={count===2} onClick={()=>setCount(2)}>2 imágenes</button></div></div>
    {field?.images.length?<div className={'daily-images '+(field.images.length===1?'one':'')}>{field.images.map(img=><figure key={img.id}><img src={img.url} alt={img.caption||img.title}/><figcaption><h4>{img.title}</h4><p>{img.caption}</p><small>{img.tags.map(t=>DAILY_TAG_LABELS[t]).join(' · ')||'Colección personal'}</small></figcaption></figure>)}</div>:<div className="daily-empty">{field?'La colección aún no tiene imágenes. Importa el paquete privado o tus imágenes.':'Leyendo colección privada…'}</div>}
    <p className="daily-reason">{field?.reason||'No se infiere el estado emocional del fundador.'} <span>Interpretación artística · no evidencia documental.</span></p>
    {(showImport||field?.total===0)&&<div className="daily-import"><label>Importar paquete Daily Field o imágenes propias<input type="file" accept=".json,image/png,image/jpeg,image/webp" multiple disabled={busy} onChange={e=>{const files=e.currentTarget.files;void upload(files);e.currentTarget.value=''}}/></label><small>{field?.total??0} imágenes guardadas · privadas · originales permanecen en Drive.</small></div>}
    {message&&<p role="status" className="daily-reason">{message}</p>}{error&&<p role="alert" className="wha-alert">{error}</p>}
  </section>;
}
