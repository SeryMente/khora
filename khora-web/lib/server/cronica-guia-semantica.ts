import { GUIA_MODEL, GUIA_SCHEMA, POLITICA_GUIA, entradaGuiaValida, mensajeGuia, sugerenciaValidada, type EntradaGuiaSemantica } from "../cronica/guia-semantica";
import type { SugerenciaCronica } from "../cronica/guia";

/** Optional, bounded, stateless inference. No history, persistence, retry or raw logs. */
export async function orientarConGroq(entrada: EntradaGuiaSemantica, apiKey: string, signal: AbortSignal, transport: typeof fetch=fetch): Promise<SugerenciaCronica|null> {
  if(!entradaGuiaValida(entrada)||!apiKey||signal.aborted)return null;
  try {
    const r=await transport("https://api.groq.com/openai/v1/chat/completions",{
      method:"POST",headers:{"Authorization":"Bearer "+apiKey,"Content-Type":"application/json"},
      body:JSON.stringify({model:GUIA_MODEL,messages:[{role:"system",content:POLITICA_GUIA},{role:"user",content:mensajeGuia(entrada)}],temperature:0,max_completion_tokens:1536,reasoning_effort:"medium",include_reasoning:false,response_format:{type:"json_schema",json_schema:{name:"cronica_guia",strict:true,schema:GUIA_SCHEMA}},stream:false}),
      signal:AbortSignal.any([signal,AbortSignal.timeout(7000)]),cache:"no-store"
    });
    if(!r.ok||signal.aborted)return null;
    const data=await r.json();
    const choice=data?.choices?.[0];
    if(choice?.finish_reason!=="stop"||typeof choice.message?.content!=="string"||choice.message.content.length>4096||signal.aborted)return null;
    return sugerenciaValidada(entrada,JSON.parse(choice.message.content));
  } catch {return null;}
}
