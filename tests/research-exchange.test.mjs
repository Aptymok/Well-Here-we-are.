import assert from 'node:assert/strict';
import {createResearchExchange} from '../server-research.ts';
let data={actions:[],decisions:[],returns:[],operations:[],agentDesk:{runs:[
 {id:'public',origin:'on-demand',status:'CANDIDATE',result:{text:'public observation',sources:[{title:'fixture',uri:'https://example.org/public'}]}},
 {id:'secret',origin:'manual',status:'CANDIDATE',result:{text:'PRIVATE',sources:[{title:'fixture',uri:'https://example.org/private'}]}}
]}};
const archive={read:async()=>structuredClone(data),save:async(_k,v)=>{data=structuredClone(v)}};
const exchange=createResearchExchange(archive);
const handlers=new Map();const app={get:(p,h)=>handlers.set('GET '+p,h),post:(p,h)=>handlers.set('POST '+p,h)};
exchange.register(app);
async function invoke(m,p,body={}){let status=200,payload;const req={method:m,body,is:()=>true,get:()=>undefined};const res={setHeader(){},status(n){status=n;return this},json(v){payload=v;return this}};await handlers.get(m+' '+p)(req,res);return{status,payload}}
assert.deepEqual(await exchange.listPackets(),[]);
assert.equal((await invoke('POST','/api/research/release',{runId:'public'})).status,400);
assert.equal((await invoke('POST','/api/research/release',{runId:'secret',confirmed:true})).status,400);
const released=(await invoke('POST','/api/research/release',{runId:'public',confirmed:true})).payload.packet;
assert.equal((await exchange.listPackets()).length,1);assert.equal((await exchange.listPackets())[0].content,'public observation');
assert.equal((await invoke('POST','/api/research/release',{runId:'public',confirmed:true})).payload.packet.id,released.id);
const input={requestId:'e52417fe-9e9a-4f2e-a035-5eea37c458ec',packetId:released.id,title:'Candidate',question:'Question',analysis:'Analysis',limitations:'Limit',returnPlan:'Compare',sources:[{title:'Source',uri:'https://example.org/public'}],institutionalRef:'declared'};
const receipt=await exchange.submit(input);assert.equal(receipt.status,'saved_for_review');assert.equal(receipt.published,false);
assert.equal((await exchange.submit(input)).id,receipt.id);
await assert.rejects(()=>exchange.submit({...input,analysis:'different'}));
await assert.rejects(()=>exchange.submit({...input,requestId:'e52417fe-9e9a-4f2e-a035-5eea37c458ed',sources:[{title:'x',uri:'http://example.org'}]}));
assert.equal((await invoke('GET','/api/research/state')).payload.candidates[0].epistemic,'DECLARED');
await invoke('POST','/api/research/revoke',{id:released.id});assert.deepEqual(await exchange.listPackets(),[]);
await assert.rejects(()=>exchange.submit({...input,requestId:'e52417fe-9e9a-4f2e-a035-5eea37c458ef'}));
console.log('PASS: explicit release, private-run exclusion, idempotent candidate, source validation, revocation, no automatic publication');

const reviewId='e52417fe-9e9a-4f2e-a035-5eea37c458ee';
const review={id:receipt.id,requestId:reviewId,decision:'NEEDS_EVIDENCE',note:'Require independent closure data'};
assert.equal((await invoke('POST','/api/research/review',{...review,note:''})).status,400);
assert.equal((await invoke('POST','/api/research/review',{...review,decision:'VALIDATED'})).status,400);
assert.equal((await invoke('POST','/api/research/review',review)).payload.existing,false);
assert.equal((await invoke('POST','/api/research/review',review)).payload.existing,true);
assert.equal((await invoke('POST','/api/research/review',{...review,note:'Changed'})).status,400);
assert.equal((await invoke('POST','/api/research/review',{...review,requestId:'e52417fe-9e9a-4f2e-a035-5eea37c458ef',decision:'DEVELOP',note:'Closure data located'})).status,200);
const saved=(await invoke('GET','/api/research/state')).payload.candidates[0];
assert.deepEqual(saved.reviews.map(x=>x.decision),['NEEDS_EVIDENCE','DEVELOP']);
assert.equal(saved.epistemic,'DECLARED');
assert.equal(saved.digest,receipt.digest);
assert.equal((await exchange.submit(input)).id,receipt.id);
assert.deepEqual(await exchange.listPackets(),[]);
assert.equal(data.actions.length,0);
assert.equal(data.returns.length,0);
assert.equal(data.operations.length,0);
console.log('PASS: private editorial review, append-only history, stable retry, no validation, no institutional RETURN or publication.');

