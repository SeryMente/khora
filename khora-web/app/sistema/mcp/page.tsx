// @l0 L0-002 §4 · @req MCP-REV-01/REQ-2
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { CUSTODIA_READ_SCOPES, DICTADO_MANUAL_SCOPE, MANUAL_MCP_SCOPES, MANUAL_MCP_DEFAULT_EXPIRY_SECONDS, SECONDS_PER_DAY, manualExpiryPolicy, manualExpiryPresets, validManualExpirySeconds, manualScopeLabel, hasCompleteManualAccess, completeManualAccessScopes } from "@/lib/mcp-access-policy";
import { recuperarLocal } from "@/lib/client/custodia-local";
import { subirAudioCustodiado } from "@/lib/client/subir-audio-custodia";
import { Check, ChevronDown, Clock3, Copy, KeyRound, RefreshCw, ShieldAlert, Trash2 } from "lucide-react";

interface RevocationInfo {
  generacion: number;
  ultimoTokenAt: string | null;
  error?: string;
}

interface ManualToken {
  id: string;
  token_prefix: string;
  scope: string;
  etiqueta: string;
  emitido_en: string;
  expira_en: string;
  ultimo_uso_en: string | null;
}

interface LocalCapture {
  sessionId: string; revisionId: string | null; at: number | null;
  mode: string; localParts: number; declaredParts: number; blocked: boolean;
}
const MCP_ENDPOINT = "https://khora-web.vercel.app/api/mcp";
const panelClass = "min-w-0 rounded-xl border border-khora-border bg-khora-surface p-4 sm:p-6";
const inputClass = "min-h-11 w-full min-w-0 rounded-lg border border-khora-border bg-khora-bg px-3 py-2 text-sm text-khora-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-khora-accent disabled:opacity-60";
const buttonClass = "min-h-11 rounded-lg border border-khora-border px-3 py-2 text-sm font-medium transition-colors hover:bg-khora-bg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-khora-accent disabled:cursor-not-allowed disabled:opacity-50";

function formatDate(value: string | null) {
  return value ? new Date(value).toLocaleString("es-MX") : "Nunca";
}

// The server still decides validity; these deadlines only keep the existing panel honest.
function expiryDeadline(expiresAt: string, serverNow: string): number {
  const reported = Date.parse(serverNow);
  return performance.now() + (Date.parse(expiresAt) - (Number.isFinite(reported) ? reported : Date.now()));
}
function atDeadline(deadline: number, onDue: () => void) {
  let timer: ReturnType<typeof setTimeout>;
  const arm = () => {
    const remaining = deadline - performance.now();
    if (remaining <= 0) onDue();
    else timer = setTimeout(arm, Math.min(remaining + 1, 2147483647));
  };
  arm();
  return () => clearTimeout(timer);
}

