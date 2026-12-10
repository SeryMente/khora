import { transcribeStoredSessionResumable } from "./resumable-transcription";
import type { ResumeGate } from "../transcripcion/durable-protocol";
export type AuthoritativeTranscriptionResult = {
  ok: boolean;
  status: number;
  data: Record<string, any>;
};

type FetchLike = (
  input: RequestInfo | URL,
  init?: RequestInit,
) => Promise<Response>;

function nonJsonDetail(status: number, raw: string): string {
  const summary = raw.replace(/\s+/g, " ").trim().slice(0, 180);
  if (status === 413 || /^Request Ent/i.test(summary)) {
    return "La solicitud excedió el límite del servidor. El audio permanece almacenado y puede reintentarse por sesión.";
  }
  return summary
    ? `La API de transcripción respondió HTTP ${status}: ${summary}`
    : `La API de transcripción respondió HTTP ${status} sin contenido JSON.`;
}

export async function transcribeStoredSession(
  sessionId: string,
  previewText: string,
  fetchImpl: FetchLike = fetch,
): Promise<AuthoritativeTranscriptionResult> {
  const response = await fetchImpl("/api/transcribir/sesion", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ sessionId, previewText }),
  });

  const raw = await response.text();
  let data: Record<string, any>;
  try {
    data = raw ? JSON.parse(raw) : {};
  } catch {
    data = { detail: nonJsonDetail(response.status, raw) };
  }

  return { ok: response.ok, status: response.status, data };
}

export type BoundTranscriptionResult=AuthoritativeTranscriptionResult&{operationId?:string;sourceRevision?:string};
type OriginOptions=NonNullable<Parameters<typeof transcribeStoredSessionResumable>[2]>&{gate:ResumeGate;currentOrigin:string};
/** Legacy behavior is unchanged when the gate is absent. A configured but
 * invalid/mismatched origin fails closed, not by a second legacy operation. */
export async function transcribeStoredSessionForOrigin(sessionId:string,previewText:string,options:OriginOptions):Promise<BoundTranscriptionResult>{
 const current=()=>!options.signal?.aborted&&(options.isCurrent?.()??true);
 const stopped=()=>({ok:false,status:409,data:{detail:"La sesión cambió; se conserva el original y el texto actual."}});
 if(!current())return stopped();
 if(options.gate.mode==="legacy"){
  const result=await transcribeStoredSession(sessionId,previewText,options.fetchImpl??fetch);
  return current()?result:stopped();
 }
 if(options.gate.mode==="blocked")return {ok:false,status:503,data:{detail:"Configuración de transcripción no acreditada."}};
 if(options.currentOrigin!==options.gate.origin)return {ok:false,status:403,data:{detail:"Origen de transcripción no autorizado."}};
 const result=await transcribeStoredSessionResumable(sessionId,previewText,options);
 return current()?result:stopped();
}
