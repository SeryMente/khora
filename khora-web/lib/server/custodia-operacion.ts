import { createHash, randomUUID } from "node:crypto";
import { cifrarTexto, descifrarTexto } from "./cripto";
import type { Pool } from "pg";

type DB=Pick<Pool,"query">;
export type OperationKind="transcripcion_v1"|"transporte_v1";
export type OperationSpec={usuario:string;sessionId:string;tipo:OperationKind;revision:string;total:number};
export type OperationRef=Readonly<OperationSpec&{id:string}>;
export type OperationState={id:string;estado:"pendiente"|"procesando"|"completa"|"revocada";next:number;total:number};
export type OperationLease={id:string;unit:number;leaseId:string;fence:string};
const sha=(s:string)=>createHash("sha256").update(s,"utf8").digest("hex");
const validHash=(s:string)=>/^[a-f0-9]{64}$/.test(s);
const leaseSeconds=90;

// Same owner/coherence rule as the scoped transcription lookup. Do not claim a
// session or infer its owner from the caller. Recheck on every SQL access.
const scoped=(session:string,owner:string)=>`EXISTS (
 SELECT 1 FROM dictado_session s LEFT JOIN volcado v ON v.id=s.volcado_id
 WHERE s.session_id=${session} AND COALESCE(s.custodia_owner,s.checkpoint_usuario,v.usuario)=${owner}
 AND (s.custodia_owner IS NULL OR s.custodia_owner=${owner})
 AND (s.checkpoint_usuario IS NULL OR s.checkpoint_usuario=${owner})
 AND (v.id IS NULL OR v.usuario=${owner})
 AND NOT EXISTS (
   SELECT 1 FROM dictado_audio_parte p JOIN volcado w ON w.id=p.volcado_id
   WHERE p.session_id=s.session_id AND w.usuario IS DISTINCT FROM ${owner}
 )
)`;
const bound=`o.id=$1 AND o.usuario=$2 AND o.session_id=$3 AND o.tipo=$4 AND o.revision=$5
 AND o.total_unidades=$6 AND ${scoped("o.session_id","o.usuario")}`;
function params(op:OperationRef){return [op.id,op.usuario,op.sessionId,op.tipo,op.revision,op.total];}
export function operationRef(spec:OperationSpec):OperationRef{
 if(!spec.usuario||spec.usuario.trim()!==spec.usuario||!spec.sessionId||!validHash(spec.revision)||
 !["transcripcion_v1","transporte_v1"].includes(spec.tipo)||!Number.isInteger(spec.total)||spec.total<=0||spec.total>2147483647)throw Error("operacion_identidad_invalida");
 const id=sha(JSON.stringify(["khora-operation-v1",spec.usuario,spec.sessionId,spec.tipo,spec.revision]));
 return {...spec,id};
}
function state(row:any):OperationState{
 if(!row)throw Error("operacion_no_encontrada");
 return{id:String(row.id),estado:row.estado,next:Number(row.siguiente_unidad),total:Number(row.total_unidades)};
}
export async function readOperation(db:DB,op:OperationRef):Promise<OperationState>{
 const r=await db.query(`SELECT o.id,o.estado,o.siguiente_unidad,o.total_unidades FROM dictado_operacion o WHERE ${bound}`,params(op));
 return state(r.rows[0]);
}
export async function ensureOperation(db:DB,op:OperationRef):Promise<OperationState>{
 // The old worker sees only dictado_custodia_trabajo. It cannot pick these jobs.
 await db.query(`INSERT INTO dictado_operacion(id,usuario,session_id,tipo,revision,total_unidades)
 SELECT $1,$2,$3,$4,$5,$6 WHERE ${scoped("$3","$2")}
 ON CONFLICT(id) DO NOTHING`,params(op));
 return readOperation(db,op);
}
export async function claimOperation(db:DB,op:OperationRef):Promise<OperationLease|null>{
 const leaseId=randomUUID();
 const r=await db.query(`UPDATE dictado_operacion o SET estado='procesando',lease_id=$7,
 lease_until=clock_timestamp()+($8::int*interval '1 second'),fence=o.fence+1,actualizado_en=clock_timestamp()
 WHERE ${bound} AND o.siguiente_unidad<o.total_unidades
 AND (o.estado='pendiente' OR (o.estado='procesando' AND o.lease_until<=clock_timestamp()))
 RETURNING o.id,o.siguiente_unidad,o.lease_id,o.fence`,[...params(op),leaseId,leaseSeconds]);
 const row=r.rows[0];return row?{id:String(row.id),unit:Number(row.siguiente_unidad),leaseId:String(row.lease_id),fence:String(row.fence)}:null;
}
function assertLease(op:OperationRef,lease:OperationLease){
 if(op.id!==lease.id||!Number.isInteger(lease.unit)||lease.unit<0||lease.unit>=op.total||
 !/^[a-f0-9-]{36}$/.test(lease.leaseId)||!/^[1-9]\d*$/.test(lease.fence))throw Error("operacion_lease_invalido");
}
export type PreparedReceipt={ciphertext:string;digest:string};
export function prepareOperationReceipt(value:unknown):PreparedReceipt{
 const json=JSON.stringify(value);if(json===undefined)throw Error("operacion_recibo_invalido");
 const ciphertext=cifrarTexto(json);return{ciphertext,digest:sha(ciphertext)};
}
const leaseBound=`o.estado='procesando' AND o.lease_id=$7::uuid AND o.fence=$8::bigint
 AND o.siguiente_unidad=$9 AND o.lease_until>clock_timestamp()`;
