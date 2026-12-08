import { getMcpReadOnlyDb } from "./mcp-db";

const MAX_LIMIT = 200;
const DEFAULT_SECONDS = 300;
const RUNTIME_STALE_MS = 15_000;

function parseSeconds(value?: number) {
  return Math.min(Math.max(Number.isFinite(value) ? Math.floor(value as number) : DEFAULT_SECONDS, 1), 86400);
}

function parseLimit(value?: number) {
  return Math.min(Math.max(Number.isFinite(value) ? Math.floor(value as number) : 50, 1), MAX_LIMIT);
}

function parseCursor(value?: number) {
  return Math.max(Number.isFinite(value) ? Math.floor(value as number) : 0, 0);
}

// Global runtime output contains only classified, bounded diagnostic metadata.
// USER_DATA is available only through the separate owner-scoped Dictado projection.
const EVENT_PRIVACY = "privacy_class IN ('PUBLIC_METRIC','ANONYMIZED_TELEMETRY','SYSTEM_AUDIT')";
const RUNTIME_PRIVACY = "privacy_class = 'ANONYMIZED_RUNTIME_STATE'";
const ROUTES = new Set(["/","/sistema","/sistema/custodia","/sistema/ingreso","/sistema/consulta","/sistema/seguridad","/sistema/mcp","/sistema/boveda","/sistema/entorno-persistente","/sistema/kpis","/sistema/otros","/sistema/registro","/sistema/dictado","/sistema/editar","/sistema/ingesta","/capturar","/grafo","/herramientas","/herramientas/opi-vri","/herramientas/bitacora"]);
const OUTCOMES = ["SUCCESS","FAILURE","PARTIAL","SKIPPED","PENDING"];
const MODES = ["ninguno","microfono","chrome_live_caption","dictado","cronica","dialogo"];
const STATES = ["inactivo","dictando","inactiva","activa","desconectado","conectado","connected","disconnected","connecting","recording","paused","inactive","started","stopped","start","stop","error","ready","pending","present","pagehide","granted","denied","prompt","unknown"];
const METRIC_NUMBERS = new Set(["status_code","http_status","duration_ms","elapsed_ms","latency_ms","duration_since_result_ms","bytes","recorded_bytes","chunk_bytes","media_chunk_bytes","media_part_bytes","chunk_count","part_index","part_count","media_part_count","pending_chunks","sample_rate","buffer_size","retries","retry_count","reconnect_count","reconnect_attempt","abort_count","result_chars","partial_chars","segment_count","result_count","result_index","recognizer_attempt","chars_before","chars_after","checkpoint_chars","chars_current"]);
const METRIC_BOOLEANS = new Set(["recognition_supported","continuous","interim_results","forced","upload_verified","network_online","was_dictating","editing","confirmed","active","recovery_found","response_ok","permission_granted","was_listening","was_recording","recognizer_is_current","shutdown_acknowledged","checkpoint_ok","recognizer_active","recorder_ready","is_final"]);
const STATE_BOOLEANS = new Set(["listening","speech_recognition_supported","caption_active","editing","audio_present","interim_present","error_present","notice_present","saving","title_generation","authoritative_transcription","audio_attachment"]);
const STATE_NUMBERS = new Set(["audio_parts","audio_bytes","reconnects","segment_count"]);
function record(v: unknown): Record<string, unknown> {
  return v !== null && typeof v === "object" && !Array.isArray(v) ? v as Record<string, unknown> : {};
}
function enumValue(v: unknown, allowed: readonly string[]) {
  return typeof v === "string" && allowed.includes(v) ? v : null;
}
function boundedNumber(v: unknown, max = Number.MAX_SAFE_INTEGER) {
  return typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= max ? v : null;
}
function opaque(v: unknown, max = 80) {
  return typeof v === "string" && v.length <= max && /^[A-Za-z0-9_.:-]+$/.test(v) && !/khora_mcp_v|ghp_|github_pat_|bearer|secret|password|authorization|credential|token_/i.test(v) ? v : null;
}
function hex(v: unknown, exact = false) {
  return typeof v === "string" && (exact ? /^[a-f0-9]{64}$/i : /^[a-f0-9]{7,64}$/i).test(v) ? v : null;
}
function uuid(v: unknown) {
  return typeof v === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v) ? v : null;
}
function date(v: unknown) {
  return v != null && Number.isFinite(Date.parse(String(v))) ? new Date(String(v)).toISOString() : null;
}
function rowId(v: unknown) {
  return typeof v === "string" && /^[0-9]{1,19}$/.test(v) ? v : Number.isSafeInteger(v) && Number(v) >= 0 ? v : null;
}
function projectMetrics(value: unknown) {
  const out: Record<string, unknown> = {};
  for (const [key, v] of Object.entries(record(value))) {
    let safe: unknown = null;
    if (METRIC_NUMBERS.has(key)) safe = boundedNumber(v, key === "status_code" || key === "http_status" ? 599 : Number.MAX_SAFE_INTEGER);
    else if (METRIC_BOOLEANS.has(key) && typeof v === "boolean") safe = v;
    else if (key === "outcome") safe = enumValue(v, OUTCOMES);
    else if (key === "method") safe = enumValue(v, ["GET","POST","PUT","PATCH","DELETE","HEAD","OPTIONS","MCP"]);
    else if (key === "route" && typeof v === "string" && ROUTES.has(v)) safe = v;
    else if (key === "input_mode" || key === "source_mode") safe = enumValue(v, MODES);
    else if (["recognizer_state","recorder_state","permission_state","state","capture_state","bridge_state"].includes(key)) safe = enumValue(v, STATES);
    if (safe !== null) out[key] = safe;
  }
  return out;
}
function projectRuntimeState(value: unknown) {
  const out: Record<string, unknown> = {};
  for (const [key, v] of Object.entries(record(value))) {
    let safe: unknown = null;
    if (STATE_BOOLEANS.has(key) && typeof v === "boolean") safe = v;
    else if (STATE_NUMBERS.has(key)) safe = boundedNumber(v);
    else if (key === "input_mode") safe = enumValue(v, MODES);
    else if (["operation_state","chrome_bridge","capture_status","lifecycle"].includes(key)) safe = enumValue(v, STATES);
    else if (key === "page_observer") safe = enumValue(v, ["global"]);
    if (safe !== null) out[key] = safe;
  }
  return out;
}
function projectRuntime(value: unknown) {
  const r = record(value);
  if (r.privacy_class !== "ANONYMIZED_RUNTIME_STATE") return null;
  const route = typeof r.route === "string" && ROUTES.has(r.route) ? r.route : null;
  return {
    runtime_id: uuid(r.runtime_id), session_id: opaque(r.session_id),
    observed_at: date(r.observed_at), updated_at: date(r.updated_at),
    route, screen: route ? route.slice(1).split("/")[0] || "inicio" : null,
    active: r.active === true, visible: r.visible === true, focused: r.focused === true,
    release_sha: hex(r.release_sha), source: enumValue(r.source, ["khora-ui"]),
    privacy_class: "ANONYMIZED_RUNTIME_STATE", state: projectRuntimeState(r.state),
  };
}
function projectEvent(value: unknown) {
  const r = record(value);
  if (!enumValue(r.privacy_class, ["PUBLIC_METRIC","ANONYMIZED_TELEMETRY","SYSTEM_AUDIT"])) return null;
  return {
    id: rowId(r.id), event_uuid: uuid(r.event_uuid), event_id: opaque(r.event_id),
    fase: enumValue(r.fase, ["dictado","transcripcion","revision","manejo","autorizacion","ingesta","grafo","captura"]),
    estado: enumValue(r.estado, ["OK","FAIL","SKIP","START","INFO","WARN"]), outcome: enumValue(r.outcome, OUTCOMES),
    component: opaque(r.component), sequence: rowId(r.sequence),
    session_id: opaque(r.session_id), release_sha: hex(r.release_sha), duration_ms: boundedNumber(r.duration_ms,86400000),
    reason_code: opaque(r.reason_code), correlacion_id: uuid(r.correlacion_id), causation_id: uuid(r.causation_id),
    attempt_id: opaque(r.attempt_id), cliente_en: date(r.cliente_en), servidor_en: date(r.servidor_en),
    privacy_class: r.privacy_class, severity: enumValue(r.observation_severity,["INFO","WARN","ERROR","CRITICAL"]),
    scope: enumValue(r.observation_scope,["capture","transcription","integration","ui","bridge","storage","network","auth","runtime","deployment","database","unknown"]),
    category: enumValue(r.observation_category,["lifecycle","state_transition","dependency","transport","accessibility","audio_capture","persistence","performance","permissions","connectivity","data_integrity","configuration","user_action","diagnostic","error","warning","capability","unknown"]),
    metrics: projectMetrics(r.metrics), event_hash: hex(r.event_hash,true),
  };
}
const OBSERVATION_FIELDS = "privacy_class, detalle->'observation'->>'severity' AS observation_severity, detalle->'observation'->>'scope' AS observation_scope, detalle->'observation'->>'category' AS observation_category, metrics";
function visibleEvents(rows: unknown[]) { return rows.map(projectEvent).filter(r => r !== null); }
function visibleRuntimes(rows: unknown[]) { return rows.map(projectRuntime).filter(r => r !== null); }

