import { schemaMode } from "./custodia-schema-catalog";
import { verifyCustodiaDependency } from "./custodia-schema-dependencies";
import { getDb } from "./neon";
import { descifrarTexto,esTextoCifrado } from "./cripto";
import { anclaLugar,lugarConfirmado,reconocerLugar,type CronicaSugerencia } from "../cronica/lugar";
import { listarLugares } from "./cronica-lugares";
import { consultarGeoapify } from "../cronica/geoapify";
export const GEOAPIFY_LIMITS={global24h:2500,owner24h:100,minIntervalMs:250} as const;
export const GEOAPIFY_DDL=`CREATE TABLE IF NOT EXISTS khora_cronica_geo_requests (
 session_id text PRIMARY KEY, usuario text NOT NULL, requested_at timestamptz NOT NULL DEFAULT clock_timestamp()
); CREATE INDEX IF NOT EXISTS khora_cronica_geo_requests_time ON khora_cronica_geo_requests(requested_at);`;
let ready:Promise<unknown>|undefined;
async function ensure(){
  if(schemaMode(process.env.KHORA_SCHEMA_MODE)==="verify-only"){
    await verifyCustodiaDependency((sql,args)=>getDb().query(sql,args),"cronicaGeo");
    return;
  }
if(!ready)ready=getDb().query(GEOAPIFY_DDL).catch(e=>{ready=undefined;throw e;});await ready;}
// Rolling 24h limits, one reservation per capture, and a serialized 4 requests/sec admission gate.
// Coordinates and the provider result are NOT stored in the quota ledger.
export async function reservarConsultaGeo(owner:string,sessionId:string):Promise<boolean>{
 await ensure();const c=await getDb().connect();
 try{
  await c.query("BEGIN");
  await c.query("SELECT pg_advisory_xact_lock(hashtext($1))",["khora-cronica-geoapify-quota/v1"]);
  await c.query("DELETE FROM khora_cronica_geo_requests WHERE requested_at<clock_timestamp()-interval '48 hours'");
  const q=await c.query(`SELECT count(*)::int AS total,count(*) FILTER (WHERE usuario=$1)::int AS owner_count,
    COALESCE(EXTRACT(EPOCH FROM (clock_timestamp()-max(requested_at)))*1000,999999)::float8 AS last_ms
    FROM khora_cronica_geo_requests WHERE requested_at>=clock_timestamp()-interval '24 hours'`,[owner]);
  const n=q.rows[0];if(!n||Number(n.total)>=GEOAPIFY_LIMITS.global24h||Number(n.owner_count)>=GEOAPIFY_LIMITS.owner24h||Number(n.last_ms)<GEOAPIFY_LIMITS.minIntervalMs){await c.query("COMMIT");return false;}
  const r=await c.query("INSERT INTO khora_cronica_geo_requests(session_id,usuario) VALUES($1,$2) ON CONFLICT(session_id) DO NOTHING RETURNING session_id",[sessionId,owner]);
  await c.query("COMMIT");return r.rows.length===1;
 }catch(e){await c.query("ROLLBACK").catch(()=>undefined);throw e;}finally{c.release();}
}
export type GeoapifyResultado={status:"sugerida"|"omitida"|"sin_resultado"|"no_configurada"|"limite"|"no_disponible";suggestion?:CronicaSugerencia};
export async function direccionDeCaptura(owner:string,sessionId:string,positionAt:string,signal?:AbortSignal):Promise<GeoapifyResultado>{
 const key=process.env.GEOAPIFY_API_KEY?.trim();if(!key||key==="[SENSITIVE]")return {status:"no_configurada"};
 if(signal?.aborted)return {status:"omitida"};
 // The only accepted location is the latest encrypted checkpoint of an open owned Crónica.
 try{
  const r=await getDb().query(`SELECT c.snapshot FROM dictado_session s JOIN LATERAL
    (SELECT snapshot FROM dictado_checkpoint WHERE session_id=s.session_id AND usuario=$2 ORDER BY client_at DESC,creado_en DESC LIMIT 1)c ON true
    WHERE s.session_id=$1 AND s.estado<>'complete' AND COALESCE(s.custodia_owner,s.checkpoint_usuario)=$2`,[sessionId,owner]);
  if(!r.rows.length||!esTextoCifrado(r.rows[0].snapshot))return {status:"omitida"};
  const s=JSON.parse(descifrarTexto(r.rows[0].snapshot)),l=lugarConfirmado(s.cronicaLugar);
  if(s.sessionId!==sessionId||s.mode!=="cronica"||!l||l.address||l.addressOmitted||l.suggestedAddress||l.position?.source!=="device"||l.position.observedAt!==positionAt||!anclaLugar(l.position))return {status:"omitida"};
  const age=Date.now()-Date.parse(positionAt);if(!Number.isFinite(age)||age< -60000||age>600000)return {status:"omitida"};
  const places=await listarLugares(owner);
  if(reconocerLugar(l.position,places,l.name)?.address||places.some(p=>p.id===l.knownPlaceId&&!!p.address))return {status:"omitida"};
  if(signal?.aborted)return {status:"omitida"};
  if(!await reservarConsultaGeo(owner,sessionId))return {status:"limite"};
  if(signal?.aborted)return {status:"omitida"};
  const suggestion=await consultarGeoapify(l.position,key,fetch,signal);
  return suggestion?{status:"sugerida",suggestion}:{status:"sin_resultado"};
 }catch{return {status:"no_disponible"};}
}
