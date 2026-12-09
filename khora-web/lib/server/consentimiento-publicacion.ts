import { z } from "zod";
import { PERSONAL_PUBLICATION_CONTRACT, isExactPersonalPair } from "../cronica/publicacion";
import { leerEvidenciaCronica } from "./cronica-evidencia";
import type { HandoffQueryable } from "./handoff-integracion";

export const PersonalConsentIdentitySchema = z.object({
  intentId:z.string().uuid(), sessionId:z.string().min(1).max(180),
  volcadoId:z.string().uuid(), version:z.number().int().positive().max(2147483647),
  sourceSha256:z.string().regex(/^[0-9a-f]{64}$/)
}).strict();
export type PersonalConsentIdentity = z.infer<typeof PersonalConsentIdentitySchema>;
export type PersonalConsentSource = PersonalConsentIdentity & {owner:string; evidenceSha256:string};
export type PersonalConsentStatus = "AUTHORIZED"|"HOLD_ACTIVATION"|"HOLD_IDENTITY"|"HOLD_LEGACY"|"HOLD_DISABLED"|"HOLD_REVOKED"|"HOLD_REVISION"|"HOLD_EVIDENCE";
const digest=(x:unknown)=>typeof x==="string"&&/^[0-9a-f]{64}$/.test(x);
const iso=(x:unknown):string|null=>{if(x==null)return null;const d=new Date(x as string);return Number.isFinite(d.getTime())?d.toISOString():null;};
const values=(owner:string,p:PersonalConsentIdentity)=>[owner,p.intentId,p.sessionId,p.volcadoId,p.version,p.sourceSha256];
const where="owner=$1 AND intent_id=$2::uuid AND session_id=$3 AND volcado_id=$4::uuid AND version=$5 AND source_sha256=$6";

/**
 * SERVER ONLY: the consumer supplies a trusted transaction client, not request
 * data. Activation is a separately approved UTC cut, not inferred from archive
 * timestamps. Recheck inside reserve, begin and final send transaction. Keep
 * the volcado and handoff row locks until the actual transport is initiated;
 * revocation serializes on the handoff row. An already initiated external
 * effect cannot be withdrawn by this check. No provider effect occurs here.
 */
export async function lockPersonalConsent(client:HandoffQueryable, source:PersonalConsentSource, activationCut:string|undefined = process.env.MB_PERSONAL_DUAL_ACTIVATED_AT):Promise<PersonalConsentStatus>{
  if(typeof activationCut!=="string"||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(activationCut)||!iso(activationCut)||Date.parse(activationCut)>Date.now())return "HOLD_ACTIVATION";
  const {owner,evidenceSha256,...identity}=source;
  if(!owner||!digest(evidenceSha256)||!PersonalConsentIdentitySchema.safeParse(identity).success)return "HOLD_IDENTITY";
  // Lock current source first, in the same order as archival. Version writes
  // for v1 handoffs serialize on this row via migration 037.
  const session=await client.query("SELECT session_id FROM dictado_session WHERE session_id=$1 AND volcado_id=$2::uuid FOR UPDATE",[identity.sessionId,identity.volcadoId]);
  if(session.rows.length!==1)return "HOLD_IDENTITY";
  const v=await client.query("SELECT id,usuario,session_id,modalidad,sha256 FROM volcado WHERE id=$1::uuid AND usuario=$2 AND session_id=$3 FOR UPDATE",[identity.volcadoId,owner,identity.sessionId]);
  if(v.rows.length!==1||v.rows[0].modalidad!=="cronica")return "HOLD_IDENTITY";
  const h=await client.query("SELECT publication_contract,consent_checkpoint_revision,consent_revoked_at,created_at,state,mode,auto_publish,publication_authorized,destinations,representations FROM integration_handoff WHERE "+where+" FOR UPDATE",values(owner,identity));
  if(h.rows.length!==1)return "HOLD_IDENTITY";
  const row=h.rows[0];
  if(row.publication_contract!==PERSONAL_PUBLICATION_CONTRACT)return "HOLD_LEGACY";
  if(!iso(row.created_at)||Date.parse(row.created_at)<Date.parse(activationCut))return "HOLD_ACTIVATION";
  if(row.consent_revoked_at!==null)return "HOLD_REVOKED";
  if(row.state!=="queued"||row.mode!=="cronica"||row.auto_publish!==true||row.publication_authorized!==true||!isExactPersonalPair(row.destinations))return "HOLD_DISABLED";
  const latest=await client.query("SELECT version,sha256 FROM volcado_version WHERE volcado_id=$1::uuid ORDER BY version DESC LIMIT 1",[identity.volcadoId]);
  if(latest.rows.length!==1||Number(latest.rows[0].version)!==identity.version||String(latest.rows[0].sha256).trim()!==identity.sourceSha256||String(v.rows[0].sha256).trim()!==identity.sourceSha256)return "HOLD_REVISION";
  const rep=typeof row.representations==="string"?JSON.parse(row.representations):row.representations;
  if(!rep||rep.personal_publication?.contract!==PERSONAL_PUBLICATION_CONTRACT||rep.personal_publication?.checkpoint_revision!==row.consent_checkpoint_revision||rep.microblog?.requested!==true||rep.microblog?.max_characters!==280||rep.microblog?.private_evidence!=="never_publish"||!isExactPersonalPair(rep.microblog?.targets)||rep.capture_evidence?.sha256!==evidenceSha256)return "HOLD_EVIDENCE";
  try{
    const evidence=leerEvidenciaCronica(rep.capture_evidence,{...identity,owner});
    if(!row.consent_checkpoint_revision||evidence.checkpoint?.revisionId!==row.consent_checkpoint_revision)return "HOLD_EVIDENCE";
  }catch{return "HOLD_EVIDENCE";}
  return "AUTHORIZED";
}

