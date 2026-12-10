"use client";
import studioStyles from "./ingreso-studio.module.css";
import { DialogoPanel } from "./DialogoPanel";
import { RecoveryDrawer, type RecoveryItem } from "./RecoveryDrawer";
import { evaluarAudioRecuperado, maximoIndiceConocido } from "@/lib/custodia/recuperacion";
import { verificarCierreCaptura } from "@/lib/audio/custodia";
// @l0 L0-002-R · @req UI-04/INGRESO-INTEGRADO


import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { guardarSnapshotLocal, guardarAudioLocal, recuperarLocal, confirmarAudioLocal, cerrarSnapshotLocal, sha256TextoLocal, type CheckpointLocalConfirmado } from "@/lib/client/custodia-local";
import { subirAudioCustodiado } from "@/lib/client/subir-audio-custodia";
import { CHECKPOINT_IDLE_MS, CHECKPOINT_MAX_MS, AUDIO_CHECKPOINT_MS, LOCAL_CHECKPOINT_MS, nuevaRevision, textoRecuperable, normalizarModoIngreso, type CapturaSnapshot, type ModoIngreso } from "@/lib/custodia/contrato";

import { useSearchParams } from "next/navigation";
import { DictadoExperiencePanel } from "./DictadoExperiencePanel";
import { IngresoIngestaPanel } from "./IngresoIngestaPanel";
import { ensamblarParrafos, Fragmento } from "../../../lib/transcripcion/ensamblar";
import type { SegmentoReconciliado } from "../../../lib/transcripcion/reconciliar";
import { IngresoView } from "../shared/IngresoView";
import { transcribeStoredSessionForOrigin } from "../../../lib/client/authoritative-transcription";
import { transcriptionSourceKey,transcriptionApplication,transcriptionViewKey } from "../../../lib/client/transcription-application";
import type { ResumeGate } from "../../../lib/transcripcion/durable-protocol";
import { importAndTranscribeAudio } from "../../../lib/client/import-audio-file";
import { readVerifiedOriginal } from "../../../lib/client/verified-original-download";
import { cerrarEdicionInSitu } from "../../../lib/client/edicion-in-situ";
import { enviarEventosObservabilidadDictado, registrarEventoObservabilidadDictado, type DictadoObservationOptions } from "../../../lib/client/dictado-observability";
import { registerKhoraLockCheckpoint, reportKhoraActivity } from "../AutoLockProvider";
import { analizarChecklistCronica, previsualizarChecklistCronica } from "@/lib/cronica/checklist";
import { CronicaContextoTemporalSchema, observarContextoTemporal, type CronicaContextoTemporal } from "@/lib/cronica/contexto-temporal";
import { CronicaUbicacionSchema, CatalogoLugaresSchema, CronicaSugerenciaSchema, anclaLugar, lugarConfirmado, reconocerLugar, aplicarLugarConocido, type CronicaLugar, type LugarConocido } from "@/lib/cronica/lugar";


type Estado = "inactivo" | "dictando";

