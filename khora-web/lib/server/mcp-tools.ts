import { McpDiagnosticError, diagnose, type McpDiagnostic } from "./mcp-diagnostics";
// @l0 L0-002 §4 · @req MCP-TOOL-01/REQ-1
import { getMcpReadOnlyDb } from "./mcp-db";
import { descifrarTexto } from "./cripto";
import { assertCustodiaReadOnlyRole, dictadoArchivePredicate } from "./mcp-custodia";
import { createHash } from "node:crypto";

/**
 * Mapeo 1:1 para plegar acentos preservando exactamente las posiciones de los índices
 */
export function foldAccents(text: string): string {
  const map: Record<string, string> = {
    á: "a",
    é: "e",
    í: "i",
    ó: "o",
    ú: "u",
    ü: "u",
    Á: "a",
    É: "e",
    Í: "i",
    Ó: "o",
    Ú: "u",
    Ü: "u",
    ñ: "n",
    Ñ: "n",
  };
  let res = "";
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    res += map[ch] || ch.toLowerCase();
  }
  return res;
}

/**
 * Obtiene dinámicamente las columnas de una tabla usando information_schema
 */
async function obtenerColumnasTabla(tabla: string): Promise<string[]> {
  const db = getMcpReadOnlyDb();
  const res = await db.query<{ column_name: string }>(
    `SELECT column_name
     FROM information_schema.columns
     WHERE table_name = $1
     ORDER BY ordinal_position`,
    [tabla]
  );
  return res.rows.map((r) => r.column_name);
}

/**
 * Resuelve folio o UUID a UUID de volcado
 */
async function resolverVolcadoId(actor: string, idOFolio: string, dictadoOnly = false): Promise<string | null> {
  const db = getMcpReadOnlyDb();
  const value = idOFolio.trim();
  const res = await db.query<{ id: string }>(
    "SELECT id::text AS id FROM volcado WHERE usuario=$1 AND (id::text=$2 OR folio::text=$2)" + (dictadoOnly ? dictadoArchivePredicate("volcado", "$1") : "") + " LIMIT 1",
    [actor, value],
  );
  return res.rowCount && res.rows[0] ? res.rows[0].id : null;
}

const VOLCADO_READ_COLUMNS = [
  "id", "folio", "titulo", "texto", "sha256", "chars", "origen", "usuario",
  "recibido_en", "estado", "audio_url", "audio_bytes", "duracion_seg", "fuente",
  "version_aprobada", "sha256_aprobado", "aprobado_en", "aprobador", "session_id",
] as const;

async function columnasVolcadoLectura(): Promise<string[]> {
  const current = await obtenerColumnasTabla("volcado");
  const allowed = new Set<string>(VOLCADO_READ_COLUMNS);
  const selected = current.filter((name) => allowed.has(name));
  if (!selected.includes("id") || !selected.includes("usuario") || !selected.includes("texto")) {
    throw new McpDiagnosticError("MCP_VOLCADO_SCHEMA_INCOMPLETE");
  }
  return selected;
}

// 1. khora_resumen
export async function toolKhoraResumen(actor: string, args: {
  fecha_inicio?: string;
  fecha_fin?: string;
  estado?: string;
}) {
  const db = getMcpReadOnlyDb();
  await assertCustodiaReadOnlyRole(db);
  const where: string[] = ["usuario=$1"];
  const params: any[] = [actor];

  if (args.fecha_inicio) {
    params.push(args.fecha_inicio);
    where.push(`recibido_en >= $${params.length}`);
  }
  if (args.fecha_fin) {
    params.push(args.fecha_fin);
    where.push(`recibido_en <= $${params.length}`);
  }
  if (args.estado) {
    params.push(args.estado);
    where.push(`estado = $${params.length}`);
  }

  const whereClause = where.length > 0 ? `WHERE ${where.join(" AND ")}` : "";
  const sql = `
    SELECT estado, count(*)::int AS n, coalesce(sum(chars), 0)::int AS chars
    FROM volcado
    ${whereClause}
    GROUP BY estado
    ORDER BY estado
  `;

  const res = await db.query(sql, params);
  const total = res.rows.reduce(
    (acc, row) => ({
      n: acc.n + Number(row.n),
      chars: acc.chars + Number(row.chars),
    }),
    { n: 0, chars: 0 }
  );

  return {
    por_estado: res.rows,
    total,
    filtros_aplicados: args,
  };
}

