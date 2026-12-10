import { prepareLocalTransfer,sealLocalTransfer,type LocalEnvelope,type LocalTransfer,type TransferBinding } from "./custodia-portable";
/** Candidate read-only adapter. Requires authenticated caller and explicit owner
 * consent above this layer. No database creation, key creation or source cleanup. */
async function openExisting():Promise<IDBDatabase>{return new Promise((resolve,reject)=>{
 const req=indexedDB.open("khora-custodia-v1");
 req.onupgradeneeded=()=>{req.transaction?.abort();reject(Error("portable_source_missing"));};
 req.onerror=()=>reject(Error("portable_source_unavailable"));
 req.onsuccess=()=>{const db=req.result;if(db.version!==1||!db.objectStoreNames.contains("keys")||!db.objectStoreNames.contains("records")){db.close();reject(Error("portable_source_schema"));return;}resolve(db);};
 });}
async function readCut(db:IDBDatabase,owner:string):Promise<{rows:LocalEnvelope[];key:CryptoKey}>{return new Promise((resolve,reject)=>{
 const tx=db.transaction(["keys","records"],"readonly"),store=tx.objectStore("records"),rows:LocalEnvelope[]=[];
 let sourceKey:CryptoKey|undefined,invalid=false;
 const kr=tx.objectStore("keys").get(owner);kr.onsuccess=()=>{sourceKey=kr.result;};
 const cursor=store.openCursor();cursor.onsuccess=()=>{const c=cursor.result;if(!c)return;const k=c.key;
 if(typeof k==="string"&&k.startsWith(owner+":")){const row=c.value as LocalEnvelope|undefined;if(!row||row.owner!==owner||typeof row.id!=="string"||k!==owner+":"+row.id)invalid=true;else rows.push(row);}
 c.continue();};
 tx.onabort=()=>reject(Error("portable_source_read_aborted"));
 tx.oncomplete=()=>{if(invalid||!sourceKey||!rows.length){reject(Error("portable_source_incomplete"));return;}resolve({rows,key:sourceKey});};
 });}
export async function exportExistingLocalCut(b:TransferBinding,transferKey:CryptoKey):Promise<LocalTransfer>{
 if(typeof location==="undefined"||location.origin!==b.sourceOrigin||location.protocol!=="https:")throw Error("portable_source_origin");
 if(typeof b.owner!=="string"||!b.owner||b.owner!==b.owner.trim())throw Error("portable_binding_invalid");
 const db=await openExisting();try{const cut=await readCut(db,b.owner);return await sealLocalTransfer(cut.rows,b,cut.key,transferKey);}finally{db.close();}
}

/** Candidate only; do not call from active UI. Exact approval binding is not
 * proof of authenticated identity or human consent. These must be independently
 * established by the future caller, along with secure transfer-key delivery.
 * Existing DB only. No source cleanup, no overwrites, no production wiring. */
export type CutApproval=TransferBinding&{inventorySha256:string};
type CutResult={state:"committed_verified";added:number;identical:number;inventorySha256:string}|{state:"committed_unverified";added:number;reason:"readback_or_context_changed"};
type Plan=Awaited<ReturnType<typeof prepareLocalTransfer>>;
function checkApproval(b:TransferBinding,approval:CutApproval,c:LocalTransfer){
 if(approval.owner!==b.owner||approval.sourceOrigin!==b.sourceOrigin||approval.destinationOrigin!==b.destinationOrigin||approval.transferId!==b.transferId||approval.expectedCount!==b.expectedCount||!(/^[a-f0-9]{64}$/).test(approval.inventorySha256)||approval.inventorySha256!==c.inventorySha256)throw Error("portable_approval_mismatch");
}
function requireCurrent(current:()=>boolean){if(!current())throw Error("portable_context_changed");}
/** Keep the single readwrite transaction active during async WebCrypto.
 * The bounded get chain is internal, never writes or reopens a transaction.
 * A stalled crypto operation aborts instead of committing a partial cut. */
