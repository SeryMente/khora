import { reconciliarSegmentos,type SegmentoReconciliado } from "../transcripcion/reconciliar";
type SourcePart={parte:number;url:string;bytes:number;sha256?:string;verificado?:boolean;fuenteAudio?:string;start_ms?:number;end_ms?:number;duracion_ms?:number;nombreOriginal?:string|null;mimeType?:string|null};
/** Ephemeral exact local manifest identity; not a replacement for server sourceRevision. */
export function transcriptionSourceKey(s:{mode:string;inputMode:string;source:string|null;active:boolean;pending:number;parts:readonly SourcePart[]}):string{
 return JSON.stringify([s.mode,s.inputMode,s.source,s.active,s.pending,[...s.parts].sort((a,b)=>a.parte-b.parte).map(p=>[p.parte,p.url,p.bytes,p.sha256??null,p.verificado??null,p.fuenteAudio??null,p.start_ms??null,p.end_ms??null,p.duracion_ms??null,p.nombreOriginal??null,p.mimeType??null])]);
}
type TextView={text:string;partial:string;pending:string;segments:SegmentoReconciliado[]};
/** In-memory only; invalidates results after editing, even if text is restored. */
export function transcriptionViewKey(v:TextView&{editing:boolean;editEpoch:number}):string{
 return JSON.stringify([v.text,v.partial,v.pending,v.editing,v.editEpoch,v.segments.map(s=>[s.id,s.texto,s.estado,s.modificadoManualmente??null,s.origen??null,s.start_ms_global??null,s.end_ms_global??null])]);
}
type Application={state:"completo"|"parcial"|"fallido";segments?:SegmentoReconciliado[];clearPending:boolean;message:string};
/** A partial response can never replace any existing content. Only a wholly empty
 * capture may display its partial result, visibly provisional and retryable. */
export function transcriptionApplication(ok:boolean,data:Record<string,unknown>,v:TextView):Application{
 const failure={state:"fallido",clearPending:false,message:"No se confirmó la transcripción. Se conserva el texto actual y el original."} as const;
 if(!ok||data.exito!==true||typeof data.textoFinal!=="string")return failure;
 const hasText=!!(v.text.trim()||v.partial.trim()||v.pending.trim()||v.segments.some(s=>s.texto.trim()));
 if(data.estadoTranscripcion==="parcial"){
  const message="Transcripción parcial. El original y el texto disponible se conservan; puede reintentarse.";
  if(hasText||!data.textoFinal.trim())return {state:"parcial",clearPending:false,message};
  const segments=reconciliarSegmentos([],data.textoFinal).segmentos.map(s=>({...s,estado:"whisper_provisional" as const}));
  return {state:"parcial",segments,clearPending:false,message};
 }
 if(data.estadoTranscripcion!=="completo")return failure;
 // No overwrite of a pending tail or edited preview absent from the segment list.
 const reconciled=reconciliarSegmentos(v.segments,data.textoFinal);
 const old=v.segments.map(s=>s.texto).join("\n\n");
 const literal=(s:string)=>s.normalize("NFC").replace(/\s+/g," ").trim();
 const output=literal(reconciled.textoFinal);
 const preserve=[v.partial,v.pending].some(tail=>literal(tail)!==""&&!(" "+output+" ").includes(" "+literal(tail)+" "));
 const derived=literal(old+(old?"":v.pending)+(v.partial?" "+v.partial:""));
 const divergent=!!v.text.trim()&&literal(v.text)!==derived&&literal(v.text)!==output;
 if(divergent||preserve||(!reconciled.textoFinal.trim()&&hasText)||(!v.segments.length&&v.text.trim()&&data.textoFinal.trim()!==v.text.trim()))return {state:"completo",clearPending:false,message:"Transcripción procesada; se conserva la vista previa para evitar perder contenido."};
 if(reconciled.textoFinal===old&&v.text.trim()&&v.text.trim()!==old.trim())return {state:"completo",clearPending:false,message:"Transcripción procesada; se conserva el texto actual."};
 return {state:"completo",segments:reconciled.segmentos,clearPending:true,message:typeof data.motivoReconciliacion==="string"&&data.motivoReconciliacion?data.motivoReconciliacion:reconciled.motivo};
}
