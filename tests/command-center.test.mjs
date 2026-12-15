import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, rm, readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import { buildField, buildTrajectory, commandSummary, latestReturns } from '../src/lib/trajectory.ts';

const entry = fileURLToPath(new URL('../server.ts', import.meta.url));
const password='fictional-test-passphrase';
const privateText='Confidential test-purpose 0041';
const fakeToken='fictional-observer-token-DO-NOT-STORE';
const empty={articles:[],articleRevisions:[],journeyLogs:[],investigations:[],mediaArtifacts:[],graphNodes:[],graphEdges:[],inquiries:{}};

test('trajectory and cognitive-field contain only derived recorded events; latest RETURN supersedes prior contrast',()=>{
  const at='2026-12-15T12:00:00Z';
  const store={...empty,founderProjects:[{id:'p',title:'Fictional project',nextAction:'Observe'}]};
  const command={actions:[{id:'a',title:'Action',projectId:'p',status:'BLOCKED',due:'2026-12-14',createdAt:at,updatedAt:at}],decisions:[],operations:[],returns:[
    {id:'r2',subject:{kind:'action',id:'a'},expected:'Expectation',observed:'Actual',match:'PARTIAL',recordedAt:at,supersedes:'r1',epistemic:'DECLARED'},
    {id:'r1',subject:{kind:'action',id:'a'},expected:'Expectation',observed:'',match:'PENDING',recordedAt:at,epistemic:'DECLARED'},
  ]};
  assert.equal(buildField(empty,{actions:[],decisions:[],returns:[],operations:[]}).nodes.length,0);
  const f=buildField(store,command);assert.equal(f.nodes.length,3);assert.deepEqual(f,buildField(store,command));
  assert.equal(f.edges.length,2);assert.equal(latestReturns(command).length,1);
  assert.equal(buildTrajectory(store,command).length,3);assert.deepEqual(commandSummary(command,'2026-12-15'),{open:1,blocked:1,overdue:1,returnsPending:0});
});