function atomicAdd(db:IDBDatabase,b:TransferBinding,c:LocalTransfer,sha:string,transfer:CryptoKey,fresh:CryptoKey,current:()=>boolean):Promise<Plan>{
 return new Promise((resolve,reject)=>{
  const tx=db.transaction(["keys","records"],"readwrite"),keys=tx.objectStore("keys"),records=tx.objectStore("records");
  let selected:CryptoKey|undefined,hadKey=false,plan:Plan|undefined,ready=false,scheduled=false,failed=false,cause:unknown;
  const rows:LocalEnvelope[]=[];const deadline=performance.now()+20000;let spins=0;
  const abort=(error:unknown)=>{if(failed)return;failed=true;cause=error;try{tx.abort();}catch{/* completion handled by transaction */}};
  const timer=setTimeout(()=>abort(Error("portable_transaction_timeout")),20000);
  tx.onabort=()=>{clearTimeout(timer);reject(cause??tx.error??Error("portable_transaction_aborted"));};
  tx.oncomplete=()=>{clearTimeout(timer);if(!failed&&scheduled&&plan)resolve(plan);else reject(cause??Error("portable_transaction_incomplete"));};
  const kr=keys.get(b.owner);kr.onsuccess=()=>{selected=kr.result as CryptoKey|undefined;hadKey=selected!==undefined;};
  const cursor=records.openCursor();cursor.onsuccess=()=>{
   try{requireCurrent(current);const cur=cursor.result;if(cur){const k=cur.key;if(typeof k==="string"&&k.startsWith(b.owner+":")){const row=cur.value as LocalEnvelope|undefined;if(!row||row.owner!==b.owner||typeof row.id!=="string"||k!==b.owner+":"+row.id||rows.length>=10000)throw Error("portable_destination_invalid");rows.push(row);}cur.continue();return;}
    if(!hadKey&&rows.length)throw Error("portable_destination_key_missing");
    const k=selected??fresh;
    // prepare checks key validity, all conflicts and exact approved inventory.
    void prepareLocalTransfer(c,b,sha,transfer,k,rows).then(p=>{if(!failed){plan=p;ready=true;}},abort);
    const keepAlive=()=>{
     if(failed)return;
     try{requireCurrent(current);if(performance.now()>deadline||++spins>50000)throw Error("portable_transaction_timeout");
      if(ready&&plan){if(!hadKey)keys.add(k,b.owner);for(const row of plan.add)records.add(row,b.owner+":"+row.id);scheduled=true;clearTimeout(timer);return;}
      const ping=keys.get(b.owner);ping.onsuccess=keepAlive;
     }catch(err){abort(err);}
    };keepAlive();
   }catch(err){abort(err);}
  };
 });
}
export async function commitExistingLocalTransfer(capsule:LocalTransfer,binding:TransferBinding,approval:CutApproval,transferKey:CryptoKey,isCurrent:()=>boolean):Promise<CutResult>{
 const b=structuredClone(binding),c=structuredClone(capsule),approved=structuredClone(approval);
 if(typeof location==="undefined"||location.protocol!=="https:"||location.origin!==b.destinationOrigin)throw Error("portable_destination_origin");
 checkApproval(b,approved,c);requireCurrent(isCurrent);
 // Fresh key stays in memory unless the transaction proves there is no owner key or record.
 const fresh=await crypto.subtle.generateKey({name:"AES-GCM",length:256},false,["encrypt","decrypt"]);
 requireCurrent(isCurrent);const db=await openExisting();
 try{const plan=await atomicAdd(db,b,c,approved.inventorySha256,transferKey,fresh,isCurrent);
  // A readback failure after commit is NOT rollback. Preserve source and report uncertainty.
  try{requireCurrent(isCurrent);const cut=await readCut(db,b.owner);const verified=await prepareLocalTransfer(c,b,approved.inventorySha256,transferKey,cut.key,cut.rows);requireCurrent(isCurrent);
   if(verified.add.length!==0||verified.identical.length!==b.expectedCount)throw Error("portable_destination_readback");
   return{state:"committed_verified",added:plan.add.length,identical:plan.identical.length,inventorySha256:approved.inventorySha256};
  }catch{return{state:"committed_unverified",added:plan.add.length,reason:"readback_or_context_changed"};}
 }finally{db.close();}
}