export async function toolKhoraObservacionInstantanea(args?: { session_id?: string }) {
  const db = getMcpReadOnlyDb();
  const sessionFilter = args?.session_id ? " AND session_id = $1" : "";
  const sessionParams = args?.session_id ? [args.session_id] : [];

  const [stateRes, latestRes, activityRes, failureRes, cursorRes, sessionsRes] = await Promise.all([
    db.query(
      `SELECT runtime_id, session_id, observed_at, updated_at, route, screen,
              active, visible, focused, release_sha, source, privacy_class, state
       FROM khora_runtime_state
       WHERE ${RUNTIME_PRIVACY}${sessionFilter}
       ORDER BY updated_at DESC
       LIMIT 1`,
      sessionParams,
    ),
    db.query(
      `SELECT id, event_uuid, event_id, fase, estado, outcome, component,
              sequence, session_id, release_sha, duration_ms, reason_code,
              correlacion_id, causation_id, attempt_id, cliente_en, servidor_en,
              ${OBSERVATION_FIELDS}, event_hash
       FROM eventos_sistema
       WHERE ${EVENT_PRIVACY}${sessionFilter}
       ORDER BY id DESC
       LIMIT 1`,
      sessionParams,
    ),
    db.query(
      `SELECT count(*)::int AS total,
              count(*) FILTER (WHERE estado = 'FAIL' OR outcome = 'FAILURE' OR detalle->'observation'->>'severity' IN ('ERROR','CRITICAL'))::int AS failures,
              count(*) FILTER (WHERE detalle->'observation'->>'severity' = 'WARN')::int AS warnings,
              count(DISTINCT session_id)::int AS sessions,
              max(servidor_en) AS last_server_event_at,
              max(cliente_en) AS last_client_event_at
       FROM eventos_sistema
       WHERE servidor_en >= NOW() - INTERVAL '5 minutes'
       AND ${EVENT_PRIVACY}${sessionFilter}`,
      sessionParams,
    ),
    db.query(
      `SELECT id, event_uuid, event_id, fase, estado, outcome, component,
              sequence, session_id, release_sha, duration_ms, reason_code,
              correlacion_id, cliente_en, servidor_en, ${OBSERVATION_FIELDS}
       FROM eventos_sistema
       WHERE servidor_en >= NOW() - INTERVAL '60 minutes'
         AND (estado = 'FAIL' OR detalle->'observation'->>'severity' IN ('ERROR','CRITICAL') OR outcome = 'FAILURE')
       AND ${EVENT_PRIVACY}${sessionFilter}
       ORDER BY id DESC
       LIMIT 20`,
      sessionParams,
    ),
    db.query(
      `SELECT COALESCE(MAX(id), 0)::bigint AS cursor FROM eventos_sistema WHERE ${EVENT_PRIVACY}${sessionFilter}`,
      sessionParams,
    ),
    db.query(
      `SELECT runtime_id, session_id, observed_at, updated_at, route, screen,
              active, visible, focused, release_sha, source, privacy_class, state
       FROM khora_runtime_state
       WHERE updated_at >= NOW() - INTERVAL '15 minutes' AND ${RUNTIME_PRIVACY}${sessionFilter}
       ORDER BY updated_at DESC
       LIMIT 20`,
      sessionParams,
    ),
  ]);

  const runtime = visibleRuntimes(stateRes.rows)[0] || null;
  const latest = visibleEvents(latestRes.rows)[0] || null;
  const activity = activityRes.rows[0] || {
    total: 0,
    failures: 0,
    warnings: 0,
    sessions: 0,
    last_server_event_at: null,
    last_client_event_at: null,
  };
  const observedAt = runtime?.updated_at ? new Date(runtime.updated_at).getTime() : null;
  const runtimeAgeMs = observedAt === null ? null : Math.max(0, Date.now() - observedAt);
  const runtimeStale = runtimeAgeMs === null || runtimeAgeMs > RUNTIME_STALE_MS;
  const lastServer = latest?.servidor_en ? new Date(latest.servidor_en).getTime() : null;
  const eventLagMs = lastServer === null ? null : Math.max(0, Date.now() - lastServer);

  return {
    observado_en_utc: new Date().toISOString(),
    runtime: {
      disponible: runtime !== null,
      stale: runtimeStale,
      antiguedad_ms: runtimeAgeMs,
      estado_actual: runtime,
      umbral_stale_ms: RUNTIME_STALE_MS,
    },
    actividad_ultimos_5_minutos: {
      total_eventos: Number(activity.total || 0),
      fallos: Number(activity.failures || 0),
      advertencias: Number(activity.warnings || 0),
      sesiones: Number(activity.sessions || 0),
      ultimo_evento_servidor: activity.last_server_event_at,
      ultimo_evento_cliente: activity.last_client_event_at,
      antiguedad_ultimo_evento_ms: eventLagMs,
    },
    ultima_observacion: latest,
    sesiones_activas_observadas: visibleRuntimes(sessionsRes.rows),
    fallos_ultimos_60_minutos: visibleEvents(failureRes.rows),
    event_cursor: Number(cursorRes.rows[0]?.cursor || 0),
    almacenamiento: {
      disponible: true,
      fuente: "khora_runtime_state + eventos_sistema",
      modo: "solo_lectura",
    },
    interpretacion_operativa:
      runtimeStale
        ? "El estado semántico del navegador no es fresco; no debe asumirse que la instancia siga abierta o activa."
        : "El estado semántico del navegador está actualizado dentro del umbral operativo.",
    lectura: runtimeStale
      ? "El estado semántico del navegador no es fresco; no debe asumirse que la instancia siga abierta o activa."
      : "El estado semántico del navegador está actualizado dentro del umbral operativo.",
  };
}