export async function commitOperationUnit(db:DB,op:OperationRef,lease:OperationLease,receipt:PreparedReceipt):Promise<boolean>{
 assertLease(op,lease);
 if(!receipt.ciphertext.startsWith("khc1.")||receipt.digest!==sha(receipt.ciphertext))throw Error("operacion_recibo_invalido");
 // Receipt + cursor advance are a single atomic statement. The stale worker
 // cannot publish after expiration, a new fence, source revocation or completion.
 const r=await db.query(`WITH accepted AS (
 UPDATE dictado_operacion o SET siguiente_unidad=o.siguiente_unidad+1,
 estado=CASE WHEN o.siguiente_unidad+1=o.total_unidades THEN 'completa' ELSE 'pendiente' END,
 lease_id=NULL,lease_until=NULL,actualizado_en=clock_timestamp()
 WHERE ${bound} AND ${leaseBound} RETURNING o.id
 ) INSERT INTO dictado_operacion_recibo(operacion_id,unidad,recibo,sha256,fence)
 SELECT id,$9,$10,$11,$8::bigint FROM accepted RETURNING unidad`,
 [...params(op),lease.leaseId,lease.fence,lease.unit,receipt.ciphertext,receipt.digest]);
 if(r.rowCount===1)return true;
 // Lost ACK after commit: exact ciphertext and fence can be acknowledged again,
 // but not overwritten, not accepted as another unit, nor exposed after revocation.
 const prior=await db.query(`SELECT r.sha256,r.fence FROM dictado_operacion o
 JOIN dictado_operacion_recibo r ON r.operacion_id=o.id AND r.unidad=$7
 WHERE ${bound} AND o.estado<>'revocada' AND o.siguiente_unidad>$7`,[...params(op),lease.unit]);
 return prior.rows.length===1&&prior.rows[0].sha256===receipt.digest&&String(prior.rows[0].fence)===lease.fence;
}
export async function releaseOperationLease(db:DB,op:OperationRef,lease:OperationLease):Promise<boolean>{
 assertLease(op,lease);
 const r=await db.query(`UPDATE dictado_operacion o SET estado='pendiente',lease_id=NULL,lease_until=NULL,actualizado_en=clock_timestamp()
 WHERE ${bound} AND ${leaseBound} RETURNING o.id`,[...params(op),lease.leaseId,lease.fence,lease.unit]);
 return r.rowCount===1;
}
export async function revokeOperation(db:DB,op:OperationRef):Promise<boolean>{
 const r=await db.query(`UPDATE dictado_operacion o SET estado='revocada',lease_id=NULL,lease_until=NULL,
 fence=o.fence+1,actualizado_en=clock_timestamp()
 WHERE ${bound} AND o.estado<>'revocada' RETURNING o.id`,params(op));
 return r.rowCount===1;
}
export async function completedOperationReceipts<T>(db:DB,op:OperationRef):Promise<T[]>{
 const r=await db.query(`SELECT r.unidad,r.recibo,r.sha256 FROM dictado_operacion o
 JOIN dictado_operacion_recibo r ON r.operacion_id=o.id
 WHERE ${bound} AND o.estado='completa' ORDER BY r.unidad`,params(op));
 if(r.rows.length!==op.total)throw Error("operacion_incompleta");
 return r.rows.map((x,i)=>{
  if(Number(x.unidad)!==i||typeof x.recibo!=="string"||!x.recibo.startsWith("khc1.")||sha(x.recibo)!==x.sha256)throw Error("operacion_integridad");
  return JSON.parse(descifrarTexto(x.recibo)) as T;
 });
}
// One request/work unit. The source-specific callback must pin and recheck its
// manifest and authorization; no open DB transaction over a provider call.
// Exactly-once publication, NOT exactly-once external execution (provider ACK lost).
export async function advanceOperation<T>(db:DB,op:OperationRef,checkCurrent:()=>Promise<boolean>,execute:(unit:number)=>Promise<T>):Promise<OperationState>{
 const requireCurrent=async()=>{if(!await checkCurrent())throw Error("operacion_fuente_cambiada");};
 await requireCurrent();
 const initial=await ensureOperation(db,op);
 if(initial.estado==="revocada")throw Error("operacion_revocada");
 if(initial.estado==="completa"){await requireCurrent();return initial;}
 const lease=await claimOperation(db,op);
 if(!lease){await requireCurrent();return readOperation(db,op);}
 try{
  await requireCurrent();
  const value=await execute(lease.unit);
  await requireCurrent();
  if(!await commitOperationUnit(db,op,lease,prepareOperationReceipt(value)))throw Error("operacion_lease_perdido");
  await requireCurrent();
  return readOperation(db,op);
 }catch(error){await releaseOperationLease(db,op,lease).catch(()=>undefined);throw error;}
}