// 2. khora_listar_volcados
export async function toolKhoraListarVolcados(actor: string, args: {
  estado?: string;
  fecha_inicio?: string;
  fecha_fin?: string;
  orden?: "ASC" | "DESC";
  limite?: number;
  offset?: number;
}) {
  const db = getMcpReadOnlyDb();
  await assertCustodiaReadOnlyRole(db);
  const columnas = await columnasVolcadoLectura();
  const selectCols = columnas.map((c) => `"${c}"`).join(", ");
  const where: string[] = ["usuario=$1"];
  const params: any[] = [actor];

  if (args.estado) {
    params.push(args.estado);
    where.push(`estado = $${params.length}`);
  }
  if (args.fecha_inicio) {
    params.push(args.fecha_inicio);
    where.push(`recibido_en >= $${params.length}`);
  }
  if (args.fecha_fin) {
    params.push(args.fecha_fin);
    where.push(`recibido_en <= $${params.length}`);
  }

  const whereClause = where.length > 0 ? `WHERE ${where.join(" AND ")}` : "";
  const dir = args.orden === "ASC" ? "ASC" : "DESC";
  const limite = Math.min(Math.max(args.limite || 20, 1), 100);
  const offset = Math.max(args.offset || 0, 0);

  params.push(limite);
  const limIdx = params.length;
  params.push(offset);
  const offIdx = params.length;

  const sql = `
    SELECT ${selectCols}
    FROM volcado
    ${whereClause}
    ORDER BY recibido_en ${dir}
    LIMIT $${limIdx} OFFSET $${offIdx}
  `;

  const res = await db.query(sql, params);

  const items = res.rows.map((row: any) => {
    let textoPlano = "";
    let errorDescifrado = false;

    try {
      textoPlano = descifrarTexto(String(row.texto || ""));
    } catch (e) {
      errorDescifrado = true;
    }

    const { texto, ...resto } = row;

    return {
      ...resto,
      error_descifrado: errorDescifrado,
      extracto: errorDescifrado
        ? "[ERROR DE DESCIFRADO]"
        : textoPlano.substring(0, 300) + (textoPlano.length > 300 ? "..." : ""),
      total_caracteres: textoPlano.length,
    };
  });

  return {
    volcados: items,
    limite,
    offset,
    total_retornados: items.length,
    cobertura: { examinados: items.length, ilegibles: items.filter(item => item.error_descifrado).length },
    completo: items.every(item => !item.error_descifrado),
  };
}

