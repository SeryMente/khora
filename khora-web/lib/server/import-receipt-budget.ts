/** Shared wall-clock budget for read-only receipt recovery. Pending database
 * SELECTs may finish under the pool's own timeout, but cannot start another
 * stage or publish a receipt after expiry. Never apply this to a writer. */
export const IMPORT_RECEIPT_BUDGET_MS=35000;
export function receiptSignal(parent?:AbortSignal):AbortSignal{
 const deadline=AbortSignal.timeout(IMPORT_RECEIPT_BUDGET_MS);
 return parent?AbortSignal.any([parent,deadline]):deadline;
}
export function checkReceiptBudget(signal:AbortSignal){
 if(signal.aborted)throw Error("receipt_deadline");
}
export function withinReceiptBudget<T>(signal:AbortSignal,start:()=>Promise<T>,disposeLate?:(value:T)=>void):Promise<T>{
 return new Promise<T>((resolve,reject)=>{
  if(signal.aborted){reject(Error("receipt_deadline"));return;}
  let done=false;
  const abort=()=>{if(done)return;done=true;signal.removeEventListener("abort",abort);reject(Error("receipt_deadline"));};
  const finish=()=>{done=true;signal.removeEventListener("abort",abort);};
  signal.addEventListener("abort",abort,{once:true});
  if(signal.aborted){abort();return;}
  let pending:Promise<T>;
  try{pending=start();}catch(error){if(!done){finish();reject(error);}return;}
  Promise.resolve(pending).then(value=>{
   if(done||signal.aborted){if(!done)abort();try{disposeLate?.(value);}catch{}return;}
   finish();resolve(value);
  },error=>{if(!done){finish();reject(error);}});
 });
}
