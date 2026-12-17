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