// 3. khora_leer_volcado
export async function toolKhoraLeerVolcado(actor: string, args: {
  id: string;
  version?: number;
}, dictadoOnly = false) {
  const db = getMcpReadOnlyDb();
  await assertCustodiaReadOnlyRole(db);
  const volcadoId = await resolverVolcadoId(actor, args.id, dictadoOnly);
  const verifyText = (text: string, sha: unknown, failed: boolean) => {
    if (failed) return "UNREADABLE";
    if (typeof sha !== "string" || !/^[0-9a-f]{64}$/i.test(sha.trim())) return "NOT_RECORDED";
    return createHash("sha256").update(text, "utf8").digest("hex") === sha.trim().toLowerCase() ? "VERIFIED" : "MISMATCH";
  };

  if (!volcadoId) {
    throw new McpDiagnosticError("MCP_VOLCADO_NOT_FOUND");
  }

  // Selección explícita y filtro obligatorio del propietario.
  const columnas = await columnasVolcadoLectura();
  const selectCols = columnas.map((c) => `"${c}"`).join(", ");
  const res = await db.query(`SELECT ${selectCols} FROM volcado WHERE id = $1 AND usuario=$2` + (dictadoOnly ? dictadoArchivePredicate("volcado", "$2") : ""), [volcadoId, actor]);
  if (res.rowCount === 0) {
    throw new McpDiagnosticError("MCP_VOLCADO_NOT_FOUND");
  }

  const volcado = res.rows[0];

  if (args.version !== undefined && args.version !== null) {
    // Buscar versión específica
    const vRes = await db.query(
      `SELECT version, texto, sha256, motivo, creado_en
       FROM volcado_version
       WHERE volcado_id = $1 AND version = $2
          AND EXISTS (SELECT 1 FROM volcado owner_row WHERE owner_row.id=volcado_version.volcado_id AND owner_row.usuario=$3${dictadoOnly ? dictadoArchivePredicate("owner_row", "$3") : ""})`,
      [volcadoId, args.version, actor]
    );

    if (vRes.rowCount === 0) {
      throw new McpDiagnosticError("MCP_VERSION_NOT_FOUND");
    }

    const vRow = vRes.rows[0];
    let textoVersion = "";
    let errorDescifrado = false;
    try {
      textoVersion = descifrarTexto(String(vRow.texto || ""));
    } catch (e) {
      errorDescifrado = true;
      textoVersion = "[ERROR DE DESCIFRADO]";
    }

    return {
      volcado_id: volcado.id,
      folio: volcado.folio,
      titulo: volcado.titulo,
      version: vRow.version,
      texto: dictadoOnly && verifyText(textoVersion, vRow.sha256, errorDescifrado) !== "VERIFIED" ? null : textoVersion, // Servido Verbatim
      ...(dictadoOnly ? { integrity: verifyText(textoVersion, vRow.sha256, errorDescifrado) } : {}),
      sha256: vRow.sha256,
      motivo: vRow.motivo,
      creado_en: vRow.creado_en,
      usuario: volcado.usuario,
      es_version_historica: true,
      error_descifrado: errorDescifrado,
      ...(errorDescifrado ? { diagnosticos: [diagnose(new McpDiagnosticError("MCP_DECRYPTION_FAILED"), { operation: "khora_leer_volcado" })] } : {}),
    };
  }

  // Servir versión actual
  let textoPlano = "";
  let errorDescifrado = false;
  try {
    textoPlano = descifrarTexto(String(volcado.texto || ""));
  } catch (e) {
    errorDescifrado = true;
    textoPlano = "[ERROR DE DESCIFRADO]";
  }

  const { texto, ...metadata } = volcado;
  // A restricted token must not return storage URLs or unverified archive text.
  if (dictadoOnly) delete metadata.audio_url;
  const integrity = dictadoOnly ? verifyText(textoPlano, volcado.sha256, errorDescifrado) : undefined;

  return {
    ...metadata,
    texto: dictadoOnly && integrity !== "VERIFIED" ? null : textoPlano, // Servido Verbatim
    ...(dictadoOnly ? { integrity } : {}),
    error_descifrado: errorDescifrado,
    ...(errorDescifrado ? { diagnosticos: [diagnose(new McpDiagnosticError("MCP_DECRYPTION_FAILED"), { operation: "khora_leer_volcado" })] } : {}),
  };
}

// 4. khora_buscar_volcados
export async function toolKhoraBuscarVolcados(actor: string, args: {
  busqueda: string;
  limite?: number;
  offset?: number;
}) {
  if (!args.busqueda || !args.busqueda.trim()) {
    throw new McpDiagnosticError("MCP_INPUT_INVALID");
  }
  const db = getMcpReadOnlyDb();
  await assertCustodiaReadOnlyRole(db);
  const columnas = await columnasVolcadoLectura();
  const selectCols = columnas.map((c) => `"${c}"`).join(", ");

  const limite = Math.min(Math.max(args.limite || 20, 1), 100);
  const offset = Math.max(args.offset || 0, 0);

  // Obtener volcados para filtrado y búsqueda de acentos en memoria
  const res = await db.query(`SELECT ${selectCols} FROM volcado WHERE usuario=$1 ORDER BY recibido_en DESC`, [actor]);

  const busquedaFolded = foldAccents(args.busqueda.trim());
  const resultados: any[] = [];
  let ilegibles = 0;

  for (const row of res.rows) {
    let textoPlano = "";
    try {
      textoPlano = descifrarTexto(String(row.texto || ""));
    } catch (e) {
      ilegibles += 1;
      continue; // Report partial coverage; unreadable is not "no match".
    }

    const textoFolded = foldAccents(textoPlano);
    const matchIdx = textoFolded.indexOf(busquedaFolded);

    if (matchIdx !== -1) {
      // Extraer fragmento usando el índice exacto preservado por foldAccents
      const start = Math.max(0, matchIdx - 100);
      const end = Math.min(textoPlano.length, matchIdx + busquedaFolded.length + 100);
      const fragmento =
        (start > 0 ? "..." : "") +
        textoPlano.substring(start, end) +
        (end < textoPlano.length ? "..." : "");

      const { texto, ...metadata } = row;
      resultados.push({
        ...metadata,
        coincidencia_posicion: matchIdx,
        fragmento,
      });
    }
  }

  const paginados = resultados.slice(offset, offset + limite);

  return {
    busqueda: args.busqueda,
    total_coincidencias: resultados.length,
    completo: ilegibles === 0,
    cobertura: { examinados: res.rows.length, ilegibles },
    ...(ilegibles ? { diagnosticos: [diagnose(new McpDiagnosticError("MCP_DECRYPTION_FAILED"), { operation: "khora_buscar_volcados" })] } : {}),
    limite,
    offset,
    resultados: paginados,
  };
}

