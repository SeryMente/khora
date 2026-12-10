// @l0 L0-002 · Verified manual release identity is distinct from Git integration metadata.
import { NextResponse } from "next/server";
import { getReleaseIdentity } from "../../../lib/release-identity";
export const dynamic="force-dynamic";
export async function GET(){
 const r=getReleaseIdentity();
 return NextResponse.json({commit:r.commit??"sin-metadatos-de-git",rama:r.branch??"sin-metadatos-de-git",desplegado_desde_git:r.fromGit,fuente_commit:r.source,entorno:r.environment,rutas:["/sistema/custodia","/api/volcado"],ahora:new Date().toISOString()});
}
