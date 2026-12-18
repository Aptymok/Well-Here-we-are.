import test from 'node:test';
import assert from 'node:assert/strict';
import { articleUrl, currentArticleDate, renderArticlePage, renderArchivePage, renderAuthorPage, renderMissingPage, PUBLIC_ORIGIN } from '../server-public-seo.ts';
const a={id:'ART-1',slug:'one',title:'An <editorial> title',subtitle:'Subtitle',category:'Research & Methods',author:'Juan Antonio Marín Liera (APTYMOK)',publishedAt:'2026-12-18',readTimeMinutes:2,seoTitle:'An editorial title',seoDescription:'Public description.',keywords:['evidence'],epistemic:'DECLARED',manhattanDistrict:'Manhattan',excerpt:'Real excerpt.',pullQuote:'',bodyParagraphs:['Full text with **strong** and *emphasis*.','<script>alert(1)</script>','https://example.org/source','---'],marginNotes:[],attachedMediaIds:['public-photo'],linkedNodeIds:['node']};
const b={...a,id:'ART-2',slug:'two',title:'Another essay'};
const store={articles:[a,b],mediaArtifacts:[{id:'public-photo',kind:'photo',url:'/api/media/file/public.jpg',title:'Public artwork',caption:'Editorial illustration'},{id:'private-photo',kind:'photo',url:'/api/media/file/private.jpg',title:'Private file'}],graphNodes:[{id:'node',label:'Public evidence',epistemic:'OBSERVED'}],graphEdges:[],journeyLogs:[],investigations:[],articleRevisions:[],inquiries:{}};
test('article renders complete visible text, secure escaping, server-side canonical and schema',()=>{
 const h=renderArticlePage(a,store,'2026-12-18T12:00:00Z');
 assert.match(h,/<h1>An &lt;editorial&gt; title<\/h1>/);
 assert.match(h,/Full text with <strong>strong<\/strong> and <em>emphasis<\/em>/);
 assert.ok(h.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
 assert.ok(!h.includes('<script>alert(1)</script>'));
 assert.ok(h.includes('rel="canonical" href="'+articleUrl('one')+'"'));
 assert.ok(h.includes('"@type":"BlogPosting"'));
 assert.ok(h.includes('"dateModified":"2026-12-18T12:00:00Z"'));
 assert.ok(h.includes('/api/media/file/public.jpg'));
 assert.ok(!h.includes('/api/media/file/private.jpg'));
 assert.ok(h.includes('/articles/two'));
 assert.ok(h.includes('href="https://example.org/source"'));
 assert.ok(h.includes('node=node#evidence-graph-section'));
});
test('archive and profile enumerate published URLs as actual links',()=>{
 const archive=renderArchivePage(store), profile=renderAuthorPage(store);
 for(const body of [archive,profile]){assert.ok(body.includes('href="/articles/one"'));assert.ok(body.includes('href="/articles/two"'));}
 assert.ok(profile.includes('"@type":"ProfilePage"'));assert.ok(profile.includes('Juan Antonio Marín Liera'));
 assert.ok(profile.includes('APTYMOK'));assert.ok(profile.includes('https://systemfriction.org/'));
});
test('dates and missing pages are correct',()=>{
 assert.equal(currentArticleDate(a,[{articleId:'ART-1',savedAt:'2026-12-19T01:00:00Z'},{articleId:'ART-9',savedAt:'2026-12-20T01:00:00Z'}]),'2026-12-19T01:00:00Z');
 assert.equal(articleUrl('one'),PUBLIC_ORIGIN+'/articles/one');
 assert.ok(renderMissingPage().includes('noindex, follow'));
});
