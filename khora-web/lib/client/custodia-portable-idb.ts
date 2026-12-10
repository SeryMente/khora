import { sealLocalTransfer,type LocalEnvelope,type LocalTransfer,type TransferBinding } from "./custodia-portable";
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
