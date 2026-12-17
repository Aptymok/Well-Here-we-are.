
import assert from 'node:assert/strict';
import {registerAgentRoutes,scanManhattan} from '../server-agents.ts';
let data={actions:[],decisions:[],returns:[],operations:[]};
const archive={read:async()=>structuredClone(data),save:async(_k,value)=>{data=structuredClone(value)}};
let calls=0,configured=true,fail=false;
const options={archive,configured:()=>configured,dailyScan:async()=>{calls++;return {text:'fixture daily observation',sources:[]}},generate:async()=>{calls++;if(fail)throw Error('fixture');return {text:'fixture candidate',sources:[{title:'fixture',uri:'https://example.org/'}]}}};
const handlers=new Map();const app={get:(p,h)=>handlers.set('GET '+p,h),post:(p,h)=>handlers.set('POST '+p,h)};
registerAgentRoutes(app,options,'private');registerAgentRoutes(app,options,'schedule');
async function invoke(method,path,body={},headers={}){let status=200,payload;const req={method,body,is:()=>true,get:n=>headers[n]};const res={status(n){status=n;return this},json(j){payload=j;return this},setHeader(){}};await handlers.get(method+' '+path)(req,res);return {status,payload}}
const id='d52417fe-9e9a-4f2e-a035-5eea37c458ec';
assert.equal((await invoke('POST','/api/agents/run',{id,role:'manhattan',brief:'test'})).status,400);
assert.equal((await invoke('POST','/api/agents/run',{id,role:'manhattan',brief:'test',consent:true})).payload.run.status,'CANDIDATE');
assert.equal((await invoke('POST','/api/agents/run',{id,role:'manhattan',brief:'test',consent:true})).payload.existing,true);assert.equal(calls,1);
assert.equal((await invoke('POST','/api/agents/review',{id,decision:'KEEP'})).payload.run.review.decision,'KEEP');
assert.equal((await invoke('GET','/api/agents/cron')).status,401);
process.env.CRON_SECRET='fixture-secret-32-characters-long';
let h={Authorization:'Bearer '+process.env.CRON_SECRET};
assert.equal((await invoke('GET','/api/agents/cron',{},h)).payload.status,'DISABLED');
assert.equal((await invoke('POST','/api/agents/schedule',{enabled:true})).payload.enabled,true);
const repeatCronResult=await invoke('GET','/api/agents/cron',{},h);assert.equal(repeatCronResult.payload.status,'CANDIDATE');assert.equal(repeatCronResult.payload.contrastStatus,'FAILED');assert.equal(calls,2);
assert.equal((await invoke('GET','/api/agents/cron',{},h)).payload.status,'CANDIDATE');assert.equal(calls,2);
fail=true;assert.equal((await invoke('POST','/api/agents/run',{id:'d52417fe-9e9a-4f2e-a035-5eea37c458ed',role:'curator',brief:'test',consent:true})).payload.run.status,'FAILED');
configured=false;assert.equal((await invoke('POST','/api/agents/run',{id:'d52417fe-9e9a-4f2e-a035-5eea37c458ee',role:'curator',brief:'test',consent:true})).payload.run.status,'BLOCKED');
const beforePublic=calls;
const onDemand=await invoke('POST','/api/agents/observe-manhattan',{id:'d52417fe-9e9a-4f2e-a035-5eea37c458ef'});
assert.equal(onDemand.payload.run.status,'CANDIDATE');
assert.equal(onDemand.payload.existing,true);
assert.equal(calls,beforePublic);
assert.equal((await invoke('POST','/api/agents/observe-manhattan',{id})).status,409);
assert.equal((await invoke('POST','/api/agents/observe-manhattan',{})).status,400);
// Fresh archive, no provider and no scheduled authorization: on-demand works.
data={actions:[],decisions:[],returns:[],operations:[]};
const freshPublic=await invoke('POST','/api/agents/observe-manhattan',{id:'d52417fe-9e9a-4f2e-a035-5eea37c458ef'});
assert.equal(freshPublic.payload.run.status,'CANDIDATE');
assert.equal(freshPublic.payload.run.origin,'on-demand');
assert.equal(data.agentDesk.enabled,false);
assert.equal(calls,beforePublic+1);
assert.equal((await invoke('POST','/api/agents/observe-manhattan',{id:'d52417fe-9e9a-4f2e-a035-5eea37c458ea'})).payload.existing,true);
assert.equal(calls,beforePublic+1);
assert.equal(data.runs,undefined);assert.equal(data.agentDesk.runs.length,1);console.log('PASS: consent, candidate receipt, idempotency, review, scheduler authentication, opt-in, daily deduplication, provider failure, missing credential');


let observedUrl;
const scan=await scanManhattan(async(url)=>{observedUrl=new URL(url);return new Response(JSON.stringify([{complaint_type:'Fixture problem',requests:'12',last_created:'2026-12-14T08:00:00.000'}]))},new Date('2026-12-16T14:00:00Z'));
assert.ok(observedUrl.searchParams.get('$where').includes('2026-12-09T00:00:00'));
assert.ok(observedUrl.searchParams.get('$where').includes('2026-12-16T00:00:00'));
assert.ok(scan.text.includes('Fixture problem: 12 solicitudes'));
assert.ok(scan.text.includes('RETURN pendiente'));
await assert.rejects(()=>scanManhattan(async()=>new Response('unavailable',{status:503})));
console.log('PASS: fixed public aggregate query, seven local days, source receipt and failure handling');

process.env.FREEAI_API_KEY='fixture-only';
let freeCalls=0;options.freeAiGenerate=async(prompt,model)=>{freeCalls++;assert.equal(model,'nemotron-3.5-lightning-free');assert(prompt.includes('public brief'));return {text:'FreeAI candidate',sources:[],reportedModel:'fixture-model'}};
const freeBody={id:'d52417fe-9e9a-4f2e-a035-5eea37c458fa',role:'manhattan',brief:'public brief',consent:true,provider:'freeai',model:'nemotron-3.5-lightning-free'};
assert.equal((await invoke('POST','/api/agents/run',freeBody)).status,400);
assert.equal((await invoke('POST','/api/agents/run',{...freeBody,publicOnly:true,model:'arbitrary'})).status,400);
assert.equal(freeCalls,0);
const freeRun=await invoke('POST','/api/agents/run',{...freeBody,publicOnly:true});
assert.equal(freeRun.payload.run.status,'CANDIDATE');assert.equal(freeRun.payload.run.reportedModel,'fixture-model');assert.deepEqual(freeRun.payload.run.result.sources,[]);
assert.equal((await invoke('POST','/api/agents/run',{...freeBody,publicOnly:true})).payload.existing,true);
assert.equal((await invoke('POST','/api/agents/run',{...freeBody,publicOnly:true,model:'auto/coding:free'})).status,409);assert.equal(freeCalls,1);
delete process.env.FREEAI_API_KEY;
console.log('PASS: FreeAI public consent, model allowlist, provider receipt, no grounded sources, idempotency');