export type TranscriptionAttemptRequest={
 usuario:string;sessionId:string;sourceRevision:string;total:number;attemptId:string;
 expectedOperationId?:string;retryFrom?:string
};
export type TranscriptionAttempt={op:OperationRef;attemptId:string;attemptNo:number;retryOf:string|null};
const attemptUuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function attemptRef(req:TranscriptionAttemptRequest,attemptId:string){
 return operationRef({usuario:req.usuario,sessionId:req.sessionId,tipo:"transcripcion_v1",
  revision:sha(JSON.stringify(["stt-attempt-v1",req.sourceRevision,attemptId])),total:req.total});
}
function attemptFromRow(req:TranscriptionAttemptRequest,row:any):TranscriptionAttempt{
 if(!row||row.estado==="revocada")throw Error("operacion_revocada");
 const id=String(row.attempt_id),op=attemptRef(req,id);
 if(op.id!==row.id||op.revision!==row.revision||Number(row.total_unidades)!==op.total)throw Error("transcripcion_intento_incoherente");
 return {op,attemptId:id,attemptNo:Number(row.attempt_no),retryOf:row.retry_of??null};
}
/** Server-side attempt directory: a new browser/origin resumes the latest
 * current-source attempt, while an explicit retry names its completed parent.
 * Serialize only metadata creation; never hold this lock over external I/O. */