const fakeKey='fixture-token-never-network';
process.env.FREEAI_API_KEY=fakeKey;
let calls=0;
const fakeExchange=createResearchExchange(archive,async (packet,_fetcher,model)=>{
 calls++;assert.equal(packet.content,'public observation');assert.equal(Object.keys(packet).sort().join(','),'content,sources');assert(!JSON.stringify(packet).includes('PRIVATE'));
 return {analysis:'Candidate only',reportedModel:'fixture-model',requestedModel:model};
});
fakeExchange.register(app);
const fresh=(await invoke('POST','/api/research/release',{runId:'public',confirmed:true})).payload.packet;
const body={packetId:fresh.id,requestId:'9f8f19e0-c6ef-4ce0-a3ec-8000b08012ac',confirmed:true};
assert.equal((await invoke('POST','/api/research/freeai',{...body,confirmed:false})).status,400);
assert.equal((await invoke('POST','/api/research/freeai',{...body,packetId:released.id})).status,400);
assert.equal((await invoke('POST','/api/research/freeai',{...body,model:'arbitrary'})).status,400);
assert.equal(calls,0);
const f=(await invoke('POST','/api/research/freeai',body)).payload;
assert.equal(f.published,false);
assert.equal((await invoke('POST','/api/research/freeai',{...body,model:'nemotron-3.5-lightning-free'})).status,409);
assert.equal((await invoke('POST','/api/research/freeai',body)).payload.id,f.id);assert.equal(calls,1);
assert.equal(data.researchExchange.candidates.find(c=>c.id===f.id).epistemic,'DECLARED');
assert.equal(data.researchExchange.candidates.find(c=>c.id===f.id).origin,'FREEAI_PUBLIC_PACKET');
assert.equal(data.returns.length,0);
const {analyzePublicPacket}=await import('../server-freeai.ts');
const called=await analyzePublicPacket({content:'Synthetic fixture',sources:[{title:'Fixture',uri:'https://example.org'}]},async(url,init)=>{
 assert.equal(url,'https://www.freeai.com/api/v1/chat/completions');
 assert.equal(init.headers.Authorization,'Bearer '+fakeKey);
 const request=JSON.parse(init.body);assert.equal(request.model,'auto/coding:free');assert(!init.body.includes(fakeKey));assert(request.messages[0].content.includes('Synthetic fixture'));
 return new Response(JSON.stringify({model:'fixture-model',choices:[{message:{content:'Fixture output'}}]}));
});
assert.equal(called.reportedModel,'fixture-model');assert.equal(called.analysis,'Fixture output');
await assert.rejects(()=>analyzePublicPacket({content:'fixture',sources:[]},async()=>new Response('',{status:429})),/HTTP 429/);
await assert.rejects(()=>analyzePublicPacket({content:'fixture',sources:[]},async()=>new Response('do not expose secret payload',{status:401})),/HTTP 401: Credencial rechazada/);
const {probeFreeAi,analyzePublicBrief}=await import('../server-freeai.ts');
const probe=await probeFreeAi('nemotron-3.5-lightning-free',async(_url,init)=>{const r=JSON.parse(init.body);assert.equal(r.model,'nemotron-3.5-lightning-free');assert(r.messages[0].content.includes('WELL public connectivity test. No personal data.'));assert.equal(r.messages.length,1);assert.equal(r.max_tokens,undefined);return new Response(JSON.stringify({model:'actual-model',choices:[{message:{content:'OK'}}]}));});
assert.equal(probe.reportedModel,'actual-model');
const briefResult=await analyzePublicBrief('public-only','nemotron-3.5-lightning-free',async(_url,init)=>{assert.equal(JSON.parse(init.body).model,'nemotron-3.5-lightning-free');return new Response(JSON.stringify({model:'actual-model',choices:[{message:{content:'Output'}}]}));});
assert.deepEqual(briefResult.sources,[]);assert.equal(briefResult.reportedModel,'actual-model');
await assert.rejects(()=>probeFreeAi('arbitrary',async()=>{throw Error('must never call')}));
delete process.env.FREEAI_API_KEY;
await assert.rejects(()=>analyzePublicPacket({content:'fixture',sources:[]},async()=>{throw Error('must not call')}));
console.log('PASS: FreeAI explicit consent, released-only boundary, idempotent receipt, provider request fixture, blocked token and provider failure');
