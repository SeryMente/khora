// MB-T-INT-01. Isolated candidate, not wired to KHORA or external providers.
// Ports MUST implement durable atomic reservation, source/consent/CR checks,
// authenticated physical destination and actual provider readback. No I/O here.
import { createHash } from 'node:crypto';
const hash = x => createHash('sha256').update(JSON.stringify(x), 'utf8').digest('hex');
const sha = x => typeof x === 'string' && /^[0-9a-f]{64}$/.test(x);
const str = x => typeof x === 'string' && !!x.trim() && x === x.trim();
const uuid = x => typeof x === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(x);
const obj = (x, keys) => x !== null && typeof x === 'object' && !Array.isArray(x) &&
  Object.keys(x).length === keys.length && keys.every(k => Object.hasOwn(x,k));
const unsafe = /[\p{Cc}\u061c\u200b\u200e\u200f\u202a-\u202e\u2060\u2066-\u2069\ufeff]/u;
export function editorialCheck(draft, sourceIds) {
  if(!obj(draft,['decision','body','support','reason']) || typeof draft.body!=='string' ||
     typeof draft.reason!=='string' || !Array.isArray(draft.support) ||
     !Array.isArray(sourceIds) || !sourceIds.length || !sourceIds.every(str)) return 'STRUCTURE';
  const ids=new Set(sourceIds);
  if(draft.decision==='HOLD') return draft.body==='' && draft.support.length===0 &&
    str(draft.reason) && !unsafe.test(draft.reason) ? 'HOLD' : 'STRUCTURE';
  if(draft.decision!=='CANDIDATE' || draft.reason!=='' || !str(draft.body) || !draft.support.length) return 'STRUCTURE';
  if(draft.body!==draft.body.normalize('NFC') || [...draft.body].length>280 || unsafe.test(draft.body)) return 'BODY';
  for(const s of draft.support) if(!obj(s,['claim','source_ids']) || !str(s.claim) ||
    !Array.isArray(s.source_ids) || !s.source_ids.length ||
    !s.source_ids.every(id=>str(id)&&ids.has(id))) return 'REFERENCE';
  return draft.support.map(s=>s.claim).join(' ')===draft.body?'FORMALLY_VALID':'UNCOVERED_TEXT';
}

// Current producer's queued/disabled states are immutable origin receipts.
// Legacy or unknown formats are never silently replayed.
// 'ogp_microblog' is a proposed explicit future target, not present in main.
export function prepareDelivery(row, destination, representation) {
  if(!row || typeof row!=='object') return {status:'HOLD_ORIGIN'};
  if(row.state==='disabled') return {status:'DISABLED'};
  if(row.state!=='queued' || row.mode!=='cronica' ||
     row.auto_publish!==true || row.publication_authorized!==true) return {status:'HOLD_ORIGIN'};
  if(!uuid(row.intent_id) || !str(row.session_id) || !uuid(row.volcado_id) || !str(row.owner) ||
     !Number.isSafeInteger(row.version) || row.version<1 || !sha(row.source_sha256) ||
     !Number.isFinite(Date.parse(row.captured_at))) return {status:'HOLD_IDENTITY'};
  const rep=row.representations;
  if(!rep || typeof rep!=='object' || !rep.capture_evidence || !sha(rep.capture_evidence.sha256) ||
     rep.microblog?.requested!==true || rep.microblog?.max_characters!==280 ||
     rep.microblog?.private_evidence!=='never_publish') return {status:'HOLD_LEGACY_OR_CONTRACT'};
  const map={facebook_page:'facebook',ogp_microblog:'ogp'};
  if(!destination || !Object.hasOwn(map,destination.target) ||
     destination.platform!==map[destination.target] ||
     !Array.isArray(row.destinations) || !row.destinations.includes(destination.target) ||
     !str(destination.accountId) || !str(destination.resourceId)) return {status:'HOLD_DESTINATION'};
  if(!representation || representation.sourceSha256!==row.source_sha256 ||
     representation.sourceVersion!==row.version ||
     editorialCheck(representation.draft,representation.sourceIds)!=='FORMALLY_VALID' ||
     !sha(representation.imageSha256) || !str(representation.privateImageRef)) return {status:'HOLD_REPRESENTATION'};
  // Initial core intentionally omits optional public metadata until a verified
  // field policy is supplied by the owner. Reject, never silently discard.
  if(!obj(representation.publicMetadata,[])) return {status:'HOLD_METADATA_POLICY'};
  const body=representation.draft.body, imageSha256=representation.imageSha256;
  const eventIdentity=['khora',row.owner,row.session_id,row.volcado_id];
  const physical=[destination.platform,destination.accountId,destination.resourceId];
  return {status:'PREPARED',job:Object.freeze({
    key:hash([eventIdentity,physical]), eventKey:hash(eventIdentity),
    origin:Object.freeze({owner:row.owner,intentId:row.intent_id,sessionId:row.session_id,
      volcadoId:row.volcado_id,version:row.version,sourceSha256:row.source_sha256,
      evidenceSha256:rep.capture_evidence.sha256}),
    target:Object.freeze({target:destination.target,platform:destination.platform,
      accountId:destination.accountId,resourceId:destination.resourceId}),
    representationHash:hash([body,{},imageSha256]),
    privateEvidence:Object.freeze({sourceIds:Object.freeze([...representation.sourceIds]),
      support:Object.freeze(representation.draft.support.map(s=>Object.freeze({claim:s.claim,source_ids:Object.freeze([...s.source_ids])}))),
      imageRef:representation.privateImageRef}),
    publicPayload:Object.freeze({body,publicMetadata:Object.freeze({}),imageSha256})
  })};
}

