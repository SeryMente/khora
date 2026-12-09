"use client";
import { useEffect, useRef, useState } from "react";
import * as I from "lucide-react";
import { AudioActivity } from "../ingreso/AudioActivity";
import s from "../ingreso/ingreso-studio.module.css";
import type { CronicaTrack } from "@/lib/cronica/checklist";
import { analizarGuiaCronica, guiaCronicaBasica, memoriaSugerenciaInicial, transicionarSugerenciaCronica, GUIA_CRONICA_PAUSA_MS, type GuiaCronica, type MemoriaSugerenciaCronica, type SugerenciaCronica } from "@/lib/cronica/guia";
import { combinarGuia, consultarGuiaSemantica, prepararEntradaGuia, puedeConsultarGuia, mismaRevisionGuia, siguienteIntentoGuia, GUIA_SEMANTICA_IDLE_MS, type ContextoGuia, type IntentoGuia } from "@/lib/cronica/guia-semantica";
import { formatearUbicacion, type CronicaLugar, type LugarConocido } from "@/lib/cronica/lugar";
import { normalizarModoIngreso, ETIQUETA_VERBATIM_OCP, type ModoIngreso } from "@/lib/custodia/contrato";
import { FeedbackIcon, IngresoFeedbackDialog, useIngresoFeedbackRows, useManualIngresoMarks, hasFeedbackSession, type FeedbackSnapshot } from "../ingreso/IngresoFeedback";
import { manualLevel, isTrackTarget, type FeedbackTarget } from "@/lib/contracts/ingreso-feedback";
export type IngresoViewState = {
  feedbackOwner?: string;
  feedbackSession?: string;
  archivado?: boolean;
  mode?: ModoIngreso;
  autoPublish?: boolean;
  capturedAt?: string | null;
  cronicaLugar?: CronicaLugar|null;
  lugaresConocidos?: LugarConocido[];
  catalogoAviso?: string;
  catalogoPendiente?: boolean;
  geoapifyPermitido?: boolean;
  geoapifyAviso?: string;
  ubicando?: boolean;
  ubicacionAviso?: string;
  cronicaChecklist?: CronicaTrack[];
  cronicaRevisionCoherent?: boolean;
  cronicaPartial?: string;
  cronicaRecuperada?: boolean;
  procesando?: boolean;
  finalizando?: boolean;
  organizarComoDialogo?: boolean;
  custodiaDetalle?: string;
  audioPendiente?: number;
  archivoPendiente?: boolean;
  dialogoChrome?: boolean;
  dialogoSesion?: boolean;
  segmentosPendientes?: number;
  chromeStream?: MediaStream | null;
  chromeExtra?: import("react").ReactNode;
  custodiaEstado?: string;
  custodiaReady?: boolean;
  custodiaPreparando?: boolean;
  recuperando?: boolean;
  recuperaciones?: number;
  stream?: MediaStream | null;
  titulo: string;
  texto: string;
  estado: "inactivo" | "dictando";
  modoEntrada: "ninguno" | "microfono" | "chrome_live_caption";
  chromeBridgeEstado: string;
  chromeCaptionActivo: boolean;
  chromeCapturaEstado: string;
  editando: boolean;
  soportado: boolean;
  escuchando: boolean;
  guardando: boolean;
  generandoTitulo: boolean;
  retranscribiendo: boolean;
  adjuntandoAudio: boolean;
  exportandoAudio: boolean;
  audioExportable: boolean;
  conAudio: boolean;
  partesContador: number;
  bytesAcumulados: number;
  reconexiones: number;
  pulidosOk: number;
  pulidosNo: number;
  reconciliacionMensaje: string;
  aviso: string;
  error: string;
  resultado: string;
};

export type IngresoViewActions = {
  onReintentarPreparacion?: () => void;
  onRecuperar?: () => void;
  onTituloChange?: (val: string) => void;
  onIniciarEdicion?: () => void;
  onTextoChange?: (val: string) => void;
  onGenerarTitulo?: () => void;
  onIniciar?: () => void;
  onPrepararChrome?: () => void;
  onDialogoChange?: (enabled:boolean) => void;
  onOrganizarDialogoChange?: (enabled:boolean) => void;
  onAppendLiveSegments?: () => void;
  onReintentarCustodia?: () => void;
  onDetener?: () => void;
  onGuardar?: () => void;
  onRetranscribir?: () => void;
  onAdjuntarClick?: () => void;
  onExportarAudio?: () => void;
  onExportarMp3?: () => void;
  onLimpiar?: () => void;
  onConfirmarEdicion?: () => void;
  onModeChange?: (mode: ModoIngreso) => void;
  onAutoPublishChange?: (enabled: boolean) => void;
  onNombreLugarChange?: (value:string)=>void;
  onLocalizarLugar?: ()=>void;
  onQuitarUbicacion?: ()=>void;
  onDireccionLugarChange?: (value:string)=>void;
  onSeleccionarLugar?: (id:string)=>void;
  onOlvidarLugar?: (id:string)=>void;
  onReintentarCatalogo?: ()=>void;
  onPermisoGeoChange?: (enabled:boolean)=>void;
};

