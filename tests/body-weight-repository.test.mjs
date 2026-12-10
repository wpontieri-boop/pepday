import test from 'node:test';
import assert from 'node:assert/strict';
import {indexedDB} from 'fake-indexeddb';
import {openPepDayRepository} from '../src/pepday-repository.mjs';

let sequence=0;
const USER='a3ebf624-86e8-4339-946c-8136c5d4f034';
const OTHER='b2ed246c-b53d-451e-9e2e-663c6c8b5fad';
const routine={id:'QA-LOCAL-ROUTINE',remoteRef:{status:'synced',id:'QA-REMOTE-ROUTINE',versionId:'QA-REMOTE-VERSION'}};
const vial={id:'QA-LOCAL-VIAL',initialMg:10,remainingMg:10,remoteRef:{status:'synced',id:'QA-REMOTE-VIAL'}};
const when='2026-12-10T15:00:00Z';
const day='2026-12-10';
const op=()=>`a1111111-1111-4111-8111-${String(++sequence).padStart(12,'0')}`;
async function withRepo(fn){
  const name=`pepday-weight-qa-${Date.now()}-${++sequence}`;
  const repository=await openPepDayRepository({accountScope:`user:${USER}`,indexedDBFactory:indexedDB,databaseName:name});
  try{
    await repository.vials.put(vial);
    return await fn(repository);
  }finally{
    repository.close();
    await new Promise((resolve,reject)=>{
      const req=indexedDB.deleteDatabase(name);
      req.onsuccess=resolve;req.onerror=()=>reject(req.error);
    });
  }
}
test('fresh weight is mandatory at repository boundary; cancel creates no outbox',()=>withRepo(async repo=>{
  for(const weightKg of [undefined,null,'',0,-1,501,'70kg']){
    await assert.rejects(repo.enqueueApplicationIntent({
      operationId:op(),routine,vial,scheduledDate:day,weightKg,appliedAt:when
    }),error=>error?.code==='WEIGHT_REQUIRED');
  }
  assert.equal((await repo.outbox.list()).length,0);
  assert.equal((await repo.vials.get(vial.id)).remainingMg,10);
}));
test('valid weight and timestamp are persisted in the same outbox intent, not applied optimistically',()=>withRepo(async repo=>{
  const operationId=op();
  await repo.enqueueApplicationIntent({
    operationId,routine,vial,scheduledDate:day,weightKg:'72,45',appliedAt:when
  });
  const list=await repo.outbox.list();
  assert.equal(list.length,1);
  assert.equal(list[0].operationId,operationId);
  assert.equal(list[0].payload.weightKg,72.45);
  assert.equal(list[0].payload.appliedAt,when);
  assert.equal(list[0].payload.routineId,routine.remoteRef.id);
  assert.equal(list[0].payload.vialId,vial.remoteRef.id);
  assert.equal((await repo.vials.get(vial.id)).remainingMg,10);
  assert.equal((await repo.applications.list()).length,0);
}));
test('offline prerequisite resolution preserves the original weight and operation identity',()=>withRepo(async repo=>{
  const operationId=op();
  await repo.enqueueApplicationIntent({
    operationId,routine:{id:routine.id},vial:{id:vial.id},
    scheduledDate:day,weightKg:71.8,appliedAt:when
  });
  const pending=await repo.outbox.get(operationId);
  assert.equal(pending.blockedReason,'remote-prerequisites');
  assert.equal(pending.payload.weightKg,71.8);
  const result=await repo.outbox.resolvePrerequisites(operationId,{
    payload:{...pending.payload,routineId:routine.remoteRef.id,
      routineVersionId:routine.remoteRef.versionId,vialId:vial.remoteRef.id}
  });
  assert.equal(result.operationId,operationId);
  assert.equal(result.payload.weightKg,71.8);
  assert.equal(result.payload.appliedAt,when);
}));
test('changing account scope cannot expose a previous account weight intent',()=>withRepo(async repo=>{
  const operationId=op();
  await repo.enqueueApplicationIntent({operationId,routine,vial,scheduledDate:day,weightKg:70.2,appliedAt:when});
  repo.setAccountScope(`user:${OTHER}`);
  assert.equal((await repo.outbox.list()).length,0);
  repo.setAccountScope(`user:${USER}`);
  const history=await repo.outbox.list();
  assert.equal(history.length,1);
  assert.equal(history[0].payload.weightKg,70.2);
}));
