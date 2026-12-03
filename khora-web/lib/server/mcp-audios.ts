import { getMcpReadOnlyDb } from "./mcp-db";
import { leerBlobVerificado } from "./audio-mp3";
import { assertCustodiaReadOnlyRole, toolKhoraCustodiaLeerRecuperacion } from "./mcp-custodia";
import { createHash } from "node:crypto";
export async function toolKhoraListarAudios(actor:string,args:{limite?:number;offset?:number}) {
  const db=getMcpReadOnlyDb();
  await assertCustodiaReadOnlyRole(db);
  const r=await db.query(`SELECT s.session_id,v.id AS volcado_id,v.folio,v.titulo,s.estado AS estado_captura,s.total_partes,count(p.id)::int AS partes_registradas,COALESCE(sum(p.bytes),0)::bigint AS bytes_originales,COALESCE(m.estado,'pendiente') AS estado_mp3,m.sha256 AS mp3_sha256,m.bytes AS mp3_bytes,m.ultimo_error AS mp3_error,m.source_parts AS mp3_hasta_parte,m.captura_completa AS mp3_captura_completa FROM dictado_session s LEFT JOIN volcado v ON v.id=s.volcado_id JOIN dictado_audio_parte p ON p.session_id=s.session_id LEFT JOIN dictado_mp3 m ON m.session_id=s.session_id WHERE COALESCE(s.custodia_owner,s.checkpoint_usuario,v.usuario)=$1 GROUP BY s.session_id,v.id,v.folio,v.titulo,m.estado,m.sha256,m.bytes,m.ultimo_error,m.source_parts,m.captura_completa ORDER BY s.actualizado_en DESC LIMIT $2 OFFSET $3`,[actor,Math.min(100,Math.max(1,args.limite||20)),Math.max(0,args.offset||0)]);
  return {audios:r.rows,limite:args.limite||20,offset:args.offset||0,nota:"El índice describe registros, no sustituye la verificación de bytes que efectúa khora_leer_audio. Incluye capturas aún no archivadas."};
}
export async function toolKhoraLeerAudio(actor:string,args:{id:string;formato?:"original"|"mp3"|"master_wav";parte?:number;offset_bytes?:number;limite_bytes?:number;sha256_esperado?:string;fuente?:"microphone"|"chrome_tab"},dictadoOnly=false,db=getMcpReadOnlyDb()) {
  await assertCustodiaReadOnlyRole(db);
  const s=await db.query("SELECT s.session_id,s.estado,s.total_partes,v.id AS volcado_id,v.folio FROM dictado_session s LEFT JOIN volcado v ON v.id=s.volcado_id WHERE (s.session_id=$1 OR v.id::text=$1 OR v.folio::text=$1) AND COALESCE(s.custodia_owner,s.checkpoint_usuario,v.usuario)=$2",[args.id,actor]);
  if(!s.rows.length)throw new Error("audio_no_encontrado_o_no_autorizado");
  if(dictadoOnly && s.rows.length!==1)throw new Error("audio_no_encontrado_o_no_autorizado");
  if((dictadoOnly || args.formato==="master_wav") && (args.offset_bytes||0)>0 && !args.sha256_esperado)throw new Error("huella_requerida_para_continuar_audio");
  const capture=s.rows[0];
  const manifest=await db.query("SELECT part_index,bytes,sha256,mime_type,original_name,estado_verificacion FROM dictado_audio_parte WHERE session_id=$1 ORDER BY part_index",[capture.session_id]);
  if(!dictadoOnly && (args.formato==="master_wav" || args.fuente!==undefined))throw new Error("formato_no_autorizado");
  if(args.fuente!==undefined && ((args.formato??"original")!=="original" || !Number.isSafeInteger(args.parte) || Number(args.parte)<1))throw new Error("fuente_requiere_parte_original");
  if(args.formato==="master_wav") {
    if(args.parte!==undefined)throw new Error("master_no_admite_parte");
    const recovery=await toolKhoraCustodiaLeerRecuperacion(actor,{session_id:String(capture.session_id)},db,true);
    const dialogo=recovery.capture?.dialogo;
    if(!dialogo || !dialogo.partsComplete || !["detenido","interrumpido"].includes(dialogo.state||"") ||
       dialogo.parts.length<2 || dialogo.parts.length>100 || dialogo.parts.length!==manifest.rows.length)
      throw new Error("dialogo_manifest_incompleto");
    const parts=[...dialogo.parts].sort((a,b)=>a.partIndex-b.partIndex);
    const tracks=new Map<"microphone"|"chrome_tab",{chunks:Buffer[];offsetMs:number;lastEndMs:number;bytes:number}>();
    const buffers:Buffer[]=[];
    let total=0;
    const deadline=Date.now()+45_000;
    try {
      for(let i=0;i<parts.length;i++) {
        const p=parts[i], registered=manifest.rows[i];
        if(p.partIndex!==i+1 || Number(registered.part_index)!==p.partIndex ||
           Number(registered.bytes)!==p.bytes || String(registered.sha256).toLowerCase()!==p.sha256 ||
           registered.estado_verificacion!=="verificado" || p.endMs>1_800_000)
          throw new Error("dialogo_manifest_no_coincide");
        let track=tracks.get(p.source);
        if(!track){track={chunks:[],offsetMs:p.startMs,lastEndMs:p.startMs,bytes:0};tracks.set(p.source,track)}
        if(p.startMs<track.lastEndMs || (track.chunks.length>0 && p.startMs-track.lastEndMs>1000))
          throw new Error("dialogo_segmentos_discontinuos");
        total+=p.bytes;track.bytes+=p.bytes;
        if(total>40_000_000 || track.bytes>20_000_000)throw new Error("dialogo_fuente_excede_limite");
        const row=await db.query("SELECT blob_url,bytes,sha256,estado_verificacion FROM dictado_audio_parte WHERE session_id=$1 AND part_index=$2",[capture.session_id,p.partIndex]);
        const asset=row.rows[0];
        if(row.rows.length!==1 || asset.estado_verificacion!=="verificado" || Number(asset.bytes)!==p.bytes || String(asset.sha256).toLowerCase()!==p.sha256)
          throw new Error("dialogo_revision_audio_no_disponible");
        if(Date.now()>=deadline)throw new Error("dialogo_read_budget_exceeded");
        const bytes=await leerBlobVerificado(asset.blob_url,p.bytes,p.sha256,{maxResponseBytes:p.bytes+1024,timeoutMs:deadline-Date.now()});
        buffers.push(bytes);track.chunks.push(bytes);track.lastEndMs=p.endMs;
      }
      if(tracks.size!==2)throw new Error("dialogo_pistas_incompletas");
      const inputs=Array.from(tracks,([fuente,track])=>{
        const bytes=Buffer.concat(track.chunks);buffers.push(bytes);
        return {fuente,bytes,offsetMs:track.offsetMs};
      });
      const {generarMasterWavDialogo}=await import("./dialogo-master");
      const master=await generarMasterWavDialogo(inputs);buffers.push(master);
      const sha256=createHash("sha256").update(master).digest("hex");
      if(args.sha256_esperado && args.sha256_esperado.toLowerCase()!==sha256)throw new Error("revision_audio_no_disponible");
      const offset=Math.max(0,Math.trunc(args.offset_bytes||0)), size=Math.min(262144,Math.max(1,Math.trunc(args.limite_bytes||65536)));
      if(offset>master.length)throw new Error("offset_fuera_de_rango");
      const end=Math.min(master.length,offset+size);
      return {captura:capture,formato:"master_wav",nombre:"dialogo-master.wav",mime_type:"audio/wav",sha256,
        bytes_totales:master.length,offset_bytes:offset,siguiente_offset:end<master.length?end:null,
        audio_base64:master.subarray(offset,end).toString("base64"),verificado:true,
        origen:"DERIVADO_EN_LECTURA",revision_id:recovery.revisionId,pistas:["microphone","chrome_tab"],
        captura_completa:dialogo.state==="detenido",nota:"Derivado de originales verificados; no implica que exista un master persistido."};
    } finally {for(const buffer of buffers)buffer.fill(0)}
  }
  let sourceEvidence:{source:string;revisionId:string|null;startMs:number;endMs:number}|null=null;
  if(args.fuente!==undefined){
    const recovery=await toolKhoraCustodiaLeerRecuperacion(actor,{session_id:String(capture.session_id),sourcePart:args.parte},db,true);
    const matches=recovery.capture?.dialogo?.parts.filter(p=>p.partIndex===args.parte)??[];
    const part=matches.length===1?matches[0]:undefined;
    const registered=manifest.rows.find(r=>Number(r.part_index)===args.parte);
    if(!part||part.source!==args.fuente||!registered||part.bytes!==Number(registered.bytes)||part.sha256!==String(registered.sha256).toLowerCase())throw new Error("fuente_no_verificable");
    sourceEvidence={source:part.source,revisionId:recovery.revisionId,startMs:part.startMs,endMs:part.endMs};
  }
  let asset:any;
  if(args.formato==="mp3") {
    if((args.offset_bytes||0)>0&&!args.sha256_esperado)throw new Error("huella_requerida_para_continuar_mp3");
    const r=await db.query("SELECT blob_url,bytes,sha256,estado,ultimo_error,source_parts,captura_completa FROM dictado_mp3 WHERE session_id=$1",[capture.session_id]);
    if(args.sha256_esperado&&r.rows[0]?.sha256!==args.sha256_esperado)throw new Error("revision_audio_no_disponible");
    if(r.rows[0]?.estado!=="disponible")return {captura:capture,partes:manifest.rows,estado_mp3:r.rows[0]?.estado||"pendiente",error:dictadoOnly?(r.rows[0]?.ultimo_error?"MP3_UNAVAILABLE":null):(r.rows[0]?.ultimo_error||null),audio_base64:null};
    asset={...r.rows[0],mime_type:"audio/mpeg",original_name:`khora-${capture.session_id}.mp3`};
  } else {
    const r=await db.query("SELECT blob_url,bytes,sha256,mime_type,original_name,estado_verificacion FROM dictado_audio_parte WHERE session_id=$1 AND part_index=$2",[capture.session_id,args.parte||1]);
    asset=r.rows[0];if(!asset||asset.estado_verificacion!=="verificado")throw new Error("parte_no_verificada");
    if(sourceEvidence){const part=manifest.rows.find(r=>Number(r.part_index)===args.parte);if(Number(asset.bytes)!==Number(part?.bytes)||String(asset.sha256).toLowerCase()!==String(part?.sha256).toLowerCase())throw new Error("revision_audio_no_disponible")}
  }
  if(args.sha256_esperado&&asset.sha256!==args.sha256_esperado)throw new Error("revision_audio_no_disponible");
  const bytes=await leerBlobVerificado(asset.blob_url,Number(asset.bytes),asset.sha256);
  const bytesTotal=bytes.length;
  const offset=Math.max(0,Math.trunc(args.offset_bytes||0)),size=Math.min(262144,Math.max(1,Math.trunc(args.limite_bytes||65536)));
  let audioBase64:string;let end:number;
  try{if(offset>bytesTotal)throw new Error("offset_fuera_de_rango");end=Math.min(bytesTotal,offset+size);audioBase64=bytes.subarray(offset,end).toString("base64")}finally{bytes.fill(0)}
  return {captura:capture,partes:manifest.rows,formato:args.formato||"original",parte:args.formato==="mp3"?null:args.parte||1,nombre:asset.original_name||"audio-original",mime_type:asset.mime_type||"application/octet-stream",sha256:asset.sha256,bytes_totales:bytesTotal,offset_bytes:offset,siguiente_offset:end<bytesTotal?end:null,verificado:true,captura_completa:args.formato==="mp3"?asset.captura_completa===true:capture.estado==="complete",hasta_parte:args.formato==="mp3"?asset.source_parts:args.parte||1,...(sourceEvidence?{sourceEvidence}:{}),audio_base64:audioBase64,nota:"Bytes reales, no transcripción ni síntesis. Reconstruir en orden y contrastar SHA-256. Nunca incluir estos bytes en logs o documentos."};
}