export function IngresoView({state:v,actions:a={},isReviewMode=false}:{state:IngresoViewState;actions?:IngresoViewActions;isReviewMode?:boolean}) {
 const actions=a;
 const [more,setMore]=useState(false);
 const [chromeOpen,setChromeOpen]=useState(!!v.dialogoChrome);
 const busy=!!v.finalizando||!!v.procesando||v.guardando||v.adjuntandoAudio||v.retranscribiendo||!!v.recuperando;
 const locked=busy||!!v.archivado;
 const recording=v.estado==="dictando";
 const owner=isReviewMode?"":v.feedbackOwner||"";
 const session=v.feedbackSession||"";
 const mode=normalizarModoIngreso(v.mode);
 const feedback=useIngresoFeedbackRows(owner,v.texto,v.titulo,mode);
 const [feedbackDialog,setFeedbackDialog]=useState<{snapshot:FeedbackSnapshot;anchor:HTMLButtonElement}|null>(null);
 const [feedbackAck,setFeedbackAck]=useState("");
 useEffect(()=>{setFeedbackDialog(null);setFeedbackAck("");},[owner,session]);
 const snapshotFor=(target:FeedbackTarget):FeedbackSnapshot=>{
   const t=isTrackTarget(target)?v.cronicaChecklist?.find(t=>t.id===target):undefined;
   return {target,sessionId:session,owner,profile:feedback.profile,text:v.texto,title:v.titulo,mode,auto:isTrackTarget(target)?t?.sufficiency??(t?.resolved||t?.provisional?1:0):null,provisional:!!t?.provisional};
 };
 const manual=useManualIngresoMarks(owner,feedback.profile,(rows,sourceOwner)=>{feedback.setRows(rows,sourceOwner);setFeedbackAck("Marca manual guardada y verificada.");});
 const openFeedback=(target:FeedbackTarget,anchor:HTMLButtonElement)=>{
   if(manual.job)return;
   if(feedbackDialog){if(feedbackDialog.anchor===anchor)document.getElementById("ingreso-feedback-panel")?.focus({preventScroll:true});return;}
   setFeedbackAck("");setFeedbackDialog({snapshot:snapshotFor(target),anchor});
 };
 const fb=(target:FeedbackTarget)=>owner?<FeedbackIcon target={target} onOpen={openFeedback} expanded={feedbackDialog?.snapshot.target===target} disabled={!feedback.profile||!!manual.job||(!!feedbackDialog&&feedbackDialog.snapshot.target!==target)}/>:null;
 const getManual=(target:FeedbackTarget)=>feedback.digest?manualLevel(feedback.rows,session,feedback.digest,target):null;
 const manualCount=(v.cronicaChecklist||[]).filter(t=>getManual(t.id)!==null).length;
 const resolvedCount=(v.cronicaChecklist||[]).filter(t=>{const h=getManual(t.id);return h===null?t.resolved:h>0;}).length;
 const currentManual=manual.job&&manual.job.snapshot.owner===owner&&manual.job.snapshot.sessionId===session&&manual.job.snapshot.text===v.texto&&manual.job.snapshot.title===v.titulo&&manual.job.snapshot.mode===mode?manual.job:null;
 // The four historical evidence tracks remain a separate diagnostic/feedback surface.
 // Guide state is revision-scoped and has no effect on archival or persistence.
 const guideKey=owner&&session?owner+"\0"+session:"";
 const guideCoherent=v.cronicaRevisionCoherent!==false&&!v.cronicaPartial?.trim();
 const guideQuiet=!recording&&!v.escuchando&&!v.chromeCaptionActivo&&!locked&&!v.recuperando;
 const guideOffers=useRef(new Map<string,MemoriaSugerenciaCronica>());
 const semanticEnabled=process.env.NEXT_PUBLIC_CRONICA_GUIA_SEMANTICA_ENABLED==="true";
 const semanticAttempts=useRef(new Map<string,IntentoGuia>());
 const semanticState:ContextoGuia={key:guideKey,mode,quiet:guideQuiet,coherent:v.cronicaRevisionCoherent===true&&!v.cronicaPartial?.trim(),editing:v.editando,recovered:!!v.cronicaRecuperada,review:isReviewMode,text:v.texto,title:v.titulo,tracks:v.cronicaChecklist};
 const latestSemanticState=useRef(semanticState);
 latestSemanticState.current=semanticState;
 const [guideRevision,setGuideRevision]=useState<{key:string;text:string;title:string;tracks:CronicaTrack[]|undefined;guide:GuiaCronica;visible:SugerenciaCronica|null}|null>(null);
 const currentGuide=mode==="cronica"&&guideCoherent&&guideRevision?.key===guideKey&&guideRevision.text===v.texto&&guideRevision.title===v.titulo&&guideRevision.tracks===v.cronicaChecklist?guideRevision:null;
 const guia=currentGuide?.guide??guiaCronicaBasica();
 const guideSuggestion=guideQuiet&&!v.cronicaRecuperada&&!isReviewMode&&(!semanticEnabled||(!v.editando&&semanticState.coherent))?currentGuide?.visible??null:null;
 const guideMemory=guideOffers.current.get(guideKey);
 useEffect(()=>{
    // An offered question is never reissued after capture resumes or the revision changes.
    const offered=guideOffers.current.get(guideKey);
    const changed=guideRevision?.key===guideKey&&(guideRevision.text!==v.texto||guideRevision.title!==v.titulo||(semanticEnabled&&guideRevision.tracks!==v.cronicaChecklist));
    if(offered?.ofrecida&&(mode!=="cronica"||!guideQuiet||!guideCoherent||changed||(semanticEnabled&&(v.editando||!semanticState.coherent)))){
      guideOffers.current.set(guideKey,{...offered,cerrada:true});
      setGuideRevision(current=>current?.visible?{...current,visible:null}:current);
    }
    if(mode!=="cronica"||!guideCoherent)return;
    const controller=new AbortController();
    const snapshot=semanticState;
    const timer=setTimeout(async()=>{
      let result=guiaCronicaBasica();
      try{result=analizarGuiaCronica(v.texto,v.titulo,v.cronicaChecklist);}catch{/* guidance never blocks capture */}
      const memory=guideOffers.current.get(guideKey)??memoriaSugerenciaInicial();
      const publish=(g:GuiaCronica)=>{
        if(controller.signal.aborted)return;
        const offer=transicionarSugerenciaCronica(guideOffers.current.get(guideKey)??memoriaSugerenciaInicial(),g.sugerencia,!!guideKey&&guideQuiet&&!v.cronicaRecuperada&&!isReviewMode);
        if(guideKey&&offer.memoria.ofrecida!==null)guideOffers.current.set(guideKey,offer.memoria);
        setGuideRevision({key:guideKey,text:v.texto,title:v.titulo,tracks:v.cronicaChecklist,guide:g,visible:offer.visible});
      };
      // Disabled pilot preserves the certified local behaviour. Enabled pilot keeps
      // base A on failure/abstention, without falling back to unsolicited lexical B.
      if(!semanticEnabled){publish(result);return;}
      if(!mismaRevisionGuia(snapshot,latestSemanticState.current)||controller.signal.aborted)return;
      if(memory.ofrecida!==null&&!memory.cerrada&&!changed&&currentGuide?.visible)return;
      publish(combinarGuia(result,null));
      if(!puedeConsultarGuia(snapshot,memory))return;
      const entrada=prepararEntradaGuia(snapshot.text,snapshot.title,snapshot.tracks);
      if(!entrada)return;
      const intento=siguienteIntentoGuia(semanticAttempts.current.get(guideKey),snapshot);
      if(!intento)return;
      semanticAttempts.current.set(guideKey,intento);
      const suggestion=await consultarGuiaSemantica(entrada,controller.signal);
      const now=latestSemanticState.current;
      if(controller.signal.aborted||!mismaRevisionGuia(snapshot,now)||!puedeConsultarGuia(now,guideOffers.current.get(guideKey)??memoriaSugerenciaInicial()))return;
      publish(combinarGuia(result,suggestion));
    },semanticEnabled?GUIA_SEMANTICA_IDLE_MS:GUIA_CRONICA_PAUSA_MS);
    return ()=>{clearTimeout(timer);controller.abort();};
  },[mode,guideKey,guideCoherent,guideQuiet,v.texto,v.titulo,v.cronicaChecklist,v.cronicaRecuperada,isReviewMode,semanticEnabled,v.cronicaRevisionCoherent,v.editando]);
 const omitirGuia=()=>{
   if(!guideKey||!guideSuggestion)return;
   const memory=guideOffers.current.get(guideKey)??memoriaSugerenciaInicial();
   guideOffers.current.set(guideKey,transicionarSugerenciaCronica(memory,guideSuggestion,false,true).memoria);
   setGuideRevision(current=>current?.key===guideKey?{...current,visible:null}:current);
 };
 return <main data-ui-id="ingreso.container" className={s.studio}>
  <header className={s.heading}>
   <div><p className={s.eyebrow}>ESPACIO DE CAPTURA</p><div className={s.feedbackTitleRow}><h1>Ingreso</h1>{fb("pantalla")}</div><p className={s.subtitle}>Dale espacio a lo que piensas.{owner&&<span className={s.srOnly}> Los pequeños puntos junto a los controles permiten aportar retroalimentación privada.</span>}</p></div>
   {(a.onRecuperar||isReviewMode)&&<button className={s.secondary} onClick={a.onRecuperar} disabled={busy||recording||v.editando} aria-haspopup="dialog"><I.History size={18}/><span>Recuperar capturas</span>{!!v.recuperaciones&&<span className={s.count}>{v.recuperaciones}</span>}</button>}
  </header>
  {owner&&feedback.accessError&&<p className={s.notice} role="status">No se pudo abrir la retroalimentación privada. <button type="button" className={s.quiet} onClick={feedback.retry}>Reintentar acceso</button></p>}
  <div className={s.modeSelector} role="group" aria-label="Modalidad de Dictado">
   <button type="button" data-ui-id="ingreso.modalidad-dictado" className={mode==="dictado"?s.modeActive:s.secondary} aria-pressed={mode==="dictado"} disabled={locked} onClick={()=>a.onModeChange?.("dictado")}>Dictado</button>
   <button type="button" data-ui-id="ingreso.modalidad-cronica" className={v.mode==="cronica"?s.modeActive:s.secondary} aria-pressed={v.mode==="cronica"} disabled={locked} onClick={()=>a.onModeChange?.("cronica")}>Crónica</button>
   <button type="button" data-ui-id="ingreso.modalidad-verbatim-ocp" className={mode==="verbatim_ocp"?s.modeActive:s.secondary} aria-pressed={mode==="verbatim_ocp"} disabled={locked} onClick={()=>a.onModeChange?.("verbatim_ocp")}>{ETIQUETA_VERBATIM_OCP}</button>
  </div>
  {mode==="verbatim_ocp"&&<p className={s.verbatimHint}>Instrucciones literales para los frentes de trabajo de OCP. Se archivan como Verbatim OCP, sin activar la publicación de Crónica ni enviar instrucciones a OCP.</p>}
  {v.mode==="cronica"&&<section className={s.cronicaPanel} data-ui-id="ingreso.cronica-checklist" aria-label="Checklist de Crónica">
   <div className={s.cronicaHeading}><div className={s.feedbackTitleRow}><h2>Crónica</h2>{fb("cronica")}</div></div>
   <p>Registra lo que quieras conservar. Las pistas orientan, nunca condicionan el archivo.</p>
   <ul className={s.cronicaGuide} aria-label="Orientación autobiográfica" data-analysis-current={currentGuide?"true":"false"}>
    {([["contexto","Contexto"],["experiencia","Experiencia"],["perspectiva","Perspectiva"]] as const).map(([id,label])=>{
      const rawStatus=guia.dimensiones[id];
      // Silence a declined question and never demand attention during active speech.
      const status=rawStatus==="PENDIENTE_UTIL"&&guia.sugerencia?.dimension===id&&guideMemory?.declinada&&guideMemory.ofrecida===guia.sugerencia.id?"NO_NECESARIO":rawStatus==="PENDIENTE_UTIL"&&!guideSuggestion?"INDETERMINADO":rawStatus;
      const stateLabel=status==="SATISFECHO"?"Satisfecho":status==="NO_NECESARIO"?"No necesario":status==="PENDIENTE_UTIL"?"Por aclarar":"Sin determinar";
      return <li key={id} data-cronica-dimension={id} data-state={status} className={status==="PENDIENTE_UTIL"?s.guideAttention:s.guideQuiet}>
       <strong>{label}</strong><span aria-label={label+": "+stateLabel}>{status==="SATISFECHO"?<I.Check size={16} aria-hidden/>:status==="NO_NECESARIO"?<span aria-hidden>—</span>:status==="PENDIENTE_UTIL"?<span>Por aclarar</span>:<span aria-hidden>·</span>}</span>
      </li>;
    })}
   </ul>
   <div className={s.guideSuggestionSlot}>
    {guideSuggestion&&<div className={s.guideSuggestion} data-cronica-suggestion role="status"><span>{guideSuggestion.pregunta}</span><button type="button" className={s.quiet} onClick={omitirGuia} aria-label="Omitir sugerencia">Omitir</button></div>}
   </div>
   <details className={s.cronicaEvidence} data-cronica-evidence>
    <summary>Metadatos y evidencia de revisión</summary>
    <p>Fecha y hora de captura automáticas; datos relatados separados. Evidencia y retroalimentación técnica de esta revisión, sin efecto sobre el archivo.</p>
    <p><span>{resolvedCount}/4 pistas{(v.cronicaChecklist||[]).some(track=>track.provisional&&getManual(track.id)===null)&&<> · {(v.cronicaChecklist||[]).filter(track=>track.provisional&&getManual(track.id)===null).length} provisionales</>}{manualCount>0&&<> · {manualCount} manuales</>}</span> · Marcas manuales y evidencia técnica opcionales.</p>
   <ul>
        {(v.cronicaChecklist||[]).map(track=>{
      const human=getManual(track.id);
      const auto=track.sufficiency??(track.resolved||track.provisional?1:0);
      const displayed=human??auto;
      const pending=currentManual?.snapshot.target===track.id?currentManual:null;
      const provisional=human===null&&!pending&&track.provisional&&!track.resolved;
      const checked=pending?pending.level>0:human===null?track.resolved:human>0;
      return <li key={track.id} className={(human===null?track.resolved:human>0)?s.cronicaResolved:s.cronicaPending}>
      <input type="checkbox" className={s.cronicaCheck} aria-label={"Marca manual: "+track.label} title={checked?"Desmarcar manualmente":"Marcar manualmente"} checked={checked} aria-checked={provisional?"mixed":checked} ref={el=>{if(el)el.indeterminate=!!provisional;}} disabled={!owner||!hasFeedbackSession(session)||!!manual.job||!!feedbackDialog} onChange={e=>{setFeedbackAck("");manual.mark(snapshotFor(track.id),e.currentTarget.checked?1:0);}}/>
           <span className={s.feedbackTrack}><strong>{track.label}</strong>{human!==null&&<small aria-label={human>0?"Pista marcada manualmente":"Pista desmarcada manualmente"}>Manual · automático: {auto}/3</small>}{pending&&<small>Marca pendiente de confirmación</small>}
       <small className={s.cronicaSufficiency}>
        <span role="meter" aria-label={track.label+": suficiencia"} aria-valuemin={0} aria-valuemax={3} aria-valuenow={displayed} aria-valuetext={["Pendiente","Básica","Contextualizada","Detallada"][displayed]} className={s.cronicaMeter}>
         {[1,2,3].map(level=><span key={level} data-filled={level<=(displayed)?"true":"false"}/>)}
        </span>
        <span aria-label={human===null?(track.resolved?"Pista resuelta":track.provisional?"Pista provisional":"Pista pendiente"):undefined}>{["Pendiente","Básica","Contextualizada","Detallada"][displayed]}{human===null&&track.provisional&&!track.resolved?" · provisional":""}</span>
       </small>
      {track.evidence&&<small>{track.source==="captura"?<><time dateTime={track.evidence}>{new Date(track.evidence).toLocaleString("es-MX")}</time> · automática</>:<>{track.evidence}{track.source==="manual"?" · dato anotado":track.source==="catalogo"?" · lugar conocido":track.source==="device"?" · dispositivo":track.source==="ipv4"?" · IPv4 aproximada":""}</>}{track.provisional?" · provisional":""}</small>}
      {track.reportedEvidence&&<small>En el relato: {track.reportedEvidence}{track.reportedProvisional?" · provisional":""}</small>}
      {track.id==="lugar"&&<><input aria-label="Nombre del lugar" placeholder="Nombre del lugar" maxLength={160} value={v.cronicaLugar?.name||""} disabled={locked||!owner} onChange={e=>a.onNombreLugarChange?.(e.currentTarget.value)}/>{!!v.lugaresConocidos?.length&&<><select aria-label="Lugares conocidos" value={v.cronicaLugar?.knownPlaceId||""} disabled={locked||!owner} onChange={e=>a.onSeleccionarLugar?.(e.currentTarget.value)}><option value="">Seleccionar lugar conocido</option>{v.lugaresConocidos.map(p=><option key={p.id} value={p.id}>{p.name}{p.address?" · "+p.address:""}</option>)}</select>{v.cronicaLugar?.knownPlaceId&&<button type="button" className={s.quiet} disabled={locked} onClick={()=>a.onOlvidarLugar?.(v.cronicaLugar!.knownPlaceId!)}>Quitar del catálogo</button>}</>}<input aria-label="Dirección exacta" placeholder="Dirección exacta (opcional)" maxLength={300} value={v.cronicaLugar?.address?.value||""} disabled={locked||!owner} onChange={e=>a.onDireccionLugarChange?.(e.currentTarget.value)}/>{v.cronicaLugar?.address&&<small>{v.cronicaLugar.address.source==="catalogo"?"Dirección recuperada de tus lugares conocidos":"Dirección indicada por ti"}</small>}{v.cronicaLugar?.addressOmitted&&!v.cronicaLugar.address&&<small>Dirección omitida por decisión del usuario.</small>}{v.cronicaLugar?.suggestedAddress&&!v.cronicaLugar.address&&!v.cronicaLugar.addressOmitted&&<small>Dirección sugerida (no verificada): {v.cronicaLugar.suggestedAddress.value}</small>}{!!a.onPermisoGeoChange&&<><label><input type="checkbox" aria-label="Autorizar búsqueda de dirección con Geoapify" checked={!!v.geoapifyPermitido} disabled={locked||!owner} onChange={e=>a.onPermisoGeoChange?.(e.currentTarget.checked)}/> Completar dirección con Geoapify</label><small>Si lo autorizas, se envían sólo las coordenadas del dispositivo cuando falta dirección conocida. <a href="https://www.geoapify.com/privacy-policy/" target="_blank" rel="noopener noreferrer">Privacidad</a>. Datos de <a href="https://www.geoapify.com/" target="_blank" rel="noopener noreferrer">Geoapify</a> y <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OpenStreetMap contributors</a>.</small></>}{v.geoapifyAviso&&<small role="status">{v.geoapifyAviso}</small>}<span className={s.toolgroup}><button type="button" className={s.secondary} disabled={locked||!owner||v.ubicando} onClick={a.onLocalizarLugar}>{v.ubicando?"Localizando…":"Ubicar (dispositivo o IPv4)"}</button>{(v.cronicaLugar?.position||v.ubicando)&&<button type="button" className={s.quiet} disabled={locked} onClick={a.onQuitarUbicacion}>Quitar ubicación</button>}</span>{v.cronicaLugar?.position&&<small>{v.cronicaLugar.position.source==="device"?"Dispositivo (GPS si disponible)":"IPv4 aproximada"}: {formatearUbicacion(v.cronicaLugar.position)} · <time dateTime={v.cronicaLugar.position.observedAt}>{new Date(v.cronicaLugar.position.observedAt).toLocaleString("es-MX")}</time></small>}{v.ubicacionAviso&&<small role="status">{v.ubicacionAviso}</small>}{v.catalogoAviso&&<small role="status">{v.catalogoAviso}</small>}{v.catalogoPendiente&&a.onReintentarCatalogo&&<button type="button" className={s.secondary} onClick={a.onReintentarCatalogo}>Reintentar guardar lugar conocido</button>}</>}
       {track.id==="que_pasa"&&!track.evidence&&<small>Hechos, acciones, emociones, sensaciones, observaciones o ideas.</small>}
      </span>
      {fb(track.id)}
    </li>})}
   </ul>
   {owner&&!hasFeedbackSession(session)&&<p role="status">Preparando la sesión de captura para conservar las marcas manuales.</p>}
   {manual.job&&<div className={s.manualStatus} role="status">{manual.sending?"Verificando marca manual…":manual.error||"Marca pendiente de confirmación."}{!manual.sending&&<><button type="button" className={s.quiet} onClick={manual.retry}>Reintentar marca</button><button type="button" className={s.quiet} onClick={manual.discard}>Descartar pendiente</button></>}</div>}
   <p className={s.cronicaTiming}>La hora de captura y la hora relatada se conservan por separado. Nombre, relato, dirección y coordenadas son independientes. Al iniciar dictado se intenta ubicar automáticamente; puedes quitar la ubicación. Solo una coincidencia precisa y no ambigua recupera un lugar conocido. Si falta la dirección, se pregunta al archivar y se permite omitirla. No hay rastreo en segundo plano. Las marcas provisionales no certifican el texto definitivo.</p>
   </details>
  </section>}
  {v.mode==="cronica"&&<label className={s.cronicaPublish}>
   <input type="checkbox" data-ui-id="ingreso.cronica-auto-publish" checked={v.autoPublish!==false} disabled={locked} onChange={event=>a.onAutoPublishChange?.(event.target.checked)}/>
   <span>Publicar automáticamente al archivar (Crónica y microblog)</span>
  </label>}
  <section className={s.sheet} aria-label="Captura actual">
   <div className={s.capturebar}>
    <div className={s.micgroup}>
     {!recording?<button data-ui-id="ingreso.btn-iniciar" className={s.primary} disabled={locked||v.editando||v.custodiaReady===false||v.conAudio||!!v.dialogoSesion} onClick={a.onIniciar}><I.Mic size={19}/>Iniciar dictado</button>:
      <button data-ui-id="ingreso.btn-detener" className={s.primary} disabled={busy} onClick={a.onDetener}><I.Square size={15}/>{v.finalizando?"Terminando captura…":"Detener dictado"}</button>}
     <div className={s.signal}>{!v.dialogoChrome&&<AudioActivity stream={v.stream||null} active={recording&&!v.editando}/>}<span role="status" aria-live="polite" data-ui-id="ingreso.status-listening">{v.finalizando?"Terminando y conservando audio…":v.custodiaReady===false?(v.custodiaPreparando?"Preparando salvaguarda…":"Captura no preparada"):v.editando?"Dictado en pausa":recording?(v.dialogoChrome?"Chrome + micrófono":v.modoEntrada==="chrome_live_caption"?"Captura de pestaña":v.stream?"Micrófono activo":"Preparando audio"):v.conAudio?"Audio conservado por partes":"Micrófono en espera"}</span></div>
     {fb("captura")}
    </div>
    <div className={s.toolgroup}>
     <button data-ui-id="ingreso.btn-chrome" className={s.secondary} disabled={busy||recording||v.editando} aria-expanded={chromeOpen} aria-controls="ingreso-chrome-options" onClick={()=>v.dialogoChrome?setChromeOpen(true):a.onDialogoChange?.(true)}><I.Monitor size={17}/>Debugging</button>
     <button data-ui-id="ingreso.btn-adjuntar" className={s.quiet} disabled={locked||recording||v.editando||v.custodiaReady===false||!!v.dialogoChrome} onClick={a.onAdjuntarClick}><I.Paperclip size={17}/>{v.adjuntandoAudio?"Adjuntando…":"Adjuntar audio"}</button>
     <button className={s.iconButton} aria-label="Más opciones de captura" aria-expanded={more} aria-controls="ingreso-options" onClick={()=>setMore(!more)}><I.Ellipsis size={21}/></button>{fb("controles")}
    </div>
   </div>
   {more&&<div className={s.options} id="ingreso-options">
    {(a.onGenerarTitulo||isReviewMode)&&<button data-ui-id="ingreso.btn-titulo-ia" className={s.secondary} disabled={locked||v.generandoTitulo||!v.texto.trim()} onClick={a.onGenerarTitulo}><I.Sparkles size={17}/>{v.generandoTitulo?"Generando…":"Título con IA"}</button>}
    {!!a.onRetranscribir&&<button data-ui-id="ingreso.btn-retranscribir" className={s.secondary} disabled={locked||recording||!v.conAudio} onClick={a.onRetranscribir}><I.RefreshCw size={17}/>{v.retranscribiendo?"Re-transcribiendo…":"Re-transcribir audio"}</button>}
    {v.audioExportable&&<button data-ui-id="ingreso.btn-exportar-audio" className={s.secondary} disabled={busy||v.exportandoAudio} onClick={a.onExportarAudio}><I.Download size={17}/>Exportar audio original</button>}
   </div>}
   {chromeOpen&&<div id="ingreso-chrome-options" className={s.options} role="group" aria-label="Debugging">

    {v.dialogoChrome&&<label><input data-ui-id="ingreso.organizar-dialogo" type="checkbox" checked disabled aria-disabled="true"/> Organizar como diálogo</label>}

    {v.dialogoChrome&&<><div className={s.toolgroup}><a className={s.secondary} href="https://app.sesame.com/" target="_blank" rel="noopener noreferrer">Abrir Maya</a></div><p className={s.notice}>Si Maya ya está abierta, usa esa pestaña. Inicia dictado, selecciona la pestaña de Maya con Compartir audio y permite el micrófono. Usa audífonos. Debugging transcribe conforme llegan las ventanas de audio y se completa al detener; la cuota gratuita la administra Sesame.</p></>}
    {v.chromeExtra}
   </div>}
   {v.dialogoChrome&&recording&&<div className={s.options} role="group" aria-label="Audio de ambas fuentes">
    <div>Chrome<AudioActivity stream={v.chromeStream||null} active={recording} label="Chrome"/></div>
    <div>Micrófono<AudioActivity stream={v.stream||null} active={recording} label="Micrófono"/></div>
   </div>}
   {v.modoEntrada==="chrome_live_caption"&&!v.dialogoChrome&&<p data-ui-id="ingreso.banner-chrome" className={s.notice}>Captura Chrome · {v.chromeCapturaEstado}. Activa Aisthesis en la pestaña que reproduce el audio. La onda de esta pantalla representa solo el micrófono conectado, no el audio de otra pestaña.</p>}
   {!v.soportado&&<p className={s.notice}>Este navegador no ofrece reconocimiento en vivo. Puedes conservar audio, escribir o pegar texto.</p>}
  {(v.error||v.aviso||v.resultado||v.reconciliacionMensaje)&&<div className={s.messages}>
   {v.error&&<p role="alert" data-ui-id="ingreso.msg-error" className={s.error}><I.CircleAlert size={18}/>{v.error}</p>}
   {v.aviso&&<p data-ui-id="ingreso.aviso-degradado" className={s.notice}><I.Info size={18}/>{v.aviso}</p>}
   {v.resultado&&<p data-ui-id="ingreso.msg-resultado" className={s.notice}><I.Check size={18}/>{v.resultado}</p>}
   {v.reconciliacionMensaje&&<p data-ui-id="ingreso.msg-reconciliacion" className={s.notice}>{v.reconciliacionMensaje}</p>}
  </div>}
   <div className={s.editor}>
    <label className={s.srOnly} htmlFor="ingreso-title">Título de la captura</label>
    <div className={s.feedbackField}><input id="ingreso-title" aria-label="Título de la captura" data-ui-id="ingreso.titulo-input" className={s.title} value={v.titulo} readOnly={locked||!!v.archivoPendiente||(!!v.dialogoChrome&&recording)} onChange={e=>a.onTituloChange?.(e.target.value)} placeholder="Sin título" maxLength={500}/>{fb("titulo")}</div>
    <label className={s.srOnly} htmlFor="ingreso-text">Texto de la captura</label>
    <div className={s.feedbackField}><textarea id="ingreso-text" aria-label="Texto de la captura" data-ui-id="ingreso.textarea" className={s.textarea} value={v.texto} readOnly={locked||!!v.archivoPendiente} onFocus={()=>a.onIniciarEdicion?.()} onClick={() => actions.onIniciarEdicion?.()} onChange={e=>a.onTextoChange?.(e.target.value)} placeholder={v.dialogoChrome?"El diálogo transcrito aparecerá conforme lleguen las ventanas de audio. Puedes editar el texto en cualquier momento.": "Escribe, pegaa o empieza a dictar.\nEste espacio es tuyo."} spellCheck/>{fb("texto")}</div>
   </div>
   {!!v.segmentosPendientes&&<div className={s.options}><span>{v.segmentosPendientes} segmentos nuevos pendientes; tu edición se mantiene intacta.</span><button data-ui-id="ingreso.btn-agregar-segmentos-vivos" className={s.secondary} disabled={busy||locked} onClick={a.onAppendLiveSegments}>Añadir segmentos nuevos al final</button></div>}
    {v.editando&&<div data-ui-id="ingreso.banner-edicion" className={s.editing}><span><I.PencilLine size={16}/>Edición in situ activa · tu texto se conserva.</span><span className={s.feedbackInline}><button data-ui-id="ingreso.btn-confirmar-edicion" className={s.secondary} disabled={locked} onClick={a.onConfirmarEdicion}>Confirmar edición</button>{fb("edicion")}</span></div>}
   <footer className={s.sheetfooter}>
    <p role="status" aria-live="polite" data-ui-id="ingreso.custodia-status" className={s.storage}><I.ShieldCheck size={16}/><span>{v.audioPendiente?`Audio: ${v.audioPendiente} parte(s) con confirmación remota pendiente. Conserva esta pestaña o exporta antes de cerrarla.`:v.recuperando?"Recuperando sin sustituir el original…":v.custodiaEstado||"Salvaguarda de captura"}</span>{fb("checkpoint")}</p>
    {v.custodiaReady===false&&!v.custodiaPreparando&&a.onReintentarPreparacion&&<button className={s.secondary} onClick={a.onReintentarPreparacion}>Reintentar preparación</button>}
    {!!v.custodiaDetalle&&<details className={s.diagnostics}><summary>Detalle de sincronización de audio</summary><p>{v.custodiaDetalle}</p></details>}
    {(v.audioPendiente??0)>0&&a.onReintentarCustodia&&<button className={s.secondary} disabled={busy} onClick={a.onReintentarCustodia}>Reintentar y archivar</button>}
    <span className={s.characters}>{v.texto.length.toLocaleString('es')} caracteres</span>
   </footer>
  </section>
  <div className={s.bottombar}>
   <div className={s.bottomleft}>
    {!v.dialogoChrome&&v.conAudio&&v.partesContador>0&&<button className={s.quiet} disabled={busy||v.exportandoAudio} onClick={a.onExportarMp3}><I.Download size={17}/>{v.exportandoAudio?"Preparando descarga…":"Descargar MP3 conservado"}</button>}
    <button data-ui-id="ingreso.btn-limpiar" className={s.quiet} disabled={busy||recording||v.editando} onClick={a.onLimpiar}><I.Plus size={18}/>{v.archivado?"Nueva captura":"Limpiar"}</button>
   </div>
   <div className={s.feedbackInline}><button data-ui-id="ingreso.btn-archivar" className={s.archive} onClick={a.onGuardar} disabled={locked||recording||v.editando||(!v.texto.trim()&&!v.conAudio)}><I.Archive size={18}/>{v.guardando?"Archivando…":v.archivado?"Captura archivada":v.dialogoChrome?"Archivar como volcado":"Archivar registro"}</button>{fb("archivo")}</div>
  </div>
  {more&&<details className={s.diagnostics}><summary>Detalles de la captura</summary><p data-ui-id="ingreso.stats">Estado: {v.estado} · Audio: {v.partesContador} partes verificadas · {(v.bytesAcumulados/1048576).toFixed(2)} MB · Reconexiones: {v.reconexiones} · Bloques procesados: {v.pulidosOk} / pendientes: {v.pulidosNo}</p><p>Un corte conservado no demuestra que se haya registrado el último instante antes de una interrupción.</p></details>}
  {feedbackAck&&<p role="status" className={s.feedbackAck}>{feedbackAck}</p>}
  {feedbackDialog&&feedbackDialog.snapshot.owner===owner&&feedbackDialog.snapshot.sessionId===session&&<IngresoFeedbackDialog snapshot={feedbackDialog.snapshot} anchor={feedbackDialog.anchor} recording={recording||busy||!!v.dialogoSesion||!!v.stream||v.escuchando} onClose={()=>setFeedbackDialog(null)} onSaved={(rows,sourceOwner)=>{feedback.setRows(rows,sourceOwner);setFeedbackAck("Retroalimentación guardada y verificada.");}}/>}
 </main>;
}