export async function toolKhoraEstadoVivo() {
  return toolKhoraObservacionInstantanea();
}

export async function toolKhoraEventosRecientes(args: {
  segundos?: number;
  limite?: number;
  session_id?: string;
  component?: string;
  severity?: "INFO" | "WARN" | "ERROR" | "CRITICAL";
  outcome?: "SUCCESS" | "FAILURE" | "PARTIAL" | "SKIPPED" | "PENDING";
  fase?: string;
  scope?: string;
  category?: string;
}) {
  const db = getMcpReadOnlyDb();
  const segundos = parseSeconds(args.segundos);
  const limite = parseLimit(args.limite);
  const where: string[] = [EVENT_PRIVACY, "servidor_en >= NOW() - ($1 * INTERVAL '1 second')"];
  const params: unknown[] = [segundos];

  if (args.session_id) {
    params.push(args.session_id);
    where.push(`session_id = $${params.length}`);
  }
  if (args.component) {
    params.push(args.component);
    where.push(`component = $${params.length}`);
  }
  if (args.severity) {
    params.push(args.severity);
    where.push(`detalle->'observation'->>'severity' = $${params.length}`);
  }
  if (args.outcome) {
    params.push(args.outcome);
    where.push(`outcome = $${params.length}`);
  }
  if (args.fase) {
    params.push(args.fase);
    where.push(`fase = $${params.length}`);
  }
  if (args.scope) {
    params.push(args.scope);
    where.push(`detalle->'observation'->>'scope' = $${params.length}`);
  }
  if (args.category) {
    params.push(args.category);
    where.push(`detalle->'observation'->>'category' = $${params.length}`);
  }

  params.push(limite);
  const limitIndex = params.length;

  const res = await db.query(
    `SELECT id, event_uuid, event_id, fase, estado, outcome, component,
            sequence, session_id, release_sha, duration_ms, reason_code,
            correlacion_id, causation_id, attempt_id, cliente_en, servidor_en,
            ${OBSERVATION_FIELDS}, event_hash
     FROM eventos_sistema
     WHERE ${where.join(" AND ")}
     ORDER BY id DESC
     LIMIT $${limitIndex}`,
    params
  );

  const events = visibleEvents(res.rows);
  return {
    ventana_segundos: segundos,
    limite,
    retornados: events.length,
    eventos: events,
  };
}

