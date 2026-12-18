import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp,rm,writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'node:net';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
const entry=fileURLToPath(new URL('../server.ts',import.meta.url));
test('verified founder OAuth client uses scoped API handlers, media, draft, publish, withdrawal and durable audit',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'wha-mcp-test-'));
  const socket=createServer().listen(0,'127.0.0.1');await once(socket,'listening');
  const port=socket.address().port;await new Promise(r=>socket.close(r));
  const base='http://127.0.0.1:'+port;
  // Test-only fake identity response; actual production server still verifies tokens online.
  const mock=join(dir,'auth.mjs');
  await writeFile(mock,`const real=globalThis.fetch;
    globalThis.fetch=async (url,options)=>String(url)==='https://zmeiyplepsnsawrpsdyy.supabase.co/auth/v1/user'
      ? new Response(JSON.stringify({id:'test-founder',email:'founder@example.test',email_confirmed_at:'2026-01-01'}),{status:200})
      : real(url,options);`);
  const encode=x=>Buffer.from(JSON.stringify(x)).toString('base64url');
  const bearer=client=>encode({alg:'TEST'})+'.'+encode({sub:'test-founder',iss:'https://zmeiyplepsnsawrpsdyy.supabase.co/auth/v1',exp:Date.now()/1000+600,role:'authenticated',client_id:client,aud:'authenticated'})+'.signature';
  let child,stderr='';
  const stop=async()=>{if(child&&child.exitCode===null&&child.signalCode===null){const e=once(child,'exit');child.kill();await e}};
  t.after(async()=>{await stop();await rm(dir,{recursive:true,force:true})});
  const start=async scopes=>{
    stderr='';const env={...process.env,NODE_ENV:'production',PORT:String(port),JOURNAL_DATA_DIR:dir,WHA_DATABASE_URL:'',WHA_MCP_ALLOWED_EMAIL:'founder@example.test',WHA_MCP_OAUTH_CLIENT_ID:'trusted-client',SUPABASE_PUBLISHABLE_KEY:'fixture',SFI_ADMIN_PASSWORD:'fictional-test-password',SFI_ADMIN_SESSION_SECRET:'fictional-test-secret-32-characters'};
    delete env.VERCEL;delete env.WHA_MCP_SCOPES;if(scopes!==undefined)env.WHA_MCP_SCOPES=scopes;
    child=spawn(process.execPath,['--import',mock,entry],{cwd:dir,env});child.stderr.on('data',x=>stderr+=x);
    for(let i=0;i<150;i++){if(child.exitCode!==null)throw Error(stderr);if((await fetch(base+'/api/admin/session').catch(()=>null))?.ok)return;await new Promise(r=>setTimeout(r,50))}
    throw Error('Start failed: '+stderr);
  };
  const rpc=async(method,params,token=bearer('trusted-client'))=>{
    const response=await fetch(base+'/api/mcp',{method:'POST',headers:{'content-type':'application/json',...(token?{authorization:'Bearer '+token}:{})},body:JSON.stringify({jsonrpc:'2.0',id:1,method,params})});
    return {status:response.status,data:await response.json()};
  };
  const call=async(name,args={})=>{const r=await rpc('tools/call',{name,arguments:args});assert.equal(r.status,200);assert.ok(!r.data.error,JSON.stringify(r.data));assert.ok(!r.data.result.isError,JSON.stringify(r.data));return JSON.parse(r.data.result.content[0].text)};
  await start('well:read articles:read articles:write');
  assert.equal((await rpc('tools/list',{},'')).status,401);
  assert.equal((await rpc('tools/list',{},bearer('wrong-client'))).status,401);
  const limited=(await rpc('tools/list',{})).data.result.tools.map(t=>t.name);
  assert.ok(limited.includes('founder_save_article_draft'));assert.ok(!limited.includes('founder_publish_article'));
  assert.ok((await rpc('tools/call',{name:'founder_publish_article',arguments:{title:'no',bodyText:'No unauthorized publication.',confirmPublication:true}})).data.error);
  const {draft}=await call('founder_save_article_draft',{title:'Fictional editorial draft',category:'Life & Personal Reflections',bodyText:'This is fictional test prose and initially private.'});
  assert.equal((await call('founder_articles')).drafts[0].id,draft.id);
  assert.equal((await call('public_state')).articles.length,0);
  assert.ok(!(await fetch(base+'/api/state?view=public').then(r=>r.text())).includes(draft.title));
  await stop();await start();
  const {artifact}=await call('founder_media_upload',{title:'Fixture logo',mimeType:'image/png',base64:'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aah0AAAAASUVORK5CYII='});
  assert.equal((await fetch(base+artifact.url)).status,401);
  await call('founder_save_article_draft',{id:draft.id,title:draft.title,bodyText:draft.bodyText,category:draft.category,attachedMediaIds:[artifact.id]});
  const invalid=await rpc('tools/call',{name:'founder_publish_draft',arguments:{id:draft.id,confirmed:false}});assert.ok(invalid.data.error);
  const {article}=await call('founder_publish_draft',{id:draft.id,confirmed:true});
  assert.equal((await fetch(base+artifact.url)).status,200);
  assert.equal((await call('public_state')).articles[0].id,article.id);
  await call('founder_unpublish_article',{id:article.id,confirmed:true});
  assert.equal((await call('public_state')).articles.length,0);
  assert.equal((await fetch(base+artifact.url)).status,401);
  assert.ok((await call('founder_audit')).entries.some(x=>x.tool==='founder_unpublish_article'&&x.state==='RETURNED'));
  await stop();await start();
  assert.ok((await call('founder_articles')).revisions.some(x=>x.articleId===article.id&&x.action==='UNPUBLISHED'));
});
