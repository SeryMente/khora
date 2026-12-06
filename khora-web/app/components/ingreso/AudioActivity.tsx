"use client";
import {useEffect,useRef,useState} from "react";
import {advanceAudioSignal,audioSignalMessage,audioTrackCondition,initialAudioSignal,type AudioSignalStatus} from "@/lib/client/audio-signal";
import s from "./ingreso-studio.module.css";

/** Observes the SAME stream as the recorder, with no second microphone,
 * audible output, telemetry, persisted measurements or capture intervention. */
export function AudioActivity({stream,active,label="Micrófono",diagnostics=label==="Micrófono"}:{stream:MediaStream|null;active:boolean;label?:string;diagnostics?:boolean}){
 const canvas=useRef<HTMLCanvasElement>(null);
 const [reading,setReading]=useState<{stream:MediaStream|null;status:AudioSignalStatus}>({stream:null,status:"checking"});
 useEffect(()=>{
  const el=canvas.current;if(!el)return;
  const ctx=el.getContext("2d");
  let cancelled=false,frame=0,lastDraw=0;
  let audio:AudioContext|undefined,source:MediaStreamAudioSourceNode|undefined,analyser:AnalyserNode|undefined;
  let state=initialAudioSignal(),published:AudioSignalStatus|undefined;
  const samples=new Float32Array(1024);
  const publish=(status:AudioSignalStatus)=>{if(!cancelled&&status!==published){published=status;setReading({stream,status});}};
  const reset=()=>{state=initialAudioSignal();lastDraw=0;publish(state.status);};
  const flat=()=>{if(!ctx)return;ctx.clearRect(0,0,240,72);ctx.fillStyle=getComputedStyle(el).color;for(let i=0;i<32;i++)ctx.fillRect(i*7.5+2,34,3,4);};
  flat();reset();
  if(!active||!stream)return;
  const reduced=window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const visibility=()=>{reset();flat();};
  document.addEventListener("visibilitychange",visibility);
  const draw=(time:number)=>{
   if(cancelled)return;
   frame=requestAnimationFrame(draw);
   if(document.hidden||time-lastDraw<(reduced?250:40))return;
   lastDraw=time;
   const condition=audioTrackCondition(stream.getAudioTracks());
   if(condition!=="ready"||audio?.state!=="running"||!analyser){
     flat();state=advanceAudioSignal(state,time,null,condition);publish(state.status);return;
   }
   let energy=0;
   try{
     analyser.getFloatTimeDomainData(samples);
     if(ctx){ctx.clearRect(0,0,240,72);ctx.fillStyle=getComputedStyle(el).color;}
     for(let i=0;i<32;i++){
       let band=0;
       for(let n=0;n<32;n++){const v=samples[i*32+n];band+=v*v;}
       energy+=band;
       if(ctx){const height=Math.max(4,Math.min(64,Math.sqrt(band/32)*170));ctx.fillRect(i*7.5+2,(72-height)/2,3,height);}
     }
     state=advanceAudioSignal(state,time,Math.sqrt(energy/samples.length),condition);
   }catch{flat();state=advanceAudioSignal(state,time,null,condition);}
   publish(state.status);
  };
  try{
    audio=new AudioContext();source=audio.createMediaStreamSource(stream);
    analyser=audio.createAnalyser();analyser.fftSize=samples.length;source.connect(analyser);
    void audio.resume().catch(()=>undefined);
  }catch{flat();}
  // Monitor track state even if the visual analyser cannot initialize or resume.
  frame=requestAnimationFrame(draw);
  return()=>{
    cancelled=true;cancelAnimationFrame(frame);document.removeEventListener("visibilitychange",visibility);
    source?.disconnect();analyser?.disconnect();void audio?.close().catch(()=>undefined);
  };
 },[stream,active]);
 const status=active&&stream&&reading.stream===stream?reading.status:"checking";
 const warning=active&&stream&&diagnostics?audioSignalMessage(status):"";
 return <div className={s.audioActivity}>
  <canvas ref={canvas} width={240} height={72} className={s.wave} data-audio-signal={status} role="img" aria-label={status==="unavailable"?"Actividad de audio no disponible":active&&stream?.active?(label.toLowerCase()==="micrófono"?"Actividad real del micrófono":`Actividad real de ${label}`):`${label} en espera`}/>
  {diagnostics&&<span className={s.audioSignalWarning} role="status" aria-live="polite">{warning}</span>}
 </div>;
}
