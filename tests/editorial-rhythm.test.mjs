import test from 'node:test';
import assert from 'node:assert/strict';
import { manhattanClock,phaseForClock,parseAirQuality,PHASES } from '../src/lib/manhattanRhythm.ts';
import { publicChronicle } from '../src/lib/publicChronicle.ts';

test('Manhattan solar cycle is seasonal and timezone-aware, not device-local',()=>{
  const winter=manhattanClock(new Date('2026-12-16T12:15:00Z'));
  const summer=manhattanClock(new Date('2026-06-21T09:30:00Z'));
  assert.equal(winter.time,'07:15');
  assert.equal(summer.time,'05:30');
  assert.ok(winter.sunrise>summer.sunrise+80);
  assert.ok(summer.sunset>winter.sunset+180);
  assert.equal(phaseForClock(winter),'dawn');
  assert.equal(phaseForClock(summer),'dawn');
  assert.equal(phaseForClock(manhattanClock(new Date('2026-12-16T17:00:00Z'))),'day');
  assert.equal(phaseForClock(manhattanClock(new Date('2026-12-16T21:20:00Z'))),'dusk');
  assert.equal(phaseForClock(manhattanClock(new Date('2026-12-17T03:00:00Z'))),'night');
  assert.equal(new Set(Object.values(PHASES).map(p=>p.image)).size,4);
});
test('air model values are validated; unavailable is not zero',()=>{
  assert.equal(parseAirQuality({current:{us_aqi:null,time:123}}),null);
  assert.equal(parseAirQuality({current:{us_aqi:-1,time:123}}),null);
  assert.deepEqual(parseAirQuality({current:{us_aqi:25,pm2_5:3.2,time:123}}),{aqi:25,pm25:3.2,at:123000});
});
test('chronicle orders public records, never uses raw private notes or restricted nodes',()=>{
  const store={articles:[{id:'a',slug:'article',publishedAt:'2026-12-05',title:'Article',excerpt:'Published',epistemic:'DECLARED'}],
    journeyLogs:[{id:'private',date:'2026-12-01',rawNote:'SECRET'},{id:'released',date:'2026-12-02',publishedAt:'2026-12-03',publicExcerpt:'Visible',rawNote:'DO NOT LEAK',epistemic:'DECLARED'}],
    graphNodes:[{id:'restricted',access:'RESTRICTED',eventTime:'2026-12-01',summary:'SECRET'},{id:'public',access:'PUBLIC',eventTime:'2026-12-02',label:'Node',summary:'Evidence',epistemic:'OBSERVED'}]};
  const records=publicChronicle(store);
  assert.deepEqual(records.map(r=>r.id),['evidence:public','life:released','dispatch:a']);
  assert.ok(!JSON.stringify(records).includes('SECRET')&&!JSON.stringify(records).includes('DO NOT LEAK'));
  assert.equal(records[0].dateType,'Event date');assert.equal(records[1].dateType,'Published');
});
