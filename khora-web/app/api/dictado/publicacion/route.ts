import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { getDb } from "@/lib/server/neon";
import { listPersonalConsents, revokePersonalConsent, PersonalConsentIdentitySchema, PersonalConsentCursorSchema } from "@/lib/server/consentimiento-publicacion";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const json=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store","Vary":"Cookie"}});
export async function GET(req:NextRequest){
  const owner=(await auth())?.user?.email;if(!owner)return json({error:"no_autenticado"},401);
  try{
    const at=req.nextUrl.searchParams.get("at"),id=req.nextUrl.searchParams.get("id");
    const cursor=at!==null||id!==null?PersonalConsentCursorSchema.safeParse({at,id}):null;
    if(cursor&&!cursor.success)return json({error:"cursor_invalido"},400);
    return json(await listPersonalConsents(getDb(),owner,cursor?.success?cursor.data:null));
  }catch{return json({error:"consentimientos_no_disponibles"},503);}
}
export async function POST(req:NextRequest){
  const owner=(await auth())?.user?.email;if(!owner)return json({error:"no_autenticado"},401);
  if(req.headers.get("origin")!==req.nextUrl.origin)return json({error:"origen_no_autorizado"},403);
  const parsed=PersonalConsentIdentitySchema.safeParse(await req.json().catch(()=>null));
  if(!parsed.success)return json({error:"identidad_invalida"},400);
  try{
    const result=await revokePersonalConsent(getDb(),owner,parsed.data);
    return result?json({status:"REVOKED",...result}):json({error:"no_encontrado"},404);
  }catch{return json({error:"revocacion_no_confirmada"},503);}
}