export default function PaginaMcpRevocacion() {
  const [info, setInfo] = useState<RevocationInfo | null>(null);
  const [tokens, setTokens] = useState<ManualToken[] | null>(null);
  const [nextExpiry, setNextExpiry] = useState<number | null>(null);
  const loadSequence = useRef(0);
  const [selectedScopes, setSelectedScopes] = useState<string[]>([...CUSTODIA_READ_SCOPES]);
  const [permissionsExpanded, setPermissionsExpanded] = useState(false);
  const [expiryPreset, setExpiryPreset] = useState(String(MANUAL_MCP_DEFAULT_EXPIRY_SECONDS));
  const [customDuration, setCustomDuration] = useState("5");
  const [durationUnit, setDurationUnit] = useState("60");
  const dictadoOnly = selectedScopes.includes(DICTADO_MANUAL_SCOPE);
  const completeAccess = hasCompleteManualAccess(selectedScopes);
  const scopeSummary = completeAccess ? "Acceso completo" : dictadoOnly ? "Solo registros de voz" : selectedScopes.length === 0 ? "Sin permisos" : "Acceso personalizado";
  const coreMissing = !dictadoOnly && !selectedScopes.includes("norm:turn") && selectedScopes.some(scope => scope === "runtime:read" || scope === "volcados:read");
  const expirySeconds = expiryPreset === "custom" ? Number(customDuration) * Number(durationUnit) : Number(expiryPreset);
  const validExpiry = validManualExpirySeconds(expirySeconds, dictadoOnly);
  const [label, setLabel] = useState("ChatGPT");
  const [issuedToken, setIssuedToken] = useState<{ id: string; token: string; bearer: string; expiresAt: string; deadline: number } | null>(null);
  const [cargando, setCargando] = useState(true);
  const [mensaje, setMensaje] = useState("");
  const [procesando, setProcesando] = useState(false);
  const [copiado, setCopiado] = useState("");
  const [localOwner,setLocalOwner] = useState("");
  const [localRows,setLocalRows] = useState<LocalCapture[]>([]);
  const [localPage,setLocalPage] = useState(0);
  const [localStatus,setLocalStatus] = useState("");
  const [localBusy,setLocalBusy] = useState(false);

  async function authenticatedOwner():Promise<string>{
    const response=await fetch("/api/dictado/checkpoint?bootstrap=1",{cache:"no-store",signal:AbortSignal.timeout(15000)});
    const body=await response.json();
    if(!response.ok||typeof body.owner!=="string"||!body.owner)throw new Error("owner_unavailable");
    return body.owner;
  }
  async function sha256(value: ArrayBuffer):Promise<string>{
    const digest=await crypto.subtle.digest("SHA-256",value);
    return [...new Uint8Array(digest)].map(b=>b.toString(16).padStart(2,"0")).join("");
  }
  // Deliberately not invoked on mount. Decrypted records never leave this browser during inventory.
  async function cargarInventarioLocal(){
    if(!confirm("Consultar únicamente el inventario de capturas cifradas de este navegador. No se enviará texto ni audio."))return;
    setLocalBusy(true);setLocalStatus("");setLocalRows([]);setLocalOwner("");
    try {
      const owner=await authenticatedOwner();
      const local=await recuperarLocal(owner,{permitirParcial:true});
      const incidents=local.incidencias??[];
      const blockedSessions=new Set(incidents.flatMap(i=>i.sessionId===null?[]:[i.sessionId]));
      const unknownIncident=incidents.some(i=>i.sessionId===null);
      const rows=new Map<string,LocalCapture>();
      for(const snap of local.snapshots){
        const limit=snap.corteAudio?.hastaParte??Number.POSITIVE_INFINITY;
        const declared=new Set(snap.audioPartes.map(p=>Number((p as any)?.parte)));
        const count=local.audios.filter(p=>p.sessionId===snap.sessionId&&(snap.corteAudio?p.part<=limit:declared.has(p.part))).length;
        rows.set(snap.sessionId+":"+snap.revisionId,{sessionId:snap.sessionId,revisionId:snap.revisionId,
          at:snap.clientAt,mode:snap.fuenteEntrada==="dialogo"?"dialogo":snap.mode??"desconocida",
          localParts:count,declaredParts:snap.audioPartes.length,blocked:unknownIncident||blockedSessions.has(snap.sessionId)});
      }
      // Audio without a pinned textual cut can be synchronized independently of a historical revision.
      for(const sessionId of new Set(local.audios.map(p=>p.sessionId))){
        rows.set(sessionId+":audio",{sessionId,revisionId:null,at:null,
          mode:"solo audio",localParts:local.audios.filter(p=>p.sessionId===sessionId).length,declaredParts:0,blocked:unknownIncident||blockedSessions.has(sessionId)});
      }
      // Show unreadable sessions even when no decrypted record remains visible.
      for(const sessionId of blockedSessions){
        if(![...rows.values()].some(r=>r.sessionId===sessionId))rows.set(sessionId+":blocked",{sessionId,revisionId:null,at:null,mode:"No legible",localParts:0,declaredParts:0,blocked:true});
      }
      setLocalOwner(owner);setLocalRows([...rows.values()].sort((a,b)=>(b.at??0)-(a.at??0)));setLocalPage(0);
      setLocalStatus(incidents.length?`Inventario parcial: ${incidents.length} registros no legibles. No se descartó contenido. ${unknownIncident?"Hay una identidad no resuelta; todas las selecciones quedan bloqueadas.":"Las selecciones afectadas quedan bloqueadas; las demás pueden sincronizarse."}`:"Inventario local leído. No acredita presencia remota, permisos físicos ni captura activa.");
    } catch {setLocalStatus("Inventario no disponible. No se ha descartado contenido.");}
    finally{setLocalBusy(false)}
  }
  async function sincronizarSeleccionLocal(item:LocalCapture){
    if(item.blocked){setLocalStatus("Esta selección tiene registros no legibles; no se modificó contenido. Reconsulta el inventario.");return;}
    if(!confirm("Sincronizar únicamente esta selección con Custodia, sin restaurar ni archivar. Se conservan las copias locales."))return;
    setLocalBusy(true);setLocalStatus("");
    try{
      const owner=await authenticatedOwner();
      if(owner!==localOwner)throw new Error("owner_changed");
      const local=await recuperarLocal(owner,{sessionId:item.sessionId});
      const snap=item.revisionId?local.snapshots.find(x=>x.sessionId===item.sessionId&&x.revisionId===item.revisionId):null;
      if(item.revisionId&&!snap)throw new Error("local_revision_changed");
      const response=await fetch("/api/dictado/checkpoint?sessionId="+encodeURIComponent(item.sessionId),{cache:"no-store",signal:AbortSignal.timeout(15000)});
      const data=await response.json();
      if(!response.ok||data.owner!==owner||data.sealed)throw new Error("remote_conflict");
      const remote=new Map<number,any>((Array.isArray(data.recovery?.audioPartes)?data.recovery.audioPartes:[])
        .filter((p:any)=>Number.isSafeInteger(p.parte)&&p.parte>0).map((p:any)=>[p.parte,p]));
      const selected=new Set<number>();
      for(const part of snap?.audioPartes??[]){
        const n=Number((part as any)?.parte);
        if(!Number.isSafeInteger(n)||n<1)throw new Error("invalid_manifest");
        if(n<=(snap?.corteAudio?.hastaParte??Number.POSITIVE_INFINITY))selected.add(n);
      }
      // A non-cut snapshot may not acquire unbound later audio. Audio-only selection is explicitly separate.
      const pending=local.audios.filter(p=>p.sessionId===item.sessionId&&(!snap||(snap.corteAudio?p.part<=snap.corteAudio.hastaParte:selected.has(p.part))))
        .sort((a,b)=>a.part-b.part);
      if(!snap&&!pending.length)throw new Error("local_parts_changed");
      for(const p of pending){
        const bytes=await p.blob.arrayBuffer();let digest:string;
        try{digest=await sha256(bytes)}finally{new Uint8Array(bytes).fill(0)}
        const existing=remote.get(p.part);
        if(existing){
          if(existing.verificado!==true||Number(existing.bytes)!==p.blob.size||String(existing.sha256).toLowerCase()!==digest)throw new Error("part_conflict");
        }else{
          const u=p.meta?.upload??{};
          const confirmed=await subirAudioCustodiado(item.sessionId,p.part,p.blob,{fuenteAudio:u.fuenteAudio,startMs:u.startMs,endMs:u.endMs,duracionMs:u.duracionMs});
          if(confirmed.parte!==p.part||confirmed.sha256.toLowerCase()!==digest||confirmed.bytes!==p.blob.size)throw new Error("part_not_verified");
          remote.set(p.part,confirmed);
        }
        selected.add(p.part);
        // No confirmarAudioLocal / cerrarSnapshotLocal: explicit synchronization preserves the local originals.
      }
      if(snap){
        // Complete a paired cut from verified remote parts, including parts already acknowledged in another tab.
        if(snap.corteAudio)for(let n=1;n<=snap.corteAudio.hastaParte;n++)selected.add(n);
        const audioPartes=[...selected].sort((a,b)=>a-b).map(n=>{
          const p=remote.get(n);
          if(!p||p.verificado!==true||!/^[a-f0-9]{64}$/i.test(String(p.sha256)))throw new Error("part_not_verified");
          const original=(snap.audioPartes as any[]).find(x=>Number(x?.parte)===n);
          if(original?.sha256&&String(original.sha256).toLowerCase()!==String(p.sha256).toLowerCase())throw new Error("part_conflict");
          return p;
        });
        // Non-cut revisions are submitted byte-for-semantics unchanged. A completed paired cut
        // gets a deterministic new revision id only when its original manifest was incomplete.
        let revision=snap;
        if(snap.corteAudio){
          if(audioPartes.length!==snap.corteAudio.hastaParte||Number(audioPartes.at(-1)?.end_ms)!==snap.corteAudio.finMs)throw new Error("cut_not_verified");
          const originalCount=snap.audioPartes.length;
          if(originalCount!==audioPartes.length){
            const canonicalParts=audioPartes.map(p=>({parte:Number(p.parte),url:String(p.url),bytes:Number(p.bytes),sha256:String(p.sha256).toLowerCase(),verificado:true,fuenteAudio:p.fuenteAudio,start_ms:Number(p.start_ms)||0,end_ms:Number(p.end_ms)||0,duracion_ms:Number(p.duracion_ms)||0}));
            const material=new TextEncoder().encode(JSON.stringify({sourceRevision:snap.revisionId,parts:canonicalParts}));
            const h=await sha256(material.buffer);material.fill(0);
            const hex=h.slice(0,12)+"8"+h.slice(13,16)+"a"+h.slice(17,32);
            const derived=hex.slice(0,8)+"-"+hex.slice(8,12)+"-"+hex.slice(12,16)+"-"+hex.slice(16,20)+"-"+hex.slice(20,32);
            revision={...snap,revisionId:derived,audioPartes:canonicalParts};
          }
        }
        const combined=snap.texto+(snap.parcial?"\n\n"+snap.parcial:"");
        const encoded=new TextEncoder().encode(combined);
        let expected:string;
        try{expected=await sha256(encoded.buffer)}finally{encoded.fill(0)}
        const saved=await fetch("/api/dictado/checkpoint",{method:"POST",headers:{"Content-Type":"application/json"},
          body:JSON.stringify(revision),signal:AbortSignal.timeout(15000)});
        const receipt=await saved.json();
        if(!saved.ok||receipt.sessionId!==item.sessionId||receipt.revisionId!==revision.revisionId||receipt.sha256!==expected)throw new Error("checkpoint_not_verified");
      }
      setLocalStatus("Selección sincronizada con confirmaciones de Custodia. Copias locales preservadas; una revisión derivada de corte incompleto no reemplaza la original. Verifica sesión y revisión por MCP.");
    }catch{
      setLocalStatus("Sincronización no confirmada completamente. Puede haber partes ya confirmadas; no se han borrado originales. Reconsulta antes de reintentar.");
    }finally{setLocalBusy(false)}
  }

  const cargarInfo = useCallback(async () => {
    const request = ++loadSequence.current;
    setCargando(true);
    try {
      const [revocationRes, tokenRes] = await Promise.all([
        fetch("/api/mcp/revocacion", { cache: "no-store" }),
        fetch("/api/mcp/manual-token", { cache: "no-store" }),
      ]);
      const revocationData = await revocationRes.json();
      const tokenData = await tokenRes.json();
      if (request !== loadSequence.current) return;
      const verifiedInfo = revocationRes.ok && Number.isSafeInteger(revocationData?.generacion) && revocationData.generacion >= 0;
      setInfo(verifiedInfo ? revocationData : null);
      if (tokenRes.ok && Array.isArray(tokenData.tokens)) {
        const active: ManualToken[] = tokenData.tokens;
        setTokens(active);
        setIssuedToken(current => current && active.some(t => t.id === current.id) ? current : null);
        const deadlines = active.map(t => expiryDeadline(t.expira_en, tokenData.server_now)).filter(Number.isFinite);
        // No periodic polling: refresh only at the next known expiration (minimum delay avoids a clock-skew loop).
        setNextExpiry(deadlines.length ? Math.max(performance.now() + 1000, Math.min(...deadlines)) : null);
      } else {
        setTokens(null);
        setNextExpiry(null);
      }
      if (!verifiedInfo || !tokenRes.ok || !Array.isArray(tokenData.tokens)) {
        setMensaje("Error al cargar el estado MCP.");
      }
    } catch (e) {
      if (request !== loadSequence.current) return;
      setInfo(null);
      setTokens(null);
      setNextExpiry(null);
      setMensaje("Error al cargar el estado MCP: " + String(e));
    } finally {
      if (request === loadSequence.current) setCargando(false);
    }
  }, []);

  useEffect(() => {
    void cargarInfo();
    const refreshVisible = () => { if (document.visibilityState === "visible") void cargarInfo(); };
    document.addEventListener("visibilitychange", refreshVisible);
    return () => {
      loadSequence.current++;
      document.removeEventListener("visibilitychange", refreshVisible);
    };
  }, [cargarInfo]);

  useEffect(() => {
    if (nextExpiry === null) return;
    return atDeadline(nextExpiry, () => { void cargarInfo(); });
  }, [nextExpiry, cargarInfo]);

  useEffect(() => {
    if (!issuedToken) return;
    return atDeadline(issuedToken.deadline, () => {
      setIssuedToken(current => current?.id === issuedToken.id ? null : current);
      setCopiado("");
    });
  }, [issuedToken]);

  function adaptExpiryToProfile(nextDictado: boolean) {
    // Never extend an existing short lifetime when changing scopes.
    const max = manualExpiryPolicy(nextDictado).max_seconds;
    if (expirySeconds > max) {
      setExpiryPreset(String(max));
      setMensaje("Vigencia ajustada al máximo de 24 horas del acceso restringido a registros de voz.");
    } else if (expiryPreset !== "custom" && !manualExpiryPresets(nextDictado).some(p => p.seconds === expirySeconds)) {
      setCustomDuration(String(expirySeconds));
      setDurationUnit("1");
      setExpiryPreset("custom");
    }
  }

  function toggleScope(scope: string) {
    if (scope === DICTADO_MANUAL_SCOPE) {
      adaptExpiryToProfile(!dictadoOnly);
      setSelectedScopes(current => current.includes(scope) ? [] : [scope]);
      return;
    }
    if (dictadoOnly) adaptExpiryToProfile(false);
    setSelectedScopes(current => current.includes(scope)
      ? current.filter(item => item !== scope)
      : [...current.filter(item => item !== DICTADO_MANUAL_SCOPE), scope]);
  }

  function seleccionarAccesoCompleto() {
    if (dictadoOnly) adaptExpiryToProfile(false);
    setSelectedScopes(completeManualAccessScopes());
    setPermissionsExpanded(false);
  }

  async function copiar(text: string, tipo: string) {
    if (!issuedToken || performance.now() >= issuedToken.deadline) {
      setIssuedToken(null);
      setMensaje("El token ya caducó; no se copió.");
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      setCopiado(tipo);
      window.setTimeout(() => setCopiado(""), 1800);
    } catch {
      setMensaje("No se pudo copiar al portapapeles.");
    }
  }

  async function generarToken() {
    if (selectedScopes.length === 0) {
      setMensaje("Selecciona al menos un permiso.");
      return;
    }

    if (!validExpiry) {
      setMensaje("Introduce una duración válida dentro del límite de este perfil.");
      return;
    }
    setProcesando(true);
    setMensaje("Generando Bearer Token manual...");
    setIssuedToken(null);
    try {
      const res = await fetch("/api/mcp/manual-token", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scopes: selectedScopes,
          expires_in_seconds: expirySeconds,
          etiqueta: label,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMensaje("Error: " + String(data.error || res.status));
      } else {
        const deadline = expiryDeadline(data.expires_at, data.server_now);
        if (typeof data.id !== "string" || !Number.isFinite(deadline)) {
          throw new Error("Emisión sin comprobante válido");
        }
        setIssuedToken({
          id: data.id,
          token: data.token,
          bearer: data.bearer,
          expiresAt: data.expires_at,
          deadline,
        });
        setMensaje("Token generado. KHORA no conservará el secreto en claro.");
        await cargarInfo();
      }
    } catch (e) {
      setMensaje("No se confirmó la emisión. Revisa los tokens activos antes de repetir.");
      await cargarInfo();
    } finally {
      setProcesando(false);
    }
  }

  async function revocarToken(id: string) {
    if (!confirm("¿Revocar este Bearer Token manual? Dejará de funcionar inmediatamente.")) return;

    setProcesando(true);
    try {
      const res = await fetch("/api/mcp/manual-token", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMensaje("Error al revocar token: " + String(data.error || res.status));
      } else {
        setMensaje("Token manual revocado.");
        setIssuedToken(current => current?.id === id ? null : current);
        await cargarInfo();
      }
    } catch (e) {
      setMensaje("Error al revocar token: " + String(e));
    } finally {
      setProcesando(false);
    }
  }

  async function revocarAcceso() {
    if (!confirm("¿Está seguro de que desea revocar el acceso MCP? Todos los tokens MCP activos dejarán de funcionar de inmediato.")) {
      return;
    }

    setProcesando(true);
    setMensaje("Revocando accesos...");
    try {
      const res = await fetch("/api/mcp/revocacion", { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        setMensaje("Error: " + String(data.error || res.status));
      } else {
        setIssuedToken(null);
        setMensaje("Acceso revocado. OAuth y Bearer manuales quedan invalidados.");
        await cargarInfo();
      }
    } catch (e) {
      setMensaje("Error al revocar: " + String(e));
    } finally {
      setProcesando(false);
    }
  }

  return (
    <div className="w-full min-w-0 bg-khora-bg px-3 pb-28 pt-5 font-sans text-khora-ink sm:px-6 sm:pt-8">
      <div className="mx-auto w-full max-w-4xl space-y-4 sm:space-y-5">
        <header className="flex flex-wrap items-start justify-between gap-4 pb-1">
          <div className="flex min-w-0 items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-khora-border bg-khora-surface">
              <KeyRound size={23} strokeWidth={1.75} aria-hidden="true" className="text-khora-accent" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-medium uppercase tracking-widest opacity-65">Seguridad · Cora</p>
              <h1 className="mt-1 text-xl font-semibold tracking-tight sm:text-2xl">Control MCP &amp; Revocación</h1>
              <p className="mt-1 max-w-xl text-sm leading-relaxed opacity-75">Un catálogo común. Administra las credenciales de conexión y los permisos de cada cliente.</p>
            </div>
          </div>
          <button type="button" onClick={cargarInfo} disabled={cargando || procesando}
            className={buttonClass + " inline-flex shrink-0 items-center gap-2"}>
            <RefreshCw size={16} aria-hidden="true" /> Actualizar estado
          </button>
        </header>

        <section aria-label="Estado de acceso" className={panelClass + " !p-0"}>
          <dl className="grid grid-cols-1 divide-y divide-khora-border sm:grid-cols-3 sm:divide-x sm:divide-y-0">
            <div className="min-w-0 px-4 py-4">
              <dt className="text-xs font-medium opacity-70">Generación de seguridad</dt>
              <dd className="mt-1 text-sm font-semibold tabular-nums">{cargando ? "Consultando…" : info ? "#" + info.generacion : "Sin confirmar"}</dd>
            </div>
            <div className="min-w-0 px-4 py-4">
              <dt className="text-xs font-medium opacity-70">Tokens manuales activos</dt>
              <dd className="mt-1 text-sm font-semibold tabular-nums">{cargando ? "Consultando…" : tokens === null ? "Sin confirmar" : tokens.length}</dd>
            </div>
            <div className="min-w-0 px-4 py-4">
              <dt className="text-xs font-medium opacity-70">Último refresh OAuth</dt>
              <dd className="mt-1 break-words text-sm font-medium">{cargando ? "Consultando…" : info ? formatDate(info.ultimoTokenAt) : "Sin confirmar"}</dd>
            </div>
          </dl>
        </section>

        {mensaje && (
          <div role="status" className="flex items-start gap-3 rounded-lg border border-khora-border bg-khora-surface p-3 text-sm leading-relaxed">
            <span className="min-w-0 break-words">{mensaje}</span>
          </div>
        )}

        <section aria-labelledby="mcp-issue-heading" className={panelClass + " space-y-5"}>
          <div>
            <h2 id="mcp-issue-heading" className="text-lg font-semibold">Generar token manual</h2>
            <p className="mt-1 text-sm leading-relaxed opacity-75">Alternativa a OAuth. El secreto se muestra una sola vez; Cora solo conserva su hash.</p>
          </div>
          <div className="rounded-lg border border-khora-border bg-khora-bg px-3 py-3">
            <div className="text-xs font-medium opacity-75">Endpoint MCP</div>
            <code className="mt-1 block break-all text-xs sm:text-sm">{MCP_ENDPOINT}</code>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="min-w-0 space-y-1.5">
              <span className="block text-sm font-medium">Etiqueta del cliente</span>
              <input value={label} disabled={procesando || cargando}
                onChange={(event) => setLabel(event.target.value)} maxLength={80}
                placeholder="P. ej. ChatGPT" className={inputClass} />
            </label>
            <label className="min-w-0 space-y-1.5">
              <span className="block text-sm font-medium">Vigencia del token</span>
              <select aria-label="Vigencia del token" value={expiryPreset} disabled={procesando || cargando}
                onChange={(event) => setExpiryPreset(event.target.value)} className={inputClass}>
                {manualExpiryPresets(dictadoOnly).map(preset => <option key={preset.seconds} value={String(preset.seconds)}>{preset.label}</option>)}
                <option value="custom">Personalizada</option>
              </select>
            </label>
          </div>
          {expiryPreset === "custom" && (
            <div className="space-y-2 rounded-lg border border-khora-border bg-khora-bg p-3 sm:p-4">
              <div className="grid grid-cols-2 gap-3">
                <label className="min-w-0 space-y-1.5">
                  <span className="block text-sm font-medium">Duración</span>
                  <input aria-label="Duración personalizada" type="number" min={1} step={1} disabled={procesando || cargando}
                    value={customDuration} onChange={event => setCustomDuration(event.target.value)}
                    aria-invalid={!validExpiry} aria-describedby="mcp-duration-help" className={inputClass} />
                </label>
                <label className="min-w-0 space-y-1.5">
                  <span className="block text-sm font-medium">Unidad</span>
                  <select aria-label="Unidad de duración" disabled={procesando || cargando} value={durationUnit}
                    onChange={event => setDurationUnit(event.target.value)} className={inputClass}>
                    <option value="1">Segundos</option><option value="60">Minutos</option>
                    <option value="3600">Horas</option><option value={String(SECONDS_PER_DAY)}>Días</option>
                  </select>
                </label>
              </div>
              <p id="mcp-duration-help" className="text-xs leading-relaxed opacity-80" role={validExpiry ? undefined : "alert"}>
                {validExpiry ? "Duración exacta: " + expirySeconds + " s." : "Duración no válida. Máximo: " + (dictadoOnly ? "24 horas." : "365 días.")}
              </p>
            </div>
          )}

          <fieldset className="min-w-0 space-y-3">
            <legend className="mb-2 text-sm font-semibold">Acceso al catálogo común</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              <button type="button" onClick={seleccionarAccesoCompleto} aria-pressed={completeAccess}
                disabled={procesando || cargando || completeAccess}
                className={"min-h-24 min-w-0 rounded-lg border p-3 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-khora-accent disabled:cursor-default " + (completeAccess ? "border-khora-accent bg-khora-bg" : "border-khora-border hover:bg-khora-bg")}>
                <span className="flex items-center justify-between gap-2 text-sm font-semibold">
                  Acceso completo {completeAccess && <Check size={18} aria-hidden="true" className="shrink-0" />}
                </span>
                <span className="mt-1 block text-xs leading-relaxed opacity-80">Todas las capacidades generales del propietario, incluida la operación de agentes externos.</span>
              </button>
              <button type="button" onClick={() => setPermissionsExpanded(value => !value)}
                aria-expanded={permissionsExpanded} aria-controls="mcp-custom-permissions" disabled={procesando || cargando}
                className={"min-h-24 min-w-0 rounded-lg border p-3 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-khora-accent disabled:opacity-60 " + (!completeAccess ? "border-khora-accent bg-khora-bg" : "border-khora-border hover:bg-khora-bg")}>
                <span className="flex items-center justify-between gap-2 text-sm font-semibold">
                  Personalizar permisos <ChevronDown size={18} aria-hidden="true" className={"shrink-0 transition-transform " + (permissionsExpanded ? "rotate-180" : "")} />
                </span>
                <span className="mt-1 block text-xs leading-relaxed opacity-80">Limita el acceso a las capacidades que necesita el cliente.</span>
              </button>
            </div>
            <div id="mcp-custom-permissions" hidden={!permissionsExpanded} className="space-y-3 rounded-lg border border-khora-border bg-khora-bg p-3 sm:p-4">
              <div className="grid gap-2 sm:grid-cols-2">
                {MANUAL_MCP_SCOPES.filter(scope => scope !== DICTADO_MANUAL_SCOPE).map((scope) => (
                  <label key={scope} className={"flex min-h-12 min-w-0 cursor-pointer items-center gap-3 rounded-md border px-3 py-2 text-sm " + (selectedScopes.includes(scope) ? "border-khora-accent" : "border-khora-border")}>
                    <input type="checkbox" checked={selectedScopes.includes(scope)} disabled={procesando || cargando}
                      onChange={() => toggleScope(scope)} className="size-4 shrink-0 accent-khora-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-khora-accent" />
                    <span className="min-w-0 break-words">{manualScopeLabel(scope)}</span>
                  </label>
                ))}
              </div>
              <label className={"flex min-h-12 min-w-0 cursor-pointer items-center gap-3 rounded-md border px-3 py-2 text-sm " + (dictadoOnly ? "border-khora-accent" : "border-khora-border")}>
                <input type="checkbox" checked={dictadoOnly} disabled={procesando || cargando} onChange={() => toggleScope(DICTADO_MANUAL_SCOPE)}
                  className="size-4 shrink-0 accent-khora-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-khora-accent" />
                <span className="min-w-0"><span className="block font-medium">{manualScopeLabel(DICTADO_MANUAL_SCOPE)}</span><span className="block text-xs opacity-75">Exclusivo, no combinable. Hasta 24 horas.</span></span>
              </label>
              <p className="text-xs leading-relaxed opacity-75">Consulta integral incluye extractos, texto, audio y revisión de interfaz. Estado y consulta integral necesitan también el ciclo de verificación.</p>
            </div>
            <div role="status" aria-label="Resumen de permisos" className="space-y-1 rounded-lg border border-khora-border px-3 py-3 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                <span className="font-semibold">{scopeSummary}</span>
                <span className="text-xs tabular-nums opacity-80">{dictadoOnly ? "1 permiso exclusivo" : selectedScopes.length + " de " + completeManualAccessScopes().length + " capacidades generales"}</span>
              </div>
              {!completeAccess && selectedScopes.length > 0 && <p className="break-words text-xs leading-relaxed opacity-80">{selectedScopes.map(manualScopeLabel).join(" · ")}</p>}
              {coreMissing && <p className="text-xs leading-relaxed">Falta el ciclo de verificación para utilizar estado y consulta integral. No se añadirá automáticamente.</p>}
              {completeAccess && <p className="text-xs leading-relaxed opacity-80">Incluye escritura de agentes externos y aprobación de planes; se mantienen las comprobaciones de identidad y acceso a recursos.</p>}
            </div>
          </fieldset>

          <button type="button" onClick={generarToken}
            disabled={procesando || cargando || selectedScopes.length === 0 || !validExpiry}
            className="flex min-h-12 w-full items-center justify-center gap-2 rounded-lg bg-khora-accent px-4 py-3 text-sm font-semibold text-black transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-khora-accent disabled:cursor-not-allowed disabled:opacity-50">
            <KeyRound size={17} aria-hidden="true" /> {procesando ? "Procesando…" : "Generar Bearer Token Manual"}
          </button>

          {issuedToken && (
            <div
              className="min-w-0 space-y-3 rounded-lg border border-khora-accent bg-khora-bg p-4"
            >
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-semibold">Secreto recién generado</div>
                  <div className="mt-1 text-xs leading-relaxed opacity-85">
                    Se muestra ahora y no volverá a mostrarse desde KHORA.
                  </div>
                </div>
                <Check size={20} aria-hidden="true" className="shrink-0 text-khora-ink" />
              </div>

              <code className="block break-all rounded-md border border-khora-border p-3 text-xs">
                {issuedToken.token}
              </code>

              <div className="grid gap-2 sm:grid-cols-2">
                <button
                  onClick={() => copiar(issuedToken.token, "token")}
                  type="button"
                  className={buttonClass + " flex items-center justify-center gap-2"}
                >
                  <Copy size={15} /> {copiado === "token" ? "Copiado" : "Copiar token"}
                </button>
                <button
                  onClick={() => copiar(issuedToken.bearer, "bearer")}
                  type="button"
                  className={buttonClass + " flex items-center justify-center gap-2"}
                >
                  <Copy size={15} /> {copiado === "bearer" ? "Copiado" : "Copiar Bearer"}
                </button>
              </div>

              <div className="space-y-1 text-xs leading-relaxed opacity-85">
                <div className="flex flex-wrap items-center gap-1.5"><Clock3 size={14} aria-hidden="true" /> Caduca: {formatDate(issuedToken.expiresAt)}</div>
                <div className="mt-1">
                  En una plataforma que tenga un campo específico &quot;Bearer Token&quot;, pega <strong>solo el token</strong>. Usa &quot;Bearer ...&quot; cuando pida la cabecera completa.
                </div>
              </div>
            </div>
          )}
        </section>

        <section className={panelClass + " space-y-3"}>
          <h2 className="text-base font-semibold">Recuperación local</h2>
          <p className="text-sm leading-relaxed opacity-75">El MCP remoto no puede abrir IndexedDB. Consulta el inventario de este navegador bajo consentimiento. La sincronización es una acción independiente del usuario autenticado; el acceso MCP a registros de voz sigue siendo solo lectura.</p>
          <button type="button" onClick={cargarInventarioLocal} disabled={localBusy||cargando} className={buttonClass}>
            {localBusy?"Procesando…":"Consultar inventario local"}
          </button>
          {localStatus&&<p role="status" className="text-xs">{localStatus}</p>}
          {localRows.length>0&&<>
            <p className="text-xs opacity-70">{localRows.length} revisiones o sesiones con audio local. No se muestran textos ni claves.</p>
            <div className="space-y-2">
              {localRows.slice(localPage*20,localPage*20+20).map(item=><div key={item.sessionId+":"+item.revisionId} className="min-w-0 space-y-2 rounded-md border border-khora-border p-3 text-xs">
                <div>{item.mode} · {item.at===null?"Fecha local no registrada":formatDate(new Date(item.at).toISOString())} · {item.localParts} partes locales</div>
                {item.blocked?<p>Registros no legibles: selección bloqueada, originales preservados.</p>:item.revisionId===null&&<p>Audio independiente de una revisión textual; sincroniza partes de la sesión, no modifica el texto.</p>}
                <code className="block break-all">Sesión: {item.sessionId}</code>
                <code className="block break-all">Revisión: {item.revisionId??"Sin checkpoint textual"}</code>
                <button type="button" className={buttonClass} disabled={localBusy||item.blocked} onClick={()=>sincronizarSeleccionLocal(item)}>Sincronizar selección</button>
              </div>)}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" className={buttonClass} disabled={localBusy||localPage===0} onClick={()=>setLocalPage(n=>n-1)}>Anterior</button>
              <span className="text-xs">{localPage+1} / {Math.ceil(localRows.length/20)}</span>
              <button type="button" className={buttonClass} disabled={localBusy||(localPage+1)*20>=localRows.length} onClick={()=>setLocalPage(n=>n+1)}>Siguiente</button>
              <button type="button" className={buttonClass} disabled={localBusy} onClick={()=>{setLocalRows([]);setLocalOwner("");setLocalStatus("");}}>Cerrar inventario</button>
            </div>
          </>}
        </section>
        <section aria-labelledby="mcp-active-heading" className={panelClass + " space-y-3"}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="mcp-active-heading" className="text-base font-semibold">Tokens manuales activos</h2>
            <span className="text-xs opacity-60">{cargando ? "Consultando..." : tokens === null ? "Sin confirmar" : `${tokens.length} activos`}</span>
          </div>

          {tokens === null ? (
            <div className="rounded-lg border border-khora-border bg-khora-bg p-4 text-sm opacity-80">
              {cargando ? "Consultando tokens..." : "No se pudo confirmar qué tokens siguen activos."}
            </div>
          ) : tokens.length === 0 ? (
            <div className="rounded-lg border border-khora-border bg-khora-bg p-4 text-sm opacity-80">
              No hay tokens manuales activos en la generación actual.
            </div>
          ) : (
            <div className="space-y-2">
              {tokens.map((token) => (
                <div
                  key={token.id}
                  className="flex min-w-0 flex-col gap-3 rounded-lg border border-khora-border bg-khora-bg p-3 sm:flex-row sm:items-start"
                >
                  <div className="flex-1 min-w-0">
                    <div className="break-words text-sm font-semibold">{token.etiqueta}</div>
                    <code className="block break-all text-xs opacity-75">{token.token_prefix}…</code>
                    <p className="mt-2 break-words text-xs leading-relaxed opacity-85">{hasCompleteManualAccess(token.scope.split(/\s+/).filter(Boolean)) ? "Acceso completo" : token.scope.split(/\s+/).filter(Boolean).map(manualScopeLabel).join(" · ")}</p>
                    <p className="mt-1 text-xs leading-relaxed opacity-75">Caduca: {formatDate(token.expira_en)} · Último uso: {formatDate(token.ultimo_uso_en)}</p>
                  </div>
                  <button
                    onClick={() => revocarToken(token.id)}
                    disabled={procesando || cargando}
                    type="button" aria-label={"Revocar token " + token.etiqueta}
                    className={buttonClass + " flex shrink-0 items-center justify-center gap-2"}
                  >
                    <Trash2 size={14} /> Revocar
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        <section aria-labelledby="mcp-revoke-heading" className={panelClass + " space-y-3"}>
          <div className="flex items-center gap-2"><ShieldAlert size={20} aria-hidden="true" /><h2 id="mcp-revoke-heading" className="text-base font-semibold">Revocación global</h2></div>
          <p className="text-sm leading-relaxed opacity-80">Invalida todos los tokens OAuth y Bearer manuales de esta cuenta. Esta acción es independiente de la revocación individual.</p>

          <button
            onClick={revocarAcceso}
            disabled={procesando || cargando}
            type="button" className="flex min-h-12 w-full items-center justify-center gap-2 rounded-lg border border-red-500 px-4 py-3 text-sm font-semibold text-khora-ink transition-colors hover:bg-red-700 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-500 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
          >
            <ShieldAlert size={20} strokeWidth={1.75} />
            <span>Revocar todo el acceso MCP</span>
          </button>
        </section>

        <div className="flex flex-wrap items-center justify-end gap-3 py-2">
          <a href="/sistema/custodia" className="inline-flex min-h-11 items-center text-sm font-medium text-khora-ink underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-khora-accent">
            Volver a Registros de Custodia
          </a>
        </div>
      </div>
    </div>
  );
}