export async function resolveTranscriptionAttempt(db:Pick<Pool,"connect">,req:TranscriptionAttemptRequest):Promise<TranscriptionAttempt>{
 if(!validHash(req.sourceRevision)||!attemptUuid.test(req.attemptId)||
 (req.expectedOperationId!==undefined&&!validHash(req.expectedOperationId))||
 (req.retryFrom!==undefined&&!validHash(req.retryFrom))||
 (req.expectedOperationId&&req.retryFrom))throw Error("transcripcion_solicitud_invalida");
 const requested=req.attemptId.toLowerCase();
 const initial=attemptRef(req,requested);
 const client=await db.connect();
 try{
  await client.query("BEGIN");
  const allowed=await client.query(`SELECT outer_s.session_id FROM dictado_session outer_s
   WHERE outer_s.session_id=$1 AND ${scoped("outer_s.session_id","$2")} FOR UPDATE OF outer_s`,[req.sessionId,req.usuario]);
  if(allowed.rows.length!==1)throw Error("transcripcion_fuente_no_disponible");
  const key=[req.usuario,req.sessionId,req.sourceRevision];
  const result=await client.query(`SELECT o.id,o.revision,o.total_unidades,o.estado,o.attempt_id,o.attempt_no,o.retry_of
   FROM dictado_operacion o WHERE o.usuario=$1 AND o.session_id=$2 AND o.tipo='transcripcion_v1'
   AND o.source_revision=$3 AND ${scoped("o.session_id","o.usuario")} ORDER BY o.attempt_no DESC`,key);
  const latest=result.rows[0];
  const replay=result.rows.find(row=>String(row.attempt_id)===requested);
  let selected:any;
  if(req.expectedOperationId){
   selected=result.rows.find(row=>row.id===req.expectedOperationId);
   if(!selected)throw Error("transcripcion_revision_cambiada");
  }else if(req.retryFrom){
   if(replay){
    if(replay.retry_of!==req.retryFrom)throw Error("transcripcion_reintento_incoherente");
    selected=replay;
   }else if(latest?.retry_of===req.retryFrom){
    selected=latest;
   }else if(!latest||latest.id!==req.retryFrom||latest.estado!=="completa"){
    throw Error("transcripcion_reintento_no_autorizado");
   }
  }else{
   selected=replay??latest;
  }
  if(!selected){
   if(latest&&Number(latest.total_unidades)!==initial.total)throw Error("transcripcion_intento_incoherente");
   const generation=latest?Number(latest.attempt_no)+1:1;
   const inserted=await client.query(`INSERT INTO dictado_operacion
    (id,usuario,session_id,tipo,revision,total_unidades,source_revision,attempt_id,attempt_no,retry_of)
    SELECT $1,$2,$3,$4,$5,$6,$7,$8::uuid,$9,$10 WHERE ${scoped("$3","$2")}
    RETURNING id,revision,total_unidades,estado,attempt_id,attempt_no,retry_of`,
    [...params(initial),req.sourceRevision,requested,generation,req.retryFrom??null]);
   selected=inserted.rows[0];
   if(!selected)throw Error("transcripcion_fuente_no_disponible");
  }
  const resolved=attemptFromRow(req,selected);
  await client.query("COMMIT");
  return resolved;
 }catch(error){await client.query("ROLLBACK").catch(()=>undefined);throw error;}
 finally{client.release();}
}

/** Read-only exact attempt lookup for final result; cannot create/retry/claim. */
export async function readTranscriptionAttempt(db:DB,req:TranscriptionAttemptRequest&{expectedOperationId:string}):Promise<TranscriptionAttempt>{
 if(!validHash(req.sourceRevision)||!validHash(req.expectedOperationId)||!attemptUuid.test(req.attemptId)||req.retryFrom!==undefined)throw Error("transcripcion_solicitud_invalida");
 const r=await db.query(`SELECT o.id,o.revision,o.total_unidades,o.estado,o.attempt_id,o.attempt_no,o.retry_of
 FROM dictado_operacion o WHERE o.id=$1 AND o.usuario=$2 AND o.session_id=$3 AND o.tipo='transcripcion_v1'
 AND o.source_revision=$4 AND ${scoped("o.session_id","o.usuario")}`,[req.expectedOperationId,req.usuario,req.sessionId,req.sourceRevision]);
 if(r.rows.length!==1)throw Error("transcripcion_revision_cambiada");
 return attemptFromRow(req,r.rows[0]);
}
