// @l0 L0-002-R · @req FIX-DICTADO/D13
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { transcribirSesion } from "../../../../lib/server/transcribirSesion";
import { avanzarTranscripcionPersistente, consultarTranscripcionPersistente } from "../../../../lib/server/transcripcion-persistente";
import { wantsDurableTranscription, handleDurableTranscription } from "../../../../lib/server/transcripcion-http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function POST(req: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.email) {
      return NextResponse.json({ detail: "no autenticado" }, { status: 401 });
    }
    const body = await req.json();
    if(wantsDurableTranscription(req,body)){
      return handleDurableTranscription(req,body,session.user.email,process.env.KHORA_TRANSCRIPTION_RESUME_ORIGIN,{
        advance:avanzarTranscripcionPersistente,result:consultarTranscripcionPersistente
      });
    }
    const sessionId = typeof body?.sessionId === "string" ? body.sessionId : undefined;
    const volcadoId = typeof body?.volcadoId === "string" ? body.volcadoId : undefined;
    const previewText = typeof body?.previewText === "string" ? body.previewText : undefined;

    if (!sessionId && !volcadoId) {
      return NextResponse.json(
        { detail: "Se requiere 'sessionId' o 'volcadoId' para re-transcribir." },
        { status: 400 }
      );
    }

    const res = await transcribirSesion({ sessionId, volcadoId, previewText, usuario: session.user.email });

    return NextResponse.json(res, { headers: { "Cache-Control": "private, no-store" } });
  } catch (e: any) {
    return NextResponse.json(
      { detail: "Fallo la re-transcripción de la sesión" },
      { status: 500 }
    );
  }
}
