// @l0 L0-002-R · @req TITULOS-LLM/REQ-1 · @req TITULOS-LLM/REQ-2
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { generarTituloConGarantia } from "@/lib/server/titulos";
import { getDb } from "@/lib/server/neon";
import { descifrarTexto } from "@/lib/server/cripto";

export const runtime = "nodejs";

// Title, resolution of the specific incident and its audit are one atomic effect.
// No text/audio/version is read for a manual title or changed by either write.
async function persistirTitulo(id: string, usuario: string, titulo: string, manual: boolean, anterior: string | null = null) {
  const result = await getDb().query(`WITH guardado AS (
    UPDATE volcado SET titulo=$2 WHERE id::text=$1 AND usuario=$3
      AND ($4::boolean OR titulo IS NOT DISTINCT FROM $5::text)
    RETURNING id,titulo
  ), pendientes AS (
    SELECT i.id,i.volcado_id,i.estado FROM volcado_incidente i JOIN guardado g ON g.id=i.volcado_id
    WHERE i.tipo='titulo_ausente' AND i.estado IN ('abierto','reconocido','reabierto')
  ), resueltos AS (
    UPDATE volcado_incidente i SET estado='resuelto',resuelto_por=$3,resuelto_en=NOW(),codigo_resolucion=$6
    FROM pendientes p WHERE i.id=p.id AND i.estado=p.estado
    RETURNING i.id,i.volcado_id,p.estado AS estado_anterior
  ), auditoria AS (
    INSERT INTO volcado_incidente_auditoria (incidente_id,volcado_id,accion,estado_anterior,estado_nuevo,usuario,codigo_resolucion,evidencia)
    SELECT id,volcado_id,'resuelto',estado_anterior,'resuelto',$3,$6,'{}'::jsonb FROM resueltos
    RETURNING incidente_id
  ) SELECT id::text AS id,titulo FROM guardado`, [id,titulo,usuario,manual,anterior,manual ? "titulo_asignado_manualmente" : "titulo_generado_exitosamente"]);
  return result.rows[0] as {id:string;titulo:string} | undefined;
}

export async function PATCH(req: NextRequest) {
  const email = (await auth())?.user?.email;
  if (!email) return NextResponse.json({error:"no_autenticado"},{status:401});
  try {
    const body = await req.json().catch(() => null);
    const id = typeof body?.id === "string" ? body.id.trim() : "";
    const titulo = typeof body?.titulo === "string" ? body.titulo.trim() : "";
    if (!id || id.length > 128 || !titulo || titulo.length > 500) {
      return NextResponse.json({error:"titulo_invalido",detail:"Escribe un título de 1 a 500 caracteres."},{status:400});
    }
    const row = await persistirTitulo(id,email,titulo,true);
    if (!row) return NextResponse.json({error:"no_encontrado"},{status:404});
    return NextResponse.json({id:row.id,title:row.titulo},{headers:{"Cache-Control":"no-store"}});
  } catch {
    return NextResponse.json({error:"titulo_no_guardado",detail:"No se confirmó el guardado del título. Conserva tu edición y reintenta."},{status:500});
  }
}

export async function POST(req: NextRequest) {
  const email = (await auth())?.user?.email;
  if (!email) return NextResponse.json({detail:"no autenticado"},{status:401});
  try {
    const body = await req.json().catch(() => ({}));
    let texto = typeof body?.texto === "string" ? body.texto : "";
    const volcadoId = body?.id || body?.volcadoId;
    let folio: number | null = null;
    let anterior: string | null = null;
    if (volcadoId) {
      if (typeof volcadoId !== "string") return NextResponse.json({error:"no_encontrado"},{status:404});
      const r = await getDb().query("SELECT folio,titulo,CASE WHEN $3::boolean THEN texto ELSE NULL END AS texto FROM volcado WHERE id::text=$1 AND usuario=$2",[volcadoId,email,!texto.trim()]);
      const row = r.rows[0];
      if (!row) return NextResponse.json({error:"no_encontrado"},{status:404});
      folio = row.folio ?? null;
      anterior = row.titulo ?? null;
      if (!texto.trim()) texto = descifrarTexto(String(row.texto || ""));
    } else if (!texto.trim()) {
      return NextResponse.json({detail:"Se requiere id o texto"},{status:400});
    }
    const resultado = await generarTituloConGarantia(texto,folio);
    if (volcadoId && !await persistirTitulo(volcadoId,email,resultado.title,false,anterior)) {
      return NextResponse.json({error:"titulo_modificado",detail:"El título cambió durante la generación. Se conservó el título actual."},{status:409});
    }
    return NextResponse.json(resultado,{status:200});
  } catch {
    return NextResponse.json({detail:"No se pudo generar el título"},{status:500});
  }
}