// reserveVerified(job) is the trust boundary: verify actual archived bytes,
// owner, source and evidence revision/hash, semantic fidelity and safe egress,
// current consent, physical destination, no historical replay, CR if material,
// immutable representation for all Personal destinations, and claim atomically.
// No caller-supplied "verified" flags are accepted as authority.
// A failed/unknown reservation MUST NOT send.
// sendAuthorized() must recheck permission before effect and materialize only
// the exact public payload + image bytes (verify SHA). No source/evidence egress.
// readback() verifies actual external effect, not just API success. Its
// NO_EFFECT must be definitive. UNKNOWN never means "safe to retry".
// finishVerified() durably records with CAS on lease, returning readback state.
// Unconfirmed reservation or failed persistence must remain reconcilable.
export async function consumeOne(row, destination, representation, io) {
  const p=prepareDelivery(row,destination,representation);
  if(p.status!=='PREPARED') return {status:p.status};
  const job=p.job;
  if(!io || !['reserveVerified','sendAuthorized','readback','finishVerified'].every(k=>typeof io[k]==='function')) return {status:'HOLD_PORTS'};
  let claim;
  try { claim=await io.reserveVerified(job); } catch { return {status:'HOLD_RESERVATION'}; }
  if(!claim || typeof claim!=='object') return {status:'HOLD_RESERVATION'};
  if(['DENIED','BUSY','ALREADY_DELIVERED','HOLD_CORRECTION','HOLD_CONFLICT'].includes(claim.kind)) return {status:claim.kind};
  if(!['SEND','RECONCILE'].includes(claim.kind) || !str(claim.lease)) return {status:'HOLD_RESERVATION'};
  let sent=null;
  if(claim.kind==='SEND') {
    try { sent=await io.sendAuthorized(job,claim.lease); } catch { sent=null; }
  }
  let observation;
  try {
    // Reconciliation is read-only; it never calls sendAuthorized.
    // The readback port independently checks the effect for this physical target.
    observation=await io.readback(job,claim.lease,sent);
  } catch { observation=null; }
  let outcome={kind:'UNKNOWN'};
  if(observation?.kind==='CONFIRMED' && str(observation.externalId) &&
     observation.representationHash===job.representationHash)
    outcome={kind:'CONFIRMED',externalId:observation.externalId,representationHash:job.representationHash};
  else if(observation?.kind==='NO_EFFECT') outcome={kind:'NO_EFFECT'};
  try {
    const stored=await io.finishVerified(job,claim.lease,outcome);
    if(stored?.kind!==outcome.kind ||
       (outcome.kind==='CONFIRMED' && (stored.externalId!==outcome.externalId ||
        stored.representationHash!==job.representationHash))) return {status:'RECONCILE'};
  } catch { return {status:'RECONCILE'}; }
  if(outcome.kind==='CONFIRMED') return {status:'CONFIRMED'};
  return {status:outcome.kind==='NO_EFFECT'?'RETRY_ELIGIBLE_AFTER_RECHECK':'RECONCILE'};
}
