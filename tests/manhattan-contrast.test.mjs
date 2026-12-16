import assert from 'node:assert/strict';
import {contrastManhattan} from '../server-manhattan-contrast.ts';
const calls=[];
const fetcher=async url=>{calls.push(new URL(url));return new Response(JSON.stringify([{requests:calls.length===1?'1779':'1500',last_created:'2026-12-15T01:00:00'}]))};
const r=await contrastManhattan('2026-12-16','Heat/Hot Water',fetcher);
assert.equal(r.start,'2026-12-02');assert.equal(r.mid,'2026-12-09');assert.equal(r.delta,279);assert.equal(r.percent,18.6);assert.equal(calls.length,2);
assert(calls[1].searchParams.get('$where').includes("2026-12-02"));
const z=await contrastManhattan('2026-12-16',"Test's category",async url=>{assert(new URL(url).searchParams.get('$where').includes("Test''s category"));return new Response(JSON.stringify([{requests:'0'}]))});assert.equal(z.percent,null);
await assert.rejects(()=>contrastManhattan('2026-02-30','Test',fetcher));await assert.rejects(()=>contrastManhattan('2026-12-16','Test',async()=>new Response('[]')));console.log('PASS: exact windows, matched category, percent, zero base, escaping and invalid source.');
