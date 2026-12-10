import { schemaMode } from "./custodia-schema-catalog";
import { verifyCustodiaDependency } from "./custodia-schema-dependencies";
import { getDb } from "./neon";
import { cifrarTexto,descifrarTexto,esTextoCifrado } from "./cripto";
import { LugarConocidoSchema,recordarCandidato,lugarConfirmado,reconocerLugar,normalizarNombreLugar,type LugarConocido } from "../cronica/lugar";
import type { Pool,PoolClient } from "pg";
// Isolated private user-data catalog. Failures never invalidate a sealed capture.
export const CRONICA_LUGARES_DDL=`CREATE TABLE IF NOT EXISTS khora_cronica_lugares (
  usuario text NOT NULL,lugar_id uuid NOT NULL,payload_encrypted text NOT NULL,
  actualizado_en timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(usuario,lugar_id)
);`;
let schemaReady:Promise<unknown>|undefined;
async function ready(){
  if(schemaMode(process.env.KHORA_SCHEMA_MODE)==="verify-only"){
    await verifyCustodiaDependency((sql,args)=>getDb().query(sql,args),"cronicaLugares");
    return;
  }
if(!schemaReady)schemaReady=getDb().query(CRONICA_LUGARES_DDL).catch(e=>{schemaReady=undefined;throw e;});await schemaReady;}
function decode(row:{lugar_id:string;payload_encrypted:string}):LugarConocido{
  if(!esTextoCifrado(row.payload_encrypted))throw Error("catalogo_no_cifrado");
  const p=LugarConocidoSchema.parse(JSON.parse(descifrarTexto(row.payload_encrypted)));
  if(p.id!==row.lugar_id)throw Error("catalogo_identidad_inconsistente");return p;
}
async function read(owner:string,db:Pool|PoolClient){
  const r=await db.query("SELECT lugar_id,payload_encrypted FROM khora_cronica_lugares WHERE usuario=$1 ORDER BY actualizado_en DESC,lugar_id LIMIT 501",[owner]);
  if(r.rows.length>500)throw Error("catalogo_limite");return r.rows.map(decode);
}
export async function listarLugares(owner:string){await ready();return read(owner,getDb());}
export async function eliminarLugar(owner:string,id:string){
  await ready();const c=await getDb().connect();
  try{await c.query("BEGIN");await c.query("SELECT pg_advisory_xact_lock(hashtext($1))",["khora-cronica-lugares:"+owner]);
    await c.query("DELETE FROM khora_cronica_lugares WHERE usuario=$1 AND lugar_id=$2",[owner,id]);
    const found=await c.query("SELECT 1 FROM khora_cronica_lugares WHERE usuario=$1 AND lugar_id=$2",[owner,id]);
    if(found.rows.length)throw Error("catalogo_eliminacion_no_confirmada");await c.query("COMMIT");
  }catch(e){await c.query("ROLLBACK").catch(()=>undefined);throw e;}finally{c.release();}
}
export type CatalogoResultado="guardado"|"conocido"|"insuficiente"|"pendiente";
export async function recordarLugarArchivado(owner:string,sessionId:string):Promise<CatalogoResultado>{
  const db=getDb();
  const r=await db.query(`SELECT c.snapshot FROM dictado_session s JOIN LATERAL
    (SELECT snapshot FROM dictado_checkpoint WHERE session_id=s.session_id AND usuario=$2 ORDER BY client_at DESC,creado_en DESC LIMIT 1)c ON true
    WHERE s.session_id=$1 AND s.estado='complete' AND COALESCE(s.custodia_owner,s.checkpoint_usuario)=$2 AND s.volcado_id IS NOT NULL`,[sessionId,owner]);
  if(!r.rows.length)return "insuficiente";
  if(!esTextoCifrado(r.rows[0].snapshot))throw Error("checkpoint_no_cifrado");
  const snapshot=JSON.parse(descifrarTexto(r.rows[0].snapshot)),current=lugarConfirmado(snapshot.cronicaLugar);
  if(snapshot.mode!=="cronica"||!current)return "insuficiente";
  const candidate=recordarCandidato(current,sessionId);if(!candidate)return "insuficiente";
  await ready();const c=await db.connect();
  try{
    await c.query("BEGIN");await c.query("SELECT pg_advisory_xact_lock(hashtext($1))",["khora-cronica-lugares:"+owner]);
    const places=await read(owner,c);
    const sameName=(p:LugarConocido)=>normalizarNombreLugar(p.name)===normalizarNombreLugar(candidate.name);
    const sameAddress=(p:LugarConocido)=>!!p.address&&!!candidate.address&&normalizarNombreLugar(p.address)===normalizarNombreLugar(candidate.address);
    const spatial=reconocerLugar(current.position,places,candidate.name);
    const selected=places.find(p=>p.id===current.knownPlaceId&&sameName(p));
    const exact=places.find(p=>sameName(p)&&sameAddress(p));
    const existing=places.find(p=>p.id===candidate.id)||selected||spatial||exact;
    if(existing){
      const address=current.address?.source==="manual"?candidate.address:(existing.address||candidate.address);
      const updated=LugarConocidoSchema.parse({...existing,anchor:existing.anchor||candidate.anchor,...(address?{address}:{})});
      if(JSON.stringify(updated)===JSON.stringify(existing)){await c.query("COMMIT");return "conocido";}
      candidate.id=existing.id;candidate.name=updated.name;candidate.anchor=updated.anchor;candidate.address=updated.address;
    }else if(places.length>=500){await c.query("COMMIT");return "pendiente";}
    const payload=cifrarTexto(JSON.stringify(candidate));
    await c.query(`INSERT INTO khora_cronica_lugares(usuario,lugar_id,payload_encrypted) VALUES($1,$2,$3)
      ON CONFLICT(usuario,lugar_id) DO UPDATE SET payload_encrypted=EXCLUDED.payload_encrypted,actualizado_en=now()`,[owner,candidate.id,payload]);
    const back=await c.query("SELECT lugar_id,payload_encrypted FROM khora_cronica_lugares WHERE usuario=$1 AND lugar_id=$2",[owner,candidate.id]);
    if(!back.rows.length||JSON.stringify(decode(back.rows[0]))!==JSON.stringify(LugarConocidoSchema.parse(JSON.parse(JSON.stringify(candidate)))))throw Error("catalogo_relectura_no_confirmada");
    await c.query("COMMIT");return "guardado";
  }catch(e){await c.query("ROLLBACK").catch(()=>undefined);throw e;}finally{c.release();}
}
