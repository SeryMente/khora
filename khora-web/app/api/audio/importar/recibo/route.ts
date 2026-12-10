import { auth } from "@/auth";
import { getDb } from "@/lib/server/neon";
import { fetchStoredObject, storageLocation } from "@/lib/server/object-storage";
import { recoverImportReceipt } from "@/lib/server/import-receipt";
import { handleImportReceipt } from "@/lib/server/import-receipt-http";
import { receiptSignal,withinReceiptBudget } from "@/lib/server/import-receipt-budget";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export const maxDuration=45;
export async function POST(req:Request){
 try{
  const signal=receiptSignal(req.signal);
  const session=await withinReceiptBudget(signal,()=>auth());
  return await handleImportReceipt(req,session?.user?.email??undefined,process.env.KHORA_TRANSCRIPTION_RESUME_ORIGIN,(input,deadline)=>recoverImportReceipt(input,{
   query:async(sql,params)=>getDb().query(sql,params),
   read:(url,signal)=>fetchStoredObject(url,{cache:"no-store",redirect:"error",signal}),
   location:storageLocation()
  },deadline),signal);
 }catch{
  return Response.json({detail:"Recibo no disponible"},{status:503,headers:{"Cache-Control":"private, no-store"}});
 }
}
