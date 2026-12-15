import crypto from 'node:crypto';
import type { Express } from 'express';
import { Archive, WriteConflict } from './persistence.ts';
import { DAILY_TAGS, chooseDailyField } from './src/lib/daily-field.ts';
import type { DailyImage,DailyMode,DailyTag } from './src/lib/daily-field.ts';
import type { CommandState } from './src/types.ts';

type DailyArchive={images:DailyImage[]};
const max=500,limit=1_000_000;
const clean=(v:unknown,n:number)=>typeof v==='string'?v.trim().slice(0,n):'';
const imageMime=(b:Buffer)=>{
  if(b.length<12)return null;
  if(b.subarray(0,4).toString()==='RIFF'&&b.subarray(8,12).toString()==='WEBP')return 'image/webp';
  if(b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))return 'image/png';
  if(b[0]===255&&b[1]===216&&b[2]===255)return 'image/jpeg';
  return null;
};
export function registerDailyFieldRoutes(app:Express,archive:Archive){
  const load=()=>archive.read<DailyArchive>('daily-field',()=>({images:[]}),(value:any)=>{
    if(!value||!Array.isArray(value.images)||!value.images.every((im:any)=>/^[a-f0-9]{64}$/.test(im.id)&&Array.isArray(im.tags)&&typeof im.title==='string'))throw Error('Invalid Daily Field archive.');
    return value;
  });
  app.get('/api/daily-field',async(req,res)=>{
    const store=await load();
    let commands:CommandState|null=null;
    const mode:DailyMode=['random','temporal','contextual'].includes(String(req.query.mode))?req.query.mode as DailyMode:'contextual';
    if(mode==='contextual'){
      commands=await archive.read<CommandState>('command-store',()=>({actions:[],decisions:[],returns:[],operations:[]}),(v:any)=>{if(!v||!Array.isArray(v.actions))throw Error('Invalid command archive');return v});
    }
    res.json(chooseDailyField(store.images,mode,commands?.actions??[],new Date(),req.query.count==='1'?1:2));
  });
  app.get('/api/daily-field/image/:id',async(req,res)=>{
    const id=String(req.params.id);
    if(!/^[a-f0-9]{64}$/.test(id))return res.status(404).end();
    const image=(await load()).images.find(x=>x.id===id);
    if(!image)return res.status(404).end();
    const bytes=await archive.getAsset('daily-field/'+id);
    if(!bytes||crypto.createHash('sha256').update(bytes).digest('hex')!==id)return res.status(503).json({error:'No se pudo verificar el archivo artístico.'});
    res.setHeader('Content-Disposition','inline');return res.type(image.mimeType).send(bytes);
  });
  app.post('/api/daily-field/images',async(req,res)=>{
    if(req.get('Sec-Fetch-Site')==='cross-site'||!req.is('application/json'))return res.status(403).json({error:'Importación no autorizada.'});
    const b64=clean(req.body?.data,1_400_000);
    if(!b64||!(/^[A-Za-z0-9+/]+={0,2}$/).test(b64))return res.status(400).json({error:'Imagen inválida.'});
    const bytes=Buffer.from(b64,'base64'),mimeType=imageMime(bytes);
    if(!mimeType||bytes.length>limit)return res.status(413).json({error:'Usa una imagen WebP, JPEG o PNG de hasta 1 MB.'});
    const title=clean(req.body?.title,140),caption=clean(req.body?.caption,300),sourceName=clean(req.body?.sourceName,150);
    if(!title||!sourceName)return res.status(400).json({error:'La imagen requiere título y nombre de origen.'});
    const tags:DailyTag[]=Array.isArray(req.body?.tags)?Array.from(new Set(req.body.tags.filter((x:unknown)=>DAILY_TAGS.includes(x as DailyTag)))) as DailyTag[]:[];
    const id=crypto.createHash('sha256').update(bytes).digest('hex');
    const image:DailyImage={id,title,caption,tags,url:'/api/daily-field/image/'+id,mimeType,sourceName,origin:'ARTISTIC_INTERPRETATION',addedAt:new Date().toISOString()};
    // Content-addressed asset; retry a revision conflict without duplicating content.
    for(let i=0;i<4;i++){
      const state=await load(),found=state.images.find(x=>x.id===id);
      if(found)return res.status(200).json({image:found,idempotent:true});
      if(state.images.length>=max)return res.status(409).json({error:'La colección alcanzó su límite.'});
      await archive.putAsset('daily-field/'+id,bytes);state.images.push(image);
      try{await archive.save('daily-field',state);return res.status(201).json({image});}
      catch(error){if(!(error instanceof WriteConflict))throw error;}
    }
    return res.status(409).json({error:'La colección cambió. Intenta de nuevo.'});
  });
}
