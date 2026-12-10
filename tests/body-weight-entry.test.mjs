import test from 'node:test';
import assert from 'node:assert/strict';
import {parseNewWeightKg,createWeightApplicationDraft,confirmedWeightTimeline,bodyWeightTrend} from '../src/body-weight-entry.mjs';
const U='a3ebf624-86e8-4339-946c-8136c5d4f034',OTHER='b2ed246c-b53d-451e-9e2e-663c6c8b5fad';
const R='ea7a40cf-09bc-4f24-a8c7-781a1caccbf6',R2='f16a4f86-8ea4-480a-96d2-6f640ff6a1d6';
const OP='bf7e50b7-3f64-454a-86bb-147a951a6b25';
const A='9678cb4c-52d7-464e-ad98-64395d901a64';
const B='8af1782e-ec11-4872-8c0c-8365fa0bdfe1';
function application(o={}){return {id:A,operation_id:OP,user_id:U,weight_kg:72.4,applied_at:'2026-12-09T13:15:00Z',undone_at:null,...o}}

test('accepts literal new weight in kg using Brazilian comma or dot',()=>{
  assert.equal(parseNewWeightKg('72,4'),72.4);
  assert.equal(parseNewWeightKg('72.4'),72.4);
  assert.equal(parseNewWeightKg(' 72 '),72);
  assert.equal(parseNewWeightKg('72,35'),72.35);
});
test('rejects omitted, stale implicit, malformed, out-of-range or executable values',()=>{
  for(const v of ['', ' ', undefined, null, 72.4,'0','-1','500.01','501','NaN','Infinity','72kg','7e1','72,123','1,234.5','0,5']){
    assert.equal(parseNewWeightKg(v),null,String(v));
  }
});
test('application needs a new explicit valid weight and context',()=>{
  const base={operationId:OP,routineId:R,scheduledDate:'2026-12-09',appliedAt:'2026-12-09T13:15:00-03:00'};
  assert.throws(()=>createWeightApplicationDraft({...base}),/INVALID_WEIGHT_APPLICATION_DRAFT/);
  assert.throws(()=>createWeightApplicationDraft({...base,weightInput:'72,4',operationId:'invalid'}),/INVALID_WEIGHT_APPLICATION_DRAFT/);
  assert.throws(()=>createWeightApplicationDraft({...base,weightInput:'72,4',appliedAt:'tomorrow'}),/INVALID_WEIGHT_APPLICATION_DRAFT/);
  assert.throws(()=>createWeightApplicationDraft({...base,weightInput:'0'}),/INVALID_WEIGHT_APPLICATION_DRAFT/);
});
test('draft has stable operation id and canonical weight, no invented value',()=>{
  const draft=createWeightApplicationDraft({operationId:OP,routineId:R,scheduledDate:'2026-12-09',
    weightInput:'72,4',appliedAt:'2026-12-09T13:15:00-03:00'});
  assert.equal(draft.weightKg,72.4);
  assert.equal(draft.operationId,OP);
  assert.equal(draft.appliedAt,'2026-12-09T16:15:00.000Z');
  assert.equal(Object.isFrozen(draft),true);
  assert.equal(Object.hasOwn(draft,'previousWeight'),false);
});
test('history excludes old applications with no weight rather than backfilling',()=>{
  const rows=[application({weight_kg:null}),application({id:B,weight_kg:71.9})];
  assert.equal(confirmedWeightTimeline(rows,{userId:U}).length,1);
  assert.equal(confirmedWeightTimeline([application({weight_kg:null})],{userId:U}).length,0);
});
test('history never mixes accounts or undone applications',()=>{
  const rows=[application(),application({id:B,user_id:OTHER,operation_id:R2}),
    application({id:B,operation_id:R2,undone_at:'2026-12-10T00:00:00Z',weight_kg:70})];
  const points=confirmedWeightTimeline(rows,{userId:U});
  assert.deepEqual(points.map(x=>x.applicationId),[A]);
  assert.equal(confirmedWeightTimeline(rows,{userId:OTHER}).length,1);
  assert.deepEqual(confirmedWeightTimeline(rows,{}),[]);
});
test('multiple applications on one date preserve separate weight observations',()=>{
  const rows=[application({weight_kg:72.1,applied_at:'2026-12-09T09:00:00Z'}),
    application({id:B,operation_id:R2,weight_kg:72.3,applied_at:'2026-12-09T18:00:00Z'})];
  const points=confirmedWeightTimeline(rows,{userId:U});
  assert.equal(points.length,2);
  assert.deepEqual(points.map(x=>x.weightKg),[72.1,72.3]);
});
test('trend sorts by instant and does not invent delta for only one measurement',()=>{
  const rows=[application({id:B,operation_id:R2,weight_kg:71.3,applied_at:'2026-12-10T18:00:00Z'}),
    application({weight_kg:72.4,applied_at:'2026-12-09T09:00:00Z'})];
  const trend=bodyWeightTrend(rows,{userId:U});
  assert.equal(trend.latestKg,71.3);
  assert.equal(trend.changeKg,-1.1);
  assert.equal(bodyWeightTrend(rows.slice(0,1),{userId:U}).changeKg,null);
});
test('unconfirmed or malformed events are omitted from confirmed history',()=>{
  assert.equal(confirmedWeightTimeline([application({operation_id:null})],{userId:U}).length,0);
  assert.equal(confirmedWeightTimeline([application({id:null})],{userId:U}).length,0);
  assert.equal(confirmedWeightTimeline([application({applied_at:'nope'})],{userId:U}).length,0);
});