function generarSesionId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
    crypto.getRandomValues(bytes);
  } else {
    throw new Error("Generador de enteros aleatorios criptográficamente seguro no disponible.");
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40; // UUID v4
  bytes[8] = (bytes[8] & 0x3f) | 0x80; // Variant RFC4122
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function IngresoWorkspace({resumeGate={mode:"legacy"}}:{resumeGate?:ResumeGate}={}) {
  return <Suspense fallback={null}><IngresoSeleccionado resumeGate={resumeGate} /></Suspense>;
}

function IngresoSeleccionado({resumeGate}:{resumeGate:ResumeGate}) {
  const params = useSearchParams();
  const [dialogo,setDialogo]=useState(params?.get("modo")==="dialogo");
  if (!params || params.get("modo") !== "ingesta") return dialogo
    ? <DialogoPanel sessionId={params?.get("modo")==="dialogo"?params.get("sessionId"):null} onSalir={()=>setDialogo(false)} />
    : <IngresoContenido onDialogo={()=>setDialogo(true)} resumeGate={resumeGate} />;
  const volcadoId = params.get("volcado_id");
  const rawVersion = params.get("version");
  const version = rawVersion && /^[1-9][0-9]*$/.test(rawVersion) && Number.isSafeInteger(Number(rawVersion))
    ? Number(rawVersion) : null;
  return <IngresoIngestaPanel key={params.toString()} volcadoId={volcadoId} version={version} />;
}

function IngresoContenido({onDialogo,resumeGate}:{onDialogo:()=>void;resumeGate:ResumeGate}) {

  const [segmentos, setSegmentos] = useState<SegmentoReconciliado[]>([]);
  const [pendiente, setPendiente] = useState("");
  const [parcial, setParcial] = useState("");
  const [estado, setEstado] = useState<Estado>("inactivo");
  const [titulo, setTitulo] = useState("");
  const [error, setError] = useState("");
  const [aviso, setAviso] = useState("");
  const [pulidosOk, setPulidosOk] = useState(0);
  const [pulidosNo, setPulidosNo] = useState(0);
  const [guardando, setGuardando] = useState(false);
  const [finalizando,setFinalizando]=useState(false);
  const finalizandoRef=useRef(false);
  const pendingUploadsRef=useRef(new Map<number,()=>Promise<void>>());
  const retryCustodyInFlightRef=useRef<Promise<void>|null>(null);
  const archiveInFlightRef=useRef(false);
  const [audioPendiente,setAudioPendiente]=useState(0);
  const [custodiaDetalle,setCustodiaDetalle]=useState("");
  const [generandoTitulo, setGenerandoTitulo] = useState(false);
  const [retranscribiendo, setRetranscribiendo] = useState(false);
  const retranscriptionEpoch=useRef(0),importEpoch=useRef(0),transcriptionEditEpoch=useRef(0);
  const explicitTranscriptionInFlight=useRef(false);
  const confirmedTranscriptionRef=useRef<{sessionId:string;owner:string;operationId:string;sourceKey:string}|null>(null);
  useEffect(()=>()=>{retranscriptionEpoch.current++;importEpoch.current++;},[]);
  const [adjuntandoAudio, setAdjuntandoAudio] = useState(false);
  const [exportandoAudio, setExportandoAudio] = useState(false);
  const [resultado, setResultado] = useState("");
  const [archivado, setArchivado] = useState(false);
  const [modoRegistro, setModoRegistro] = useState<ModoIngreso>("dictado");
  const [autoPublish, setAutoPublishState] = useState(true);
  const modoRegistroRef = useRef<ModoIngreso>("dictado");
  const autoPublishRef = useRef(true);
  const publicationIntentIdRef = useRef("");
  const capturedAtRef = useRef("");
  const cronicaContextoTemporalRef = useRef<CronicaContextoTemporal|null>(null);
  const [capturedAt, setCapturedAt] = useState<string | null>(null);
  const [cronicaLugar,setCronicaLugar]=useState<CronicaLugar|null>(null);
  const cronicaLugarRef=useRef<CronicaLugar|null>(null);
  const [ubicando,setUbicando]=useState(false);
  const [ubicacionAviso,setUbicacionAviso]=useState("");
  const ubicacionEpoch=useRef(0);
  const ubicacionTaskRef=useRef<Promise<void>|null>(null);
  const ubicacionAutomaticaRef=useRef("");
  const [geoapifyPermitido,setGeoapifyPermitido]=useState(false);
  const geoapifyPermisoRef=useRef({owner:"",enabled:false});
  const geoapifyIntentoRef=useRef("");
  const geoapifyTaskRef=useRef<Promise<void>|null>(null);
  const geoapifyAbortRef=useRef<AbortController|null>(null);
  const [geoapifyAviso,setGeoapifyAviso]=useState("");
  const localizarLugarRef=useRef<(automatico?:boolean)=>Promise<void>>(async()=>{});
  const archivePreparingRef=useRef(false);
  const [lugaresConocidos,setLugaresConocidos]=useState<LugarConocido[]>([]);
  const [catalogoAviso,setCatalogoAviso]=useState("");
  const [catalogoPendiente,setCatalogoPendiente]=useState(false);
  const catalogoEpoch=useRef(0);
  const sincronizarLugar=(value:CronicaLugar|null)=>{cronicaLugarRef.current=value;setCronicaLugar(value);};
  const cancelarUbicacion=()=>{ubicacionEpoch.current++;ubicacionTaskRef.current=null;geoapifyAbortRef.current?.abort();geoapifyAbortRef.current=null;geoapifyTaskRef.current=null;setUbicando(false);setUbicacionAviso("");setGeoapifyAviso("");};
  useEffect(()=>()=>{ubicacionEpoch.current++;geoapifyAbortRef.current?.abort();},[]);
  const historicalTimeMissingRef = useRef(false);
  const sincronizarCapturedAt = (value:string | null) => { capturedAtRef.current=value||"";setCapturedAt(value);if(!value)cronicaContextoTemporalRef.current=null; };
  const iniciarRelojCaptura = () => {const now=new Date();cronicaContextoTemporalRef.current=observarContextoTemporal(now);sincronizarCapturedAt(now.toISOString());};
  const [soportado, setSoportado] = useState(true);
  const [conAudio, setConAudio] = useState(false);
  const [escuchando, setEscuchando] = useState(false);
  const [reconexiones, setReconexiones] = useState(0);
  const [modoEntrada, setModoEntrada] = useState<"ninguno" | "microfono" | "chrome_live_caption">("ninguno");
  const [chromeBridgeEstado, setChromeBridgeEstado] = useState("desconectado");
  const [chromeCaptionActivo, setChromeCaptionActivo] = useState(false);
  const [chromeCapturaEstado, setChromeCapturaEstado] = useState("inactiva");

  const [reconciliacionMensaje, setReconciliacionMensaje] = useState("");

  const [texto, setTexto] = useState("");
  const [editando, setEditando] = useState(false);
  const [estabaDictando, setEstabaDictando] = useState(false);

  const [partesContador, setPartesContador] = useState(0);
  const [bytesAcumulados, setBytesAcumulados] = useState(0);

  const [streamAudio,setStreamAudio]=useState<MediaStream|null>(null);
  const [recoveryOpen,setRecoveryOpen]=useState(false);
  const [recoveryItems,setRecoveryItems]=useState<RecoveryItem[]>([]);
  const [recoveryCursor,setRecoveryCursor]=useState<string|null>(null);
  const [recoveryLoading,setRecoveryLoading]=useState(false);
  const [recoveryError,setRecoveryError]=useState("");
  const [recuperando,setRecuperando]=useState(false);
  const localRecoveriesRef=useRef<Awaited<ReturnType<typeof recuperarLocal>>|null>(null);
  const recoveryAttemptRef=useRef<{key:string;target:string;revision:string}|null>(null);
  const recuperadaDeRef=useRef<CapturaSnapshot["recuperadaDe"]>(undefined);
  const [custodiaOwner, setCustodiaOwner] = useState("");
  const [custodiaPreparando,setCustodiaPreparando]=useState(true);
  const [preparacionIntento,setPreparacionIntento]=useState(0);
  const [custodiaEstado, setCustodiaEstado] = useState("Preparando salvaguarda…");
  const ownerRef = useRef("");
  const textoDerivado = useMemo(() => {
    const parts = segmentos.map((s) => s.texto).filter((s) => s.trim().length > 0);
    let unified = parts.join("\n\n");
    if (!unified && pendiente) unified = pendiente;
    if (parcial) unified += (unified ? " " : "") + parcial;
    return unified;
  }, [segmentos, pendiente, parcial]);
  // Effects may lag one render behind ASR. Never certify that stale revision.
  const cronicaRevisionCoherent = editando || texto === textoDerivado;
  const vistaVivaRef = useRef({ texto, parcial, titulo, archivado, editando, cronicaRevisionCoherent });
  vistaVivaRef.current = { texto, parcial, titulo, archivado, editando, cronicaRevisionCoherent };
  const metadataCronica = (value: string, partial = "", coherent = true) => {
    // New checkpoints identify ordinary Dictado explicitly. Historical snapshots remain immutable.
    if (modoRegistroRef.current !== "cronica") return { mode: modoRegistroRef.current };
    if (!capturedAtRef.current && !historicalTimeMissingRef.current && (value.trim() || partial.trim() || activoRef.current || partesSubidasRef.current.length || partesRawRef.current.length)) iniciarRelojCaptura();
    if (!publicationIntentIdRef.current) publicationIntentIdRef.current = generarSesionId();
    let eventTime: string | null = null;
    try { eventTime = analizarChecklistCronica(value, partial, coherent, capturedAtRef.current||null).eventTime; }
    catch { /* Optional semantic analysis must not prevent custody of the original. */ }
    return {
      mode: "cronica" as const,
      autoPublish: autoPublishRef.current,
      publicationIntentId: publicationIntentIdRef.current,
      eventTime,
      ...(capturedAtRef.current ? { capturedAt: capturedAtRef.current } : {}),
      ...(cronicaContextoTemporalRef.current?{cronicaContextoTemporal:cronicaContextoTemporalRef.current}:{}),
      ...(cronicaLugarRef.current?{cronicaLugar:lugarConfirmado(cronicaLugarRef.current)!}:{}),
    };
  };
  const marcarCapturaIniciada = () => {
    if (!capturedAtRef.current && !historicalTimeMissingRef.current) iniciarRelojCaptura();
  };
  const snapshotRef = useRef<CapturaSnapshot | null>(null);
  const escrituraLocalRef = useRef<Promise<void>>(Promise.resolve());
  const recRef = useRef<any>(null);
  const reconocimientoSuspendidoRef = useRef(false);
  const grabRef = useRef<any>(null);
  const flujoRef = useRef<any>(null);
  const trozosRef = useRef<Blob[]>([]);
  const fragmentosRef = useRef<Fragmento[]>([]);
  // Confirmed editor content is a frozen prefix; subsequent ASR owns only its tail.
  const baseDictadoRef = useRef<SegmentoReconciliado[]>([]);
  const ultimaMarcaTiempoRef = useRef<number>(0);
  const pendienteRef = useRef("");
  const segmentosRef = useRef<SegmentoReconciliado[]>([]);
  const relojRef = useRef<any>(null);
  const rearmeRef = useRef<any>(null);
  const activoRef = useRef(false);
  const inicioRef = useRef(0);
  const duracionRef = useRef(0);
  const abortosRef = useRef(0);
  const audioPermitidoRef = useRef(true);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const textoAntesEdicionRef = useRef("");
  const estabaDictandoRef = useRef(false);
  const cerrandoEdicionRef = useRef(false);

  const sesionIdRef = useRef<string>("");
  const modoEntradaRef = useRef<"ninguno" | "microfono" | "chrome_live_caption">("ninguno");
  const fuenteEntradaSesionRef = useRef<"texto" | "microfono" | "chrome_live_caption" | "audio_archivo" | null>(null);
  const parteConsecutivaRef = useRef<number>(1);
  const partesSubidasRef = useRef<{ parte: number; url: string; bytes: number; fuenteAudio?: "microphone" | "chrome_tab" | "audio_archivo"; nombreOriginal?: string | null; mimeType?: string | null; start_ms?: number; end_ms?: number; duracion_ms?: number; sha256?: string; verificado?: boolean }[]>([]);
  const parteTrozosRef = useRef<Blob[]>([]);
  const parteInicioRef = useRef<number>(0);
  const subidaEnCursoRef = useRef<Promise<void> | null>(null);
  const finalizacionAudioRef = useRef<Promise<void> | null>(null);
  const resolverFinalizacionAudioRef = useRef<(() => void) | null>(null);
  const chromeStopResolverRef = useRef<(() => void) | null>(null);
  const chromeCierreConfirmadoRef = useRef(false);
  const runtimeIdRef = useRef<string>("");
  const runtimeSnapshotRef = useRef<Record<string, unknown>>({});
  const checkpointEnCursoRef = useRef<Promise<void> | null>(null);
  const ultimoCheckpointTextoRef = useRef("");
  const partesRawRef = useRef<{ parte: number; blob: Blob }[]>([]);
  const estadoTranscripcionRef = useRef<string | null>(null);
  const transcriptionScope=()=>transcriptionSourceKey({mode:modoRegistroRef.current,inputMode:modoEntradaRef.current,source:fuenteEntradaSesionRef.current,active:activoRef.current,pending:pendingUploadsRef.current.size,parts:partesSubidasRef.current});
  const transcriptionView=()=>transcriptionViewKey({text:vistaVivaRef.current.texto,partial:vistaVivaRef.current.parcial,pending:pendienteRef.current,editing:vistaVivaRef.current.editando,editEpoch:transcriptionEditEpoch.current,segments:segmentosRef.current});
  const intentoReconocimientoRef = useRef(0);
  const reconexionesRef = useRef(0);
  const ultimoEventoParcialRef = useRef(0);
  const observarDictado = useCallback((eventName: string, options: DictadoObservationOptions = {}) => {
    const sessionId = sesionIdRef.current;
    if (!sessionId) return null;
    // Private in-memory metadata only; instrumentation must never break capture.
    try { window.dispatchEvent(new CustomEvent("khora:dictado:observation", { detail: { sessionId, eventName, options } })); } catch {}
    return registrarEventoObservabilidadDictado({ sessionId, eventName, ...options });
  }, []);

  useEffect(() => {
    const w = window as any;
    if (!w.SpeechRecognition && !w.webkitSpeechRecognition) setSoportado(false);
  }, []);

  const snapshotItem=(x:CapturaSnapshot):RecoveryItem=>({sessionId:x.sessionId,revisionId:x.revisionId,savedAt:x.clientAt,mode:x.mode,title:x.titulo,preview:textoRecuperable(x).slice(0,160),chars:textoRecuperable(x).length,duration:x.duracionSeg,audioParts:x.audioPartes?.length||0,paired:!!x.corteAudio,throughPart:x.corteAudio?.hastaParte,local:true});
  const localCatalog=(snapshots:CapturaSnapshot[])=>{
    const groups=new Map<string,CapturaSnapshot[]>();for(const snap of snapshots){const a=groups.get(snap.sessionId)||[];a.push(snap);groups.set(snap.sessionId,a);}
    return [...groups.values()].map(rows=>{rows.sort((a,b)=>b.clientAt-a.clientAt);return {...snapshotItem(rows[0]),localVersions:rows.map(snapshotItem)};});
  };
  const cargarRecuperaciones=useCallback(async(more=false)=>{
    setRecoveryLoading(true);setRecoveryError("");
    try{
      const response=await fetch("/api/dictado/checkpoint?catalog=1"+(more&&recoveryCursor?"&cursor="+encodeURIComponent(recoveryCursor):""),{cache:"no-store",signal:AbortSignal.timeout(15000)});
      if(!response.ok)throw new Error();const data=await response.json();
      if(!data.owner||data.owner!==ownerRef.current)throw new Error();
      const local=await recuperarLocal(data.owner).catch(()=>{setRecoveryError("La copia local no está disponible; se muestran las capturas del servidor.");return {snapshots:[],audios:[]};});localRecoveriesRef.current=local;
      const rows:RecoveryItem[]=Array.isArray(data.items)?data.items:[];
      const pendingAudioSessions=new Set(local.audios.map(x=>x.sessionId));
      const locals=localCatalog(local.snapshots).filter(x=>pendingAudioSessions.has(x.sessionId)||!rows.some(y=>y.sessionId===x.sessionId&&Number(new Date(y.savedAt))>=Number(x.savedAt)));
      setRecoveryItems(prev=>{const all=more?[...prev,...rows]:[...locals,...rows];return [...new Map(all.map(x=>[x.sessionId+":"+!!x.local,x])).values()];});
      setRecoveryCursor(data.nextCursor||null);
    }catch{setRecoveryError("No se pudieron consultar todas las capturas. No se modificó ni descartó contenido.");}
    finally{setRecoveryLoading(false);}
  },[recoveryCursor]);
  useEffect(()=>{
    let alive=true;
    const controller=new AbortController();
    setCustodiaPreparando(true);setCustodiaEstado("Preparando salvaguarda…");
    void(async()=>{
      try{
        // Preparation verifies the authenticated owner and storage schema, never historical snapshots.
        const response=await fetch("/api/dictado/checkpoint?bootstrap=1",{cache:"no-store",signal:AbortSignal.any([controller.signal,AbortSignal.timeout(15000)])});
        if(!response.ok)throw Error(response.status===401?"sesion":"preparacion");
        const data=await response.json();if(!alive)return;
        if(typeof data.owner!=="string"||!data.owner.trim())throw Error("preparacion");
        ownerRef.current=data.owner;setCustodiaOwner(data.owner);
        if(!sesionIdRef.current)sesionIdRef.current=generarSesionId();
        setCustodiaPreparando(false);setCustodiaEstado("Salvaguarda preparada");
      }catch(e){
        if(alive){setCustodiaPreparando(false);setCustodiaEstado(e instanceof Error&&e.message==="sesion"?"Inicia sesión para preparar la captura.":"No se pudo preparar la captura. Comprueba la conexión y reintenta.");}
        return;
      }
      // History is optional for a NEW capture. Its failure must not revoke an authenticated bootstrap.
      try{
        const response=await fetch("/api/dictado/checkpoint?catalog=1",{cache:"no-store",signal:AbortSignal.any([controller.signal,AbortSignal.timeout(15000)])});
        if(!response.ok)throw Error();const data=await response.json();if(!alive)return;
        if(data.owner!==ownerRef.current)throw Error();
        const local=await recuperarLocal(ownerRef.current).catch(()=>{if(alive)setRecoveryError("La copia local no está disponible; se muestran las capturas del servidor.");return {snapshots:[],audios:[]};});if(!alive)return;
        localRecoveriesRef.current=local;
        setRecoveryItems([...localCatalog(local.snapshots),...(Array.isArray(data.items)?data.items:[])]);setRecoveryCursor(data.nextCursor||null);
      }catch{if(alive)setRecoveryError("El historial no está disponible ahora. Puedes iniciar una captura nueva; las anteriores no se han descartado. Reintenta desde Recuperar capturas.");}
    })();
    return()=>{alive=false;controller.abort();};
  },[preparacionIntento]);

  useEffect(() => {
    try {
      const stored = window.sessionStorage.getItem("khora-runtime-id");
      if (stored) {
        runtimeIdRef.current = stored;
        return;
      }
    } catch {}
    runtimeIdRef.current = generarSesionId();
    try {
      window.sessionStorage.setItem("khora-runtime-id", runtimeIdRef.current);
    } catch {}
  }, []);

  useEffect(() => {
    runtimeSnapshotRef.current = {
      operation_state: estado,
      input_mode: modoEntrada,
      listening: escuchando,
      speech_recognition_supported: soportado,
      chrome_bridge: chromeBridgeEstado,
      caption_active: chromeCaptionActivo,
      capture_status: chromeCapturaEstado,
      editing: editando,
      audio_present: conAudio,
      audio_parts: partesContador,
      audio_bytes: bytesAcumulados,
      reconnects: reconexiones,
      segment_count: segmentos.length,
      interim_present: parcial.trim().length > 0,
      error_present: error.trim().length > 0,
      notice_present: aviso.trim().length > 0,
      saving: guardando,
      title_generation: generandoTitulo,
      authoritative_transcription: retranscribiendo,
      audio_attachment: adjuntandoAudio,
    };
  }, [
    estado,
    modoEntrada,
    escuchando,
    soportado,
    chromeBridgeEstado,
    chromeCaptionActivo,
    chromeCapturaEstado,
    editando,
    conAudio,
    partesContador,
    bytesAcumulados,
    reconexiones,
    segmentos.length,
    parcial,
    error,
    aviso,
    guardando,
    generandoTitulo,
    retranscribiendo,
    adjuntandoAudio,
  ]);

  useEffect(() => {
    const publicar = (activeOverride?: boolean) => {
      if (!runtimeIdRef.current) runtimeIdRef.current = generarSesionId();
      const visible = document.visibilityState === "visible";
      const focused = document.hasFocus();
      const payload = {
        schema_version: "1.0",
        runtime_id: runtimeIdRef.current,
        session_id: sesionIdRef.current || null,
        observed_at: new Date().toISOString(),
        route: "/sistema/ingreso",
        screen: "ingreso",
        active: activeOverride ?? true,
        visible,
        focused,
        source: "khora-ui",
        privacy_class: "ANONYMIZED_RUNTIME_STATE",
        state: {
          ...runtimeSnapshotRef.current,
          lifecycle: activeOverride === false ? "pagehide" : "present",
        },
      };

      fetch("/api/observaciones/runtime-state", {
        method: "POST",
        credentials: "include",
        keepalive: activeOverride === false,
        headers: {
          "Content-Type": "application/json",
          "X-Khora-Runtime-Source": "khora-ui",
        },
        body: JSON.stringify(payload),
      }).catch(() => {});
    };

    const timer = window.setInterval(() => publicar(), 3000);
    const onVisibilityChange = () => publicar();
    const onFocus = () => publicar();
    const onBlur = () => publicar();
    const onPageHide = () => publicar(false);

    publicar();
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("focus", onFocus);
    window.addEventListener("blur", onBlur);
    window.addEventListener("pagehide", onPageHide);

    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("blur", onBlur);
      window.removeEventListener("pagehide", onPageHide);
    };
  }, []);

  useEffect(() => {
    if (!editando) setTexto(textoDerivado);
  }, [textoDerivado, editando]);

  const estabilizarEmision = useCallback(() => {
    if (fragmentosRef.current.length > 0) {
      const ensamblado = ensamblarParrafos(fragmentosRef.current, { umbralMs: 3500 });
      if (ensamblado.trim().length > 0) {
        setPendiente(ensamblado);
        pendienteRef.current = ensamblado;

        const parrafos = ensamblado.split("\n\n").filter((p) => p.trim().length > 0);
        const base = baseDictadoRef.current;
        const existentes = segmentosRef.current.slice(base.length);

        const nuevosSegmentos: SegmentoReconciliado[] = [...base, ...parrafos.map((p, idx): SegmentoReconciliado => {
          const segExistente = existentes[idx];
          if (segExistente && (segExistente.estado === "editado_manual" || segExistente.modificadoManualmente)) {
            return segExistente;
          }
          return {
            id: segExistente?.id ?? `seg-${base.length + idx + 1}-${Date.now()}`,
            texto: p,
            estado: "provisional_asr",
          };
        })];

        segmentosRef.current = nuevosSegmentos;
        setSegmentos(nuevosSegmentos);
      }
    }
  }, []);

  const guardarCheckpoint = useCallback(async (forzar = false):Promise<CheckpointLocalConfirmado|undefined> => {
    if (!ownerRef.current || vistaVivaRef.current.archivado) return;
    if (!sesionIdRef.current) sesionIdRef.current = generarSesionId();
    const v = vistaVivaRef.current;
    const current: CapturaSnapshot = { sessionId:sesionIdRef.current, ...nuevaRevision(), texto:v.texto, parcial:v.parcial, titulo:v.titulo, fuenteEntrada:fuenteEntradaSesionRef.current || "texto", duracionSeg:duracionRef.current, audioPartes:[...partesSubidasRef.current], recuperadaDe:recuperadaDeRef.current, ...metadataCronica(v.texto,v.parcial,v.cronicaRevisionCoherent) };
    if(!current.texto && !current.parcial && !current.audioPartes.length && !activoRef.current && !current.cronicaLugar) return;
    const signature=JSON.stringify([current.texto,current.parcial,current.titulo,current.audioPartes,current.mode,current.autoPublish,current.publicationIntentId,current.eventTime,current.capturedAt,current.cronicaLugar,current.cronicaContextoTemporal]);
    if(!forzar && signature===ultimoCheckpointTextoRef.current)return;
    const owner=ownerRef.current;
    let confirmed:CheckpointLocalConfirmado|undefined;
    const task=(checkpointEnCursoRef.current||Promise.resolve()).catch(()=>undefined).then(async()=>{
      let localSaved=false;
      try { await guardarSnapshotLocal(owner,current);localSaved=true;setCustodiaEstado("Conservado en este dispositivo; sincronizando…"); }
      catch {setCustodiaEstado("ERROR: no se pudo conservar en este dispositivo");setAviso("Falló la custodia local; mantén esta página abierta. Se intentará la copia remota.");}
      try {
        const submitted=JSON.stringify(current);
        const r=await fetch("/api/dictado/checkpoint",{method:"POST",headers:{"Content-Type":"application/json"},body:submitted,signal:AbortSignal.timeout(15000)});
        const d=await r.json().catch(()=>({}));
        if(r.status===409&&d.error==="sesion_sellada") {
          if(sesionIdRef.current===current.sessionId&&ownerRef.current===owner){setArchivado(true);setCustodiaEstado(localSaved?"Sesión sellada en servidor; revisión local preservada sin confirmación de contenido.":"Sesión sellada; copia local no confirmada. Conserva esta página.");}return;
        }
        if(r.status===409&&d.error==="checkpoint_obsoleto"){
          if(sesionIdRef.current===current.sessionId&&ownerRef.current===owner)setCustodiaEstado(localSaved?"Hay un checkpoint remoto más reciente; el punto local no lo sustituye.":"Hay un checkpoint remoto más reciente; la copia local no está confirmada.");
          return;
        }
        if(!r.ok||d.revisionId!==current.revisionId||d.sessionId!==current.sessionId||ownerRef.current!==owner||d.sha256!==await sha256TextoLocal(current.texto+(current.parcial?"\n\n"+current.parcial:"")))throw new Error("checkpoint_no_confirmado");
        confirmed={owner,sessionId:current.sessionId,revisionId:current.revisionId,snapshotJson:submitted,sha256:d.sha256};
        ultimoCheckpointTextoRef.current=signature;
        if(sesionIdRef.current===current.sessionId)setCustodiaEstado("Checkpoint confirmado en el servidor");
      }catch {if(sesionIdRef.current===current.sessionId)setCustodiaEstado("Sin confirmación remota; consulta el estado de la copia local");}
    });
    checkpointEnCursoRef.current=task;await task;return confirmed;
  }, []);

  const recuperarElegida=async(item:RecoveryItem)=>{
    if(recuperando||guardando||activoRef.current)return;
    cancelarUbicacion();setRecuperando(true);setRecoveryError("");
    const initialSession=sesionIdRef.current,initialText=vistaVivaRef.current.texto;
    try{
      const selectedLocal=item.local?localRecoveriesRef.current?.snapshots.find(x=>x.sessionId===item.sessionId&&x.revisionId===item.revisionId):undefined;
      await escrituraLocalRef.current;
      if(selectedLocal)await guardarSnapshotLocal(ownerRef.current,selectedLocal,true);
      if(!vistaVivaRef.current.archivado&&(initialText||partesSubidasRef.current.length||cronicaLugarRef.current)){
        const v=vistaVivaRef.current;await guardarSnapshotLocal(ownerRef.current,{sessionId:initialSession,...nuevaRevision(),texto:v.texto,parcial:v.parcial,titulo:v.titulo,fuenteEntrada:fuenteEntradaSesionRef.current||"texto",duracionSeg:duracionRef.current,audioPartes:[...partesSubidasRef.current],...metadataCronica(v.texto,v.parcial,v.cronicaRevisionCoherent)});
        await guardarCheckpoint(true);
      }
      const dialogCheck=selectedLocal || await fetch("/api/dictado/checkpoint?sessionId="+encodeURIComponent(item.sessionId),{cache:"no-store"}).then(async r=>r.ok?(await r.json()).recovery:null);
      if(dialogCheck?.fuenteEntrada==="dialogo"){
        window.location.assign("/sistema/ingreso?modo=dialogo&sessionId="+encodeURIComponent(item.sessionId));return;
      }
      let sourceRevision=item.revisionId;
      if(item.local){
        const recoveryOwner=ownerRef.current;
        const local=await recuperarLocal(recoveryOwner),snapshot=local.snapshots.find(x=>x.sessionId===item.sessionId&&x.revisionId===item.revisionId);
        if(!snapshot)throw Error("El punto local ya no está disponible. Vuelve a consultar.");
        const remote=await fetch("/api/dictado/checkpoint?sessionId="+encodeURIComponent(item.sessionId),{cache:"no-store"});
        if(!remote.ok)throw Error("No se pudo comprobar la sesión antes de recuperar.");const data=await remote.json();
        if(!recoveryOwner||data.owner!==recoveryOwner||ownerRef.current!==recoveryOwner)throw Error("La identidad de Custodia cambió; la copia local se conserva.");
        if(data.sealed)throw Error("Esta captura ya está archivada. Ábrela desde Custodia.");
        const parts=[...(data.recovery?.audioPartes||[])];
        for(const pending of local.audios.filter(x=>x.sessionId===item.sessionId).sort((a,b)=>a.part-b.part)){
          if(ownerRef.current!==recoveryOwner)throw Error("La identidad de Custodia cambió; la copia local se conserva.");
          const part=await subirAudioCustodiado(item.sessionId,pending.part,pending.blob,pending.meta.upload||{});
          const i=parts.findIndex(x=>x.parte===part.parte);if(i>=0)parts[i]=part;else parts.push(part);
          await confirmarAudioLocal(recoveryOwner,item.sessionId,pending.part,part.sha256);
        }
        const localKey=item.sessionId+":"+item.revisionId;
        if(recoveryAttemptRef.current?.key!==localKey)recoveryAttemptRef.current={key:localKey,target:generarSesionId(),revision:generarSesionId()};
        const revision={...snapshot,revisionId:recoveryAttemptRef.current.revision,clientAt:snapshot.clientAt,audioPartes:parts.sort((a,b)=>a.parte-b.parte)};
        if(snapshot.corteAudio)revision.audioPartes=revision.audioPartes.filter(x=>x.parte<=snapshot.corteAudio!.hastaParte);
        const saved=await fetch("/api/dictado/checkpoint",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(revision),signal:AbortSignal.timeout(15000)});
        const receipt=await saved.json();if(!saved.ok||receipt.revisionId!==revision.revisionId)throw Error(receipt.error==="checkpoint_obsoleto"?"El servidor conserva un punto más reciente. El punto local no lo sustituye; el original sigue en este dispositivo.":"No se confirmó el punto local en el servidor. El original sigue en este dispositivo.");
        sourceRevision=revision.revisionId;
      }
      if(!sourceRevision)throw Error("Esta captura aún no tiene un punto textual recuperable.");
      const key=item.sessionId+":"+(item.local?item.revisionId:sourceRevision);
      if(recoveryAttemptRef.current?.key!==key)recoveryAttemptRef.current={key,target:generarSesionId(),revision:sourceRevision};
      const response=await fetch("/api/dictado/checkpoint?recover=1",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({sourceSessionId:item.sessionId,revisionId:sourceRevision,sessionId:recoveryAttemptRef.current.target}),signal:AbortSignal.timeout(20000)});
      const data=await response.json();
      if(!response.ok||!data.recovery?.sessionId||data.owner!==ownerRef.current)throw Error(data.error==="sesion_sellada"?"Esta captura ya está archivada. Ábrela desde Custodia.":"No se confirmó la recuperación. El original no se modificó; puedes reintentar.");
      if(sesionIdRef.current!==initialSession||vistaVivaRef.current.texto!==initialText)throw Error("La captura cambió mientras elegías. Se conservan ambas; vuelve a consultar.");
      const recovery:CapturaSnapshot=data.recovery;
      if(recovery.fuenteEntrada==="dialogo"){window.location.assign("/sistema/ingreso?modo=dialogo&sessionId="+encodeURIComponent(recovery.sessionId));return;}
      await guardarSnapshotLocal(ownerRef.current,recovery);
      sesionIdRef.current=recovery.sessionId;recuperadaDeRef.current=recovery.recuperadaDe;
      transcriptionEditEpoch.current++;confirmedTranscriptionRef.current=null;
      modoRegistroRef.current=normalizarModoIngreso(recovery.mode);setModoRegistro(modoRegistroRef.current);
      autoPublishRef.current=recovery.autoPublish!==false;setAutoPublishState(autoPublishRef.current);
      publicationIntentIdRef.current=recovery.publicationIntentId||"";
      historicalTimeMissingRef.current=!recovery.capturedAt;sincronizarCapturedAt(recovery.capturedAt||null);
      const recoveredTimeContext=CronicaContextoTemporalSchema.safeParse(recovery.cronicaContextoTemporal);
      cronicaContextoTemporalRef.current=recovery.capturedAt&&recoveredTimeContext.success?recoveredTimeContext.data:null;
      sincronizarLugar(recovery.mode==="cronica"?lugarConfirmado(recovery.cronicaLugar):null);
      fuenteEntradaSesionRef.current=recovery.fuenteEntrada;partesSubidasRef.current=recovery.audioPartes as typeof partesSubidasRef.current;partesRawRef.current=[];
      parteConsecutivaRef.current=maximoIndiceConocido(partesSubidasRef.current,[])+1;
      duracionRef.current=recovery.duracionSeg||0;setTitulo(recovery.titulo||"");
      const recoveredText=textoRecuperable(recovery),segment:SegmentoReconciliado={id:"recovery-"+recovery.sessionId,texto:recoveredText,estado:"pendiente_error"};
      segmentosRef.current=[segment];setSegmentos([segment]);baseDictadoRef.current=[];fragmentosRef.current=[];pendienteRef.current=recoveredText;setPendiente(recoveredText);setParcial("");setTexto(recoveredText);
      setArchivado(false);setEditando(false);setEstado("inactivo");setModoEntrada("ninguno");modoEntradaRef.current="ninguno";setStreamAudio(null);
      setPartesContador(partesSubidasRef.current.length);setBytesAcumulados(partesSubidasRef.current.reduce((n,p)=>n+p.bytes,0));setConAudio(partesSubidasRef.current.length>0);ultimoCheckpointTextoRef.current="";
      setError("");setResultado("");setCustodiaEstado("Punto recuperado; original conservado");setAviso(recovery.corteAudio?"Texto y audio recuperados hasta el corte elegido. Los puntos posteriores siguen disponibles; no se acredita el instante final de una interrupción.":"Captura recuperada sin sustituir el original. La sincronía de este punto histórico con el audio no está acreditada.");setRecoveryOpen(false);
    }catch(e){setRecoveryError(e instanceof Error?e.message:"No se pudo recuperar; los originales permanecen intactos.");}
    finally{setRecuperando(false);}
  };

  useEffect(() => {
    if (!custodiaOwner || archivado || guardando) return;
    void (async ()=>{
      if(!sesionIdRef.current)sesionIdRef.current=generarSesionId();
      const v=vistaVivaRef.current;if(!v.texto&&!v.parcial&&!partesSubidasRef.current.length&&!(modoRegistroRef.current==="cronica"&&cronicaLugarRef.current))return;
      const snapshot:CapturaSnapshot={sessionId:sesionIdRef.current,...nuevaRevision(),texto:v.texto,parcial:v.parcial,titulo:v.titulo,fuenteEntrada:fuenteEntradaSesionRef.current||"texto",duracionSeg:duracionRef.current,audioPartes:[...partesSubidasRef.current],recuperadaDe:recuperadaDeRef.current,...metadataCronica(v.texto,v.parcial,v.cronicaRevisionCoherent)};
      snapshotRef.current=snapshot;
      escrituraLocalRef.current=escrituraLocalRef.current.catch(()=>undefined).then(()=>guardarSnapshotLocal(custodiaOwner,snapshot));
      void escrituraLocalRef.current.then(()=>setCustodiaEstado("Conservado en este dispositivo; confirmación remota pendiente")).catch(()=>setCustodiaEstado("ERROR: custodia local no disponible"));
    })();
    const idleTimer=setTimeout(()=>void guardarCheckpoint(),CHECKPOINT_IDLE_MS);
    return ()=>{clearTimeout(idleTimer);};
  },[texto,parcial,titulo,partesContador,custodiaOwner,archivado,guardando,guardarCheckpoint,cronicaLugar,modoRegistro]);
  useEffect(()=>{
    if(!custodiaOwner)return;
    const tick=setInterval(()=>void guardarCheckpoint(),CHECKPOINT_MAX_MS);
    const sync=()=>void guardarCheckpoint(true);
    const hide=()=>{if(document.visibilityState==="hidden")sync();};
    window.addEventListener("online",sync);document.addEventListener("visibilitychange",hide);window.addEventListener("pagehide",sync);
    return ()=>{clearInterval(tick);window.removeEventListener("online",sync);document.removeEventListener("visibilitychange",hide);window.removeEventListener("pagehide",sync);};
  },[custodiaOwner,guardarCheckpoint]);

  useEffect(()=>{
    if(!custodiaOwner)return;
    let running=false;
    const tick=async()=>{if(running||!navigator.onLine)return;running=true;try{await fetch("/api/dictado/reconciliar",{method:"POST",signal:AbortSignal.timeout(10000)});}catch{}finally{running=false;}};
    void tick();const timer=setInterval(()=>void tick(),30000);
    window.addEventListener("online",tick);
    return()=>{clearInterval(timer);window.removeEventListener("online",tick);};
  },[custodiaOwner]);

  const ejecutarTranscripcionAutoritativa = useCallback(async (explicitRetry=false) => {
    if(explicitRetry&&explicitTranscriptionInFlight.current)return;
    const transcriptionStartedAt = Date.now();
    observarDictado("TRANSCRIPCION_AUTORITATIVA_INICIADA", { outcome: "PENDING", metrics: { part_count: partesSubidasRef.current.length, segment_count: segmentosRef.current.length } });
    void enviarEventosObservabilidadDictado();
    if (!sesionIdRef.current || partesSubidasRef.current.length === 0 || pendingUploadsRef.current.size>0) {
      estadoTranscripcionRef.current = partesRawRef.current.length > 0 ? "fallido" : null;
      observarDictado("TRANSCRIPCION_AUTORITATIVA_OMITIDA", { outcome: "SKIPPED", reasonCode: !sesionIdRef.current ? "no_session" : "no_verified_parts", metrics: { part_count: partesSubidasRef.current.length, segment_count: segmentosRef.current.length } });
      void enviarEventosObservabilidadDictado();
      if (trozosRef.current.length > 0) {
        setReconciliacionMensaje(
          "No se enviará el audio completo al servidor: ninguna parte quedó almacenada y vinculada a la sesión.",
        );
      }
      return;
    }
    const textoPreview = vistaVivaRef.current.texto || segmentosRef.current.map((s) => s.texto).join("\n\n");
    const requestedSession=sesionIdRef.current,requestedOwner=ownerRef.current,sourceKey=transcriptionScope(),viewKey=transcriptionView();
    const epoch=++retranscriptionEpoch.current,otherEpoch=importEpoch.current;
    const current=()=>retranscriptionEpoch.current===epoch&&importEpoch.current===otherEpoch&&sesionIdRef.current===requestedSession&&ownerRef.current===requestedOwner&&!vistaVivaRef.current.archivado&&!vistaVivaRef.current.editando&&!archiveInFlightRef.current&&transcriptionScope()===sourceKey&&transcriptionView()===viewKey;
    if(explicitRetry){explicitTranscriptionInFlight.current=true;setRetranscribiendo(true);}
    const prior=confirmedTranscriptionRef.current;
    const retryFrom=explicitRetry&&prior?.sessionId===requestedSession&&prior.owner===requestedOwner&&prior.sourceKey===sourceKey?prior.operationId:undefined;
    try {
      const {ok,data,status,operationId}=await transcribeStoredSessionForOrigin(requestedSession,textoPreview,{gate:resumeGate,currentOrigin:window.location.origin,isCurrent:current,retryFrom});
      if(!current())return;
      if(ok&&operationId)confirmedTranscriptionRef.current={sessionId:requestedSession,owner:requestedOwner,operationId,sourceKey};
      else if(status===409&&retryFrom&&confirmedTranscriptionRef.current?.operationId===retryFrom)confirmedTranscriptionRef.current=null;

      const application=transcriptionApplication(ok,data,{text:vistaVivaRef.current.texto,partial:vistaVivaRef.current.parcial,pending:pendienteRef.current,segments:segmentosRef.current});
      if (application.state==="parcial"||application.state==="completo") {
        estadoTranscripcionRef.current=application.state;
        if(application.segments){segmentosRef.current=application.segments;setSegmentos(application.segments);}
        if(application.clearPending){setPendiente("");pendienteRef.current="";setParcial("");}
        setReconciliacionMensaje(application.message);
        observarDictado("TRANSCRIPCION_AUTORITATIVA_COMPLETADA", { outcome: application.state==="parcial"?"PARTIAL":"SUCCESS", durationMs: Date.now() - transcriptionStartedAt, metrics: { part_count: partesSubidasRef.current.length, segment_count: segmentosRef.current.length, response_ok: true } });
        void enviarEventosObservabilidadDictado();
      } else {
        estadoTranscripcionRef.current = "fallido";
        observarDictado("TRANSCRIPCION_AUTORITATIVA_FALLIDA", { severity: "WARN", outcome: "PARTIAL", reasonCode: "provider_declined", durationMs: Date.now() - transcriptionStartedAt, metrics: { part_count: partesSubidasRef.current.length, segment_count: segmentosRef.current.length, response_ok: false } });
        setReconciliacionMensaje(`Groq Whisper no disponible: ${data?.detail || "Conservando previsualización ASR en vivo."}`);
      }
    } catch (e) {
      if(!current())return;
      estadoTranscripcionRef.current = "fallido";
      observarDictado("TRANSCRIPCION_AUTORITATIVA_FALLIDA", { severity: "ERROR", outcome: "FAILURE", reasonCode: "request_failed", durationMs: Date.now() - transcriptionStartedAt, metrics: { part_count: partesSubidasRef.current.length, segment_count: segmentosRef.current.length, response_ok: false } });
      setReconciliacionMensaje(`Fallo al solicitar transcripción autoritativa: ${String(e)}.`);
    } finally {
      if(explicitRetry){explicitTranscriptionInFlight.current=false;setRetranscribiendo(false);}
      await enviarEventosObservabilidadDictado();
    }
  }, [observarDictado,resumeGate]);

  const subirParteActual = useCallback(async () => {
    if (parteTrozosRef.current.length === 0) return;

    const trozosParaSubir = [...parteTrozosRef.current];
    parteTrozosRef.current = [];

    const parteActual = parteConsecutivaRef.current;
    parteConsecutivaRef.current += 1;

    const blob = new Blob(trozosParaSubir, { type: "audio/webm" });
    partesRawRef.current.push({ parte: parteActual, blob });

    const ahoraMs = Date.now();
    const referenciaInicio = inicioRef.current || ahoraMs;
    const startMs = Math.max(0, parteInicioRef.current - referenciaInicio);
    const endMs = Math.max(startMs, ahoraMs - referenciaInicio);
    parteInicioRef.current = ahoraMs;

    const fuenteAudio = modoEntradaRef.current === "chrome_live_caption" ? "chrome_tab" : "microphone";
    const sesionId = sesionIdRef.current;
    const audioOwner=ownerRef.current;
    const uploadStartedAt = Date.now();
    observarDictado("PARTE_AUDIO_SUBIDA_INICIADA", { outcome: "PENDING", attemptId: "parte-" + parteActual, metrics: { part_index: parteActual, media_part_count: trozosParaSubir.length, media_part_bytes: blob.size, source_mode: modoEntradaRef.current } });

    const upload = { fuenteAudio, startMs, endMs, duracionMs:Math.max(0,endMs-startMs) };
    const cutView={...vistaVivaRef.current};
    const cutRevision=nuevaRevision();
    const ejecutarSubida = async () => {
      let localSaved=false;
      try {
        await escrituraLocalRef.current.catch(()=>undefined);
        if(!audioOwner||ownerRef.current!==audioOwner)throw Object.assign(Error("local_owner_changed"),{reasonCode:"local_owner_changed"});
        try {await guardarAudioLocal(audioOwner,sesionId,parteActual,blob,{upload},fuenteAudio==="microphone");localSaved=true;}
        catch(e) {
          if(e instanceof Error&&(e.message==="local_audio_conflict"||e.message==="local_audio_changed")) {
            setError("Conflicto de audio local; no se sustituirá la copia anterior ni se enviará una parte ambigua. Mantén abierta la captura.");
            throw Object.assign(e,{reasonCode:e.message});
          }
          setError("No se pudo conservar una parte de audio localmente. Mantén abierta la captura; se intentará la copia remota.");
        }
        if(ownerRef.current!==audioOwner)throw Object.assign(Error("local_owner_changed"),{reasonCode:"local_owner_changed"});
        const part=await subirAudioCustodiado(sesionId,parteActual,blob,upload);
        if(sesionIdRef.current===sesionId){
          partesSubidasRef.current=partesSubidasRef.current.filter(p=>p.parte!==parteActual).concat(part).sort((a,b)=>a.parte-b.parte);
          setPartesContador(partesSubidasRef.current.length);setBytesAcumulados(partesSubidasRef.current.reduce((n,p)=>n+p.bytes,0));setConAudio(true);
        }
        pendingUploadsRef.current.delete(parteActual);setAudioPendiente(pendingUploadsRef.current.size);
        if(!pendingUploadsRef.current.size)setCustodiaDetalle("");
        observarDictado("PARTE_AUDIO_SUBIDA_CONFIRMADA",{outcome:"SUCCESS",attemptId:"parte-"+parteActual,durationMs:Date.now()-uploadStartedAt,metrics:{part_index:parteActual,upload_verified:true,media_part_bytes:blob.size}});
        await confirmarAudioLocal(audioOwner,sesionId,parteActual,part.sha256).catch(()=>setCustodiaDetalle("Audio confirmado en servidor; actualización del recibo local pendiente."));
        if(sesionIdRef.current===sesionId&&evaluarAudioRecuperado(partesSubidasRef.current.filter(p=>p.parte<=parteActual),parteActual).ok){
          const cut:CapturaSnapshot={sessionId:sesionId,...cutRevision,texto:cutView.texto,parcial:cutView.parcial,titulo:cutView.titulo,fuenteEntrada:fuenteEntradaSesionRef.current||"microfono",duracionSeg:endMs/1000,audioPartes:partesSubidasRef.current.filter(p=>p.parte<=parteActual),corteAudio:{hastaParte:parteActual,finMs:endMs},recuperadaDe:recuperadaDeRef.current,...metadataCronica(cutView.texto,cutView.parcial,cutView.cronicaRevisionCoherent)};
          // Preserve local boundary evidence; an obsolete cut must not replace the current remote checkpoint.
          const cutTask=(checkpointEnCursoRef.current||Promise.resolve()).catch(()=>undefined).then(async()=>{
            await guardarSnapshotLocal(ownerRef.current,cut,true);
            const response=await fetch("/api/dictado/checkpoint",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(cut),signal:AbortSignal.timeout(15000)});
            const receipt=await response.json();
            if(response.status===409&&receipt.error==="checkpoint_obsoleto"){
              if(sesionIdRef.current===sesionId)setCustodiaEstado("Audio confirmado; el corte anterior se conserva localmente y no reemplaza el punto remoto vigente.");
              return;
            }
            if(!response.ok||receipt.revisionId!==cut.revisionId||receipt.sessionId!==cut.sessionId||receipt.sha256!==await sha256TextoLocal(cut.texto+(cut.parcial?"\n\n"+cut.parcial:"")))throw Error("corte_no_confirmado");
          });checkpointEnCursoRef.current=cutTask;
          await cutTask.catch(()=>setCustodiaEstado("Audio conservado; punto conjunto pendiente de confirmación"));
        }
      } catch(e) {
        const failure=e as {httpStatus?:number;reasonCode?:string};
        pendingUploadsRef.current.set(parteActual,ejecutarSubida);setAudioPendiente(pendingUploadsRef.current.size);
        setCustodiaDetalle((localSaved?"Copia local confirmada.":"Copia local NO confirmada; mantén esta pestaña abierta.")+" Última respuesta: "+(failure.httpStatus?"HTTP "+failure.httpStatus:"red o tiempo de espera")+". No se archivará como completo mientras falten confirmaciones.");
        observarDictado("PARTE_AUDIO_SUBIDA_FALLIDA",{severity:"WARN",outcome:"PARTIAL",attemptId:"parte-"+parteActual,reasonCode:failure.reasonCode||"upload_failed",durationMs:Date.now()-uploadStartedAt,metrics:{part_index:parteActual,upload_verified:false,confirmed:localSaved,http_status:failure.httpStatus||0,network_online:navigator.onLine}});
      }
    };
    pendingUploadsRef.current.set(parteActual,ejecutarSubida);setAudioPendiente(pendingUploadsRef.current.size);

    const anteriorSubida = subidaEnCursoRef.current || Promise.resolve();
    const nuevaSubida = anteriorSubida.then(ejecutarSubida);
    subidaEnCursoRef.current = nuevaSubida;
    await nuevaSubida;
  }, [observarDictado]);

  const enviarChromeCommand = useCallback((command: "arm" | "stop" | "status", partStartIndex?: number) => {
    if (typeof window === "undefined") return;
    observarDictado("COMANDO_CHROME_ENVIADO", { outcome: "PENDING", metrics: { source_mode: "chrome_live_caption", capture_state: command } });
    window.postMessage({
      channel: "khora-live-caption-v1",
      direction: "page-to-extension",
      command,
      sessionId: sesionIdRef.current || null,
      partStartIndex: Math.max(1, Number(partStartIndex || 1)),
    }, "*");
  }, [observarDictado]);

  useEffect(() => {
    const recibirEventoChrome = (event: MessageEvent) => {
      if (event.source !== window) return;
      const data = event.data;
      if (!data || data.channel !== "khora-live-caption-v1" || data.direction !== "extension-to-page") return;

      if (data.event === "bridge.status") {
        setChromeBridgeEstado(data.status === "connected" ? "conectado" : String(data.status || "desconectado"));
        return;
      }

      if (data.event === "state") {
        setChromeBridgeEstado(String(data.status || "desconectado"));
        setChromeCaptionActivo(Boolean(data.captionActive));
        setChromeCapturaEstado(String(data.captureStatus || "inactiva"));
        return;
      }

      if (data.event === "capture.status") {
        setChromeCapturaEstado(String(data.status || "inactiva"));
        if (data.status === "recording") {
          inicioRef.current = Date.now();
          parteInicioRef.current = inicioRef.current;
          setConAudio(false);
          setAviso("Captura de audio de Chrome activa. Puedes volver a Khora; Live Caption seguirá entrando.");
        }
        if (data.status === "stopped" || data.status === "error") {
          void (async () => {
            if (parteTrozosRef.current.length > 0) await subirParteActual();
            observarDictado(data.status === "error" ? "CAPTURA_CHROME_PARO_FALLIDO" : "CAPTURA_CHROME_DETENIDA", { severity: data.status === "error" ? "ERROR" : "INFO", outcome: data.status === "error" ? "FAILURE" : "SUCCESS", reasonCode: data.status === "error" ? "capture_stop_error" : null, metrics: { source_mode: "chrome_live_caption", capture_state: String(data.status).slice(0, 40), shutdown_acknowledged: true } });
            chromeCierreConfirmadoRef.current = verificarCierreCaptura(data,sesionIdRef.current||"",partesSubidasRef.current);
            if(!chromeCierreConfirmadoRef.current)setAviso("Chrome no acreditó sesión y cuenta final de partes verificadas. Se conserva la captura, pero Archivar queda bloqueado hasta actualizar/verificar la extensión.");
            chromeStopResolverRef.current?.();
            chromeStopResolverRef.current = null;
          })();
        }
        return;
      }

      if (data.event === "caption.status") {
        setChromeCaptionActivo(data.status === "found");
        return;
      }

      if (data.event === "caption.segment" && typeof data.text === "string") {
        const text = data.text.trim();
        if (!text || modoEntradaRef.current !== "chrome_live_caption") return;

        const current = segmentosRef.current;
        const previous = current[current.length - 1];
        let next: SegmentoReconciliado[];
        if (
          previous &&
          previous.estado === "provisional_asr" &&
          previous.origen === "chrome_live_caption" &&
          !previous.modificadoManualmente
        ) {
          next = [
            ...current.slice(0, -1),
            { ...previous, texto: (previous.texto + " " + text).trim() },
          ];
        } else {
          next = [
            ...current,
            {
              id: "chrome-" + String(data.sequence || Date.now()) + "-" + Date.now(),
              texto: text,
              estado: "provisional_asr",
              origen: "chrome_live_caption",
            },
          ];
        }
        segmentosRef.current = next;
        setSegmentos(next);
        setReconciliacionMensaje("Entrada Chrome Live Caption recibida mediante el bridge local.");
        return;
      }

      if (data.event === "audio.part" && data.sessionId === sesionIdRef.current) {
        const part = Number(data.part);
        const bytes = Number(data.bytes || 0);
        if (!Number.isInteger(part) || part < 1 || !data.url) return;

        if (!partesSubidasRef.current.some((item) =>
          item.parte === part && item.fuenteAudio === "chrome_tab"
        )) {
          partesSubidasRef.current.push({
            parte: part,
            url: String(data.url),
            bytes,
            sha256: typeof data.sha256 === "string" ? data.sha256 : undefined,
            verificado: data.verificado === true,
            fuenteAudio: "chrome_tab",
            start_ms: Number(data.startMs || 0),
            end_ms: Number(data.endMs || 0),
            duracion_ms: Number(data.duracionMs || 0),
          });
          partesSubidasRef.current.sort((a, b) => a.parte - b.parte);
          setPartesContador(partesSubidasRef.current.length);
          setBytesAcumulados((total) => total + bytes);
          setConAudio(true);
        }
        return;
      }
    };

    window.addEventListener("message", recibirEventoChrome);
    enviarChromeCommand("status");
    return () => window.removeEventListener("message", recibirEventoChrome);
  }, [enviarChromeCommand, subirParteActual, observarDictado]);

  const detenerGrabacion = useCallback((reasonCode = "stop_requested") => {
    const recorder = grabRef.current;
    observarDictado("GRABACION_PARO_SOLICITADO", {
      outcome: recorder ? "PENDING" : "SKIPPED",
      reasonCode,
      metrics: { was_recording: Boolean(recorder), pending_chunks: parteTrozosRef.current.length },
    });
    try { recorder?.stop(); } catch {
      observarDictado("GRABACION_PARO_FALLIDO", { severity: "WARN", outcome: "PARTIAL", reasonCode: "recorder_stop_failed" });
    }
    grabRef.current = null;
    try { flujoRef.current?.getTracks?.().forEach((pista: any) => pista.stop()); } catch {}
    flujoRef.current = null;
  }, [observarDictado]);

  const arrancarGrabacion = useCallback(async () => {
    if (!audioPermitidoRef.current || !activoRef.current || grabRef.current) {
      observarDictado("INICIO_GRABACION_OMITIDO", { outcome: "SKIPPED", reasonCode: !audioPermitidoRef.current ? "recording_disabled" : !activoRef.current ? "dictation_inactive" : "recorder_already_exists", metrics: { active: activoRef.current, recorder_ready: Boolean(grabRef.current) } });
      return;
    }
    const recorderStartedAt = Date.now();
    observarDictado("SOLICITUD_MICROFONO", { outcome: "PENDING", metrics: { source_mode: modoEntradaRef.current } });
    try {
      const flujo = await navigator.mediaDevices.getUserMedia({ audio: true });
      observarDictado("MICROFONO_PERMITIDO", { outcome: "SUCCESS", durationMs: Date.now() - recorderStartedAt, metrics: { permission_granted: true, source_mode: modoEntradaRef.current } });
      if (!activoRef.current || !audioPermitidoRef.current) { try { flujo.getTracks().forEach((pista: any) => pista.stop()); } catch {} return; }
      flujoRef.current = flujo;setStreamAudio(flujo);
      const grabadora = new MediaRecorder(flujo);
      grabadora.onstart = () => observarDictado("GRABACION_INICIADA", { outcome: "SUCCESS", durationMs: Date.now() - recorderStartedAt, metrics: { recorder_state: String(grabadora.state), source_mode: modoEntradaRef.current } });
      grabadora.onerror = () => {
        observarDictado("ERROR_GRABADORA", { severity: "ERROR", outcome: "FAILURE", reasonCode: "media_recorder_error", metrics: { recorder_state: String(grabadora.state), source_mode: modoEntradaRef.current } });
        void enviarEventosObservabilidadDictado();
      };

      grabadora.ondataavailable = (ev: any) => {
        if (ev.data && ev.data.size > 0) {
          trozosRef.current.push(ev.data);
          parteTrozosRef.current.push(ev.data);
          setConAudio(true);

          const localBlob=new Blob([...parteTrozosRef.current],{type:"audio/webm"});
          const sid=sesionIdRef.current, index=parteConsecutivaRef.current;
          const now=Date.now();const upload={fuenteAudio:"microphone",startMs:Math.max(0,parteInicioRef.current-inicioRef.current),endMs:Math.max(0,now-inicioRef.current),duracionMs:Math.max(0,now-parteInicioRef.current)};
          const owner=ownerRef.current,localView={...vistaVivaRef.current};
          escrituraLocalRef.current=escrituraLocalRef.current.catch(()=>undefined).then(async()=>{
            await guardarAudioLocal(owner,sid,index,localBlob,{upload},true);
            await guardarSnapshotLocal(owner,{sessionId:sid,...nuevaRevision(),texto:localView.texto,parcial:localView.parcial,titulo:localView.titulo,fuenteEntrada:"microfono",duracionSeg:Math.max(0,(now-inicioRef.current)/1000),audioPartes:[...partesSubidasRef.current],...metadataCronica(localView.texto,localView.parcial,localView.cronicaRevisionCoherent)});
          });
          void escrituraLocalRef.current.catch(()=>setCustodiaEstado("ERROR: fragmento de audio sin copia local confirmada"));
          const totalSize = parteTrozosRef.current.reduce((sum, chunk) => sum + chunk.size, 0);
          const elapsed = Date.now() - parteInicioRef.current;
          if (parteTrozosRef.current.length % 10 === 0) observarDictado("FRAGMENTOS_RECIBIDOS", { outcome: "SUCCESS", metrics: { chunk_count: parteTrozosRef.current.length, media_chunk_bytes: ev.data.size, recorded_bytes: totalSize, elapsed_ms: elapsed } });

          if (totalSize >= 2 * 1024 * 1024 || elapsed >= AUDIO_CHECKPOINT_MS) {
            void subirParteActual();
          }
        }
      };

      grabadora.onstop = async () => {
        observarDictado("GRABACION_DETENIDA", { outcome: "SUCCESS", metrics: { pending_chunks: parteTrozosRef.current.length, recorder_state: String(grabadora.state) } });
        try {
          const finalizacion = subirParteActual();
          subidaEnCursoRef.current = finalizacion;
          await finalizacion;
        } catch (cause) {
          observarDictado("FINALIZACION_GRABACION_FALLIDA", { severity: "ERROR", outcome: "FAILURE", reasonCode: "part_upload_failed" });
          throw cause;
        } finally {
          resolverFinalizacionAudioRef.current?.();
          resolverFinalizacionAudioRef.current = null;
          await enviarEventosObservabilidadDictado();
        }
      };

      finalizacionAudioRef.current = new Promise<void>((resolve) => {
        resolverFinalizacionAudioRef.current = resolve;
      });
      grabadora.start(1000);
      grabRef.current = grabadora;
    } catch (e) {
      observarDictado("ERROR_INICIO_GRABACION", { severity: "ERROR", outcome: "FAILURE", reasonCode: "microphone_or_recorder_error", durationMs: Date.now() - recorderStartedAt, metrics: { source_mode: modoEntradaRef.current } });
      setAviso("dictado sin grabacion de voz: " + String(e));
      void enviarEventosObservabilidadDictado();
    }
  }, [subirParteActual, observarDictado]);

  const arrancarReconocedor = useCallback(() => {
    const w = window as any;
    const SR = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!SR) {
      observarDictado("CAPACIDAD_RECONOCIMIENTO_AUSENTE", { severity: "ERROR", outcome: "FAILURE", reasonCode: "speech_recognition_unsupported", metrics: { recognition_supported: false, source_mode: modoEntradaRef.current } });
      reconocimientoSuspendidoRef.current = true;
      setAviso("Reconocimiento en vivo no disponible. La grabación continúa; el audio original se conserva para transcribir después.");
      void enviarEventosObservabilidadDictado();
      return false;
    }
    const intento = ++intentoReconocimientoRef.current;
    const recognizerStartedAt = Date.now();
    const rec = new SR();
    rec.lang = "es-MX";
    rec.continuous = true;
    rec.interimResults = true;
    observarDictado("RECONOCEDOR_CONSTRUIDO", { outcome: "SUCCESS", attemptId: "recognizer-" + intento, metrics: { recognizer_attempt: intento, continuous: true, interim_results: true, recognition_supported: true, source_mode: modoEntradaRef.current } });
    rec.onstart = () => {
      if (recRef.current !== rec) return;
      setEscuchando(true);
      abortosRef.current = 0;
      observarDictado("RECONOCEDOR_INICIADO", { outcome: "SUCCESS", attemptId: "recognizer-" + intento, durationMs: Date.now() - recognizerStartedAt, metrics: { recognizer_attempt: intento, recognizer_state: "started", recognizer_active: true, source_mode: modoEntradaRef.current } });
    };
    rec.onresult = (ev: any) => {
      // stop() may deliver queued callbacks after an edit has started a new instance.
      if (recRef.current !== rec) return;
      let interino = "";
      const ahora = Date.now();
      for (let i = ev.resultIndex; i < ev.results.length; i++) {
        const res = ev.results[i];
        const txt = res[0].transcript.trim();
        if (res.isFinal && txt.length > 0) {
          const pausaMsAntes = ultimaMarcaTiempoRef.current > 0 ? ahora - ultimaMarcaTiempoRef.current : 0;
          ultimaMarcaTiempoRef.current = ahora;

          fragmentosRef.current.push({ texto: txt, pausaMsAntes });
          observarDictado("RESULTADO_FINAL_RECIBIDO", { outcome: "SUCCESS", attemptId: "recognizer-" + intento, metrics: { result_chars: txt.length, duration_since_result_ms: pausaMsAntes, result_index: i, segment_count: fragmentosRef.current.length } });
          estabilizarEmision();
          reportKhoraActivity();
          void guardarCheckpoint();

          if (relojRef.current) clearTimeout(relojRef.current);
          relojRef.current = setTimeout(estabilizarEmision, 4000);
        } else {
          interino = interino + " " + txt;
        }
      }
      setParcial(interino.trim());
      if (interino.trim() && ahora - ultimoEventoParcialRef.current >= 5000) {
        ultimoEventoParcialRef.current = ahora;
        observarDictado("RESULTADO_PARCIAL_RECIBIDO", { outcome: "PARTIAL", attemptId: "recognizer-" + intento, metrics: { partial_chars: interino.trim().length, recognizer_attempt: intento } });
      }
    };
    rec.onerror = (ev: any) => {
      if (recRef.current !== rec) return;
      const clase = String(ev?.error ?? "unknown");
      observarDictado("ERROR_RECONOCEDOR", { severity: clase === "no-speech" ? "INFO" : clase === "aborted" ? "WARN" : "ERROR", outcome: clase === "no-speech" ? "PARTIAL" : "FAILURE", reasonCode: clase, attemptId: "recognizer-" + intento, metrics: { recognizer_attempt: intento, abort_count: abortosRef.current, was_recording: Boolean(grabRef.current), source_mode: modoEntradaRef.current } });
      void enviarEventosObservabilidadDictado();
      if (["not-allowed", "service-not-allowed", "aborted", "audio-capture"].includes(clase)) {
        // Recognition is optional; never surrender or disable the custody recorder.
        reconocimientoSuspendidoRef.current = true;
        setEscuchando(false);
        setAviso("Reconocimiento suspendido (" + clase + "). La grabación de audio continúa; detén la captura explícitamente cuando termines.");
        void guardarCheckpoint(true);
        return;
      }
      if (clase.length > 0 && clase !== "no-speech") setAviso("reconocimiento: " + clase);
    };
    rec.onend = () => {
      const recognizerIsCurrent = recRef.current === rec;
      observarDictado("EVENTO_FIN_RECONOCEDOR", { severity: recognizerIsCurrent ? "INFO" : "WARN", outcome: activoRef.current ? "PENDING" : "SUCCESS", reasonCode: recognizerIsCurrent ? null : "callback_from_previous_recognizer", attemptId: "recognizer-" + intento, metrics: { recognizer_attempt: intento, recognizer_is_current: recognizerIsCurrent, recognizer_active: activoRef.current, reconnect_count: reconexionesRef.current } });
      if (activoRef.current && !recognizerIsCurrent) observarDictado("REARME_INSTANCIA_ANTERIOR", { severity: "WARN", outcome: "PARTIAL", reasonCode: "previous_recognizer_onend_while_active", attemptId: "recognizer-" + intento, metrics: { recognizer_attempt: intento, recognizer_is_current: false, recognizer_active: true } });
      if (!recognizerIsCurrent) { void enviarEventosObservabilidadDictado(); return; }
      setEscuchando(false);
      void guardarCheckpoint(true);
      if (reconocimientoSuspendidoRef.current || !activoRef.current) { void enviarEventosObservabilidadDictado(); return; }
      if (rearmeRef.current) clearTimeout(rearmeRef.current);
      observarDictado("RECONEXION_PROGRAMADA", { outcome: "PENDING", attemptId: "recognizer-" + intento, metrics: { recognizer_attempt: intento, reconnect_count: reconexionesRef.current } });
      void enviarEventosObservabilidadDictado();
      rearmeRef.current = setTimeout(() => {
        if (!activoRef.current || recRef.current !== rec) return;
        reconexionesRef.current += 1;
        setReconexiones(reconexionesRef.current);
        observarDictado("RECONEXION_INICIADA", { outcome: "PENDING", attemptId: "recognizer-" + intento, metrics: { recognizer_attempt: intento, reconnect_count: reconexionesRef.current } });
        try {
          rec.start();
        } catch {
          observarDictado("RECONEXION_FALLIDA", { severity: "WARN", outcome: "PARTIAL", reasonCode: "restart_rejected", attemptId: "recognizer-" + intento, metrics: { reconnect_count: reconexionesRef.current } });
          try { rec.abort(); } catch {}
          rearmeRef.current = setTimeout(() => {
            if (!activoRef.current || recRef.current !== rec) return;
            try {
              rec.start();
              observarDictado("RECONEXION_REINTENTADA", { outcome: "PENDING", attemptId: "recognizer-" + intento, metrics: { reconnect_count: reconexionesRef.current, retry_count: 1 } });
            } catch (e3) {
              reconocimientoSuspendidoRef.current = true; setAviso("Reconocimiento no reanudable. La grabación continúa y conserva el original: " + String(e3));
              observarDictado("RECONOCIMIENTO_NO_REANUDABLE", { severity: "ERROR", outcome: "FAILURE", reasonCode: "restart_retry_rejected", attemptId: "recognizer-" + intento, metrics: { reconnect_count: reconexionesRef.current, retry_count: 1 } });
              void enviarEventosObservabilidadDictado();
            }
          }, 700);
        }
      }, 350);
    };
    recRef.current = rec;
    try { rec.start(); } catch (e) {
      observarDictado("RECONOCEDOR_START_FALLIDO", { severity: "ERROR", outcome: "FAILURE", reasonCode: "synchronous_start_rejected", attemptId: "recognizer-" + intento, metrics: { recognizer_attempt: intento, recognition_supported: true } });
      setError("no se pudo iniciar el reconocimiento: " + String(e));
      void enviarEventosObservabilidadDictado();
      return false;
    }
    return true;
  }, [estabilizarEmision, detenerGrabacion, observarDictado]);

  const prepararChrome = useCallback(() => {
    if(guardando||archivado||!ownerRef.current){setError("Captura sellada o custodia no preparada.");return;}
    if(partesSubidasRef.current.length||partesRawRef.current.length){setError("Cierra esta captura antes de iniciar otra fuente de audio.");return;}
    setError("");
    setAviso("");
    pendingUploadsRef.current.clear();setAudioPendiente(0);setCustodiaDetalle("");
    setResultado("");
    setReconexiones(0);
    if (!sesionIdRef.current) sesionIdRef.current = generarSesionId();
    marcarCapturaIniciada();

    transcriptionEditEpoch.current++;
    modoEntradaRef.current = "chrome_live_caption";
    fuenteEntradaSesionRef.current = "chrome_live_caption";
    chromeCierreConfirmadoRef.current = false;
    setModoEntrada("chrome_live_caption");
    activoRef.current = true;
    setEstado("dictando");
    setEditando(false);
    setEstabaDictando(false);

    const siguienteParte = partesSubidasRef.current.reduce(
      (max, item) => Math.max(max, Number(item.parte) || 0),
      0,
    ) + 1;
    parteConsecutivaRef.current = siguienteParte;
    parteTrozosRef.current = [];
    subidaEnCursoRef.current = null;
    inicioRef.current = 0;
    parteInicioRef.current = 0;

    observarDictado("CAPTURA_CHROME_PREPARADA", { outcome: "PENDING", metrics: { source_mode: "chrome_live_caption", part_index: siguienteParte, bridge_state: chromeBridgeEstado, capture_state: chromeCapturaEstado } });
    enviarChromeCommand("arm", siguienteParte);
    setAviso("Sesión preparada. Cambia a la pestaña de Chrome que reproduce el audio y pulsa el icono de Aisthesis para iniciar su captura.");
  }, [enviarChromeCommand, observarDictado, chromeBridgeEstado, chromeCapturaEstado, guardando, archivado]);

  const iniciar = useCallback(async () => {
    if(guardando||archivado||!ownerRef.current){setError("Salvaguarda no preparada o captura sellada. Espera o inicia una captura nueva.");return;}
    if(partesRawRef.current.length||partesSubidasRef.current.length){setError("Esta captura ya tiene audio. Ciérrala antes de iniciar otra grabación para no mezclar originales.");return;}

    setError("");
    setAviso("");
    pendingUploadsRef.current.clear();setAudioPendiente(0);setCustodiaDetalle("");
    setResultado("");
    setReconexiones(0);
    reconexionesRef.current = 0;
    intentoReconocimientoRef.current = 0;
    reconocimientoSuspendidoRef.current = false;
    abortosRef.current = 0;
    audioPermitidoRef.current = true;
    trozosRef.current = [];

    if (!sesionIdRef.current) sesionIdRef.current = generarSesionId();
    marcarCapturaIniciada();
    observarDictado("DICTADO_INICIO_SOLICITADO", { outcome: "PENDING", metrics: { source_mode: "microfono", recognition_supported: soportado } });
    transcriptionEditEpoch.current++;
    modoEntradaRef.current = "microfono";
    fuenteEntradaSesionRef.current = "microfono";
    setModoEntrada("microfono");
    parteConsecutivaRef.current = 1;
    partesSubidasRef.current = [];
    partesRawRef.current = [];
    parteTrozosRef.current = [];
    parteInicioRef.current = Date.now();
    ultimoCheckpointTextoRef.current = "";
    checkpointEnCursoRef.current = null;
    estadoTranscripcionRef.current = null;
    subidaEnCursoRef.current = null;
    finalizacionAudioRef.current = null;
    resolverFinalizacionAudioRef.current = null;
    setPartesContador(0);
    setBytesAcumulados(0);

    activoRef.current = true;
    inicioRef.current = Date.now();
    await arrancarGrabacion();
    if(!grabRef.current){activoRef.current=false;setError("No se inicia reconocimiento sin grabadora activa.");return;}
    const arrancado = arrancarReconocedor();
    if (!arrancado) {
      reconocimientoSuspendidoRef.current = true;
      setAviso("Audio grabándose sin reconocimiento en vivo. Se conserva para transcribir después.");
      observarDictado("RECONOCIMIENTO_OMITIDO_AUDIO_CONTINUA", { severity: "WARN", outcome: "PARTIAL", reasonCode: "recognizer_start_failed", metrics: { source_mode: "microfono" } });
    }
    observarDictado("DICTADO_INICIO_ACEPTADO", { outcome: "SUCCESS", metrics: { source_mode: "microfono", recognition_supported: arrancado } });
    if(modoRegistroRef.current==="cronica")void localizarLugarRef.current(true);
    void enviarEventosObservabilidadDictado();
    setEstado("dictando");
    setEditando(false);
    setEstabaDictando(false);
  }, [arrancarReconocedor, arrancarGrabacion, observarDictado, soportado, guardando, archivado]);

  const reintentarCustodia=useCallback(async()=>{
    if(finalizandoRef.current||activoRef.current)return false;
    const existing=retryCustodyInFlightRef.current;
    if(existing){await existing;return pendingUploadsRef.current.size===0;}
    const previousUpload=subidaEnCursoRef.current;
    const task=(async()=>{
      if(previousUpload)await previousUpload.catch(()=>undefined);
      const pendientes=[...pendingUploadsRef.current.entries()].sort(([a],[b])=>a-b);
      for(const [parte,retry] of pendientes){
        if(pendingUploadsRef.current.get(parte)!==retry)continue;
        await retry();
      }
      await guardarCheckpoint(true);
    })();
    retryCustodyInFlightRef.current=task;
    subidaEnCursoRef.current=task;
    try{await task;}
    finally{
      if(retryCustodyInFlightRef.current===task)retryCustodyInFlightRef.current=null;
      if(subidaEnCursoRef.current===task)subidaEnCursoRef.current=null;
    }
    const confirmada=pendingUploadsRef.current.size===0;
    if(confirmada){setCustodiaDetalle("");setCustodiaEstado("Todas las partes de audio tienen confirmación remota.");}
    return confirmada;
  },[guardarCheckpoint]);
  const detener = useCallback(async () => {
    if(finalizandoRef.current)return;
    finalizandoRef.current=true;setFinalizando(true);
    const stopBegan=Date.now();
    try {
    observarDictado("DICTADO_DETENCION_SOLICITADA", { outcome: "PENDING", metrics: { source_mode: modoEntradaRef.current, active: activoRef.current, was_listening: escuchando } });
    void enviarEventosObservabilidadDictado();
    if (modoEntradaRef.current === "chrome_live_caption") {
      activoRef.current = false;
      setEstado("inactivo");
      let shutdownAcknowledged = false;
      const esperaParo = new Promise<void>((resolve) => {
        chromeStopResolverRef.current = () => { shutdownAcknowledged = true; resolve(); };
        window.setTimeout(() => {
          chromeStopResolverRef.current = null;
          resolve();
        }, 5000);
      });
      enviarChromeCommand("stop");
      await esperaParo;
      if (!shutdownAcknowledged) observarDictado("PARADA_CHROME_ACK_TIMEOUT", { severity: "WARN", outcome: "PARTIAL", reasonCode: "stop_ack_timeout", metrics: { source_mode: "chrome_live_caption", shutdown_acknowledged: false } });
      if (inicioRef.current > 0) {
        duracionRef.current = Math.round((Date.now() - inicioRef.current) / 1000);
      }
      if (parteTrozosRef.current.length > 0) await subirParteActual();
      modoEntradaRef.current = "ninguno";
      setModoEntrada("ninguno");
      setChromeCapturaEstado("inactiva");
      observarDictado("DICTADO_DETENIDO", { outcome: "SUCCESS", durationMs: duracionRef.current * 1000, metrics: { source_mode: "chrome_live_caption", part_count: partesSubidasRef.current.length } });
      await enviarEventosObservabilidadDictado();
      return;
    }

    modoEntradaRef.current = "microfono";
    setModoEntrada("microfono");
    activoRef.current = false;
    if (rearmeRef.current) clearTimeout(rearmeRef.current);
    try { recRef.current?.stop(); } catch {}
    recRef.current = null;
    detenerGrabacion();
    if (inicioRef.current > 0) duracionRef.current = Math.round((Date.now() - inicioRef.current) / 1000);
    if (relojRef.current) clearTimeout(relojRef.current);
    void guardarCheckpoint(true);
    setEscuchando(false);
    estabilizarEmision();
    try {
      if (finalizacionAudioRef.current) await finalizacionAudioRef.current;
      if (subidaEnCursoRef.current) await subidaEnCursoRef.current;
      await ejecutarTranscripcionAutoritativa();
    } finally {
      finalizacionAudioRef.current = null;
      subidaEnCursoRef.current = null;
      setEstado("inactivo");
      observarDictado("DICTADO_DETENIDO", { outcome: "SUCCESS", durationMs: duracionRef.current * 1000, metrics: { source_mode: "microfono", part_count: partesSubidasRef.current.length, segment_count: segmentosRef.current.length } });
      await enviarEventosObservabilidadDictado();
    }
    } finally {
      finalizandoRef.current=false;setFinalizando(false);
      observarDictado("CIERRE_AUDIO_FINALIZADO",{outcome:pendingUploadsRef.current.size?"PARTIAL":"SUCCESS",durationMs:Date.now()-stopBegan,metrics:{pending_chunks:pendingUploadsRef.current.size,part_count:partesSubidasRef.current.length}});
      void enviarEventosObservabilidadDictado();
    }
  }, [estabilizarEmision, detenerGrabacion, ejecutarTranscripcionAutoritativa, enviarChromeCommand, subirParteActual, observarDictado, escuchando, guardarCheckpoint]);

  const pausarParaEdicionInSitu = useCallback(() => {
    const pauseStartedAt = Date.now();
    observarDictado("DICTADO_PAUSA_POR_EDICION", { outcome: "PENDING", metrics: { was_dictating: activoRef.current || estado === "dictando", was_listening: escuchando, chars_before: textoAntesEdicionRef.current.length } });
    activoRef.current = false;
    if (rearmeRef.current) clearTimeout(rearmeRef.current);
    try { recRef.current?.stop(); } catch {}
    recRef.current = null;
    detenerGrabacion("edit_in_situ");
    if (relojRef.current) clearTimeout(relojRef.current);
    void guardarCheckpoint(true);
    setEscuchando(false);
    estabilizarEmision();
    setEstado("inactivo");
    observarDictado("DICTADO_PAUSADO_POR_EDICION", { outcome: "SUCCESS", durationMs: Date.now() - pauseStartedAt, metrics: { was_dictating: true, was_listening: escuchando, chars_before: textoAntesEdicionRef.current.length } });
    void enviarEventosObservabilidadDictado();
  }, [detenerGrabacion, estabilizarEmision, observarDictado, estado, escuchando, guardarCheckpoint]);

  const reanudarTrasEdicionInSitu = useCallback(async () => {
    const resumeStartedAt = Date.now();
    observarDictado("REANUDACION_POR_EDICION_SOLICITADA", { outcome: "PENDING", metrics: { source_mode: modoEntradaRef.current } });
    try {
    if (finalizacionAudioRef.current) await finalizacionAudioRef.current;
    if (subidaEnCursoRef.current) await subidaEnCursoRef.current;
    finalizacionAudioRef.current = null;
    subidaEnCursoRef.current = null;

    activoRef.current = true;
    reconocimientoSuspendidoRef.current = false;
    await arrancarGrabacion();
    if (!grabRef.current) { activoRef.current=false; setError("No se reanuda sin grabadora activa."); return; }
    const arrancado = arrancarReconocedor();
    if (!arrancado) {
      reconocimientoSuspendidoRef.current = true;
      setAviso("Grabación reanudada sin reconocimiento en vivo; el original sigue protegido.");
    }

    setEstado("dictando");
    observarDictado("REANUDACION_POR_EDICION_COMPLETADA", { outcome: "SUCCESS", durationMs: Date.now() - resumeStartedAt, metrics: { source_mode: modoEntradaRef.current } });
    void enviarEventosObservabilidadDictado();
    } catch {
      activoRef.current = false;
      setEstado("inactivo");
      observarDictado("REANUDACION_POR_EDICION_FALLIDA", { severity: "ERROR", outcome: "FAILURE", reasonCode: "pending_audio_finalization_failed", durationMs: Date.now() - resumeStartedAt });
      await enviarEventosObservabilidadDictado();
    }
  }, [arrancarGrabacion, arrancarReconocedor, observarDictado]);

  useEffect(() => {
    const unregister = registerKhoraLockCheckpoint(async () => {
      if (!sesionIdRef.current) return;
      const estabaActivo = activoRef.current || estado === "dictando";
      if (estabaActivo) {
        activoRef.current = false;
        if (rearmeRef.current) clearTimeout(rearmeRef.current);
        try { recRef.current?.stop(); } catch {}
        recRef.current = null;
        detenerGrabacion();
        if (relojRef.current) clearTimeout(relojRef.current);
        void guardarCheckpoint(true);
        setEscuchando(false);
        estabilizarEmision();
        if (finalizacionAudioRef.current) await finalizacionAudioRef.current;
        if (subidaEnCursoRef.current) await subidaEnCursoRef.current;
      }
      await guardarCheckpoint(true);
      setAviso("Dictado protegido por autobloqueo.");
      if (estabaActivo) setEstado("inactivo");
    });
    return () => { unregister(); };
  }, [estado, detenerGrabacion, estabilizarEmision, guardarCheckpoint]);

  const guardar = useCallback(async () => {
    if(archiveInFlightRef.current||archivePreparingRef.current)return;
    setError("");
    setResultado("");
    if (archivado) {
      setError("Esta captura ya está archivada y sellada. Pulsa Limpiar para iniciar una captura nueva.");
      return;
    }
    if(activoRef.current||finalizandoRef.current){
      setError("Detén la captura y espera a que termine el cierre antes de archivar.");
      return;
    }
    const archivoOriginalVerificado =
      partesSubidasRef.current.length > 0 &&
      partesSubidasRef.current[0].verificado === true &&
      Number(partesSubidasRef.current[0].bytes) > 0 &&
      /^[0-9a-f]{64}$/i.test(String(partesSubidasRef.current[0].sha256 ?? ""));
    const hayAudioConservado=archivoOriginalVerificado||pendingUploadsRef.current.size>0||partesRawRef.current.length>0;
    if (texto.trim().length === 0 && !hayAudioConservado) {
      setError("No hay transcripción ni una parte de audio conservada para archivar.");
      return;
    }
    if (!sesionIdRef.current) sesionIdRef.current = generarSesionId();
    if(modoRegistroRef.current==="cronica"){
      const sid=sesionIdRef.current,owner=ownerRef.current;
      archivePreparingRef.current=true;setGuardando(true);
      try{
        if(ubicacionTaskRef.current||geoapifyTaskRef.current){
          setAviso("Completando datos opcionales del lugar…");
          let timer:ReturnType<typeof setTimeout>|undefined;
          try{await Promise.race([Promise.allSettled([ubicacionTaskRef.current,geoapifyTaskRef.current]),new Promise<void>(resolve=>{timer=setTimeout(resolve,5000);})]);}finally{if(timer)clearTimeout(timer);}
        }
        if(sid!==sesionIdRef.current||owner!==ownerRef.current||vistaVivaRef.current.archivado||modoRegistroRef.current!=="cronica")return;
        cancelarUbicacion(); // Do not allow a late provider result to change the archive decision.
        const current:CronicaLugar=cronicaLugarRef.current||{name:"",position:null};
        if(!current.address&&!current.addressOmitted){
          const suggestion=current.suggestedAddress?.positionAt===current.position?.observedAt?current.suggestedAddress?.value:undefined;
          const input=window.prompt(suggestion?"Geoapify sugiere esta dirección aproximada. Confírmala o corrígela. Cancelar o dejar vacío archiva sin dirección.":"¿Conoces la dirección exacta del lugar? Es opcional. Escribe calle, número y localidad si los tienes; Cancelar o dejar vacío archiva sin dirección.",suggestion||"");
          const value=(input||"").trim().slice(0,300);
          sincronizarLugar({...current,...(value?{address:{value,source:"manual" as const},addressOmitted:false}:{addressOmitted:true})});
        }
      }finally{archivePreparingRef.current=false;setGuardando(false);}
    }
    archiveInFlightRef.current=true;
    setGuardando(true);
    const saveStartedAt = Date.now();
    observarDictado("GUARDADO_DICTADO_INICIADO", { outcome: "PENDING", metrics: { chars_current: texto.length, part_count: partesSubidasRef.current.length } });
    void enviarEventosObservabilidadDictado();
    try {
      const archiveOwner=ownerRef.current,archiveSession=sesionIdRef.current;
      const checkpoint=await guardarCheckpoint(true);
      if (subidaEnCursoRef.current) await subidaEnCursoRef.current;
      const custodiaConfirmada=await reintentarCustodia();
      if(!custodiaConfirmada){
        const pendientes=[...pendingUploadsRef.current.keys()].sort((a,b)=>a-b);
        const detallePendientes=pendientes.length
          ? `Partes de audio pendientes de confirmación remota: ${pendientes.map(n=>"#"+n).join(", ")}.`
          : "La cola de subida no pudo cerrarse; la captura permanece sin sellar.";
        setCustodiaDetalle(actual=>[detallePendientes,actual].filter(Boolean).join(" "));
        setCustodiaEstado("Archivo detenido: quedan partes de audio sin confirmar.");
        setError("No se puede archivar el registro: Khora no ha verificado la custodia íntegra de todas las partes de audio. "+detallePendientes+" No se omitirá ninguna parte; el texto y las copias locales se conservan.");
        observarDictado("ARCHIVO_BLOQUEADO_POR_AUDIO_PENDIENTE",{severity:"WARN",outcome:"PARTIAL",reasonCode:"audio_parts_pending",metrics:{part_count:partesSubidasRef.current.length,pending_chunks:pendientes.length}});
        return;
      }

      let audioUrl: string | null = null;
      let audioBytes: number | null = null;
      const partes = partesSubidasRef.current;
      const fuenteEntrada = fuenteEntradaSesionRef.current;
      if(fuenteEntrada === "chrome_live_caption" && !chromeCierreConfirmadoRef.current)throw new Error("No se puede sellar: Chrome no confirmó un cierre íntegro. El texto y los originales conservados siguen recuperables.");
      const audioEsperado = fuenteEntrada === "microfono" || fuenteEntrada === "chrome_live_caption" || fuenteEntrada === "audio_archivo";
      const audioImportado = fuenteEntrada === "audio_archivo";
      const partesGeneradas = Math.max(parteConsecutivaRef.current-1,maximoIndiceConocido(partes,partesRawRef.current));
      const evaluacionAudio=partesGeneradas>0?evaluarAudioRecuperado(partes,partesGeneradas):null;
      let audioIntegro=!audioEsperado;
      let motivoIntegridad="";
      if(audioEsperado){
        if(audioImportado&&partes.length!==1){
          audioIntegro=false;
          motivoIntegridad="El audio importado no tiene exactamente una parte registrada.";
        }else if(!evaluacionAudio?.ok){
          audioIntegro=false;
          motivoIntegridad=evaluacionAudio?.motivo||"La captura no generó ninguna parte de audio verificable.";
        }else{
          audioIntegro=true;
        }
      }

      if (audioEsperado && !audioIntegro) {
        const detalle=motivoIntegridad||"El manifiesto de audio no acredita todas las partes esperadas.";
        setCustodiaDetalle("Validación de custodia pendiente: "+detalle);
        setCustodiaEstado("Archivo detenido por integridad de audio.");
        setError("No se puede archivar el registro: Khora no ha verificado la custodia íntegra de todas las partes de audio. "+detalle);
        return;
      }

      if (partes.length > 0) {
        const ordenadas = [...partes].sort((a, b) => a.parte - b.parte);
        const parte1 = ordenadas.find((p) => p.parte === 1) || ordenadas[0];
        audioUrl = parte1 ? parte1.url : null;
        audioBytes = ordenadas.reduce((sum, p) => sum + p.bytes, 0);
      }

      if(ownerRef.current!==archiveOwner||sesionIdRef.current!==archiveSession)throw Error("La sesión de Custodia cambió; se conserva el borrador.");
      const payload = {
        texto,
        ...(modoRegistroRef.current !== "dictado" ? metadataCronica(texto, vistaVivaRef.current.parcial, vistaVivaRef.current.cronicaRevisionCoherent && vistaVivaRef.current.texto === texto) : {}),
        sessionId: sesionIdRef.current || null,
        titulo: titulo.trim().length > 0 ? titulo.trim() : null,
        audioUrl,
        audioBytes,
        duracionSeg: duracionRef.current,
        pulidoAplicado: pulidosOk > 0,
        audioPartes: partes.length > 0 ? partes : null,
        estadoTranscripcion: estadoTranscripcionRef.current || null,
        fuenteEntrada: fuenteEntradaSesionRef.current || "texto",
      };

      let rv: Response;
      let dv: any = {};
      try {
        rv = await fetch("/api/dictado", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });

        const textoRespuesta = await rv.text();
        try {
          dv = JSON.parse(textoRespuesta);
        } catch {
          dv = { detail: "Respuesta no-JSON de dictado: " + textoRespuesta.slice(0, 200) };
        }

        if (!rv.ok) {
          observarDictado("GUARDADO_DICTADO_FALLIDO", { severity: "ERROR", outcome: "FAILURE", reasonCode: "http_" + rv.status, durationMs: Date.now() - saveStartedAt, metrics: { http_status: rv.status, chars_current: texto.length, part_count: partesSubidasRef.current.length } });
          setError(String(dv?.detail || "Error desconocido") + " " + String(dv?.causa ?? ""));
        } else {
          if(!dv?.id||dv?.sessionId!==payload.sessionId||dv.sha256!==await sha256TextoLocal(payload.texto)||("mode" in payload&&payload.mode==="verbatim_ocp"&&dv.mode!=="verbatim_ocp"))throw new Error("Recibo de archivo inválido o modalidad no confirmada");
          observarDictado("GUARDADO_DICTADO_COMPLETADO", { outcome: "SUCCESS", durationMs: Date.now() - saveStartedAt, metrics: { response_ok: true, chars_current: texto.length, part_count: partesSubidasRef.current.length } });
          if(ownerRef.current!==archiveOwner||sesionIdRef.current!==payload.sessionId){setAviso("Archivo confirmado para la sesión anterior; la revisión local permanece preservada.");return;}
          setArchivado(true);
          setCatalogoPendiente(dv.catalogoLugar==="pendiente");
          if(dv.catalogoLugar==="pendiente")setCatalogoAviso("Captura archivada. Actualización del catálogo pendiente.");
          else if(dv.catalogoLugar==="guardado")setCatalogoAviso("Lugar conservado en tu catálogo privado.");
          const retired=await cerrarSnapshotLocal(archiveOwner,payload.sessionId!,checkpoint?{checkpoint,archive:{id:dv.id,sessionId:dv.sessionId,sha256:dv.sha256},archiveText:payload.texto}:undefined).catch(()=>false);
          setCustodiaEstado("Captura cerrada en servidor · "+dv.id+" · "+String(dv.estado||"estado no informado")+(retired?"":" · copia local preservada"));
          setResultado((dv?.idempotent ? "registro ya archivado " : "archivado ") + String(dv?.chars) + " caracteres, sha " + String(dv?.sha256).slice(0, 8) + (audioUrl ? `, con audio (${partes.length} partes)` : ", sin audio"));
          setAviso("Captura sellada. La revisión y las correcciones se hacen en Custodia; pulsa Limpiar para empezar una captura nueva.");
        }
      } catch (err) {
        observarDictado("GUARDADO_DICTADO_FALLIDO", { severity: "ERROR", outcome: "FAILURE", reasonCode: "network_error", durationMs: Date.now() - saveStartedAt, metrics: { chars_current: texto.length, part_count: partesSubidasRef.current.length } });
        setError("Error de red al guardar: " + String(err));
      }
    } catch (e) {
      observarDictado("GUARDADO_DICTADO_FALLIDO", { severity: "ERROR", outcome: "FAILURE", reasonCode: "save_preparation_failed", durationMs: Date.now() - saveStartedAt });
      setError(String(e));
    } finally {
      setGuardando(false);
      try { await enviarEventosObservabilidadDictado(); }
      finally { archiveInFlightRef.current=false; }
    }
  }, [archivado, texto, titulo, pulidosOk, observarDictado, guardarCheckpoint, reintentarCustodia]);


  const reintentarYArchivar=useCallback(async()=>{
    if(finalizandoRef.current||activoRef.current)return;
    // Reutiliza el mismo camino de archivo; no abre una segunda operación de retry.
    await guardar();
  },[guardar]);

  const exportarMp3Conservado = useCallback(async()=>{
    const id=sesionIdRef.current;if(!id)return;
    setExportandoAudio(true);setError("");
    try{
      const path=`/api/audio/${encodeURIComponent(id)}/mp3`;
      const response=await fetch(path,{cache:"no-store"});
      if(response.status===409){
        const queued=await fetch(path,{method:"POST"});
        if(!queued.ok)throw new Error("No se pudo solicitar el MP3. Comprueba sesión y bóveda.");
        setAviso("MP3 solicitado. El original sigue conservado; vuelve a descargar cuando termine la conversión.");return;
      }
      if(!response.ok||!response.headers.get("content-type")?.startsWith("audio/mpeg"))throw new Error("MP3 no disponible. Comprueba conexión y bóveda; no se descargará una respuesta de error como audio.");
      const bytes=await response.arrayBuffer(),expected=response.headers.get("x-audio-sha256")||"";
      const hash=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes))).map(b=>b.toString(16).padStart(2,"0")).join("");
      if(hash!==expected)throw new Error("La descarga no coincide con su huella; no se entregará audio no verificado.");
      const url=URL.createObjectURL(new Blob([bytes],{type:"audio/mpeg"}));
      try{const link=document.createElement("a");link.href=url;link.download=`khora-${id}.mp3`;link.click();}finally{setTimeout(()=>URL.revokeObjectURL(url),1000);}
      setAviso(response.headers.get("x-captura-completa")==="true"?"MP3 completo verificado y descargado.":"MP3 de captura abierta: contiene hasta la parte "+response.headers.get("x-audio-hasta-parte")+". No acredita el cierre de la grabación.");
    }catch(e){setError(String((e as Error)?.message||e));}finally{setExportandoAudio(false);}
  },[]);

  const exportarAudioOriginal = useCallback(async () => {
    const sessionId = sesionIdRef.current;
    const partes = partesSubidasRef.current;
    if (!sessionId || fuenteEntradaSesionRef.current !== "audio_archivo" ||
        partes.length !== 1 || partes[0].verificado !== true ||
        !/^[0-9a-f]{64}$/i.test(String(partes[0].sha256 ?? ""))) {
      setError("El audio original aún no dispone de una custodia verificada para exportarlo.");
      return;
    }
    setExportandoAudio(true);
    setError("");
    try {
      const response = await fetch(`/api/audio/sesion/${encodeURIComponent(sessionId)}/exportar`, { cache: "no-store" });
      if (!response.ok) {
        let detail = `No se pudo exportar el audio original (HTTP ${response.status}).`;
        try {
          const data = await response.json();
          if (typeof data?.detail === "string") detail = data.detail;
        } catch {}
        throw new Error(detail);
      }
      const original = await readVerifiedOriginal(response, { bytes: partes[0].bytes, sha256: String(partes[0].sha256) });
      if (sesionIdRef.current !== sessionId) return;
      const url = URL.createObjectURL(original);
      const link = document.createElement("a");
      link.href = url;
      const disposition = response.headers.get("content-disposition") || "";
      const nameMatch = disposition.match(/filename="?([^";]+)"?/i);
      const utf8NameMatch = disposition.match(/filename\*=UTF-8''([^;]+)/i);
      let downloadName = nameMatch?.[1] || "audio-original";
      if (utf8NameMatch?.[1]) {
        try {
          downloadName = decodeURIComponent(utf8NameMatch[1]);
        } catch {
          // El nombre ASCII seguro sigue disponible como fallback.
        }
      }
      link.download = downloadName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (cause) {
      setError(String(cause instanceof Error ? cause.message : cause));
    } finally {
      setExportandoAudio(false);
    }
  }, []);

  const handleAdjuntarAudio = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (archivado) {
      setError("Esta captura ya está archivada. Pulsa Limpiar antes de adjuntar audio a una captura nueva.");
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }
    const file = e.target.files?.[0];
    if (!file) return;
    marcarCapturaIniciada();
    setAdjuntandoAudio(true);
    setError("");
    setAviso("");
    if (!sesionIdRef.current) sesionIdRef.current = generarSesionId();
    const requestedSession=sesionIdRef.current,requestedOwner=ownerRef.current,sourceKey=transcriptionScope(),viewKey=transcriptionView();
    const epoch=++importEpoch.current,otherEpoch=retranscriptionEpoch.current;
    const sameCapture=()=>importEpoch.current===epoch&&retranscriptionEpoch.current===otherEpoch&&sesionIdRef.current===requestedSession&&ownerRef.current===requestedOwner&&!vistaVivaRef.current.archivado&&!archiveInFlightRef.current&&transcriptionScope()===sourceKey;
    const current=()=>sameCapture()&&!vistaVivaRef.current.editando&&transcriptionView()===viewKey;
    try {
      const result = await importAndTranscribeAudio({
        file,
        sessionId: requestedSession,
        previewText: vistaVivaRef.current.texto,
        isCurrent:current,
        transcribe:(id,preview)=>transcribeStoredSessionForOrigin(id,preview,{gate:resumeGate,currentOrigin:window.location.origin,isCurrent:current}),
      });
      if(!sameCapture())return;
      // The verified audio receipt belongs to the capture even if text changed while importing.
      const viewCurrent=current();
      const data = result.data;
      const localizadorRecuperacion =
        typeof data.audioUrl === "string" ? data.audioUrl :
        typeof data.stagingUrl === "string" && data.recuperable === true ? data.stagingUrl : null;
      if (localizadorRecuperacion) {
        fuenteEntradaSesionRef.current = "audio_archivo";
        partesSubidasRef.current = [{
          parte: 1,
          url: localizadorRecuperacion,
          bytes: data.audioBytes || file.size,
          sha256: data.sha256 || "",
          fuenteAudio: "audio_archivo",
          nombreOriginal: typeof data.originalName === "string" && data.originalName.trim() ? data.originalName : file.name,
          mimeType: typeof data.mimeType === "string" && data.mimeType.trim() ? data.mimeType : file.type,
          verificado: data.verificado === true,
        }];
        setPartesContador(1);
        setBytesAcumulados(data.audioBytes || file.size);
        setConAudio(true);
      }
      const application=transcriptionApplication(result.ok,data,{text:vistaVivaRef.current.texto,partial:vistaVivaRef.current.parcial,pending:pendienteRef.current,segments:segmentosRef.current});
      estadoTranscripcionRef.current=application.state;
      if(result.operationId&&data.verificado===true)confirmedTranscriptionRef.current={sessionId:requestedSession,owner:requestedOwner,operationId:result.operationId,sourceKey:transcriptionScope()};
      if(!viewCurrent){setAviso("Se conservó la recepción de audio y el texto editado; la transcripción no se aplicó a una revisión distinta.");return;}
      if (application.state==="parcial"||application.state==="completo") {
        if(application.segments){segmentosRef.current=application.segments;setSegmentos(application.segments);setTexto(application.segments.map(s=>s.texto).join("\n\n"));}
        if(application.clearPending){setPendiente("");pendienteRef.current="";setParcial("");}
        setReconciliacionMensaje(application.message);
      } else {
        const localizador = localizadorRecuperacion ? " Localizador recuperable: " + localizadorRecuperacion + "." : "";
        setAviso((data.detail || "Audio original almacenado; la transcripción puede reintentarse.") + localizador + (data.verificado === true ? " El audio original está verificado y puede archivarse aunque falle la transcripción." : " La custodia aún no está verificada; no archives esta captura."));
      }
    } catch (cause) {
      if(current())setError(`Error al adjuntar archivo de audio: ${String(cause)}`);
    } finally {
      if(importEpoch.current===epoch){setAdjuntandoAudio(false);if(fileInputRef.current)fileInputRef.current.value="";}
    }
  };

  const limpiar = useCallback(async () => {
    if(guardando||activoRef.current||archivePreparingRef.current)return;
    if(!archivado&&(texto.length||partesSubidasRef.current.length||partesRawRef.current.length)){
      await guardarCheckpoint(true);
      setAviso("Antes de abrir otra captura, cierra esta con Archivar. No se descartó ningún contenido.");return;
    }
    setTitulo("");recuperadaDeRef.current=undefined;setStreamAudio(null);

    observarDictado("CAPTURA_LIMPIADA", { outcome: "SUCCESS", metrics: { source_mode: modoEntradaRef.current, chars_before: texto.length, part_count: partesSubidasRef.current.length } });
    void enviarEventosObservabilidadDictado();
    enviarChromeCommand("stop");
    segmentosRef.current = [];
    setSegmentos([]);
    fragmentosRef.current = [];
    baseDictadoRef.current = [];
    ultimaMarcaTiempoRef.current = 0;
    pendienteRef.current = "";
    setPendiente("");
    setParcial("");
    trozosRef.current = [];
    duracionRef.current = 0;
    setConAudio(false);
    setPulidosOk(0);
    setPulidosNo(0);
    setResultado("");
    setError("");
    setAviso("");
    setReconexiones(0);
    fuenteEntradaSesionRef.current = null;
    modoEntradaRef.current = "ninguno";
    setModoEntrada("ninguno");
    setChromeCaptionActivo(false);
    setChromeCapturaEstado("inactiva");
    setTexto("");
    setArchivado(false);
    setEditando(false);
    setEstabaDictando(false);
    textoAntesEdicionRef.current = "";
    estabaDictandoRef.current = false;
    cerrandoEdicionRef.current = false;
    setReconciliacionMensaje("");

    transcriptionEditEpoch.current++;confirmedTranscriptionRef.current=null;
    sesionIdRef.current = "";
    modoRegistroRef.current = "dictado";setModoRegistro("dictado");
    autoPublishRef.current = true;setAutoPublishState(true);
    publicationIntentIdRef.current = "";historicalTimeMissingRef.current=false;sincronizarCapturedAt(null);
    cancelarUbicacion();sincronizarLugar(null);ubicacionAutomaticaRef.current="";geoapifyIntentoRef.current="";setCatalogoPendiente(false);setCatalogoAviso("");
    parteConsecutivaRef.current = 1;
    partesSubidasRef.current = [];
    partesRawRef.current = [];
    parteTrozosRef.current = [];
    subidaEnCursoRef.current = null;
    checkpointEnCursoRef.current = null;
    ultimoCheckpointTextoRef.current = "";
    estadoTranscripcionRef.current = null;
    setPartesContador(0);
    setBytesAcumulados(0);
  }, [enviarChromeCommand, observarDictado, texto, guardando, archivado, guardarCheckpoint]);

  const iniciarEdicionInSitu = useCallback(() => {
    if (editando || cerrandoEdicionRef.current) return;
    if (modoEntradaRef.current === "chrome_live_caption" && estado === "dictando") {
      observarDictado("EDICION_IN_SITU_BLOQUEADA", { severity: "WARN", outcome: "SKIPPED", reasonCode: "chrome_capture_must_stop_first", metrics: { source_mode: "chrome_live_caption", active: true } });
      setAviso("Detén la captura Chrome antes de editar el texto.");
      return;
    }
    transcriptionEditEpoch.current++;
    textoAntesEdicionRef.current = texto;
    const dictadoActivo = estado === "dictando" || activoRef.current;
    observarDictado("EDICION_IN_SITU_INICIADA", { outcome: "PENDING", metrics: { was_dictating: dictadoActivo, chars_before: texto.length, segment_count: segmentosRef.current.length, source_mode: modoEntradaRef.current } });
    estabaDictandoRef.current = dictadoActivo;
    setEstabaDictando(dictadoActivo);
    setEditando(true);
    if (dictadoActivo) pausarParaEdicionInSitu();
  }, [editando, estado, pausarParaEdicionInSitu, texto, observarDictado]);

  const handleTextoChange = useCallback((val: string) => {
    transcriptionEditEpoch.current++;
    if (!editando) iniciarEdicionInSitu();
    setTexto(val);
  }, [editando, iniciarEdicionInSitu]);

  const aplicarEdicionInSitu = useCallback(() => {
    const parrafos = texto.split("\n\n").filter((p) => p.trim().length > 0);
    const existentes = [...segmentosRef.current];

    const nuevosSegmentos: SegmentoReconciliado[] = parrafos.map((p, idx) => {
      const segExistente = existentes[idx];
      return {
        id: segExistente?.id ?? `seg-${idx + 1}-${Date.now()}`,
        texto: p,
        estado: "editado_manual",
        modificadoManualmente: true,
      };
    });

    // Start a new recognition epoch from exactly the visible, confirmed document.
    // Old recognition paragraphs must never be matched to this prefix by index.
    baseDictadoRef.current = nuevosSegmentos;
    fragmentosRef.current = [];
    ultimaMarcaTiempoRef.current = 0;
    if (relojRef.current) clearTimeout(relojRef.current);
    relojRef.current = null;
    pendienteRef.current = "";
    setPendiente("");
    setParcial("");
    segmentosRef.current = nuevosSegmentos;
    setSegmentos(nuevosSegmentos);
  }, [texto]);

  const finalizarEdicionInSitu = useCallback(async (forzarConfirmacion: boolean) => {
    if (cerrandoEdicionRef.current) return;
    cerrandoEdicionRef.current = true;
    const debeReanudar = estabaDictandoRef.current;
    const editStartedAt = Date.now();
    observarDictado("EDICION_IN_SITU_CIERRE_INICIADO", { outcome: "PENDING", metrics: { confirmed: forzarConfirmacion, was_dictating: debeReanudar, chars_before: textoAntesEdicionRef.current.length, chars_after: texto.length } });
    try {
      await cerrarEdicionInSitu({
        textoAntes: textoAntesEdicionRef.current,
        textoActual: texto,
        forzarConfirmacion,
        estabaDictando: debeReanudar,
        confirmar: aplicarEdicionInSitu,
        // Escape without edits must also preserve a visible, not-yet-final ASR result.
        desactivar: () => { if (debeReanudar) aplicarEdicionInSitu(); },
        reanudar: reanudarTrasEdicionInSitu,
      });
      observarDictado(forzarConfirmacion ? "EDICION_IN_SITU_CONFIRMADA" : "EDICION_IN_SITU_CANCELADA", { outcome: "SUCCESS", durationMs: Date.now() - editStartedAt, metrics: { confirmed: forzarConfirmacion, was_dictating: debeReanudar, chars_before: textoAntesEdicionRef.current.length, chars_after: texto.length } });
    } catch (cause) {
      observarDictado("EDICION_IN_SITU_CIERRE_FALLIDO", { severity: "ERROR", outcome: "FAILURE", reasonCode: "edit_finalize_failed", durationMs: Date.now() - editStartedAt, metrics: { confirmed: forzarConfirmacion, was_dictating: debeReanudar } });
      throw cause;
    } finally {
      setEditando(false);
      estabaDictandoRef.current = false;
      setEstabaDictando(false);
      cerrandoEdicionRef.current = false;
      await enviarEventosObservabilidadDictado();
    }
  }, [aplicarEdicionInSitu, reanudarTrasEdicionInSitu, texto, observarDictado]);

  const confirmarEdicion = useCallback(() => {
    void finalizarEdicionInSitu(true);
  }, [finalizarEdicionInSitu]);

  useEffect(() => {
    if (!editando) return;
    const manejarTecla = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.repeat) return;
      event.preventDefault();
      void finalizarEdicionInSitu(false);
    };
    window.addEventListener("keydown", manejarTecla);
    return () => window.removeEventListener("keydown", manejarTecla);
  }, [editando, finalizarEdicionInSitu]);

  const generarTituloConIA = async () => {
    if (!texto.trim()) return;
    setGenerandoTitulo(true);
    setError("");
    try {
      const r = await fetch("/api/dictado-archivo/titulo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ texto }),
      });
      const data = await r.json();
      if (r.ok && data?.titulo) {
        setTitulo(data.titulo);
      } else {
        setError(data.detail || "Error al generar título.");
      }
    } catch (e: any) {
      setError("Fallo la llamada a Groq: " + String(e));
    } finally {
      setGenerandoTitulo(false);
    }
  };

  const cambiarModalidad = (next: ModoIngreso) => {
    if (guardando || archivado) return;
    if(next!==modoRegistroRef.current)transcriptionEditEpoch.current++;
    if(next!=="cronica"){cancelarUbicacion();catalogoEpoch.current++;setLugaresConocidos([]);setCatalogoAviso("");}
    modoRegistroRef.current = next;
    setModoRegistro(next);
    if (next === "cronica") {
      // Opening a new Crónica draft starts its record clock, while an
      // existing or historical capture retains its original metadata.
      marcarCapturaIniciada();
      if (!publicationIntentIdRef.current) publicationIntentIdRef.current = generarSesionId();
      if(activoRef.current)void localizarLugarRef.current(true);
    }
    void guardarCheckpoint(true);
  };
  const cambiarAutoPublicacion = (enabled: boolean) => {
    if (modoRegistroRef.current !== "cronica" || guardando || archivado) return;
    autoPublishRef.current = enabled;
    setAutoPublishState(enabled);
    void guardarCheckpoint(true);
  };
  const puedeEditarLugar=()=>modoRegistroRef.current==="cronica"&&!vistaVivaRef.current.archivado&&!archiveInFlightRef.current&&!recuperando&&!!ownerRef.current;
  const loadCatalog=async():Promise<LugarConocido[]|null>=>{
    const owner=ownerRef.current;if(!owner)return null;const epoch=++catalogoEpoch.current;
    try{
      const r=await fetch("/api/dictado/lugares",{cache:"no-store",signal:AbortSignal.timeout(4000)});
      if(!r.ok)throw Error("catalogo");
      const parsed=CatalogoLugaresSchema.safeParse((await r.json()).places);if(!parsed.success)throw Error("catalogo");
      if(owner===ownerRef.current&&epoch===catalogoEpoch.current&&modoRegistroRef.current==="cronica"){setLugaresConocidos(parsed.data);setCatalogoAviso("");}
      return owner===ownerRef.current?parsed.data:null;
    }catch{
      if(owner===ownerRef.current&&epoch===catalogoEpoch.current&&modoRegistroRef.current==="cronica")setCatalogoAviso("Catálogo de lugares no disponible; el dictado y archivo continúan.");
      return null;
    }
  };
  useEffect(()=>{
    setLugaresConocidos([]);setCatalogoAviso("");
    if(modoRegistro==="cronica"&&custodiaOwner)void loadCatalog();
    return()=>{catalogoEpoch.current++;};
  },[modoRegistro,custodiaOwner]);
  useEffect(()=>{
    let enabled=false;
    try{enabled=!!custodiaOwner&&localStorage.getItem("khora-cronica-geoapify-consent-v1:"+custodiaOwner)==="yes";}catch{}
    geoapifyPermisoRef.current={owner:custodiaOwner,enabled};setGeoapifyPermitido(enabled);setGeoapifyAviso("");
  },[custodiaOwner]);
  const permisoGeo=()=>geoapifyPermisoRef.current.owner===ownerRef.current&&geoapifyPermisoRef.current.enabled;
  const completarDireccion=():Promise<void>=>{
    const current=cronicaLugarRef.current,position=current?.position;
    const sid=sesionIdRef.current,owner=ownerRef.current,epoch=ubicacionEpoch.current;
    if(!puedeEditarLugar()||!permisoGeo()||!sid||!owner||current?.address||current?.addressOmitted||current?.suggestedAddress||position?.source!=="device"||!anclaLugar(position))return Promise.resolve();
    if(geoapifyTaskRef.current)return geoapifyTaskRef.current;
    const identity=owner+":"+sid;if(geoapifyIntentoRef.current===identity)return Promise.resolve();
    geoapifyIntentoRef.current=identity;
    const controller=new AbortController();geoapifyAbortRef.current=controller;
    const vigente=()=>!controller.signal.aborted&&epoch===ubicacionEpoch.current&&sid===sesionIdRef.current&&owner===ownerRef.current&&permisoGeo()&&puedeEditarLugar()&&cronicaLugarRef.current?.position?.observedAt===position.observedAt&&!cronicaLugarRef.current?.address&&!cronicaLugarRef.current?.addressOmitted;
    const task=(async()=>{
      setGeoapifyAviso("Buscando una dirección aproximada…");
      try{
        await guardarCheckpoint(true);
        if(!vigente())return;
        const r=await fetch("/api/dictado/lugares/reverse",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({sessionId:sid,positionAt:position.observedAt,consent:true}),signal:AbortSignal.any([controller.signal,AbortSignal.timeout(6500)])});
        if(!vigente())return;
        const body=r.ok?await r.json():null;if(!vigente())return;
        const suggestion=CronicaSugerenciaSchema.safeParse(body?.suggestion);
        if(suggestion.success&&body?.status==="sugerida"&&suggestion.data.positionAt===position.observedAt){
          const latest=cronicaLugarRef.current;if(!latest)return;
          sincronizarLugar({...latest,suggestedAddress:suggestion.data});
          setGeoapifyAviso("Dirección sugerida; confírmala al archivar o edítala ahora.");
        }else setGeoapifyAviso(body?.status==="no_configurada"?"Geoapify aún no está configurado. Puedes indicar la dirección manualmente.":"No se obtuvo una dirección suficientemente precisa. Puedes indicarla al archivar.");
      }catch{if(vigente())setGeoapifyAviso("La búsqueda de dirección no está disponible; el archivo continúa.");}
      finally{if(geoapifyAbortRef.current===controller){geoapifyAbortRef.current=null;geoapifyTaskRef.current=null;}}
    })();
    geoapifyTaskRef.current=task;return task;
  };
  const cambiarPermisoGeo=(enabled:boolean)=>{
    if(!puedeEditarLugar()||archivePreparingRef.current)return;
    const owner=ownerRef.current;geoapifyPermisoRef.current={owner,enabled};setGeoapifyPermitido(enabled);
    try{if(enabled)localStorage.setItem("khora-cronica-geoapify-consent-v1:"+owner,"yes");else localStorage.removeItem("khora-cronica-geoapify-consent-v1:"+owner);}catch{}
    if(!enabled){geoapifyAbortRef.current?.abort();setGeoapifyAviso("");return;}
    if(!ubicacionTaskRef.current&&!recuperadaDeRef.current)void completarDireccion();
  };
  const cambiarNombreLugar=(name:string)=>{
    if(!puedeEditarLugar())return;
    const current:CronicaLugar=cronicaLugarRef.current||{name:"",position:null};
    sincronizarLugar({...current,name:name.slice(0,160),knownPlaceId:undefined,rememberPlace:true,...(current.address?.source==="catalogo"?{address:undefined,addressOmitted:false}:{})});
  };
  const cambiarDireccionLugar=(value:string)=>{
    if(!puedeEditarLugar())return;
    const current:CronicaLugar=cronicaLugarRef.current||{name:"",position:null};
    sincronizarLugar({...current,address:value.trim()?{value:value.slice(0,300),source:"manual"}:undefined,addressOmitted:false});
  };
  const seleccionarLugar=(id:string)=>{
    if(!puedeEditarLugar())return;
    const p=lugaresConocidos.find(x=>x.id===id);if(!p)return;
    const current:CronicaLugar=cronicaLugarRef.current||{name:"",position:null};
    sincronizarLugar(aplicarLugarConocido({...current,address:undefined,rememberPlace:true},p));
  };
  const olvidarLugar=async(id:string)=>{
    if(!puedeEditarLugar()||!lugaresConocidos.some(p=>p.id===id)||!window.confirm("¿Quitar este lugar de tu catálogo? Las crónicas anteriores no cambian."))return;
    const owner=ownerRef.current,sid=sesionIdRef.current;catalogoEpoch.current++;
    try{
      const r=await fetch("/api/dictado/lugares",{method:"DELETE",headers:{"Content-Type":"application/json"},body:JSON.stringify({id}),signal:AbortSignal.timeout(5000)});
      if(!r.ok||!(await r.json()).ok)throw Error("catalogo");
      if(owner!==ownerRef.current)return;
      setLugaresConocidos(v=>v.filter(p=>p.id!==id));
      if(sid===sesionIdRef.current&&cronicaLugarRef.current?.knownPlaceId===id)sincronizarLugar({...cronicaLugarRef.current,knownPlaceId:undefined,rememberPlace:false});
      setCatalogoAviso("Lugar retirado del catálogo.");
    }catch{if(owner===ownerRef.current)setCatalogoAviso("No se confirmó la eliminación del lugar.");}
  };
  const reintentarCatalogo=async()=>{
    if(!vistaVivaRef.current.archivado||!sesionIdRef.current||!ownerRef.current)return;
    const owner=ownerRef.current,sid=sesionIdRef.current;
    try{
      const r=await fetch("/api/dictado/lugares",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({sessionId:sid}),signal:AbortSignal.timeout(10000)});
      if(!r.ok)throw Error("catalogo");const {result}=await r.json();
      if(owner!==ownerRef.current||sid!==sesionIdRef.current)return;
      if(result==="guardado"||result==="conocido"){setCatalogoPendiente(false);setCatalogoAviso("Lugar conservado en tu catálogo privado.");void loadCatalog();}
      else if(result==="insuficiente"){setCatalogoPendiente(false);setCatalogoAviso("No hay datos suficientes para reconocer este lugar en otra captura.");}
      else setCatalogoAviso("Actualización del catálogo pendiente.");
    }catch{if(owner===ownerRef.current&&sid===sesionIdRef.current)setCatalogoAviso("Actualización del catálogo pendiente.");}
  };
  const quitarUbicacion=()=>{
    if(!puedeEditarLugar())return;
    const current:CronicaLugar=cronicaLugarRef.current||{name:"",position:null};
    ubicacionAutomaticaRef.current=ownerRef.current+":"+sesionIdRef.current;
    cancelarUbicacion();sincronizarLugar({...current,position:null,knownPlaceId:undefined,suggestedAddress:undefined,...(current.address?.source==="catalogo"?{address:undefined}:{})});
  };
  const localizarLugar=(automatico=false):Promise<void>=>{
    if(!puedeEditarLugar())return Promise.resolve();
    if(!sesionIdRef.current)sesionIdRef.current=generarSesionId();
    const sid=sesionIdRef.current,owner=ownerRef.current,identity=owner+":"+sid;
    if(automatico&&(ubicacionAutomaticaRef.current===identity||cronicaLugarRef.current?.position||recuperadaDeRef.current))return ubicacionTaskRef.current||Promise.resolve();
    if(ubicacionTaskRef.current)return ubicacionTaskRef.current;
    ubicacionAutomaticaRef.current=identity;
    const epoch=++ubicacionEpoch.current;
    const vigente=()=>epoch===ubicacionEpoch.current&&sid===sesionIdRef.current&&owner===ownerRef.current&&puedeEditarLugar();
    setUbicando(true);setUbicacionAviso("Solicitando ubicación del dispositivo…");
    const task=(async()=>{
      const catalogPromise=loadCatalog();
      try{
        const device=await new Promise<unknown>(resolve=>{
          let settled=false;const finish=(value:unknown)=>{if(settled)return;settled=true;clearTimeout(timer);resolve(value);};
          const timer=setTimeout(()=>finish(null),6000);
          if(!navigator.geolocation){finish(null);return;}
          try{navigator.geolocation.getCurrentPosition(p=>{try{finish({source:"device",observedAt:new Date(p.timestamp).toISOString(),latitude:p.coords.latitude,longitude:p.coords.longitude,accuracyM:p.coords.accuracy,...(Number.isFinite(p.coords.altitude)?{altitudeM:p.coords.altitude}:{}),...(Number.isFinite(p.coords.altitude)&&Number.isFinite(p.coords.altitudeAccuracy)&&p.coords.altitudeAccuracy!>=0?{altitudeAccuracyM:p.coords.altitudeAccuracy}:{}),...(Number.isFinite(p.coords.speed)&&p.coords.speed!>0?{speedMps:p.coords.speed,...(Number.isFinite(p.coords.heading)&&p.coords.heading!>=0&&p.coords.heading!<360?{headingDeg:p.coords.heading}:{})}:{} )});}catch{finish(null);}},()=>finish(null),{enableHighAccuracy:true,maximumAge:0,timeout:5000});}catch{finish(null);}
        });
        if(!vigente())return;
        let result=CronicaUbicacionSchema.safeParse(device);
        if(!result.success){
          setUbicacionAviso("Ubicación del dispositivo no disponible; consultando IPv4 aproximada…");
          try{const r=await fetch("/api/dictado/checkpoint?ubicacion=1",{cache:"no-store",signal:AbortSignal.timeout(5000)});if(r.ok)result=CronicaUbicacionSchema.safeParse((await r.json()).position);}catch{}
        }
        if(!vigente())return;
        if(result.success){
          const current:CronicaLugar=cronicaLugarRef.current||{name:"",position:null};
          // A fresh device fix must not inherit a previously inferred place or address.
          const next:CronicaLugar=current.knownPlaceId&&current.position?{...current,name:"",knownPlaceId:undefined,...(current.address?.source==="catalogo"?{address:undefined}:{})}:current;
          sincronizarLugar({...next,position:result.data,suggestedAddress:undefined});
          setUbicacionAviso(result.data.source==="device"?"Ubicación del dispositivo obtenida.":"Ubicación IPv4 aproximada obtenida; puede corresponder a un proxy o VPN.");
          const catalog=await catalogPromise;if(!vigente())return;
          const latest=cronicaLugarRef.current;if(!latest)return;
          const known=reconocerLugar(result.data,catalog||[],latest.name);
          if(known&&!latest.knownPlaceId){sincronizarLugar(aplicarLugarConocido(latest,known));setUbicacionAviso("Lugar conocido reconocido automáticamente.");}
          if(vigente()&&!cronicaLugarRef.current?.address&&permisoGeo())await completarDireccion();
        }else setUbicacionAviso("No hay ubicación disponible. Escribe el nombre del lugar; se conserva cualquier lectura previa.");
      }finally{if(epoch===ubicacionEpoch.current){ubicacionTaskRef.current=null;setUbicando(false);}}
    })();
    ubicacionTaskRef.current=task;return task;
  };
  localizarLugarRef.current=localizarLugar;
  const cronicaChecklist = useMemo(() => modoRegistro === "cronica" ? previsualizarChecklistCronica(texto, editando ? "" : parcial, cronicaRevisionCoherent, capturedAt,cronicaLugar) : null, [modoRegistro, texto, parcial, editando, cronicaRevisionCoherent, capturedAt,cronicaLugar]);

  return (
    <>
      <input
        ref={fileInputRef}
        type="file"
        accept=".mp3,.m4a,.mp4,.wav,.webm,.ogg,.flac,audio/*"
        aria-label="Seleccionar archivo de audio"
        onChange={handleAdjuntarAudio}
        className="hidden"
      />
      <IngresoView
      state={{
        feedbackOwner:custodiaOwner,feedbackSession:sesionIdRef.current,archivado,mode:modoRegistro,autoPublish,capturedAt,cronicaLugar,ubicando,ubicacionAviso,lugaresConocidos,catalogoAviso,catalogoPendiente,geoapifyPermitido,geoapifyAviso,cronicaChecklist:cronicaChecklist?.tracks,finalizando,audioPendiente,custodiaDetalle,
        custodiaEstado,custodiaReady:!!custodiaOwner,custodiaPreparando,recuperando,recuperaciones:recoveryItems.length,stream:streamAudio,
        titulo,
        texto,
        estado,
        modoEntrada,
        chromeBridgeEstado,
        chromeCaptionActivo,
        chromeCapturaEstado,
        editando,
        soportado,
        escuchando,
        guardando,
        generandoTitulo,
        retranscribiendo,
        adjuntandoAudio,
        exportandoAudio,
        audioExportable: fuenteEntradaSesionRef.current === "audio_archivo" && partesSubidasRef.current.length === 1 && partesSubidasRef.current[0].verificado === true && /^[0-9a-f]{64}$/i.test(String(partesSubidasRef.current[0].sha256 ?? "")),
        conAudio,
        partesContador,
        bytesAcumulados,
        reconexiones,
        pulidosOk,
        pulidosNo,
        reconciliacionMensaje,
        aviso,
        error,
        resultado,
      }}
      actions={{
        onReintentarPreparacion:()=>setPreparacionIntento(n=>n+1),
        onRecuperar:()=>{setRecoveryOpen(true);void cargarRecuperaciones();},
        onTituloChange: (value) => { if(!guardando&&!archivado&&!recuperando)setTitulo(value); },
        onIniciarEdicion: iniciarEdicionInSitu,
        onModeChange: cambiarModalidad,
        onAutoPublishChange: cambiarAutoPublicacion,
        onNombreLugarChange:cambiarNombreLugar,onLocalizarLugar:()=>void localizarLugar(),onQuitarUbicacion:quitarUbicacion,onDireccionLugarChange:cambiarDireccionLugar,onSeleccionarLugar:seleccionarLugar,onOlvidarLugar:id=>void olvidarLugar(id),onReintentarCatalogo:()=>void reintentarCatalogo(),onPermisoGeoChange:cambiarPermisoGeo,
        onTextoChange: (value) => { if(!guardando&&!archivado&&!recuperando){if(value.trim())marcarCapturaIniciada();handleTextoChange(value);} },
        onGenerarTitulo: generarTituloConIA,
        onIniciar: iniciar,
        onPrepararChrome: prepararChrome,
        onDialogoChange:(enabled)=>{if(enabled&&!texto.trim()&&!conAudio&&!titulo.trim()&&!cronicaLugarRef.current?.name.trim()&&!cronicaLugarRef.current?.position&&estado!=="dictando"&&!guardando)onDialogo();},
        onDetener: detener,
        onReintentarCustodia:()=>void reintentarYArchivar(),
        onGuardar: guardar,
        onRetranscribir: () => ejecutarTranscripcionAutoritativa(true),
        onAdjuntarClick: () => fileInputRef.current?.click(),
        onExportarAudio: exportarAudioOriginal,
        onExportarMp3: exportarMp3Conservado,
        onLimpiar: limpiar,
        onConfirmarEdicion: confirmarEdicion,
      }}
      />
      <div className={studioStyles.experience}><DictadoExperiencePanel texto={texto} busy={estado === "dictando" || editando || guardando || adjuntandoAudio || retranscribiendo || recuperando} /></div>
      {recoveryOpen&&<RecoveryDrawer items={recoveryItems} nextCursor={recoveryCursor} loading={recoveryLoading} error={recoveryError} busy={recuperando} onClose={()=>setRecoveryOpen(false)} onMore={()=>void cargarRecuperaciones(true)} onRecover={recuperarElegida}/>}
    </>
  );
}