export async function toolKhoraEventosDesde(args: {
  cursor?: number;
  limite?: number;
  session_id?: string;
}) {
  const db = getMcpReadOnlyDb();
  const cursor = parseCursor(args.cursor);
  const limite = parseLimit(args.limite);
  const where = [EVENT_PRIVACY, "id > $1"];
  const params: unknown[] = [cursor];

  if (args.session_id) {
    params.push(args.session_id);
    where.push(`session_id = $${params.length}`);
  }

  params.push(limite + 1);
  const res = await db.query(
    `SELECT id, event_uuid, event_id, fase, estado, outcome, component,
            sequence, session_id, release_sha, duration_ms, reason_code,
            correlacion_id, causation_id, attempt_id, cliente_en, servidor_en,
            ${OBSERVATION_FIELDS}, event_hash
     FROM eventos_sistema
     WHERE ${where.join(" AND ")}
     ORDER BY id ASC
     LIMIT $${params.length}`,
    params
  );

  const hasMore = res.rows.length > limite;
  const page = hasMore ? res.rows.slice(0, limite) : res.rows;
  const events = visibleEvents(page);
  const nextCursor = page.length > 0 ? Number(page[page.length - 1].id) : cursor;

  return {
    cursor_entrada: cursor,
    cursor_siguiente: nextCursor,
    limite,
    retornados: events.length,
    hay_mas: hasMore,
    eventos: events,
  };
}

