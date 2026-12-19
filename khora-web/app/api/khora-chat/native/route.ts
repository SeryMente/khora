import { auth } from "@/auth";
import { getDb } from "@/lib/server/neon";
import { handleNativeChat } from "@/lib/server/native-chat";
import { createHash } from "node:crypto";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

async function handle(request: Request) {
  try {
    const session = await auth();
    const email = session?.user?.email?.trim().toLowerCase();
    if (!email) return Response.json({error:"No autorizado."},{status:401,headers:{"Cache-Control":"no-store"}});
    const owner = createHash("sha256").update("khora-chat-owner:v1\n" + email).digest("hex");
    return await handleNativeChat(request, owner, {
      pool: getDb(),
      apiKey: process.env.GROQ_KHORA_CHAT || process.env.GROQ_API_KEY,
      model: process.env.KHORA_CHAT_MODEL || "openai/gpt-oss-120b",
    });
  } catch {
    return Response.json({error:"Chat no disponible."},{status:503,headers:{"Cache-Control":"no-store"}});
  }
}

export { handle as GET, handle as POST };