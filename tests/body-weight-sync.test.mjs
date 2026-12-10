import test from 'node:test';
import assert from 'node:assert/strict';
import {createSyncApi,SyncApiError} from '../src/sync-api.mjs';

const operation={
  type:'application',entityType:'application',
  operationId:'bf7e50b7-3f64-454a-86bb-147a951a6b25',
  payload:{
    expectedUserId:'a3ebf624-86e8-4339-946c-8136c5d4f034',
    routineId:'ea7a40cf-09bc-4f24-a8c7-781a1caccbf6',
    routineVersionId:'4aac14ac-fd85-41b3-8be1-cf7b0e9acb2f',
    vialId:'dc244290-e2f5-49f0-88f1-31358e9fe5b4',
    scheduledDate:'2026-12-09',
    appliedAt:'2026-12-09T18:20:00.000Z',
    weightKg:72.4
  }
};
function mockClient(){return {auth:{
  getSession:async()=>({data:{session:{access_token:'QA_NON_SECRET_SESSION'}}}),
  refreshSession:async()=>({error:null})
}}}
function makeApi(received){
 return createSyncApi({
   client:mockClient(),
   config:{supabaseUrl:'https://qa.example.org',supabasePublishableKey:'sb_publishable_QA_ONLY'},
   fetchImpl:async(url,options)=>{
     received.push({url,options,body:JSON.parse(options.body)});
     return {ok:true,status:200,headers:{get:()=>null},json:async()=>({
       replay:false,application:{id:'a3ebf624-86e8-4339-946c-8136c5d4f034',weight_kg:72.4},
       movement:{id:'x'},vial:{id:'y',remaining_mg:5}
     })};
   }
 });
}

test('new application sends validated kg only to versioned RPC',async()=>{
 const received=[],api=makeApi(received),out=await api.send(operation);
 assert.equal(received.length,1);
 assert.match(received[0].url,/\/rest\/v1\/rpc\/register_application_with_weight$/);
 assert.equal(received[0].body.p_weight_kg,72.4);
 assert.equal(received[0].body.p_operation_id,operation.operationId);
 assert.equal(received[0].body.p_applied_at,operation.payload.appliedAt);
 assert.equal(out.application.weight_kg,72.4);
});
test('old pending operation without weight uses legacy RPC only',async()=>{
 const received=[],api=makeApi(received),legacy={...operation,payload:{...operation.payload}};
 delete legacy.payload.weightKg;
 await api.send(legacy);
 assert.match(received[0].url,/\/rest\/v1\/rpc\/register_application$/);
 assert.equal(Object.hasOwn(received[0].body,'p_weight_kg'),false);
});
test('weight is never silently removed to retry legacy route',async()=>{
 for(const invalid of [null,0,500.01,'72kg','',-3]){
   const received=[],api=makeApi(received);
   await assert.rejects(api.send({...operation,payload:{...operation.payload,weightKg:invalid}}),
     error=>error instanceof SyncApiError&&error.code==='WEIGHT_REQUIRED');
   assert.equal(received.length,0);
 }
});
test('retries keep same operation UUID, date and weight',async()=>{
 const received=[],api=makeApi(received);
 await api.send(operation);await api.send(operation);
 assert.deepEqual(received.map(x=>x.body),[received[0].body,received[0].body]);
});
test('no auth token means no RPC request',async()=>{
 const received=[];
 const api=createSyncApi({
   client:{auth:{getSession:async()=>({data:{session:null}}),refreshSession:async()=>({error:null})}},
   config:{supabaseUrl:'https://qa.example.org',supabasePublishableKey:'sb_publishable_QA_ONLY'},
   fetchImpl:async()=>{received.push(true)}
 });
 await assert.rejects(api.send(operation),error=>error.code==='AUTH_SESSION_MISSING');
 assert.equal(received.length,0);
});