test('private command workflow, scoped read, failure, repeat protection, observer, restart and privacy',async(t)=>{
  const cwd=await mkdtemp(join(tmpdir(),'wha-command-test-'));
  const dataDir=join(cwd,'durable-test-volume');
  const calls=[]; let mode='available';
  const stub=createServer(async(req,res)=>{
    const chunks=[];for await(const part of req)chunks.push(part);const body=Buffer.concat(chunks).toString();
    calls.push({method:req.method,url:req.url,body,auth:req.headers.authorization});
    res.setHeader('Content-Type','application/json');
    if(req.url==='/api/external/v1/cognitive-runtime'){
      if(req.headers.authorization!=='Bearer '+fakeToken){res.writeHead(401);return res.end(JSON.stringify({ok:false}));}
      return res.end(JSON.stringify({ok:true,principal:{secret:fakeToken},runtime:{status:'degraded',generatedAt:'2026-12-15T12:00:00Z',summary:'Test runtime',agents:[{id:'test-agent',name:'Fictional agent',status:'gated',layer:'observe',evidence:{lastExecutedAt:null,raw:'private payload'}}],eventGraph:{source:'test-source',status:'degraded',warnings:['test warning'],recentEvents:[{eventId:'event-1',eventName:'SFI_AGENT_EXECUTED',epistemicClass:'observed',occurredAt:'2026-12-15T12:00:00Z',sourceId:'test-agent',payload:{secret:fakeToken}}]}}}));
    }
    if(req.url!=='/api/mcp/public'||req.method!=='POST'){res.writeHead(404);return res.end('{}');}
    const rpc=JSON.parse(body);
    if(mode==='http-fail'){res.writeHead(503);return res.end(JSON.stringify({error:'unavailable'}));}
    if(mode==='rpc-fail')return res.end(JSON.stringify({jsonrpc:'2.0',id:rpc.id,error:{code:-1,message:'no'}}));
    if(mode==='unavailable')return res.end(JSON.stringify({jsonrpc:'2.0',id:rpc.id,result:{structuredContent:{available:false,state:'UNAVAILABLE'}}}));
    return res.end(JSON.stringify({jsonrpc:'2.0',id:rpc.id,result:{structuredContent:{available:true,items:[{title:'Fictional public source'}]}}}));
  });
  stub.listen(0,'127.0.0.1');await once(stub,'listening');
  const sfiBase='http://127.0.0.1:'+stub.address().port;
  const portProbe=createServer().listen(0,'127.0.0.1');await once(portProbe,'listening');const port=portProbe.address().port;await new Promise(r=>portProbe.close(r));
  const origin='http://127.0.0.1:'+port;
  let child, cookie;
  async function stop(){if(child&&child.exitCode===null&&child.signalCode===null){const exit=once(child,'exit');child.kill();await exit}}
  t.after(async()=>{await stop();await new Promise(resolve=>stub.close(resolve));await rm(cwd,{recursive:true,force:true})});
  async function start(token=''){
    child=spawn(process.execPath,[entry],{cwd,env:{...process.env,NODE_ENV:'production',PORT:String(port),JOURNAL_DATA_DIR:dataDir,GEMINI_API_KEY:'',SFI_ADMIN_PASSWORD:password,SFI_ADMIN_SESSION_SECRET:'fictional-test-secret-with-at-least-32-chars',SFI_COMMAND_TEST_MODE:'1',SFI_COMMAND_BASE_URL:sfiBase,SFI_OBSERVER_TOKEN:token}});
    let stderr='';child.stderr.on('data',c=>{stderr+=c});
    for(let i=0;i<120;i++){if(child.exitCode!==null)throw Error(stderr);if((await fetch(origin+'/api/admin/session').catch(()=>null))?.ok)return;await new Promise(r=>setTimeout(r,50));}
    throw Error(stderr||'Server failed to start');
  }
  function req(path,{method='GET',data,owner=true,headers={}}={}){
    return fetch(origin+path,{method,headers:{...(data!==undefined?{'Content-Type':'application/json'}:{}),...(owner&&cookie?{cookie}:{}),...headers},body:data===undefined?undefined:JSON.stringify(data)});
  }
  async function json(path,opts,status){const response=await req(path,opts);assert.equal(response.status,status,await response.clone().text());return response.json();}
  await start();
  for(const p of ['/api/command/state','/api/command/observer'])assert.equal((await req(p,{owner:false})).status,401);
  assert.equal((await req('/api/command/actions',{method:'POST',data:{title:privateText},owner:false})).status,401);
  const login=await req('/api/admin/login',{method:'POST',data:{password}});assert.equal(login.status,200);cookie=login.headers.get('set-cookie').split(';')[0];
  assert.equal((await json('/api/command/observer',{},200)).status,'NOT_CONFIGURED');
  const {project}=await json('/api/founder/projects',{method:'POST',data:{title:'Fictional private project 039',nextAction:'Observe'}},201);
  const {action}=await json('/api/command/actions',{method:'POST',data:{title:privateText,projectId:project.id,due:'2026-12-16'}},201);
  assert.equal((await req('/api/command/actions',{method:'POST',data:{title:'False date',due:'2026-02-30'}})).status,400);
  assert.equal((await req('/api/command/actions',{method:'POST',data:{title:'Cross origin'},headers:{'Sec-Fetch-Site':'cross-site'}})).status,403);
  assert.equal((await req('/api/command/actions/'+action.id,{method:'PATCH',data:{status:'BLOCKED'}})).status,400);
  await json('/api/command/actions/'+action.id,{method:'PATCH',data:{status:'BLOCKED',blockedReason:'Waiting for test observation'}},200);
  const {decision}=await json('/api/command/decisions',{method:'POST',data:{title:'Private decision',rationale:privateText,actionId:action.id}},201);
  const first=await json('/api/command/returns',{method:'POST',data:{subject:{kind:'decision',id:decision.id},expected:'Fictional expectation',match:'PENDING'}},201);
  const second=await json('/api/command/returns',{method:'POST',data:{subject:{kind:'decision',id:decision.id},expected:'Fictional expectation',observed:'Different fictional result',match:'CONTRADICTED'}},201);
  assert.equal(second.return.supersedes,first.return.id);assert.equal(second.return.epistemic,'DECLARED');
  assert.equal((await req('/api/command/returns',{method:'POST',data:{subject:{kind:'decision',id:decision.id},expected:'Rewritten',observed:'x',match:'CONFIRMED'}})).status,409);
  const operation={requestId:randomUUID(),tool:'search_methods',purpose:privateText,args:{q:'Fictional public query',limit:5,private:privateText}};
  assert.equal((await req('/api/command/operations',{method:'POST',data:{...operation,tool:'executeAuthorizedSfiAction'}})).status,400);
  const returned=await json('/api/command/operations',{method:'POST',data:operation},201);
  assert.equal(returned.operation.status,'DONE');assert.equal(calls.length,1);assert.ok(!calls[0].body.includes(privateText));assert.equal(calls[0].auth,undefined);
  assert.deepEqual(JSON.parse(calls[0].body).params.arguments,{q:'Fictional public query',limit:5});
  assert.equal((await json('/api/command/operations',{method:'POST',data:operation},200)).idempotent,true);assert.equal(calls.length,1);
  assert.equal((await req('/api/command/operations',{method:'POST',data:{...operation,purpose:'different'}})).status,409);
  for(const [m,s] of [['unavailable','BLOCKED'],['http-fail','FAILED'],['rpc-fail','FAILED']]){
    mode=m;const response=await json('/api/command/operations',{method:'POST',data:{...operation,requestId:randomUUID()}},201);assert.equal(response.operation.status,s);
  }
  await stop();await start(fakeToken);
  const state=await json('/api/command/state',{},200);assert.equal(state.actions[0].title,privateText);assert.equal(state.operations.length,4);assert.equal(state.returns.length,2);
  const observer=await json('/api/command/observer',{},200);assert.equal(observer.status,'DEGRADED');assert.equal(observer.agents[0].lastExecutedAt,null);assert.equal(observer.events.length,1);
  assert.ok(!JSON.stringify(observer).includes(fakeToken));assert.ok(!JSON.stringify(observer).includes('private payload'));
  assert.ok(!String(await readFile(join(dataDir,'command-store.json'))).includes(fakeToken));
  for(const [p,owner] of [['/api/state',false],['/api/state?view=public',true],['/feed.xml',false],['/sitemap.xml',false]]){
    const response=await req(p,{owner});assert.equal(response.status,200);const txt=await response.text();for(const v of [privateText,project.title,action.id,operation.requestId,'commandState','founderProjects'])assert.ok(!txt.includes(v),p+' leaked '+v);
  }
  await stop();
  const path=join(dataDir,'command-store.json');await writeFile(path,'broken-private-file');
  await start(fakeToken);assert.equal((await req('/api/command/state')).status,500);assert.equal(String(await readFile(path)),'broken-private-file');
});
