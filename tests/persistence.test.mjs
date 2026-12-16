import assert from 'node:assert/strict';
import {Archive} from '../persistence.ts';
let stored=null, rev=0, jsonCalls=0;
const sql=async(strings,...params)=>{
 const statement=strings.join('?');
 if(statement.includes('select body, revision'))return stored===null?[]:[{body:structuredClone(stored),revision:rev}];
 if(statement.includes('insert into wha_archive')||statement.includes('update wha_archive')){
   const param=statement.includes('insert into')?params[1]:params[0];
   assert.equal(param.marker,'json-param');
   assert.equal(typeof param.value,'object');assert.ok(!Array.isArray(param.value));
   stored=structuredClone(param.value);return [{revision:++rev}];
 }
 throw Error('Unexpected statement');
};
sql.json=value=>{jsonCalls++;assert.equal(typeof value,'object');return {marker:'json-param',value}};
const archive=new Archive('/tmp/wha-persistence-fixture','');
archive.sql=sql; // test-only mock; no production connection
const a=await archive.read('command-store',()=>({actions:[],decisions:[],returns:[],operations:[]}),v=>v);
a.agentDesk={enabled:true,runs:[]};
await archive.save('command-store',a);
const b=await archive.read('command-store',()=>({}),v=>v);
assert.equal(b.agentDesk.enabled,true);
b.agentDesk.runs.push({id:'fixture',status:'CANDIDATE'});
await archive.save('command-store',b);
assert.equal((await archive.read('command-store',()=>({}),v=>v)).agentDesk.runs[0].status,'CANDIDATE');
assert.equal(jsonCalls,2);assert.equal(rev,2);
console.log('PASS: JSON object encoding on insert and update, revision and read-after-write');
