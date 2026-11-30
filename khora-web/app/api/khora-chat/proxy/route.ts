import { auth } from "@/auth";
import { proxyOpenWebUI } from "@/lib/server/chat-proxy";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

async function handle(request: Request): Promise<Response> {
  const session = await auth();
  return proxyOpenWebUI(request, session?.user?.email, {
    enabled: process.env.KHORA_CHAT_ENABLED === "1",
    apiUrl: process.env.KHORA_CHAT_API_URL,
    apiKey: process.env.KHORA_CHAT_API_KEY,
    webOrigin: process.env.KHORA_WEB_ORIGIN,
  });
}

export {
  handle as GET,
  handle as HEAD,
  handle as POST,
  handle as PATCH,
  handle as DELETE,
};
