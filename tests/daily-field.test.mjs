import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdtemp,rm} from 'node:fs/promises';
import {createServer} from 'node:http';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {Archive,WriteConflict} from '../persistence.ts';
import {chooseDailyField} from '../src/lib/daily-field.ts';

const fakeImages=[{id:'a',tags:['waiting']},{id:'b',tags:['building']},{id:'c',tags:['opportunity']},{id:'d',tags:['reflection']}];
const at=new Date('2026-12-15T18:00:00Z');
test('daily selection is stable, interprets recorded actions only, and supports single image',()=>{
  const blocked=chooseDailyField(fakeImages,'contextual',[{status:'BLOCKED'}],at);
  assert.equal(blocked.images[0].id,'a');
  const open=chooseDailyField(fakeImages,'contextual',[{status:'OPEN'}],at);
  assert.equal(open.images[0].id,'b');
  assert.equal(chooseDailyField(fakeImages,'contextual',[],at,1).images.length,1);
  assert.deepEqual(chooseDailyField(fakeImages,'random',[],at),chooseDailyField(fakeImages,'random',[],at));
  assert.notEqual(chooseDailyField(fakeImages,'random',[],at).images[0].id,chooseDailyField(fakeImages,'random',[],new Date(at.getTime()+86400000)).images[0].id);
});
test('optimistic archive version prevents lost private writes',async(t)=>{
  const dir=await mkdtemp(join(tmpdir(),'wha-cas-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  const a=new Archive(dir,''),b=new Archive(dir,'');
  const x=await a.read('daily-field',()=>({images:[]}),v=>v);
  const y=await b.read('daily-field',()=>({images:[]}),v=>v);
  x.images.push('first');y.images.push('stale');
  await a.save('daily-field',x);
  await assert.rejects(()=>b.save('daily-field',y),WriteConflict);
  assert.deepEqual(await a.read('daily-field',()=>({}),v=>v),{images:['first']});
});
test('daily images are private, idempotent, durable, and absent from the public projection',async(t)=>{
  const dir=await mkdtemp(join(tmpdir(),'wha-daily-e2e-'));
  const portProbe=createServer().listen(0,'127.0.0.1');await once(portProbe,'listening');const port=portProbe.address().port;await new Promise(r=>portProbe.close(r));
  const entry=fileURLToPath(new URL('../server.ts',import.meta.url));const origin='http://127.0.0.1:'+port;
  let child,cookie;
  async function stop(){if(child&&child.exitCode===null&&child.signalCode===null){const p=once(child,'exit');child.kill();await p}}
  t.after(async()=>{await stop();await rm(dir,{recursive:true,force:true})});
  async function start(){
    child=spawn(process.execPath,[entry],{cwd:dir,env:{...process.env,VERCEL:'',NODE_ENV:'production',PORT:String(port),JOURNAL_DATA_DIR:dir,WHA_DATABASE_URL:'',SFI_ADMIN_PASSWORD:'fictional-test-only-password',SFI_ADMIN_SESSION_SECRET:'fictional-secret-longer-than-32-characters'}});
    let stderr='';child.stderr.on('data',s=>stderr+=s);
    for(let i=0;i<100;i++){if(child.exitCode!==null)throw Error(stderr);if((await fetch(origin+'/api/admin/session').catch(()=>null))?.ok)return;await new Promise(r=>setTimeout(r,50))}
    throw Error(stderr||'Server failed to start');
  }
  const req=(p,{owner=true,body,headers={}}={})=>fetch(origin+p,{method:body?'POST':'GET',headers:{...(owner&&cookie?{cookie}:{}),...(body?{'Content-Type':'application/json'}:{}),...headers},body:body?JSON.stringify(body):undefined});
  await start();
  assert.equal((await req('/api/daily-field',{owner:false})).status,401);
  cookie=(await req('/api/admin/login',{body:{password:'fictional-test-only-password'}})).headers.get('set-cookie').split(';')[0];
  const body={title:'Fictional illustration',caption:'Private artistic sample',sourceName:'sample.png',tags:['waiting'],data:'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jZrkAAAAASUVORK5CYII='};
  assert.equal((await req('/api/daily-field/images',{body,owner:false})).status,401);
  assert.equal((await req('/api/daily-field/images',{body,headers:{'Sec-Fetch-Site':'cross-site'}})).status,403);
  assert.equal((await req('/api/daily-field/images',{body:{...body,data:'bm90IGFuIGltYWdl'}})).status,413);
  const response=await req('/api/daily-field/images',{body});assert.equal(response.status,201);const {image}=await response.json();assert.equal(image.origin,'ARTISTIC_INTERPRETATION');
  assert.equal((await req('/api/daily-field/images',{body})).status,200);
  assert.equal((await req(image.url,{owner:false})).status,401);
  assert.equal((await req('/api/backup/archive',{owner:false})).status,401);
  const backup=await req('/api/backup/archive');assert.equal(backup.status,200);assert.equal((await backup.json()).dailyField.images[0].id,image.id);
  const media=await req(image.url);assert.equal(media.status,200);assert.equal(media.headers.get('cache-control'),'no-store');assert.equal(Buffer.from(await media.arrayBuffer()).toString('base64'),body.data);
  for(const p of ['/api/state?view=public','/feed.xml','/sitemap.xml'])assert.ok(!(await (await req(p)).text()).includes(body.title));
  await stop();await start();const field=await (await req('/api/daily-field')).json();assert.equal(field.total,1);assert.equal(field.images[0].title,body.title);
});
