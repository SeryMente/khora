import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { z } from "zod";
import { direccionDeCaptura } from "@/lib/server/cronica-geoapify";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store","Vary":"Cookie"}});
export async function POST(req:Request){
 const owner=(await auth())?.user?.email;if(!owner)return reply({error:"no_autenticado"},401);
 const origin=req.headers.get("origin");if(origin!==new URL(req.url).origin)return reply({error:"origen_no_admitido"},403);
 const p=z.object({sessionId:z.string().uuid(),positionAt:z.string().datetime({offset:true}),consent:z.literal(true)}).strict().safeParse(await req.json().catch(()=>null));
 if(!p.success)return reply({error:"solicitud_invalida"},400);
 return reply(await direccionDeCaptura(owner,p.data.sessionId,p.data.positionAt,req.signal));
}
