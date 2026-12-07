"use client";
import type { CapturaSnapshot } from "../custodia/contrato";
// Non-extractable device key, not E2E and not protection against same-origin XSS.
// IndexedDB quota/private-mode errors MUST reach the UI. Never claim durability on failure.
const DB = "khora-custodia-v1";
async function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => { r.result.createObjectStore("records"); r.result.createObjectStore("keys"); };
    r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error);
  });
}
async function read(db: IDBDatabase, store: string, id: string): Promise<any> {
  return new Promise((resolve, reject) => { const r = db.transaction(store).objectStore(store).get(id); r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); });
}
async function put(db: IDBDatabase, store: string, id: string, value: unknown): Promise<void> {
  return new Promise((resolve, reject) => {
    const t = db.transaction(store, "readwrite"); t.objectStore(store).put(value, id);
    t.oncomplete = () => resolve(); t.onerror = () => reject(t.error); t.onabort = () => reject(t.error || new Error("local_transaction_aborted"));
  });
}
function equalBytes(a: ArrayBuffer | Uint8Array, b: ArrayBuffer | Uint8Array): boolean {
  const x = a instanceof Uint8Array ? a : new Uint8Array(a), y = b instanceof Uint8Array ? b : new Uint8Array(b);
  return x.length === y.length && x.every((value, i) => value === y[i]);
}
async function addOriginal(db: IDBDatabase, id: string, value: unknown): Promise<void> {
  return new Promise((resolve, reject) => {
    const t = db.transaction("records", "readwrite"); const request = t.objectStore("records").add(value, id);
    t.oncomplete = () => resolve(); t.onabort = () => reject(request.error || t.error || new Error("local_transaction_aborted"));
  });
}
// Recheck the exact authenticated envelope inside the write transaction after
// any asynchronous decryption/digest. Undefined = compare only; null = delete.
async function changeRecordIfUnchanged(db: IDBDatabase, id: string, original: any, replacement?: unknown): Promise<"same" | "missing" | "changed"> {
  return new Promise((resolve, reject) => {
    const t = db.transaction("records", "readwrite"), store = t.objectStore("records");
    let result: "same" | "missing" | "changed" = "missing";
    const current = store.get(id);
    current.onsuccess = () => {
      const row = current.result;
      if (!row) return;
      if (row.owner !== original.owner || row.id !== original.id || row.kind !== original.kind || row.sessionId !== original.sessionId || row.part !== original.part || !equalBytes(row.iv, original.iv) || !equalBytes(row.data, original.data)) { result = "changed"; return; }
      result = "same";
      if (replacement === null) store.delete(id);
      else if (replacement !== undefined) store.put(replacement, id);
    };
    t.oncomplete = () => resolve(result);
    t.onabort = () => reject(t.error || Error("local_transaction_aborted"));
  });
}
async function key(db: IDBDatabase, owner: string): Promise<CryptoKey> {
  const existing = await read(db, "keys", owner);
  if (existing) return existing;
  const generated = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
  // Key creation and the absence of historical envelopes must be checked atomically.
  // A missing key with existing ciphertext is a recovery incident, not a new owner.
  return new Promise((resolve, reject) => {
    const t = db.transaction(["keys", "records"], "readwrite");
    const keys = t.objectStore("keys"), records = t.objectStore("records");
    let selected: CryptoKey | undefined;
    const current = keys.get(owner);
    current.onsuccess = () => {
      if (current.result) { selected = current.result; return; }
      const ids = records.getAllKeys();
      ids.onsuccess = () => {
        if (ids.result.some(id => typeof id === "string" && id.startsWith(owner + ":"))) return;
        keys.add(generated, owner);
        selected = generated;
      };
    };
    t.oncomplete = () => selected ? resolve(selected) : reject(Error("local_key_unavailable"));
    t.onabort = () => reject(t.error || Error("local_key_unavailable"));
  });
}
async function save(owner: string, id: string, bytes: ArrayBuffer, meta: Record<string, unknown>, immutableRecord = false, allowPrefixGrowth = false) {
  if (!owner) throw new Error("local_owner_not_ready");
  const db = await open();
  try {
    const iv = crypto.getRandomValues(new Uint8Array(12)); const k = await key(db, owner);
    const data = await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: new TextEncoder().encode(owner + ":" + id) }, k, bytes);
    const record = { ...meta, owner, id, iv, data };
    const recordKey = owner + ":" + id;
    if (!immutableRecord) await put(db, "records", recordKey, record);
    else {
      // Microphone checkpoints grow under one part index. Other callers keep
      // fixed parts immutable. On conflict, never discard the first envelope.
      const conflict = meta.kind === "revision" ? "local_revision_conflict" : "local_audio_conflict";
      const changed = meta.kind === "revision" ? "local_revision_changed" : "local_audio_changed";
      for (let attempt = 0; attempt < 3; attempt++) {
        try { await addOriginal(db, recordKey, record); return; }
        catch (error) {
          if (!(error instanceof DOMException) || error.name !== "ConstraintError") throw error;
        }
        const existing = await read(db, "records", recordKey);
        if (!existing) continue;
        if (existing.owner !== owner || existing.id !== id || existing.kind !== meta.kind || existing.sessionId !== meta.sessionId || existing.part !== meta.part) throw Error(conflict);
        let original: ArrayBuffer;
        try { original = await crypto.subtle.decrypt({ name: "AES-GCM", iv: existing.iv, additionalData: new TextEncoder().encode(recordKey) }, k, existing.data); }
        catch { throw Error(conflict); }
        let same = false;
        try {
          same = equalBytes(original, bytes);
          const grows = allowPrefixGrowth && original.byteLength < bytes.byteLength && equalBytes(original, new Uint8Array(bytes).subarray(0, original.byteLength));
          if (!same && !grows) throw Error(conflict);
        } finally { new Uint8Array(original).fill(0); }
        // Exact retries do not change metadata; growth preserves every old byte.
        if (await changeRecordIfUnchanged(db, recordKey, existing, same ? undefined : record) === "same") return;
      }
      throw Error(changed);
    }
  } finally { db.close(); }
}
export async function guardarSnapshotLocal(owner: string, snapshot: CapturaSnapshot, immutableCut = false): Promise<void> {
  const bytes=new TextEncoder().encode(JSON.stringify(snapshot)).buffer;
  if(immutableCut){await save(owner,"revision:"+snapshot.sessionId+":"+snapshot.revisionId,bytes,{kind:"revision",at:snapshot.clientAt},true);return;}
  await save(owner, "snapshot:" + snapshot.sessionId, bytes, { kind: "snapshot", at: snapshot.clientAt });
}
export async function guardarAudioLocal(owner: string, sessionId: string, part: number, blob: Blob, meta: Record<string, unknown>, allowPrefixGrowth = false): Promise<void> {
  await save(owner, `audio:${sessionId}:${part}`, await blob.arrayBuffer(), { ...meta, kind: "audio", sessionId, part, mime: blob.type }, true, allowPrefixGrowth);
}
type LocalRecordIdentity = { id: string; kind: "audio" | "snapshot" | "revision"; sessionId: string; part?: number; revisionId?: string };
type LocalIncident = { sessionId: string | null; reason: "local_record_invalid" | "local_key_unavailable" | "local_record_unreadable" };
type LocalRecovery = { snapshots: CapturaSnapshot[]; audios: { sessionId: string; part: number; blob: Blob; meta: any }[]; incidencias?: LocalIncident[] };
function localRecordIdentity(owner: string, recordKey: string): LocalRecordIdentity | null {
  const id=recordKey.slice(owner.length+1), [kind,sessionId,index,...rest]=id.split(":");
  if(!sessionId||rest.length)return null;
  if(kind==="snapshot"&&index===undefined)return {id,kind,sessionId};
  if(kind==="revision"&&index)return {id,kind,sessionId,revisionId:index};
  if(kind==="audio"&&index&&/^[1-9][0-9]*$/.test(index)&&Number.isSafeInteger(Number(index)))return {id,kind,sessionId,part:Number(index)};
  return null;
}
// Keys and values are selected within one readonly transaction. The store key,
// not mutable metadata, determines the owner and session to inspect.
async function readSelectedRecords(db: IDBDatabase, owner: string, sessionId?: string): Promise<{key:string;identity:LocalRecordIdentity|null;row:any}[]> {
  return new Promise((resolve,reject)=>{
    const t=db.transaction("records"), store=t.objectStore("records"), out:{key:string;identity:LocalRecordIdentity|null;row:any}[]=[];
    const keys=store.getAllKeys();
    keys.onsuccess=()=>{
      for(const key of keys.result){
        if(typeof key!=="string"||!key.startsWith(owner+":"))continue;
        const identity=localRecordIdentity(owner,key);
        // Unknown same-owner keys cannot be assumed to belong elsewhere.
        if(sessionId&&identity&&identity.sessionId!==sessionId)continue;
        const item={key,identity,row:undefined as any};out.push(item);
        const value=store.get(key);value.onsuccess=()=>{item.row=value.result;};
      }
    };
    t.oncomplete=()=>resolve(out);t.onabort=()=>reject(t.error||Error("local_inventory_aborted"));
  });
}
export async function recuperarLocal(owner: string, options: {sessionId?:string; permitirParcial?:boolean} = {}): Promise<LocalRecovery> {
  if(!owner)throw Error("local_owner_not_ready");
  const db=await open();
  try {
    const result:LocalRecovery={snapshots:[],audios:[]};
    if(options.permitirParcial)result.incidencias=[];
    const report=(identity:LocalRecordIdentity|null,reason:LocalIncident["reason"])=>{
      if(!options.permitirParcial)throw Error(reason);
      result.incidencias!.push({sessionId:identity?.sessionId??null,reason});
    };
    const rows=await readSelectedRecords(db,owner,options.sessionId);
    if(!rows.length)return result;
    // Recovery is read-only: never generate a replacement key for old data.
    const k=await read(db,"keys",owner);
    for(const {key:recordKey,identity,row} of rows){
      if(!identity||!row||row.owner!==owner||row.id!==identity.id||row.kind!==identity.kind||
        (identity.kind==="audio"&&(row.sessionId!==identity.sessionId||row.part!==identity.part))){report(identity,"local_record_invalid");continue;}
      if(!k){report(identity,"local_key_unavailable");continue;}
      let bytes:ArrayBuffer|undefined;
      try {
        bytes=await crypto.subtle.decrypt({name:"AES-GCM",iv:row.iv,additionalData:new TextEncoder().encode(recordKey)},k,row.data);
        if(identity.kind==="audio"){
          if(!bytes.byteLength)throw Error("empty_audio");
          result.audios.push({sessionId:identity.sessionId,part:identity.part!,blob:new Blob([bytes],{type:row.mime}),meta:row});
        }else{
          const snap=JSON.parse(new TextDecoder().decode(bytes));
          if(!snap||snap.sessionId!==identity.sessionId||typeof snap.revisionId!=="string"||!snap.revisionId||
            (identity.kind==="revision"&&snap.revisionId!==identity.revisionId)||!Array.isArray(snap.audioPartes)||
            typeof snap.texto!=="string"||typeof snap.parcial!=="string"||!Number.isFinite(snap.clientAt))throw Error("invalid_snapshot");
          result.snapshots.push(snap);
        }
      }catch{report(identity,"local_record_unreadable");}
      finally{if(bytes)new Uint8Array(bytes).fill(0);}
    }
    result.snapshots.sort((a,b)=>b.clientAt-a.clientAt);return result;
  }finally{db.close();}
}
export async function confirmarAudioLocal(owner: string, sessionId: string, part: number, expectedSha256: string): Promise<void> {
  if (!owner || typeof expectedSha256 !== "string" || !/^[a-f0-9]{64}$/i.test(expectedSha256)) throw Error("local_audio_receipt_invalid");
  const id = `audio:${sessionId}:${part}`, recordKey = owner + ":" + id;
  const db = await open();
  try {
    const original = await read(db, "records", recordKey);
    if (!original) return; // Already confirmed, or no local copy was ever created.
    if (original.owner !== owner || original.id !== id || original.kind !== "audio" || original.sessionId !== sessionId || original.part !== part) throw Error("local_audio_conflict");
    // Never generate a replacement key merely to authorize deletion.
    const k = await read(db, "keys", owner);
    if (!k) throw Error("local_key_unavailable");
    const clear = await crypto.subtle.decrypt({ name: "AES-GCM", iv: original.iv, additionalData: new TextEncoder().encode(recordKey) }, k, original.data);
    try {
      const hash = await crypto.subtle.digest("SHA-256", clear);
      const sha = Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2, "0")).join("");
      if (sha !== expectedSha256.toLowerCase()) throw Error("local_audio_receipt_mismatch");
    } finally { new Uint8Array(clear).fill(0); }
    if (await changeRecordIfUnchanged(db, recordKey, original, null) === "changed") throw Error("local_audio_changed");
  } finally { db.close(); }
}
/** Exact checkpoint request and authenticated receipt, retained only for local cleanup. */
export type CheckpointLocalConfirmado = { owner: string; sessionId: string; revisionId: string; snapshotJson: string; sha256: string };
type CierreLocalConfirmado = { checkpoint: CheckpointLocalConfirmado; archive: {id: string; sessionId: string; sha256: string}; archiveText: string };
export async function sha256TextoLocal(text: string): Promise<string> {
  const bytes=new TextEncoder().encode(text);
  try { return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)), b=>b.toString(16).padStart(2,"0")).join(""); }
  finally { bytes.fill(0); }
}
export async function cerrarSnapshotLocal(owner: string, sessionId: string, proof?: CierreLocalConfirmado): Promise<boolean> {
  // A seal alone says nothing about an unsubmitted or newer local revision.
  // Require the exact checkpoint committed by the server and the archive receipt.
  if(!owner||!proof||proof.checkpoint.owner!==owner||proof.checkpoint.sessionId!==sessionId||
    !proof.archive.id||proof.archive.sessionId!==sessionId||typeof proof.archiveText!=="string")return false;
  const checkpoint=proof.checkpoint;
  let snap: CapturaSnapshot;
  try { snap=JSON.parse(checkpoint.snapshotJson); } catch { return false; }
  if(!snap||snap.sessionId!==sessionId||!checkpoint.revisionId||snap.revisionId!==checkpoint.revisionId||
    typeof snap.texto!=="string"||typeof snap.parcial!=="string")return false;
  // The POST checkpoint route hashes these exact bytes, including a partial-only leading separator.
  const text=snap.texto+(snap.parcial?"\n\n"+snap.parcial:"");
  if(await sha256TextoLocal(text)!==checkpoint.sha256||await sha256TextoLocal(proof.archiveText)!==proof.archive.sha256)return false;
  const id="snapshot:"+sessionId, recordKey=owner+":"+id, db=await open();
  try {
    const original=await read(db,"records",recordKey);
    if(!original)return true;
    if(original.owner!==owner||original.id!==id||original.kind!=="snapshot")return false;
    const key=await read(db,"keys",owner);if(!key)return false;
    const expected=new TextEncoder().encode(checkpoint.snapshotJson);
    let clear:ArrayBuffer|undefined;
    try {
      clear=await crypto.subtle.decrypt({name:"AES-GCM",iv:original.iv,additionalData:new TextEncoder().encode(recordKey)},key,original.data);
      if(!equalBytes(clear,expected))return false;
    } catch { return false; }
    finally { expected.fill(0);if(clear)new Uint8Array(clear).fill(0); }
    // A concurrent replacement after decryption must survive this cleanup.
    return await changeRecordIfUnchanged(db,recordKey,original,null)!=="changed";
  } finally { db.close(); }
}