// 5. khora_versiones_volcado
export async function toolKhoraVersionesVolcado(actor: string, args: {
  volcado_id: string;
}) {
  const db = getMcpReadOnlyDb();
  await assertCustodiaReadOnlyRole(db);
  const id = await resolverVolcadoId(actor, args.volcado_id);

  if (!id) {
    throw new McpDiagnosticError("MCP_VOLCADO_NOT_FOUND");
  }

  // Verificar existencia de volcado y versión aprobada
  const vRes = await db.query(
    `SELECT id, folio, titulo, estado, version_aprobada, sha256_aprobado, aprobado_en, aprobador
     FROM volcado WHERE id = $1 AND usuario=$2`,
    [id, actor]
  );

  if (vRes.rowCount === 0) {
    throw new McpDiagnosticError("MCP_VOLCADO_NOT_FOUND");
  }

  const volcado = vRes.rows[0];

  // Consultar historial de versiones si existe la tabla volcado_version
  const diagnosticos: McpDiagnostic[] = [];
  const secciones_fallidas: string[] = [];
  let versiones: any[] = [];
  try {
    const verRes = await db.query(
      `SELECT version, sha256, motivo, creado_en
       FROM volcado_version
       WHERE volcado_id = $1
         AND EXISTS (SELECT 1 FROM volcado owner_row WHERE owner_row.id=volcado_version.volcado_id AND owner_row.usuario=$2)
       ORDER BY version ASC`,
      [id, actor]
    );
    versiones = verRes.rows.map((r) => ({
      ...r,
      usuario: actor,
      es_aprobada: volcado.version_aprobada === r.version,
    }));
  } catch (e) {
    diagnosticos.push(diagnose(e, { operation: "khora_versiones_volcado.versiones" }));
    secciones_fallidas.push("versiones");
    versiones = [];
  }

  // Consultar auditoría de revisiones
  let auditoria: any[] = [];
  try {
    const audRes = await db.query(
      `SELECT accion, estado_anterior, estado_nuevo, version, sha256, usuario, created_at
       FROM volcado_revision_auditoria
       WHERE volcado_id = $1
         AND EXISTS (SELECT 1 FROM volcado owner_row WHERE owner_row.id=volcado_revision_auditoria.volcado_id AND owner_row.usuario=$2)
       ORDER BY created_at ASC`,
      [id, actor]
    );
    auditoria = audRes.rows;
  } catch (e) {
    diagnosticos.push(diagnose(e, { operation: "khora_versiones_volcado.auditoria" }));
    secciones_fallidas.push("auditoria");
    auditoria = [];
  }

  return {
    volcado_id: volcado.id,
    folio: volcado.folio,
    titulo: volcado.titulo,
    estado_actual: volcado.estado,
    version_aprobada: volcado.version_aprobada,
    aprobador: volcado.aprobador,
    aprobado_en: volcado.aprobado_en,
    versiones,
    auditoria,
    completo: secciones_fallidas.length === 0,
    secciones_fallidas,
    diagnosticos,
  };
}
