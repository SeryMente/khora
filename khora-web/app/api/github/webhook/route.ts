import { NextResponse } from "next/server";
import { getDb } from "@/lib/server/neon";
import * as crypto from "crypto";

export async function POST(req: Request) {
  try {
    const signature = req.headers.get("x-hub-signature-256");
    if (!signature) {
      return NextResponse.json({ error: "Falta firma HMAC" }, { status: 401 });
    }

    const payloadRaw = await req.text();
    const secret = process.env.GITHUB_WEBHOOK_SECRET;

    if (!secret) {
      console.warn("GITHUB_WEBHOOK_SECRET no está configurado.");
      return NextResponse.json({ error: "Error de configuración" }, { status: 500 });
    }

    const hmac = crypto.createHmac("sha256", secret);
    hmac.update(payloadRaw);
    const expectedSignature = `sha256=${hmac.digest("hex")}`;

    const sigBuffer = Buffer.from(signature);
    const expectedBuffer = Buffer.from(expectedSignature);

    if (sigBuffer.length !== expectedBuffer.length || !crypto.timingSafeEqual(sigBuffer, expectedBuffer)) {
      return NextResponse.json({ error: "Firma inválida" }, { status: 401 });
    }

    const payload = JSON.parse(payloadRaw);

    if (payload.pull_request) {
      const branch = payload.pull_request.head.ref;
      const pr_url = payload.pull_request.html_url;
      const action = payload.action;
      const body = payload.pull_request.body || "";

      let jules_session_id = null;
      const sessionMatch = body.match(/PR created automatically by Jules for task\s+(\S+)/);
      if (sessionMatch) {
        jules_session_id = sessionMatch[1];
      }

      const pool = getDb();

      if (action === "opened" || action === "reopened") {
        if (jules_session_id) {
          try {
            await pool.query(
              "UPDATE jules_sessions SET branch = $1, pr_url = $2, updated_at = NOW() WHERE jules_session_id = $3",
              [branch, pr_url, jules_session_id]
            );
          } catch (dbErr) {
            console.error("Error updating jules_sessions on PR open:", dbErr);
          }
        }
        console.log('[webhook] PR opened:', { session_id: jules_session_id, branch, pr_url });
      }


    }

    return NextResponse.json({ success: true }, { status: 200 });

  } catch (error: any) {
    console.error("Error en /api/github/webhook:", error);
    return NextResponse.json(
      { error: "Error interno del servidor" },
      { status: 500 }
    );
  }
}
