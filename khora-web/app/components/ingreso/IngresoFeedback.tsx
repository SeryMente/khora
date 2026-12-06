"use client";
import { useEffect, useRef, useState } from "react";
import { MessageSquarePlus, Mic, Square, X } from "lucide-react";
import { FEEDBACK_LABELS, isTrackTarget, makeIngresoRecord, ingresoCorpus, feedbackSnapshot, type FeedbackTarget, type IngresoCorpusRow } from "@/lib/contracts/ingreso-feedback";
import s from "./ingreso-studio.module.css";
import type { ModoIngreso } from "@/lib/custodia/contrato";

export type FeedbackSnapshot={sessionId:string;owner:string;profile:string;text:string;title:string;mode:ModoIngreso;target:FeedbackTarget;auto:number|null;provisional:boolean};
type ManualJob={snapshot:FeedbackSnapshot;level:number;id:string};
export const hasFeedbackSession=(session:string)=>uuid.test(session);
type SpeechResult={resultIndex:number;results:ArrayLike<{isFinal:boolean;0:{transcript:string}}>};
type Recognition={lang:string;continuous:boolean;interimResults:boolean;onresult:((e:SpeechResult)=>void)|null;onerror:(()=>void)|null;onend:(()=>void)|null;start:()=>void;stop:()=>void;abort:()=>void};
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const levels=["Pendiente","Básica","Contextualizada","Detallada"];
const read=async(signal?:AbortSignal)=>{
  const r=await fetch("/api/dictado-experience",{cache:"no-store",signal});
  const d=await r.json();
  if(!r.ok||typeof d.profileKey!=="string"||!d.profileKey||!Array.isArray(d.records))throw new Error("No se pudo verificar el acceso a tus opiniones.");
  return d as {profileKey:string;records:unknown[];truncated:boolean};
};
export function FeedbackIcon({target,onOpen,disabled=false,expanded=false}:{target:FeedbackTarget;onOpen:(t:FeedbackTarget,anchor:HTMLButtonElement)=>void;disabled?:boolean;expanded?:boolean}){
  const label="Retroalimentación: "+FEEDBACK_LABELS[target];
  return <button type="button" className={s.feedbackIcon} aria-label={label} title={disabled?"Preparando acceso privado":label} disabled={disabled} aria-haspopup="dialog" aria-expanded={expanded} onClick={e=>onOpen(target,e.currentTarget)}><MessageSquarePlus size={14} aria-hidden="true"/></button>;
}
async function persistFeedback(snapshot:FeedbackSnapshot,profile:string,feedback:Parameters<typeof makeIngresoRecord>[3],id:string,sessionId:string,release:string|null,signal:AbortSignal){
  if(!profile||(snapshot.profile&&snapshot.profile!==profile))throw new Error("Cambió el acceso privado. No se guardó la corrección en otra sesión.");
  const item=makeIngresoRecord(id,sessionId,release,feedback);
  const response=await fetch("/api/dictado-experience",{method:"POST",signal,headers:{"Content-Type":"application/json","X-Khora-Experience-Profile":profile},body:JSON.stringify(item)});
  const ack=await response.json();
  if(!response.ok||!ack.ok||ack.id!==item.id)throw new Error("No se confirmó el guardado. Tu corrección sigue aquí; reintenta.");
  const reread=await read(signal);
  if(reread.profileKey!==profile)throw new Error("Cambió la sesión. No se aplicará esta marca.");
  const rows=ingresoCorpus(reread.records);
  if(!rows.some(row=>row.id===item.id&&row.sessionId===item.sessionId&&JSON.stringify(row.feedback)===JSON.stringify(feedback)))throw new Error("Guardado recibido, pero falta confirmar la lectura. Reintenta.");
  return rows;
}
/** Direct corrections are independent of the optional comment dialog. A local
 * pending intent is never presented as a persisted or automatic detection. */
