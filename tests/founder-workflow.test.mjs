import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const entry = fileURLToPath(new URL('../server.ts', import.meta.url));
const password = 'fictional-test-passphrase';
test('owner saves and resumes a private note → project → draft without activating publication', async (t) => {
  const cwd = await mkdtemp(join(tmpdir(), 'wha-founder-test-'));
  const socket = createServer().listen(0, '127.0.0.1');
  await once(socket, 'listening');
  const port = socket.address().port;
  await new Promise((resolve) => socket.close(resolve));
  const base = `http://127.0.0.1:${port}`;
  let child;
  async function stop() {
    if (!child || child.exitCode !== null || child.signalCode !== null) return;
    const exit = once(child, 'exit');
    child.kill();
    await exit;
  }
  t.after(async () => { await stop(); await rm(cwd, { recursive: true, force: true }); });
  async function start() {
    child = spawn(process.execPath, [entry], { cwd, env: {
      ...process.env, NODE_ENV: 'production', PORT: String(port), GEMINI_API_KEY: '',
      SFI_ADMIN_PASSWORD: password, SFI_ADMIN_SESSION_SECRET: 'fictional-test-secret-with-at-least-32-chars',
    } });
    let stderr = '';
    child.stderr.on('data', (chunk) => { stderr += chunk; });
    for (let i = 0; i < 100; i++) {
      if (child.exitCode !== null) throw Error(stderr);
      if ((await fetch(base + '/api/admin/session').catch(() => null))?.ok) return;
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    throw Error('Test server did not start: ' + stderr);
  }
  await start();
  let cookie;
  async function request(path, { method = 'GET', data, owner = true } = {}) {
    return fetch(base + path, {
      method,
      headers: { ...(data ? {'Content-Type':'application/json'} : {}), ...(owner && cookie ? {cookie} : {}) },
      body: data ? JSON.stringify(data) : undefined,
    });
  }
  const noteText = 'Private fictional observation: blue lantern 041.';
  const draftText = 'Review-only field note 053.';
  const projectTitle = 'Private fictional project 039';
  const anon = await request('/api/founder/notes', {method:'POST', data:{text:noteText},owner:false});
  assert.equal(anon.status, 401);
  const login = await request('/api/admin/login', {method:'POST', data:{password}});
  assert.equal(login.status, 200);
  cookie = login.headers.get('set-cookie').split(';')[0];
  const beforeNote = await request('/api/founder/projects',{method:'POST',data:{title:'Independent test project',description:'Private institutional goal',nextAction:'Observe'}});
  assert.equal(beforeNote.status,201);
  const independent=(await beforeNote.json()).project;
  const editPath='/api/founder/projects/'+independent.id;
  assert.equal((await request(editPath,{method:'PATCH',data:{description:'Revised goal'},owner:false})).status,401);
  assert.equal((await request(editPath,{method:'PATCH',data:{status:'PAUSED',description:'Revised private goal'}})).status,200);
  assert.equal((await request(editPath,{method:'PATCH',data:{mediaIds:['missing']}})).status,400);
  assert.equal((await request('/api/founder/notes',{method:'POST',data:{text:'Invalid link',projectId:'missing'}})).status,404);
  const linkedNote=await request('/api/founder/notes',{method:'POST',data:{text:'Private note directly linked',projectId:independent.id}});
  assert.equal(linkedNote.status,201);
  const linked=(await linkedNote.json()).entry;
  const addNote = await request('/api/founder/notes', {method:'POST', data:{text:noteText}});
  assert.equal(addNote.status, 201);
  const {entry: note} = await addNote.json();
  const addProject = await request('/api/founder/projects', {method:'POST', data:{title:projectTitle,nextAction:'Compare notes.'}});
  assert.equal(addProject.status, 201);
  const {project} = await addProject.json();
  const path = '/api/founder/workflows/' + note.id;
  assert.equal((await request(path,{method:'PUT',data:{projectId:'missing',title:'Draft',body:draftText}})).status,404);
  const data = {projectId:project.id,title:'A draft',body:draftText};
  assert.equal((await request(path,{method:'PUT',data,owner:false})).status,401);
  assert.equal((await request(path,{method:'PUT',data})).status,200);
  assert.equal((await request(path,{method:'PUT',data})).status,200);
  await stop(); await start();
  const state = await (await request('/api/state')).json();
  assert.equal(state.journeyLogs.find(x => x.id === note.id).rawNote,noteText);
  assert.equal(state.founderProjects.find(x => x.id === project.id).title,projectTitle);
  assert.equal(state.founderWorkflows.length,2);
  assert.equal(state.founderWorkflows.find(w=>w.noteId===note.id).body,draftText);
  assert.equal(state.founderProjects.find(p=>p.id===independent.id).status,'PAUSED');
  assert.equal(state.founderWorkflows.find(w=>w.noteId===linked.id).projectId,independent.id);
  assert.deepEqual(state.articles,[]);
  for (const publicPath of ['/api/state','/feed.xml','/sitemap.xml']) {
    const response = await request(publicPath,{owner:false});
    assert.equal(response.status,200);
    const body = await response.text();
    for (const privateText of [noteText,projectTitle,draftText,note.id,project.id,'Independent test project','Revised private goal','Private note directly linked','founderProjects','founderWorkflows']) {
      assert.equal(body.includes(privateText),false,publicPath + ' exposed ' + privateText);
    }
  }
});