/** Owner-bound, monotonic and exact. No update of original archive fields. */
export async function revokePersonalConsent(client:HandoffQueryable,owner:string,identity:PersonalConsentIdentity):Promise<{revokedAt:string}|null>{
  if(!owner||!PersonalConsentIdentitySchema.safeParse(identity).success)return null;
  const result=await client.query("UPDATE integration_handoff SET consent_revoked_at=COALESCE(consent_revoked_at,clock_timestamp()) WHERE "+where+" AND publication_contract='personal_dual_v1' AND state='queued' RETURNING consent_revoked_at",values(owner,identity));
  if(result.rows.length!==1)return null;
  const revokedAt=iso(result.rows[0].consent_revoked_at);if(!revokedAt)throw Error("personal_revocation_not_verified");
  return {revokedAt};
}
export const PersonalConsentCursorSchema=z.object({at:z.string().datetime({offset:true}),id:z.string().uuid()}).strict();
export type PersonalConsentCursor=z.infer<typeof PersonalConsentCursorSchema>;
/** Only the authenticated owner's new, not-yet-revoked authorizations. */
export async function listPersonalConsents(client:HandoffQueryable,owner:string,cursor:PersonalConsentCursor|null){
  const q=await client.query("SELECT h.id,h.intent_id,h.session_id,h.volcado_id,h.version,h.source_sha256,h.created_at,v.titulo FROM integration_handoff h JOIN volcado v ON v.id=h.volcado_id AND v.usuario=h.owner AND v.session_id=h.session_id WHERE h.owner=$1 AND h.publication_contract='personal_dual_v1' AND h.state='queued' AND h.consent_revoked_at IS NULL AND ($2::timestamptz IS NULL OR (h.created_at,h.id)<($2::timestamptz,$3::uuid)) ORDER BY h.created_at DESC,h.id DESC LIMIT 21",[owner,cursor?.at??null,cursor?.id??null]);
  const rows=q.rows.slice(0,20),last=rows.at(-1);
  return {items:rows.map(r=>({intentId:String(r.intent_id),sessionId:String(r.session_id),volcadoId:String(r.volcado_id),version:Number(r.version),sourceSha256:String(r.source_sha256).trim(),title:String(r.titulo||"Sin título"),archivedAt:iso(r.created_at)})),nextCursor:q.rows.length>20&&last?{at:iso(last.created_at),id:String(last.id)}:null};
}
