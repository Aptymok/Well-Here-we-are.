
import assert from 'node:assert/strict';
import {registerAgentRoutes} from '../server-agents.ts';
let data={actions:[],decisions:[],returns:[],operations:[]};
const archive={read:async()=>structuredClone(data),save:async(_k,value)=>{data=structuredClone(value)}};
let calls=0,configured=true,fail=false;
const options={archive,configured:()=>configured,generate:async()=>{calls++;if(fail)throw Error('fixture');return {text:'fixture candidate',sources:[{title:'fixture',uri:'https://example.org/'}]}}};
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
assert.equal((await invoke('GET','/api/agents/cron',{},h)).payload.status,'CANDIDATE');assert.equal(calls,2);
assert.equal((await invoke('GET','/api/agents/cron',{},h)).payload.status,'CANDIDATE');assert.equal(calls,2);
fail=true;assert.equal((await invoke('POST','/api/agents/run',{id:'d52417fe-9e9a-4f2e-a035-5eea37c458ed',role:'curator',brief:'test',consent:true})).payload.run.status,'FAILED');
configured=false;assert.equal((await invoke('POST','/api/agents/run',{id:'d52417fe-9e9a-4f2e-a035-5eea37c458ee',role:'curator',brief:'test',consent:true})).payload.run.status,'BLOCKED');
assert.equal(data.runs,undefined);assert.equal(data.agentDesk.runs.length,4);console.log('PASS: consent, candidate receipt, idempotency, review, scheduler authentication, opt-in, daily deduplication, provider failure, missing credential');

