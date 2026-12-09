import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { entradaGuiaValida, MAX_GUIA_BODY_BYTES } from "@/lib/cronica/guia-semantica";
import { orientarConGroq } from "@/lib/server/cronica-guia-semantica";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export const maxDuration=15;
const reply=(sugerencia:unknown=null,status=200)=>NextResponse.json({sugerencia},{status,headers:{"Cache-Control":"no-store"}});
// Single explicitly enabled owner during pilot; in-memory throttle, not a billing quota.
let windowStart=0,requests=0;
function allowAttempt(now=Date.now()){
  if(now-windowStart>=60000||now<windowStart){windowStart=now;requests=0;}
  if(requests>=6)return false;
  requests++;return true;
}
async function readBounded(req:Request):Promise<unknown>{
  const declared=req.headers.get("content-length");
  if(declared!==null&&(!/^\d+$/.test(declared)||Number(declared)>MAX_GUIA_BODY_BYTES))return null;
  if(!req.body)return null;
  const reader=req.body.getReader(),decoder=new TextDecoder("utf-8",{fatal:true});
  let total=0,body="";
  try{
    for(;;){const r=await reader.read();if(r.done)break;total+=r.value.byteLength;if(total>MAX_GUIA_BODY_BYTES){await reader.cancel();return null;}body+=decoder.decode(r.value,{stream:true});}
    body+=decoder.decode();return JSON.parse(body);
  }catch{return null;}finally{reader.releaseLock();}
}
export async function POST(req:Request){
  // Fail closed. Enable only after processing authorization and independent acceptance.
  if(process.env.CRONICA_GUIA_SEMANTICA_ENABLED!=="true")return reply();
  try{
    const owner=(await auth())?.user?.email;
    if(!owner)return reply(null,401);
    const allowed=process.env.CRONICA_GUIA_SEMANTICA_OWNER?.trim().toLowerCase();
    if(!allowed||owner.toLowerCase()!==allowed)return reply(null,403);
    if(req.headers.get("origin")!==new URL(req.url).origin)return reply(null,403);
    if(req.headers.get("content-type")?.split(";")[0].trim().toLowerCase()!=="application/json")return reply(null,415);
    const key=process.env.GROQ_API_KEY;
    if(!key||req.signal.aborted)return reply();
    const body=await readBounded(req);
    if(!entradaGuiaValida(body)||req.signal.aborted)return reply(null,400);
    if(!allowAttempt())return reply(null,429);
    return reply(await orientarConGroq(body,key,req.signal));
  }catch{return reply();}
}