/** Separate least-privilege projection. Never use the global runtime tools with Dictado credentials. */
export async function toolKhoraDictadoObservacion(actor:string, sessionId:string, db:{query:(sql:string,params?:any[])=>Promise<{rows:any[]}>}=getMcpReadOnlyDb(), paging:{beforeId?:string;limit?:number}={}) {
  const limit=paging.limit??20;
  if(!Number.isSafeInteger(limit)||limit<1||limit>100)throw new Error("observacion_limite_invalido");
  const before=paging.beforeId;
  if(before!==undefined&&(!/^[1-9][0-9]{0,18}$/.test(before)||(before.length===19&&before>"9223372036854775807")))throw new Error("observacion_cursor_invalido");
  try {
    // Re-check owner on every read and project only bounded, schema-shaped metadata.
    const r=await db.query(
      "SELECT e.id::text,e.event_uuid,e.event_id,e.fase,e.outcome,e.estado,e.sequence,e.duration_ms,e.reason_code,e.correlacion_id,e.causation_id,e.cliente_en,e.servidor_en " +
      "FROM eventos_sistema e WHERE e.session_id=$2 AND e.fase='dictado' AND e.component='ingreso_workspace' " +
      "AND EXISTS (SELECT 1 FROM dictado_session s LEFT JOIN volcado v ON v.id=s.volcado_id WHERE s.session_id=e.session_id AND COALESCE(s.custodia_owner,s.checkpoint_usuario,v.usuario)=$1) " +
      (before ? "AND e.id<$3::bigint " : "") + "ORDER BY e.id DESC LIMIT "+(limit+1),before?[actor,sessionId,before]:[actor,sessionId]);
    const identifier=(v:unknown)=>typeof v==="string"&&/^[A-Za-z0-9_.:-]{1,80}$/.test(v)?v:null;
    const date=(v:unknown)=>v!=null&&Number.isFinite(Date.parse(String(v)))?new Date(String(v)).toISOString():null;
    const items=r.rows.slice(0,limit).map(e=>({id:identifier(e.id),eventId:identifier(e.event_id),eventUuid:identifier(e.event_uuid),
      phase:e.fase==="dictado"?"dictado":null,outcome:identifier(e.outcome),state:identifier(e.estado),
      sequence:Number.isSafeInteger(Number(e.sequence))?Number(e.sequence):null,
      durationMs:e.duration_ms!=null&&Number.isFinite(Number(e.duration_ms))?Number(e.duration_ms):null,reasonCode:identifier(e.reason_code),
      correlationId:identifier(e.correlacion_id),causationId:identifier(e.causation_id),clientAt:date(e.cliente_en),serverAt:date(e.servidor_en)}));
    return {status:"READ",sessionId,items,limit,hasMore:r.rows.length>limit,nextBeforeId:r.rows.length>limit?identifier(r.rows[limit-1]?.id):null,semantics:"Persisted remote telemetry; descending immutable event IDs; not current browser state or physical permission."};
  } catch(error) {
    const code=(error as {code?:string})?.code;
    return {status:code==="42501"?"UNAVAILABLE_READ_GRANT":code==="42P01"?"SCHEMA_UNAVAILABLE":"READ_UNAVAILABLE",sessionId,items:[],hasMore:null};
  }
}
