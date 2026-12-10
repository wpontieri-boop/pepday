// Candidate pure helpers for PepDay V3.0 weight capture.
// Wired in isolated feature branch only; not deployed to TEST or PROD.
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const DATE=/^\d{4}-\d{2}-\d{2}$/;
const NUMBER=/^\d{1,3}(?:[.,]\d{1,2})?$/;

// Never manufacture a new measurement from a previous application or defaults.
// The caller must supply the literal value explicitly entered for THIS action.
export function parseNewWeightKg(raw){
  if(typeof raw!=='string')return null;
  const clean=raw.trim();
  if(!NUMBER.test(clean))return null;
  const weightKg=Number(clean.replace(',','.'));
  return Number.isFinite(weightKg)&&weightKg>=1&&weightKg<=500?weightKg:null;
}

export function createWeightApplicationDraft({weightInput,operationId,routineId,scheduledDate,appliedAt}={}){
  const weightKg=parseNewWeightKg(weightInput);
  const time=typeof appliedAt==='string'?Date.parse(appliedAt):NaN;
  if(weightKg===null||!UUID.test(operationId||'')||!UUID.test(routineId||'')
    ||!DATE.test(scheduledDate||'')||!Number.isFinite(time)
    ||!/(?:Z|[+-]\d{2}:\d{2})$/i.test(appliedAt))throw new Error('INVALID_WEIGHT_APPLICATION_DRAFT');
  return Object.freeze({operationId,routineId,scheduledDate,
    appliedAt:new Date(time).toISOString(),weightKg});
}

// Only confirmed, active applications belonging to the signed-in account.
// Legacy applications without a body weight remain valid but are not plotted.
export function confirmedWeightTimeline(rows,{userId}={}){
  if(!Array.isArray(rows)||!UUID.test(userId||''))return Object.freeze([]);
  const result=[];
  for(const row of rows){
    if(!row||row.user_id!==userId||row.undone_at||row.undoneAt)continue;
    if(!UUID.test(row.id||'')||!UUID.test(row.operation_id||''))continue;
    const value=row.weight_kg;
    const weightKg=parseNewWeightKg(typeof value==='number'?String(value):value);
    const ms=Date.parse(row.applied_at||'');
    if(weightKg===null||!Number.isFinite(ms))continue;
    result.push({applicationId:row.id,weightKg,at:new Date(ms).toISOString()});
  }
  result.sort((a,b)=>a.at.localeCompare(b.at)||a.applicationId.localeCompare(b.applicationId));
  return result;
}

export function bodyWeightTrend(rows,options={}){
  const points=confirmedWeightTimeline(rows,options);
  if(!points.length)return {points,latestKg:null,changeKg:null};
  const latest=points.at(-1).weightKg;
  return {points,latestKg:latest,changeKg:points.length>1
    ?Math.round((latest-points[0].weightKg)*100)/100:null};
}
