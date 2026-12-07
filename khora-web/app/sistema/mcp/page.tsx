// @l0 L0-002 §4 · @req MCP-REV-01/REQ-2
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { CUSTODIA_READ_SCOPES, DICTADO_MANUAL_SCOPE, MANUAL_MCP_SCOPES, MANUAL_MCP_DEFAULT_EXPIRY_SECONDS, SECONDS_PER_DAY, manualExpiryPolicy, manualExpiryPresets, validManualExpirySeconds, manualScopeLabel, hasCompleteManualAccess, completeManualAccessScopes } from "@/lib/mcp-access-policy";
import { recuperarLocal } from "@/lib/client/custodia-local";
import { subirAudioCustodiado } from "@/lib/client/subir-audio-custodia";
import { Check, Clock3, Copy, KeyRound, RefreshCw, ShieldAlert, Trash2 } from "lucide-react";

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
  mode: string; localParts: number; declaredParts: number;
}
const MCP_ENDPOINT = "https://khora-web.vercel.app/api/mcp";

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
  const [expiryPreset, setExpiryPreset] = useState(String(MANUAL_MCP_DEFAULT_EXPIRY_SECONDS));
  const [customDuration, setCustomDuration] = useState("5");
  const [durationUnit, setDurationUnit] = useState("60");
  const dictadoOnly = selectedScopes.includes(DICTADO_MANUAL_SCOPE);
  const completeAccess = hasCompleteManualAccess(selectedScopes);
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
      const local=await recuperarLocal(owner);
      const rows=new Map<string,LocalCapture>();
      for(const snap of local.snapshots){
        const limit=snap.corteAudio?.hastaParte??Number.POSITIVE_INFINITY;
        const declared=new Set(snap.audioPartes.map(p=>Number((p as any)?.parte)));
        const count=local.audios.filter(p=>p.sessionId===snap.sessionId&&(snap.corteAudio?p.part<=limit:declared.has(p.part))).length;
        rows.set(snap.sessionId+":"+snap.revisionId,{sessionId:snap.sessionId,revisionId:snap.revisionId,
          at:snap.clientAt,mode:snap.fuenteEntrada==="dialogo"?"dialogo":snap.mode??"desconocida",
          localParts:count,declaredParts:snap.audioPartes.length});
      }
      // Audio without a pinned textual cut can be synchronized independently of a historical revision.
      for(const sessionId of new Set(local.audios.map(p=>p.sessionId))){
        rows.set(sessionId+":audio",{sessionId,revisionId:null,at:null,
          mode:"solo audio",localParts:local.audios.filter(p=>p.sessionId===sessionId).length,declaredParts:0});
      }
      setLocalOwner(owner);setLocalRows([...rows.values()].sort((a,b)=>(b.at??0)-(a.at??0)));setLocalPage(0);
      setLocalStatus("Inventario local leído. No acredita presencia remota, permisos físicos ni captura activa.");
    } catch {setLocalStatus("Inventario no disponible. No se ha descartado contenido.");}
    finally{setLocalBusy(false)}
  }
  async function sincronizarSeleccionLocal(item:LocalCapture){
    if(!confirm("Sincronizar únicamente esta selección con Custodia, sin restaurar ni archivar. Se conservan las copias locales."))return;
    setLocalBusy(true);setLocalStatus("");
    try{
      const owner=await authenticatedOwner();
      if(owner!==localOwner)throw new Error("owner_changed");
      const local=await recuperarLocal(owner);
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
      setInfo(revocationData);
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
      if (!revocationRes.ok || !tokenRes.ok || !Array.isArray(tokenData.tokens)) {
        setMensaje("Error al cargar el estado MCP.");
      }
    } catch (e) {
      if (request !== loadSequence.current) return;
      setInfo({ generacion: 1, ultimoTokenAt: null, error: String(e) });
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
      setMensaje("Selecciona al menos un scope.");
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
    <div
      style={{
        backgroundColor: "var(--khora-bg)",
        color: "var(--khora-ink)",
        paddingBottom: "6rem",
      }}
      className="w-full flex flex-col items-center justify-center p-4 py-12 font-mono"
    >
      <div
        style={{
          backgroundColor: "var(--khora-surface)",
          borderColor: "var(--khora-border)",
          borderWidth: "1px",
          borderStyle: "solid",
        }}
        className="w-full max-w-3xl p-6 space-y-6 shadow-sm rounded-none"
      >
        <div className="flex flex-col items-center space-y-2 text-center">
          <KeyRound size={32} strokeWidth={1.75} style={{ color: "var(--khora-accent)" }} />
          <h1 style={{ color: "var(--khora-ink)" }} className="text-2xl font-bold uppercase tracking-wider">
            Control MCP & Revocación
          </h1>
          <p className="text-xs opacity-70">
            Administra OAuth y Bearer Tokens manuales para las capacidades de Cora/KHORA.
          </p>
        </div>

        <div
          style={{
            backgroundColor: "var(--khora-bg)",
            borderColor: "var(--khora-border)",
            borderWidth: "1px",
            borderStyle: "solid",
          }}
          className="p-4 space-y-4"
        >
          <div className="flex items-center gap-3">
            <ShieldAlert size={32} strokeWidth={1.75} style={{ color: "var(--khora-accent)" }} />
            <div className="flex-1">
              <span className="text-xs uppercase opacity-60 block">Generación de Seguridad</span>
              <span className="font-bold text-base">
                {cargando ? "Cargando..." : `Generación #${info?.generacion ?? 1}`}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3 pt-3 border-t" style={{ borderColor: "var(--khora-border)" }}>
            <Clock3 size={32} strokeWidth={1.75} style={{ color: "var(--khora-accent)" }} />
            <div className="flex-1">
              <span className="text-xs uppercase opacity-60 block">Último Refresh Token OAuth</span>
              <span className="font-mono text-xs">{cargando ? "Cargando..." : formatDate(info?.ultimoTokenAt ?? null)}</span>
            </div>
          </div>
        </div>

        <section className="space-y-4 border-t pt-5" style={{ borderColor: "var(--khora-border)" }}>
          <div>
            <h2 className="text-sm font-bold uppercase tracking-wider">Bearer Token manual</h2>
            <p className="text-xs opacity-70 mt-1">
              Alternativa opcional a OAuth. KHORA genera el secreto, conserva únicamente su hash y lo revoca por token o por generación global.
            </p>
          </div>

          <div className="grid gap-3 md:grid-cols-[1fr_auto]">
            <input
              value={label}
              disabled={procesando || cargando}
              onChange={(event) => setLabel(event.target.value)}
              maxLength={80}
              placeholder="Etiqueta (p. ej. ChatGPT)"
              className="w-full p-3 text-sm border bg-transparent"
              style={{ borderColor: "var(--khora-border)", color: "var(--khora-ink)" }}
            />
            <select
              aria-label="Vigencia del token"
              value={expiryPreset}
              disabled={procesando || cargando}
              onChange={(event) => setExpiryPreset(event.target.value)}
              className="p-3 text-sm border bg-transparent"
              style={{ borderColor: "var(--khora-border)", color: "var(--khora-ink)" }}
            >
              {manualExpiryPresets(dictadoOnly).map(preset => <option key={preset.seconds} value={String(preset.seconds)}>{preset.label}</option>)}
              <option value="custom">Personalizada</option>
            </select>
          </div>
          {expiryPreset === "custom" && (
            <div className="space-y-1">
              <div className="grid grid-cols-[1fr_auto] gap-2">
                <input aria-label="Duración personalizada" type="number" min={1} step={1} disabled={procesando || cargando}
                  value={customDuration} onChange={event => setCustomDuration(event.target.value)}
                  className="w-full p-3 text-sm border bg-transparent" style={{ borderColor: "var(--khora-border)" }} />
                <select aria-label="Unidad de duración" disabled={procesando || cargando} value={durationUnit} onChange={event => setDurationUnit(event.target.value)}
                  className="p-3 text-sm border bg-transparent" style={{ borderColor: "var(--khora-border)" }}>
                  <option value="1">Segundos</option><option value="60">Minutos</option>
                  <option value="3600">Horas</option><option value={String(SECONDS_PER_DAY)}>Días</option>
                </select>
              </div>
              <p className="text-xs opacity-70" role={validExpiry ? undefined : "alert"}>
                {validExpiry ? "Duración exacta: " + expirySeconds + " s." : "Duración no válida. Máximo: " + (dictadoOnly ? "24 horas." : "365 días.")}
              </p>
            </div>
          )}

          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs uppercase opacity-60">Acceso al catálogo común</span>
              <span className="text-xs" role="status">{completeAccess ? "Acceso completo seleccionado" : selectedScopes.length === 0 ? "Sin permisos" : "Acceso personalizado"}</span>
            </div>
            <button type="button" onClick={seleccionarAccesoCompleto}
              disabled={procesando || cargando || completeAccess}
              className="w-full p-3 border text-sm font-bold text-left disabled:opacity-60"
              style={{ borderColor: "var(--khora-border)" }}>
              Seleccionar acceso completo
            </button>
            <p className="text-xs opacity-70">Solicita todas las capacidades generales del propietario, incluidas operaciones de agentes externos y aprobación de planes. No omite controles de identidad, permisos sobre recursos ni revocación.</p>
            <details className="space-y-2">
              <summary className="text-xs font-bold cursor-pointer">Personalizar permisos</summary>
              <div className="grid gap-2 sm:grid-cols-2">
                {MANUAL_MCP_SCOPES.map((scope) => (
                  <label
                    key={scope}
                    className="flex items-center gap-2 p-3 border text-xs cursor-pointer"
                    style={{ borderColor: "var(--khora-border)" }}
                  >
                    <input
                      type="checkbox"
                      checked={selectedScopes.includes(scope)}
                      disabled={procesando || cargando}
                      onChange={() => toggleScope(scope)}
                    />
                    <span>{manualScopeLabel(scope)}</span>
                  </label>
                ))}
              </div>
              <p className="text-xs opacity-70">El acceso exclusivo a registros de voz no es combinable y caduca en un máximo de 24 horas. Consulta integral de registros incluye extractos, texto, audio y revisión de interfaz. Estado y consulta integral requieren también el ciclo de verificación.</p>
            </details>
          </div>

          <button
            onClick={generarToken}
            disabled={procesando || cargando || selectedScopes.length === 0 || !validExpiry}
            className="w-full p-3 font-bold uppercase text-sm tracking-widest text-white border transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            style={{ backgroundColor: "var(--khora-accent)", borderColor: "var(--khora-accent)" }}
          >
            {procesando ? "Generando..." : "Generar Bearer Token Manual"}
          </button>

          {issuedToken && (
            <div
              className="space-y-3 p-4 border"
              style={{ borderColor: "var(--khora-accent)", backgroundColor: "var(--khora-bg)" }}
            >
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="text-xs uppercase opacity-60">Secreto recién generado</div>
                  <div className="text-xs mt-1 text-amber-300">
                    Se muestra ahora y no volverá a mostrarse desde KHORA.
                  </div>
                </div>
                <Check size={20} className="text-emerald-400" />
              </div>

              <code className="block p-3 text-xs break-all border" style={{ borderColor: "var(--khora-border)" }}>
                {issuedToken.token}
              </code>

              <div className="grid gap-2 sm:grid-cols-2">
                <button
                  onClick={() => copiar(issuedToken.token, "token")}
                  className="p-3 border text-xs font-bold uppercase flex items-center justify-center gap-2"
                  style={{ borderColor: "var(--khora-border)" }}
                >
                  <Copy size={15} /> {copiado === "token" ? "Copiado" : "Copiar token"}
                </button>
                <button
                  onClick={() => copiar(issuedToken.bearer, "bearer")}
                  className="p-3 border text-xs font-bold uppercase flex items-center justify-center gap-2"
                  style={{ borderColor: "var(--khora-border)" }}
                >
                  <Copy size={15} /> {copiado === "bearer" ? "Copiado" : "Copiar Bearer"}
                </button>
              </div>

              <div className="text-xs opacity-70">
                <div>Endpoint MCP:</div>
                <code className="break-all">{MCP_ENDPOINT}</code>
                <div className="mt-1">Caduca: {formatDate(issuedToken.expiresAt)}</div>
                <div className="mt-1">
                  En una plataforma que tenga un campo específico &quot;Bearer Token&quot;, pega <strong>solo el token</strong>. Usa &quot;Bearer ...&quot; cuando pida la cabecera completa.
                </div>
              </div>
            </div>
          )}
        </section>

        <section className="space-y-3 border-t pt-5" style={{ borderColor: "var(--khora-border)" }}>
          <h2 className="text-sm font-bold uppercase tracking-wider">Dictado · Recuperación local</h2>
          <p className="text-xs opacity-70">El MCP remoto no puede abrir IndexedDB. Consulta el inventario de este navegador bajo consentimiento. La sincronización es una acción independiente del usuario autenticado, por el contrato de Custodia; el token Dictado sigue siendo solo lectura.</p>
          <button type="button" onClick={cargarInventarioLocal} disabled={localBusy||cargando} className="p-3 border text-xs font-bold uppercase">
            {localBusy?"Procesando…":"Consultar inventario local"}
          </button>
          {localStatus&&<p role="status" className="text-xs">{localStatus}</p>}
          {localRows.length>0&&<>
            <p className="text-xs opacity-70">{localRows.length} revisiones o sesiones con audio local. No se muestran textos ni claves.</p>
            <div className="space-y-2">
              {localRows.slice(localPage*20,localPage*20+20).map(item=><div key={item.sessionId+":"+item.revisionId} className="border p-3 space-y-1 text-xs">
                <div>{item.mode} · {item.at===null?"Fecha local no registrada":formatDate(new Date(item.at).toISOString())} · {item.localParts} partes locales</div>
                {item.revisionId===null&&<p>Audio independiente de una revisión textual; sincroniza partes de la sesión, no modifica el texto.</p>}
                <code className="block break-all">Sesión: {item.sessionId}</code>
                <code className="block break-all">Revisión: {item.revisionId??"Sin checkpoint textual"}</code>
                <button type="button" className="border p-2" disabled={localBusy} onClick={()=>sincronizarSeleccionLocal(item)}>Sincronizar selección</button>
              </div>)}
            </div>
            <div className="flex gap-2 items-center">
              <button type="button" className="border p-2 text-xs" disabled={localBusy||localPage===0} onClick={()=>setLocalPage(n=>n-1)}>Anterior</button>
              <span className="text-xs">{localPage+1} / {Math.ceil(localRows.length/20)}</span>
              <button type="button" className="border p-2 text-xs" disabled={localBusy||(localPage+1)*20>=localRows.length} onClick={()=>setLocalPage(n=>n+1)}>Siguiente</button>
              <button type="button" className="border p-2 text-xs" disabled={localBusy} onClick={()=>{setLocalRows([]);setLocalOwner("");setLocalStatus("");}}>Cerrar inventario</button>
            </div>
          </>}
        </section>
        <section className="space-y-3 border-t pt-5" style={{ borderColor: "var(--khora-border)" }}>
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold uppercase tracking-wider">Tokens manuales activos</h2>
            <span className="text-xs opacity-60">{cargando ? "Consultando..." : tokens === null ? "Sin confirmar" : `${tokens.length} activos`}</span>
          </div>

          {tokens === null ? (
            <div className="p-4 border text-xs opacity-60" style={{ borderColor: "var(--khora-border)" }}>
              {cargando ? "Consultando tokens..." : "No se pudo confirmar qué tokens siguen activos."}
            </div>
          ) : tokens.length === 0 ? (
            <div className="p-4 border text-xs opacity-60" style={{ borderColor: "var(--khora-border)" }}>
              No hay tokens manuales activos en la generación actual.
            </div>
          ) : (
            <div className="space-y-2">
              {tokens.map((token) => (
                <div
                  key={token.id}
                  className="p-3 border flex flex-col gap-3 md:flex-row md:items-center"
                  style={{ borderColor: "var(--khora-border)" }}
                >
                  <div className="flex-1 min-w-0">
                    <div className="text-xs font-bold">{token.etiqueta}</div>
                    <code className="text-xs opacity-70">{token.token_prefix}…</code>
                    <div className="text-[11px] opacity-60 break-all">
                      {hasCompleteManualAccess(token.scope.split(/\s+/).filter(Boolean)) ? "Acceso completo" : token.scope.split(/\s+/).filter(Boolean).map(manualScopeLabel).join(" · ")} · expira {formatDate(token.expira_en)} · último uso {formatDate(token.ultimo_uso_en)}
                    </div>
                  </div>
                  <button
                    onClick={() => revocarToken(token.id)}
                    disabled={procesando}
                    className="p-2 border text-red-400 flex items-center justify-center gap-2 text-xs uppercase font-bold disabled:opacity-50"
                    style={{ borderColor: "var(--khora-border)" }}
                  >
                    <Trash2 size={14} /> Revocar
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="space-y-3 border-t pt-5" style={{ borderColor: "var(--khora-border)" }}>
          <p className="text-xs opacity-80 leading-relaxed">
            Revocación global: incrementa la generación de seguridad y deja inválidos de inmediato los access tokens OAuth, refresh tokens y Bearer Tokens manuales de esta cuenta.
          </p>

          <button
            onClick={revocarAcceso}
            disabled={procesando || cargando}
            className="w-full p-3 font-bold uppercase text-sm tracking-widest bg-red-700 text-white border border-red-600 transition-all cursor-pointer hover:bg-red-800 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
          >
            <ShieldAlert size={20} strokeWidth={1.75} />
            <span>{procesando ? "Revocando..." : "Revocar Todo el Acceso MCP"}</span>
          </button>
        </section>

        {mensaje && (
          <div
            style={{
              backgroundColor: "var(--khora-bg)",
              borderColor: "var(--khora-border)",
              borderWidth: "1px",
              borderStyle: "solid",
            }}
            className="p-3 text-xs flex items-center gap-3 font-mono"
          >
            {mensaje.includes("Error") ? <ShieldAlert size={24} className="text-red-400" /> : <Check size={24} className="text-emerald-400" />}
            <span className="break-all">{mensaje}</span>
          </div>
        )}

        <div className="text-center pt-2 flex items-center justify-between text-xs">
          <button onClick={cargarInfo} className="text-gray-400 hover:text-white flex items-center gap-1">
            <RefreshCw size={14} />
            <span>Actualizar estado</span>
          </button>
          <a href="/sistema/custodia" style={{ color: "var(--khora-accent)" }} className="uppercase tracking-wider hover:underline">
            Volver a Registros de Custodia
          </a>
        </div>
      </div>
    </div>
  );
}
