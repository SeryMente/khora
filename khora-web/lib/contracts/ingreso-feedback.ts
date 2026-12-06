import { z } from "zod";
import { MODOS_INGRESO } from "../custodia/contrato";
import { POLICY, type ExperienceRecord } from "./dictado-experience";

export const FEEDBACK_LABELS = {
  pantalla: "Pantalla de Ingreso", captura: "Sección de captura", controles: "Controles de dictado",
  titulo: "Título", texto: "Transcripción", edicion: "Confirmar edición",
  checkpoint: "Estado de salvaguarda", archivo: "Archivar", cronica: "Modo Crónica",
  fecha_hora: "Fecha y hora", lugar: "Lugar", momento: "Momento", que_pasa: "Contenido del relato",
} as const;
export type FeedbackTarget = keyof typeof FEEDBACK_LABELS;
export const isTrackTarget = (v: FeedbackTarget): boolean => ["fecha_hora","lugar","momento","que_pasa"].includes(v);
const level = z.number().int().min(0).max(3);
const payloadSchema = z.object({
  v:z.literal(1), target:z.enum(["pantalla","captura","controles","titulo","texto","edicion","checkpoint","archivo","cronica","fecha_hora","lugar","momento","que_pasa"]),
  mode:z.enum(MODOS_INGRESO), snapshot:z.string().regex(/^[a-f0-9]{64}$/).nullable(),
  linked:z.boolean(), auto:level.nullable(), provisional:z.boolean(), manual:level.nullable(),
  excerpt:z.string().trim().max(240), comment:z.string().trim().max(500),
}).strict().refine(p => isTrackTarget(p.target) ? p.auto !== null && (p.manual === null || (p.linked && p.snapshot !== null)) : p.auto === null && p.manual === null && !p.provisional)
  .refine(p => p.manual !== null || p.comment.length > 0);
export type IngresoFeedback = z.infer<typeof payloadSchema>;
const prefix = "KHORA_INGRESO_FEEDBACK_V1\n";
export function encodeIngresoFeedback(value:IngresoFeedback):string{
  const encoded=prefix+JSON.stringify(payloadSchema.parse(value));
  if(encoded.length>1000)throw new Error("Reduce el comentario o el fragmento para guardar la corrección.");
  return encoded;
}
export function decodeIngresoFeedback(value:unknown):IngresoFeedback|null{
  if(typeof value!=="string"||!value.startsWith(prefix)||value.length>1000)return null;
  try{const p=payloadSchema.safeParse(JSON.parse(value.slice(prefix.length)));return p.success?p.data:null;}catch{return null;}
}
export function makeIngresoRecord(id:string,sessionId:string,release:string|null,value:IngresoFeedback):ExperienceRecord{
  return {id,sessionId,functionId:"dictado",clientRelease:release,policyVersion:POLICY.version,data:{
    kind:"feedback",source:"voluntary",rating:null,reason:isTrackTarget(value.target)?"recognition":"other",comment:encodeIngresoFeedback(value),
  }};
}
export type IngresoCorpusRow={id:string;sessionId:string;release:string|null;savedAt:string|null;feedback:IngresoFeedback};
export function ingresoCorpus(records:unknown[]):IngresoCorpusRow[]{
  const rows:IngresoCorpusRow[]=[];
  const seen=new Set<string>();
  for(const raw of records){
    if(!raw||typeof raw!=="object")continue;
    const r=raw as ExperienceRecord & {savedAt?:string};
    if(r.functionId!=="dictado"||r.data?.kind!=="feedback"||typeof r.id!=="string"||typeof r.sessionId!=="string"||seen.has(r.id))continue;
    const feedback=decodeIngresoFeedback(r.data.comment);
    if(feedback){seen.add(r.id);rows.push({id:r.id,sessionId:r.sessionId,release:r.clientRelease??null,savedAt:r.savedAt??null,feedback});}
  }
  return rows;
}
export function manualLevel(rows:IngresoCorpusRow[],sessionId:string,snapshot:string,target:FeedbackTarget):number|null{
  return rows.find(r=>r.sessionId===sessionId&&r.feedback.linked&&r.feedback.snapshot===snapshot&&r.feedback.target===target&&r.feedback.manual!==null)?.feedback.manual??null;
}
export async function feedbackSnapshot(text:string,title:string,mode:string):Promise<string>{
  const bytes=new TextEncoder().encode(JSON.stringify([text,title,mode]));
  const result=await crypto.subtle.digest("SHA-256",bytes);
  return Array.from(new Uint8Array(result),b=>b.toString(16).padStart(2,"0")).join("");
}