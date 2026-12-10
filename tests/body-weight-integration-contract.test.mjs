import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const source=async path=>readFile(new URL('../'+path,import.meta.url),'utf8');

test('profile and modal are accessible and weight begins blank',async()=>{
 const html=await source('index.html');
 for(const id of ['weightEntryDialog','weightEntryForm','weightEntryValue','weightEntryConfirm','weightEntryCancel',
   'weightHistoryCard','weightCurrent','weightDelta','weightHistoryChart','weightHistoryList']){
   assert.match(html,new RegExp('id="'+id+'"'));
 }
 assert.match(html,/id="weightEntryValue"[^>]*inputmode="decimal"/);
 assert.match(html,/id="weightEntryConfirm"[^>]*disabled/);
 assert.match(html,/id="weightEntryCancel"[^>]*formnovalidate/);
 assert.match(html,/<section class="card weight-history-card hidden" id="weightHistoryCard"/);
});
test('Register action requests new kg BEFORE creating outbox, undo remains separate',async()=>{
 const app=await source('app.js');
 const start=app.indexOf('async function toggleDone(id)');
 const finish=app.indexOf('window.toggleDone=toggleDone');
 const code=app.slice(start,finish);
 assert.ok(start>=0&&finish>start);
 assert.ok(code.indexOf('const weightInput=await askFreshWeight()')>=0);
 assert.ok(code.indexOf('const weightInput=await askFreshWeight()')<code.indexOf('await repository.enqueueApplicationIntent'));
 assert.match(code,/if\(weightInput===null\|\|!isCurrent\(\)\)return false/);
 assert.match(code,/weightKg:draft\.weightKg,appliedAt:draft\.appliedAt/);
 assert.match(code,/if\(application\)\{\s*await repository\.enqueueUndoIntent/);
});
test('dialog never auto-fills last weight or opens on stale account',async()=>{
 const code=await source('app.js');
 assert.match(code,/input\.value=''/);
 assert.match(code,/initialScope!==localRepository\?\.accountScope/);
 assert.match(code,/weightDialogPending/);
 assert.match(code,/if\(\$\('#weightEntryDialog'\)\?\.open\)/);
 assert.doesNotMatch(code,/input\.value=current\.latestKg/);
});
test('application outbox refuses missing weight and transports exactly confirmed payload',async()=>{
 const repo=await source('src/pepday-repository.mjs');
 assert.match(repo,/async enqueueApplicationIntent\(\{operationId,routine,vial,scheduledDate,weightKg,appliedAt\}\)/);
 assert.match(repo,/error\.code='WEIGHT_REQUIRED'/);
 assert.match(repo,/scheduledDate,appliedAt,weightKg:confirmedKg/);
});
test('sync sends new weighed requests to versioned RPC and old pending to legacy',async()=>{
 const code=await source('src/sync-api.mjs');
 assert.match(code,/const hasWeight=Object\.hasOwn\(p,'weightKg'\)/);
 assert.match(code,/register_application_with_weight':'register_application'/);
 assert.match(code,/if\(hasWeight\)args\.p_weight_kg=validatedWeight/);
 assert.match(code,/if\(hasWeight\)ensure\(validatedWeight!==null/);
});
test('body-weight history is derived from confirmed account applications only',async()=>{
 const code=await source('src/body-weight-entry.mjs');
 assert.match(code,/row\.user_id!==userId\|\|row\.undone_at\|\|row\.undoneAt/);
 assert.match(code,/const value=row\.weight_kg/);
 assert.match(code,/return result/);
 const remote=await source('src/remote-snapshot.mjs');
 assert.match(remote,/\.\.\.structuredClone\(row\)/);
});
test('DB candidate SQL is inert, owner scoped, atomic and replay-safe',async()=>{
 const sql=await source('docs/operations/WEIGHT-APPLICATION-RPC-SQL-DRAFT-20261209.sql');
 assert.match(sql,/DO NOT APPLY TO SUPABASE TEST OR PROD/);
 assert.match(sql,/alter table public\.applications/);
 assert.match(sql,/add column if not exists weight_kg numeric\(5,2\) null/);
 assert.match(sql,/auth\.uid\(\)/);
 assert.match(sql,/p_expected_user is distinct from u/);
 assert.match(sql,/user_id=u and operation_id=p_operation_id/);
 assert.match(sql,/public\.register_application\(/);
 assert.match(sql,/UUID de operação reutilizado com peso diferente/);
 assert.match(sql,/Reenvio antigo sem peso confirmado/);
 assert.match(sql,/grant execute on function public\.register_application_with_weight[\s\S]*to authenticated;/);
 assert.doesNotMatch(sql,/\btruncate\b|\bdrop table\b/i);
});
test('UI is informational only and does not use weight to alter doses',async()=>{
 const app=await source('app.js'),html=await source('index.html');
 assert.match(html,/não indica efeito de uma substância ou tratamento/);
 assert.doesNotMatch(app,/doseValue\s*=\s*.*weightKg|weightKg\s*\*\s*dose/i);
 assert.match(app,/renderWeightHistory\(\)/);
 assert.match(app,/chart\.replaceChildren\(\)/);
});
