import crypto from 'node:crypto';
import type {Express,Request,Response} from 'express';
import {Archive,WriteConflict} from './persistence.ts';
import {analyzePublicPacket,freeAiConfigured,freeAiModels,defaultFreeAiModel,validFreeAiModel,probeFreeAi,freeAiErrorMessage} from './server-freeai.ts';
type Source={title:string;uri:string};
type Packet={id:string;runId:string;variant?:'baseline'|'contrast';title:string;content:string;sources:Source[];createdAt:string;digest:string;revokedAt?:string};
type Review={id:string;decision:'DEVELOP'|'NEEDS_EVIDENCE'|'ARCHIVE';note:string;at:string};
type Candidate={id:string;requestId:string;packetId?:string;title:string;question:string;analysis:string;limitations:string;returnPlan:string;sources:Source[];institutionalRef?:string;createdAt:string;digest:string;epistemic:'DECLARED';reviews?:Review[];origin?:'FREEAI_PUBLIC_PACKET';requestedModel?:string;reportedModel?:string;};
type Exchange={packets:Packet[];candidates:Candidate[]};
type State={actions:unknown[];decisions:unknown[];returns:unknown[];operations:unknown[];agentDesk?:{runs:{id:string;origin:string;status:string;contrast?:{text:string;sources:Source[]};contrastStatus?:string;result?:{text:string;sources:Source[]}}[]};researchExchange?:Exchange};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const text=(v:unknown,max:number)=>typeof v==='string'?v.trim().slice(0,max):'';
const digest=(v:unknown)=>crypto.createHash('sha256').update(JSON.stringify(v)).digest('hex');
const now=()=>new Date().toISOString();
function sources(v:unknown):Source[]{
 if(!Array.isArray(v)||v.length<1||v.length>20)throw Error('One to twenty traceable public sources required.');
 return v.map(x=>{const u=new URL(text(x?.uri,2000));if(u.protocol!=='https:'||u.username||u.password||!x?.title)throw Error('Public HTTPS source required');return{title:text(x.title,240),uri:u.href}});
}
export const researchMcpTools=[
 {name:'research_packets',description:'Read only public-source research packets explicitly released by the founder for external agents. Never returns private journal or unshared runs.',inputSchema:{type:'object',properties:{},additionalProperties:false},annotations:{readOnlyHint:true}},
 {name:'submit_research_candidate',description:'File private unverified research (or a response to a released packet) for founder review. Institutional reference is a declared reference, not an independently validated receipt. Never publishes, adopts, or executes SFI.',inputSchema:{type:'object',properties:{requestId:{type:'string',description:'Stable UUID for retry idempotency'},packetId:{type:'string',description:'Optional released packet ID'},title:{type:'string',maxLength:140},question:{type:'string',maxLength:600},analysis:{type:'string',maxLength:14000},limitations:{type:'string',maxLength:3000},returnPlan:{type:'string',maxLength:2000},institutionalRef:{type:'string',maxLength:500},sources:{type:'array',minItems:1,maxItems:20,items:{type:'object',properties:{title:{type:'string'},uri:{type:'string'}},required:['title','uri'],additionalProperties:false}}},required:['requestId','title','question','analysis','limitations','returnPlan','sources'],additionalProperties:false},annotations:{readOnlyHint:false,destructiveHint:false,idempotentHint:true}}
];
export function createResearchExchange(archive:Archive,freeAiAnalyze=analyzePublicPacket){
 const load=()=>archive.read<State>('command-store',()=>({actions:[],decisions:[],returns:[],operations:[]}),v=>{const s=v as State;if(!s||!Array.isArray(s.actions)||!Array.isArray(s.decisions)||!Array.isArray(s.returns)||!Array.isArray(s.operations))throw Error('Invalid command archive');if(s.researchExchange&&(!Array.isArray(s.researchExchange.packets)||!Array.isArray(s.researchExchange.candidates)))throw Error('Invalid exchange');return s});
 const get=(s:State)=>s.researchExchange??(s.researchExchange={packets:[],candidates:[]});
 async function update<T>(fn:(s:State,e:Exchange)=>T){for(let i=0;i<5;i++){const s=await load();const r=fn(s,get(s));try{await archive.save('command-store',s);return r}catch(e){if(!(e instanceof WriteConflict)||i===4)throw e}}throw Error('Conflict')}
 async function listPackets(){return get(await load()).packets.filter(p=>!p.revokedAt).slice(0,50)}
 async function submit(input:any){
  if(!input||typeof input.requestId!=='string'||!uuid.test(input.requestId))throw Error('Stable request UUID required');
  const content={packetId:text(input.packetId,100)||undefined,title:text(input.title,140),question:text(input.question,600),analysis:text(input.analysis,14000),limitations:text(input.limitations,3000),returnPlan:text(input.returnPlan,2000),sources:sources(input.sources),institutionalRef:text(input.institutionalRef,500)||undefined};
  if(!content.title||!content.question||!content.analysis||!content.limitations||!content.returnPlan)throw Error('Title, question, analysis, limits and RETURN plan required');
  const hash=digest(content);
  return update((_s,e)=>{
   const prior=e.candidates.find(x=>x.requestId===input.requestId);if(prior){if(prior.digest!==hash)throw Error('Request ID conflict');return{id:prior.id,digest:prior.digest,status:'saved_for_review',published:false,existing:true}}
   if(content.packetId&&!e.packets.some(p=>p.id===content.packetId&&!p.revokedAt))throw Error('Released packet not found');
   if(e.candidates.length>=500)throw Error('Inbox capacity reached');
   const record:Candidate={id:crypto.randomUUID(),requestId:input.requestId,...content,createdAt:now(),digest:hash,epistemic:'DECLARED'};
   e.candidates.unshift(record);return{id:record.id,digest:hash,status:'saved_for_review',published:false,existing:false};
  });
 }
 function register(app:Express){
  const wrap=(fn:(req:Request,res:Response)=>Promise<unknown>)=>async(req:Request,res:Response)=>{res.setHeader('Cache-Control','no-store');if(req.get('Sec-Fetch-Site')==='cross-site')return res.status(403).json({error:'Cross-origin request denied'});if(req.method==='POST'&&!req.is('application/json'))return res.status(415).json({error:'JSON required'});try{await fn(req,res)}catch(e){if(!res.headersSent)res.status(e instanceof WriteConflict?409:400).json({error:'Exchange operation rejected or not persisted.'})}};
  app.get('/api/research/state',wrap(async(_req,res)=>{const s=await load();return res.json({freeAiConfigured:freeAiConfigured(),freeAiModels,packets:get(s).packets,candidates:get(s).candidates,eligibleRuns:(s.agentDesk?.runs||[]).filter(r=>r.origin!=='manual'&&['daily','on-demand'].includes(r.origin)&&r.status==='CANDIDATE'&&r.result?.sources?.length).map(r=>({id:r.id,text:r.result!.text,sources:r.result!.sources,contrast:r.contrastStatus==='COMPLETE'?r.contrast:undefined}))})}));
  app.post('/api/research/release',wrap(async(req,res)=>{
   if(req.body?.confirmed!==true)return res.status(400).json({error:'Explicit release confirmation required'});
   const id=text(req.body?.runId,100);const variant: 'contrast'|'baseline'=req.body?.includeContrast===true?'contrast':'baseline';
   const packet=await update((s,e)=>{
    const prior=e.packets.find(p=>p.runId===id&&(p.variant||'baseline')===variant&&!p.revokedAt);if(prior)return prior;
    const run=s.agentDesk?.runs.find(r=>r.id===id&&['daily','on-demand'].includes(r.origin)&&r.status==='CANDIDATE');if(!run?.result)throw Error('Only completed public-source observations may be released');
    if(e.packets.length>=500)throw Error('Packet archive full');
    if(variant==='contrast'&&(!run.contrast||run.contrastStatus!=='COMPLETE'))throw Error('Completed contrast required');
    const base={runId:id,variant,title:variant==='contrast'?'Manhattan · NYC 311 temporal contrast':'Manhattan · NYC 311 observation',content:text(run.result.text+(variant==='contrast'?'\n\n'+run.contrast!.text:''),24000),sources:sources([...run.result.sources,...(variant==='contrast'?run.contrast!.sources:[])])};
    const p:Packet={id:crypto.randomUUID(),...base,createdAt:now(),digest:digest(base)};e.packets.unshift(p);return p;
   });return res.json({packet});
  }));
  app.post('/api/research/revoke',wrap(async(req,res)=>{const id=text(req.body?.id,100);const r=await update((_s,e)=>{const p=e.packets.find(x=>x.id===id);if(!p)throw Error('Packet missing');p.revokedAt??=now();return{revoked:true}});return res.json(r)}));
  // The founder explicitly authorizes a separate external disclosure of an already released public packet.
  // This route is not exposed over MCP; no arbitrary prompts or private archive contents are forwarded.
  app.post('/api/research/freeai-probe',wrap(async(req,res)=>{
   const model=req.body?.model;
   if(!validFreeAiModel(model))return res.status(400).json({error:'Modelo no disponible'});
   if(!freeAiConfigured())return res.status(409).json({error:'Falta configurar FreeAI'});
   try{return res.json(await probeFreeAi(model))}catch(e){return res.status(502).json({error:freeAiErrorMessage(e)})}
  }));
  app.post('/api/research/freeai',wrap(async(req,res)=>{
   const {packetId,requestId,confirmed,model=defaultFreeAiModel}=req.body||{};
   if(!validFreeAiModel(model))return res.status(400).json({error:"Modelo no disponible"});
   if(confirmed!==true||typeof packetId!=='string'||!uuid.test(packetId)||typeof requestId!=='string'||!uuid.test(requestId))return res.status(400).json({error:'Explicit FreeAI consent and valid packet/request IDs required'});
   const before=get(await load());
   const prior=before.candidates.find(c=>c.requestId===requestId);
   if(prior){if(prior.packetId!==packetId||prior.origin!=='FREEAI_PUBLIC_PACKET'||(prior.requestedModel||defaultFreeAiModel)!==model)return res.status(409).json({error:'Request ID conflict'});return res.json({id:prior.id,existing:true,published:false});}
   const packet=before.packets.find(p=>p.id===packetId&&!p.revokedAt);
   if(!packet)return res.status(400).json({error:'Active founder-released public packet required'});
   if(!freeAiConfigured())return res.status(409).json({error:'FreeAI API token not configured'});
   if(before.candidates.length>=500)return res.status(409).json({error:'Archivo lleno'});
   let result:Awaited<ReturnType<typeof analyzePublicPacket>>;try{result=await freeAiAnalyze({content:packet.content,sources:packet.sources},fetch,model)}catch(e){return res.status(502).json({error:freeAiErrorMessage(e)})}
   const receipt=await update((_s,e)=>{
    const existing=e.candidates.find(c=>c.requestId===requestId);
    if(existing){if(existing.packetId!==packetId||existing.origin!=='FREEAI_PUBLIC_PACKET'||(existing.requestedModel||defaultFreeAiModel)!==model)throw Error('Request conflict');return{id:existing.id,existing:true,published:false};}
    if(!e.packets.some(p=>p.id===packetId&&!p.revokedAt)||e.candidates.length>=500)throw Error('Packet revoked or inbox full');
    const content={packetId,title:'FreeAI · '+packet.title,question:'¿Qué hipótesis y contraste justifican estas observaciones?',analysis:'Modelo solicitado: '+result.requestedModel+'; modelo reportado: '+result.reportedModel+'.\n\n'+result.analysis,limitations:'Interpretación generada por un proveedor externo; no realizó una observación independiente ni verificó fuentes. Las fuentes corresponden al paquete original.',returnPlan:'Verificar la interpretación contra los datos originales, contrastar una hipótesis y documentar evidencia independiente.',sources:packet.sources};
    const c:Candidate={id:crypto.randomUUID(),requestId,...content,digest:digest(content),createdAt:now(),epistemic:'DECLARED',origin:'FREEAI_PUBLIC_PACKET',requestedModel:result.requestedModel,reportedModel:result.reportedModel};
    e.candidates.unshift(c);return{id:c.id,existing:false,published:false};
   });
   return res.json(receipt);
  }));
  // Editorial disposition is founder-only and append-only. It is not an institutional RETURN.
  app.post('/api/research/review',wrap(async(req,res)=>{
   const {id,requestId,decision}=req.body||{};
   if(typeof id!=='string'||!uuid.test(id)||typeof requestId!=='string'||!uuid.test(requestId)||!['DEVELOP','NEEDS_EVIDENCE','ARCHIVE'].includes(decision))return res.status(400).json({error:'Candidate, review UUID and valid editorial decision required'});
   const note=typeof req.body?.note==='string'?req.body.note.trim():'';
   if(!note||note.length>2000)return res.status(400).json({error:'Review reason required (up to 2000 characters)'});
   const result=await update((_s,e)=>{
    const c=e.candidates.find(x=>x.id===id);if(!c)throw Error('Candidate missing');
    const reviews=c.reviews??(c.reviews=[]);
    const prior=reviews.find(x=>x.id===requestId);
    if(prior){if(prior.decision!==decision||prior.note!==note)throw Error('Review ID conflict');return{review:prior,existing:true};}
    if(reviews.length>=100)throw Error('Review archive full');
    const review:Review={id:requestId,decision,note,at:now()};
    reviews.push(review);return{review,existing:false};
   });
   return res.json(result);
  }));
  // Same bounded validator as MCP. Owner can import a result without a connected MCP client.
  app.post('/api/research/inbox',wrap(async(req,res)=>res.json(await submit(req.body))));
 }
 return{listPackets,submit,register};
}
