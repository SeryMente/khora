import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { z } from "zod";
import { listarLugares,eliminarLugar,recordarLugarArchivado } from "@/lib/server/cronica-lugares";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store","Vary":"Cookie"}});
async function owner(){return (await auth())?.user?.email||null;}
function originOK(req:Request){const origin=req.headers.get("origin");return !origin||origin===new URL(req.url).origin;}
export async function GET(){const email=await owner();if(!email)return reply({error:"no_autenticado"},401);try{return reply({places:await listarLugares(email)});}catch{return reply({error:"catalogo_no_disponible"},503);}}
export async function POST(req:Request){const email=await owner();if(!email)return reply({error:"no_autenticado"},401);
  if(!originOK(req))return reply({error:"origen_no_admitido"},403);
  const input=z.object({sessionId:z.string().uuid()}).strict().safeParse(await req.json().catch(()=>null));if(!input.success)return reply({error:"solicitud_invalida"},400);
  try{return reply({result:await recordarLugarArchivado(email,input.data.sessionId)});}catch{return reply({error:"catalogo_no_disponible"},503);}}
export async function DELETE(req:Request){const email=await owner();if(!email)return reply({error:"no_autenticado"},401);
  if(!originOK(req))return reply({error:"origen_no_admitido"},403);
  const input=z.object({id:z.string().uuid()}).strict().safeParse(await req.json().catch(()=>null));if(!input.success)return reply({error:"solicitud_invalida"},400);
  try{await eliminarLugar(email,input.data.id);return reply({ok:true});}catch{return reply({error:"catalogo_no_disponible"},503);}}
