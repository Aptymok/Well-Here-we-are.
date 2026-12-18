import test from 'node:test';
import assert from 'node:assert/strict';
import { WELL_SCOPES, effectiveGrants, allowed, legacyScopes, routeTools, localTools, validArgs } from '../server-mcp-authority.ts';
import { PUBLIC_SECTIONS, EDITORIAL_TOPICS, editorialTopic } from '../src/lib/editorial.ts';

test('delegation can be limited or revoked and unknown operations are never granted',()=>{
  const grants=effectiveGrants('well:read articles:read articles:write unknown:root');
  assert.equal(allowed(grants,legacyScopes.public_state),true);
  assert.equal(allowed(grants,legacyScopes.founder_publish_article),false);
  assert.equal(allowed(grants,routeTools.find(t=>t.name==='founder_edit_article').scopes),false);
  assert.equal(allowed(grants,undefined),false);
  assert.equal(effectiveGrants('').size,0);
  assert.deepEqual([...effectiveGrants(undefined)], [...WELL_SCOPES]);
});
test('all grants map to named operations, and public release needs affirmative confirmation',()=>{
  const scopes=new Set([...Object.values(legacyScopes).flat(),...routeTools.flatMap(t=>t.scopes),...localTools.flatMap(t=>t.scopes)]);
  assert.deepEqual([...scopes].sort(),[...WELL_SCOPES].sort());
  const publish=localTools.find(t=>t.name==='founder_publish_draft');
  assert.equal(validArgs({id:'abc',confirmed:true},publish.inputSchema),true);
  assert.equal(validArgs({id:'abc',confirmed:false},publish.inputSchema),false);
  assert.equal(validArgs({id:'abc'},publish.inputSchema),false);
  assert.equal(validArgs({id:'abc',confirmed:true,url:'https://example.org'},publish.inputSchema),false);
  const edit=routeTools.find(t=>t.name==='founder_update_journey');
  assert.equal(validArgs({id:'abc',published:true},edit.inputSchema),false);
});
test('topics are orthogonal to public destinations; old topic labels still resolve',()=>{
  assert.equal(PUBLIC_SECTIONS.find(x=>x.href==='#journal-section').label,'The Dispatches');
  assert.ok(EDITORIAL_TOPICS.includes(editorialTopic('Founder Chronicles')));
  assert.equal(editorialTopic('Civic & Transit'),'Manhattan & Institutions');
  assert.equal(editorialTopic('Methodology'),'Research & Methods');
  assert.equal(editorialTopic('constructor'),'Other');
});
