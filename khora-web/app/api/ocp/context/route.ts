import { auth } from "@/auth";
import { getDb } from "@/lib/server/neon";
import {
  getOcpWorkingContext,
  OcpContextConflictError,
  parseOcpContextInput,
  saveOcpWorkingContext,
} from "@/lib/server/ocp-context";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const NO_STORE = {
  "Cache-Control": "no-store",
  Pragma: "no-cache",
  "X-Content-Type-Options": "nosniff",
} as const;

function ownerOf(session: { user?: { email?: string | null } | null } | null) {
  const email = session?.user?.email;
  return typeof email === "string" && email.includes("@") ? email.trim().toLowerCase() : null;
}

export async function GET(request: Request) {
  const owner = ownerOf(await auth());
  if (!owner) return NextResponse.json({ error: "Auth required" }, { status: 401, headers: NO_STORE });

  try {
    const url = new URL(request.url);
    const frontId = url.searchParams.get("frontId") || "";
    const projectId = url.searchParams.get("projectId") || "";
    const context = await getOcpWorkingContext(getDb(), owner, frontId, projectId);
    return NextResponse.json({ context }, { headers: NO_STORE });
  } catch (error) {
    const code = error instanceof Error ? error.message : "";
    const status = code.endsWith("_INVALID") ? 400 : 500;
    return NextResponse.json(
      { error: status === 400 ? code : "OCP context unavailable" },
      { status, headers: NO_STORE },
    );
  }
}

export async function PUT(request: Request) {
  const owner = ownerOf(await auth());
  if (!owner) return NextResponse.json({ error: "Auth required" }, { status: 401, headers: NO_STORE });

  const origin = request.headers.get("origin");
  if (!origin || origin !== new URL(request.url).origin) {
    return NextResponse.json({ error: "Origin rejected" }, { status: 403, headers: NO_STORE });
  }

  try {
    const contentType = request.headers.get("content-type") || "";
    const normalizedContentType = contentType.toLowerCase();
    if (normalizedContentType !== "application/json" && !normalizedContentType.startsWith("application/json;")) {
      return NextResponse.json({ error: "Content-Type must be application/json" }, { status: 415, headers: NO_STORE });
    }
    const contentLength = Number(request.headers.get("content-length") || 0);
    if (Number.isFinite(contentLength) && contentLength > 1048576) {
      return NextResponse.json({ error: "Payload too large" }, { status: 413, headers: NO_STORE });
    }
    const raw = await request.text();
    if (new TextEncoder().encode(raw).byteLength > 1048576) {
      return NextResponse.json({ error: "Payload too large" }, { status: 413, headers: NO_STORE });
    }
    let body: unknown;
    try {
      body = JSON.parse(raw);
    } catch {
      return NextResponse.json({ error: "Invalid JSON" }, { status: 400, headers: NO_STORE });
    }
    const input = parseOcpContextInput(body);
    const context = await saveOcpWorkingContext(getDb(), owner, input);
    return NextResponse.json({ context }, { headers: NO_STORE });
  } catch (error) {
    if (error instanceof OcpContextConflictError) {
      return NextResponse.json(
        { error: "OCP_CONTEXT_VERSION_CONFLICT", currentVersion: error.currentVersion },
        { status: 409, headers: NO_STORE },
      );
    }
    const code = error instanceof Error ? error.message : "";
    const validation = /^[A-Z][A-Z0-9_]+$/.test(code) &&
      (code.endsWith("_INVALID") || code.startsWith("BOC_") ||
       code.startsWith("SOURCE_HASH_") || code.startsWith("EXPECTED_VERSION_"));
    const status = validation ? 400 : 500;
    return NextResponse.json(
      { error: validation ? code : "OCP context unavailable" },
      { status, headers: NO_STORE },
    );
  }
}