export function useManualIngresoMarks(owner:string,profile:string,onSaved:(rows:IngresoCorpusRow[],owner:string)=>void){
  const [job,setJob]=useState<ManualJob|null>(null),[sending,setSending]=useState(false),[error,setError]=useState("");
  const request=useRef<AbortController|null>(null),intent=useRef<ManualJob|null>(null);
  useEffect(()=>{
    intent.current=null;setJob(null);setSending(false);setError("");
    return()=>{request.current?.abort();request.current=null;intent.current=null;};
  },[owner]);
  const send=async(next:ManualJob)=>{
    if(request.current||intent.current!==next||next.snapshot.owner!==owner)return;
    if(!profile){setError("Marca manual pendiente: verifica el acceso privado y reintenta.");return;}
    const c=new AbortController();request.current=c;setSending(true);setError("");
    const timer=window.setTimeout(()=>c.abort(),20000);
    try{
      const x=next.snapshot;
      const digest=await feedbackSnapshot(x.text,x.title,x.mode);
      const value={v:1 as const,target:x.target,mode:x.mode,snapshot:digest,linked:true,auto:x.auto,provisional:x.provisional,manual:next.level,excerpt:"",comment:""};
      const rows=await persistFeedback(x,profile,value,next.id,x.sessionId,null,c.signal);
      if(intent.current!==next||request.current!==c)return;
      onSaved(rows,x.owner);intent.current=null;setJob(null);
    }catch(e){if(intent.current===next&&request.current===c)setError(e instanceof Error?e.message:"No se confirmó la marca. Reintenta.");}
    finally{window.clearTimeout(timer);if(request.current===c){request.current=null;setSending(false);}}
  };
  const mark=(snapshot:FeedbackSnapshot,level:number)=>{
    if(intent.current||!owner||snapshot.owner!==owner||!hasFeedbackSession(snapshot.sessionId))return;
    const next={snapshot,level,id:crypto.randomUUID()};intent.current=next;setJob(next);void send(next);
  };
  return {job:job?.snapshot.owner===owner?job:null,sending,error,mark,retry:()=>{if(intent.current)void send(intent.current);},discard:()=>{if(!request.current){intent.current=null;setJob(null);setError("");}}};
}
export function IngresoFeedbackDialog({snapshot,anchor,recording,onClose,onSaved}:{snapshot:FeedbackSnapshot;anchor:HTMLElement;recording:boolean;onClose:()=>void;onSaved:(rows:IngresoCorpusRow[],owner:string)=>void}){
  const ref=useRef<HTMLDialogElement>(null), speech=useRef<Recognition|null>(null);
  const request=useRef<AbortController|null>(null),profile=useRef(""),release=useRef<string|null>(null),active=useRef(true);
  const pending=useRef<{fingerprint:string;id:string;session:string;release:string|null}|null>(null);
  const [ready,setReady]=useState(false),[comment,setComment]=useState(""),[excerpt,setExcerpt]=useState("");
  const [level,setLevel]=useState<number|null>(null),[sending,setSending]=useState(false),[voice,setVoice]=useState(false),[status,setStatus]=useState("");
  const [digest,setDigest]=useState<string|null>(null);
  const [speechAvailable,setSpeechAvailable]=useState(false);
  const linked=uuid.test(snapshot.sessionId);
  const track=isTrackTarget(snapshot.target);
  const close=()=>{try{speech.current?.abort();}catch{}onClose();window.requestAnimationFrame(()=>{if(anchor.isConnected)anchor.focus({preventScroll:true});});};
  // Non-modal, viewport-constrained and anchored to the actual initiating button.
  useEffect(()=>{
    const panel=ref.current;if(!panel)return;
    const position=()=>{
      if(!anchor.isConnected)return;
      const a=anchor.getBoundingClientRect(),viewport=window.visualViewport;
      const vx=viewport?.offsetLeft??0,vy=viewport?.offsetTop??0,vw=viewport?.width??window.innerWidth,vh=viewport?.height??window.innerHeight;
      const edge=10,gap=6;
      panel.style.width=Math.min(340,Math.max(120,vw-edge*2))+"px";
      const above=Math.max(0,a.top-vy-edge-gap),below=Math.max(0,vy+vh-a.bottom-edge-gap);
      const natural=panel.scrollHeight;
      const opensBelow=below>=Math.min(natural,300)||below>=above;
      const room=opensBelow?below:above;
      panel.style.maxHeight=Math.max(48,Math.min(room,vh-edge*2))+"px";
      const width=panel.offsetWidth,height=panel.offsetHeight;
      const left=Math.max(vx+edge,Math.min(a.right-width,vx+vw-width-edge));
      const top=Math.max(vy+edge,Math.min(opensBelow?a.bottom+gap:a.top-height-gap,vy+vh-height-edge));
      panel.style.left=left+"px";panel.style.top=top+"px";panel.dataset.side=opensBelow?"below":"above";
    };
    panel.show();position();
    const observer=typeof ResizeObserver==="undefined"?null:new ResizeObserver(position);observer?.observe(panel);observer?.observe(anchor);
    window.addEventListener("resize",position);window.addEventListener("scroll",position,true);
    window.visualViewport?.addEventListener("resize",position);window.visualViewport?.addEventListener("scroll",position);
    return()=>{observer?.disconnect();window.removeEventListener("resize",position);window.removeEventListener("scroll",position,true);window.visualViewport?.removeEventListener("resize",position);window.visualViewport?.removeEventListener("scroll",position);if(panel.open)panel.close();};
  },[anchor]);
  useEffect(()=>{
    active.current=true;const c=new AbortController();request.current=c;
    const browser=window as unknown as {SpeechRecognition?:new()=>Recognition;webkitSpeechRecognition?:new()=>Recognition};
    setSpeechAvailable(Boolean(browser.SpeechRecognition||browser.webkitSpeechRecognition));
    void Promise.all([read(c.signal),feedbackSnapshot(snapshot.text,snapshot.title,snapshot.mode)]).then(([d,sha])=>{
      if(c.signal.aborted)return;if(!snapshot.profile||d.profileKey!==snapshot.profile)throw new Error("La sesión cambió.");profile.current=d.profileKey;setDigest(sha);setReady(true);
    }).catch(()=>{if(!c.signal.aborted)setStatus("No se pudo abrir el corpus privado. Cierra y vuelve a intentar.");});
    void fetch("/ep-main-live.json",{cache:"no-store",signal:c.signal}).then(r=>r.json()).then(d=>{
      if(!c.signal.aborted&&/^[a-f0-9]{40}$/.test(d.commitSha||""))release.current=d.commitSha;
    }).catch(()=>{});
    return()=>{active.current=false;c.abort();request.current?.abort();const rec=speech.current;speech.current=null;if(rec){rec.onresult=null;rec.onend=null;rec.onerror=null;try{rec.abort();}catch{}}};
  },[snapshot]);
  useEffect(()=>{if(recording&&speech.current){try{speech.current.abort();}catch{}speech.current=null;setVoice(false);}},[recording]);
  const startVoice=()=>{
    if(recording||sending||voice)return;
    const browser=window as unknown as {SpeechRecognition?:new()=>Recognition;webkitSpeechRecognition?:new()=>Recognition};
    const C=browser.SpeechRecognition||browser.webkitSpeechRecognition;if(!C)return;
    try{
      const rec=new C();speech.current=rec;rec.lang="es-MX";rec.continuous=true;rec.interimResults=false;
      rec.onresult=e=>{if(speech.current!==rec||!active.current)return;let tail="";for(let i=e.resultIndex;i<e.results.length;i++)if(e.results[i].isFinal)tail+=" "+e.results[i][0].transcript; if(tail.trim())setComment(v=>(v+(v?" ":"")+tail.trim()).slice(0,500));};
      rec.onerror=()=>{if(speech.current===rec){speech.current=null;setVoice(false);setStatus("No se pudo dictar el comentario. Puedes escribirlo.");}};
      rec.onend=()=>{if(speech.current===rec){speech.current=null;setVoice(false);}};
      rec.start();setVoice(true);setStatus("");
    }catch{speech.current=null;setVoice(false);setStatus("Dictado de comentario no disponible. Escribe tu opinión.");}
  };
  const submit=async()=>{
    if(!ready||sending||voice||(!comment.trim()&&level===null))return;
    setSending(true);setStatus("");
    const controller=new AbortController();request.current=controller;
    const timer=window.setTimeout(()=>controller.abort(),20000);
    try{
      const feedback={v:1 as const,target:snapshot.target,mode:snapshot.mode,snapshot:digest,linked,auto:snapshot.auto,provisional:snapshot.provisional,manual:level,excerpt:excerpt.trim(),comment:comment.trim()};
      const fingerprint=JSON.stringify(feedback);
      if(pending.current?.fingerprint!==fingerprint)pending.current={fingerprint,id:crypto.randomUUID(),session:linked?snapshot.sessionId:crypto.randomUUID(),release:release.current};
      const p=pending.current;
      const rows=await persistFeedback(snapshot,profile.current,feedback,p.id,p.session,p.release,controller.signal);
      if(active.current){onSaved(rows,snapshot.owner);close();}
    }catch(e){if(active.current)setStatus(e instanceof Error?e.message:"No se confirmó el guardado.");}
    finally{window.clearTimeout(timer);if(active.current)setSending(false);}
  };
  return <dialog ref={ref} className={s.feedbackDialog} aria-labelledby="ingreso-feedback-title" aria-modal="false" onKeyDown={e=>{if(e.key==="Escape"&&!sending){e.preventDefault();e.stopPropagation();close();}}} onCancel={e=>{e.preventDefault();if(!sending)close();}}>
    <div className={s.feedbackHeader}><h2 id="ingreso-feedback-title">{FEEDBACK_LABELS[snapshot.target]}</h2><button type="button" className={s.feedbackIcon} aria-label="Cerrar retroalimentación" disabled={sending} onClick={close}><X size={18}/></button></div>
    <p>Comentario privado. No altera tu captura.</p>
    {track&&<><p>Detección automática: {levels[snapshot.auto??0]}{snapshot.provisional?" (provisional)":""}.</p>
      <label>Corrección manual del nivel<select aria-label="Nivel manual" value={level===null?"":String(level)} disabled={sending||!linked||!digest} onChange={e=>setLevel(e.target.value===""?null:Number(e.target.value))}><option value="">Solo comentario</option>{levels.map((l,i)=><option key={l} value={i}>{l}</option>)}</select></label>
      {!linked&&<p>No hay sesión de captura identificada; puedes dejar un comentario, no una marca.</p>}
    </>}
    <label>Comentario<textarea aria-label="Comentario de retroalimentación" value={comment} maxLength={500} disabled={sending} rows={4} onChange={e=>setComment(e.target.value)} placeholder="¿Qué falló o qué debería hacer?"/></label>
    <div className={s.feedbackActions}>{speechAvailable&&<button type="button" className={s.secondary} disabled={recording||sending} onClick={voice?()=>{speech.current?.stop();}:startVoice}>{voice?<Square size={14}/>:<Mic size={14}/>} {voice?"Detener voz":"Dictar comentario"}</button>}{recording&&<small>Detén el dictado principal y espera a que termine para usar voz aquí.</small>}</div>
    <details className={s.feedbackDetails}><summary>Adjuntar ejemplo (opcional)</summary><label>Fragmento de ejemplo<textarea aria-label="Fragmento de ejemplo" value={excerpt} maxLength={240} disabled={sending} rows={2} onChange={e=>setExcerpt(e.target.value)}/></label></details>
    <details className={s.feedbackDetails}><summary>Privacidad y conservación</summary><p>La voz usa el reconocimiento del navegador. Se guarda tu comentario, nivel y huella de la revisión; no se adjunta la transcripción automáticamente. Retención: 90 días. Exportación en Calidad del dictado.</p></details>
    <div className={s.feedbackActions}><button type="button" className={s.primary} disabled={!ready||sending||voice||(!comment.trim()&&level===null)} onClick={()=>void submit()}>{sending?"Verificando guardado…":"Guardar retroalimentación"}</button><button type="button" className={s.quiet} disabled={sending} onClick={close}>Cancelar</button></div>
    {status&&<p role="status">{status}</p>}
  </dialog>;
}
export function useIngresoFeedbackRows(owner:string,text:string,title:string,mode:string){
  const [rows,setRows]=useState<IngresoCorpusRow[]>([]),[boundOwner,setBoundOwner]=useState(""),[profile,setProfile]=useState(""),[accessError,setAccessError]=useState(false),[retryCount,setRetryCount]=useState(0),[hashed,setHashed]=useState<{text:string;title:string;mode:string;digest:string}|null>(null);
  useEffect(()=>{let valid=true;const controller=new AbortController();setRows([]);setBoundOwner("");setProfile("");setAccessError(false);if(owner)void read(controller.signal).then(d=>{if(valid){setRows(ingresoCorpus(d.records));setBoundOwner(owner);setProfile(d.profileKey);}}).catch(()=>{if(valid)setAccessError(true);});return()=>{valid=false;controller.abort();};},[owner,retryCount]);
  useEffect(()=>{let valid=true;if(!owner||mode!=="cronica")return;void feedbackSnapshot(text,title,mode).then(d=>{if(valid)setHashed({text,title,mode,digest:d});}).catch(()=>{});return()=>{valid=false;};},[owner,text,title,mode]);
  return {rows:boundOwner===owner&&owner?rows:[],profile:boundOwner===owner?profile:"",accessError,retry:()=>setRetryCount(n=>n+1),digest:hashed?.text===text&&hashed.title===title&&hashed.mode===mode?hashed.digest:"",setRows:(next:IngresoCorpusRow[],sourceOwner:string)=>{if(sourceOwner===owner&&owner){setRows(next);setBoundOwner(owner);}}};
}