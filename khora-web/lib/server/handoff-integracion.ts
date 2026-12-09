import { jsonCanonico, leerEvidenciaCronica, sellarEvidenciaCronica, type CronicaEvidence } from "./cronica-evidencia";

import { PERSONAL_PUBLICATION_CONTRACT, PERSONAL_DESTINATIONS, isPersonalPublicationContract, type PersonalPublicationContract } from "../cronica/publicacion";

export type HandoffQueryable = {
  query: (sql: string, values?: any[]) => Promise<{ rows: any[]; rowCount?: number | null }>;
};

export type HandoffIntegracionInput = {
  intentId: string;
  sessionId: string;
  volcadoId: string;
  version: number;
  sourceSha256: string;
  eventTime: string | null;
  capturedAt: string;
  owner: string;
  autoPublish: boolean;
  publicationContract?: PersonalPublicationContract;
  evidence?: CronicaEvidence;
  replayOnly?: boolean;
};

export type HandoffIntegracionReceipt = {
  intentId: string;
  sessionId: string;
  volcadoId: string;
  version: number;
  sourceSha256: string;
  eventTime: string | null;
  capturedAt: string;
  owner: string;
  state: "queued" | "disabled";
  autoPublish: boolean;
  publicationAuthorized: boolean;
  mode: "cronica";
  evidenceSha256?: string;
  publicationContract?: PersonalPublicationContract;
};

const DESTINATIONS = ["github_blog", "facebook", "x", "tiktok"] as const;

function receiptFromRow(row: any): HandoffIntegracionReceipt {
  return {
    intentId: String(row.intent_id),
    sessionId: String(row.session_id),
    volcadoId: String(row.volcado_id),
    version: Number(row.version),
    sourceSha256: String(row.source_sha256).trim().toLowerCase(),
    eventTime: row.event_time == null ? null : String(row.event_time),
    capturedAt: row.captured_at instanceof Date ? row.captured_at.toISOString() : new Date(String(row.captured_at)).toISOString(),
    owner: String(row.owner),
    state: row.state,
    autoPublish: row.auto_publish === true,
    publicationAuthorized: row.publication_authorized === true,
    mode: row.mode,
  };
}

/**
 * Must be called with the same PostgreSQL client and transaction that seals the volcado.
 * No network/provider call is made here; this is a durable Integration outbox record only.
 */
export async function persistirHandoffIntegracion(
  client: HandoffQueryable,
  input: HandoffIntegracionInput,
): Promise<HandoffIntegracionReceipt> {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(input.intentId)) {
    throw new Error("integration_handoff_invalid_intent_id");
  }
  if (!input.sessionId || !input.volcadoId || !input.owner) throw new Error("integration_handoff_missing_identity");
  if (!Number.isSafeInteger(input.version) || input.version < 1) throw new Error("integration_handoff_invalid_version");
  if (!/^[0-9a-f]{64}$/i.test(input.sourceSha256)) throw new Error("integration_handoff_invalid_source_sha256");
  if (input.eventTime !== null && (typeof input.eventTime !== "string" || input.eventTime.length > 180)) throw new Error("integration_handoff_invalid_event_time");
  if (!Number.isFinite(Date.parse(input.capturedAt))) throw new Error("integration_handoff_invalid_captured_at");

  const state = input.autoPublish ? "queued" : "disabled";
  const legacyRepresentations = { cronica_sobria: input.autoPublish, microblog: { requested: input.autoPublish, max_characters: 280 } };
  const legacyDestinations = input.autoPublish ? [...DESTINATIONS] : [];
  const identity = { intentId: input.intentId, sessionId: input.sessionId, volcadoId: input.volcadoId, version: input.version, sourceSha256: input.sourceSha256.toLowerCase(), owner: input.owner };
  const envelope = input.evidence ? sellarEvidenciaCronica(input.evidence) : null;
  if(envelope)leerEvidenciaCronica(envelope,identity);
  const modernRepresentations = { cronica_sobria: input.autoPublish, microblog: { requested: input.autoPublish, max_characters: 280, target: "facebook_page", api: "meta_graph", location_policy: "omit_by_default", private_evidence: "never_publish" }, capture_evidence: envelope };
  const personal = isPersonalPublicationContract(input.publicationContract);
  if(input.publicationContract!==undefined&&!personal)throw Error("integration_handoff_invalid_publication_contract");
  if(personal&&!envelope)throw Error("integration_handoff_personal_evidence_required");
  const consentRevision=personal&&input.autoPublish?input.evidence?.checkpoint?.revisionId??null:null;
  if(personal&&input.autoPublish&&!consentRevision)throw Error("integration_handoff_personal_checkpoint_required");
  const personalRepresentations={cronica_sobria:input.autoPublish,microblog:{requested:input.autoPublish,max_characters:280,targets:input.autoPublish?[...PERSONAL_DESTINATIONS]:[],location_policy:"omit_by_default",private_evidence:"never_publish"},capture_evidence:envelope,personal_publication:{contract:PERSONAL_PUBLICATION_CONTRACT,checkpoint_revision:consentRevision}};
  const representations = personal?personalRepresentations:envelope?modernRepresentations:legacyRepresentations;
  const destinations = personal?(input.autoPublish?[...PERSONAL_DESTINATIONS]:[]):input.autoPublish&&envelope?["facebook_page"]:legacyDestinations;
  const values = [
    input.intentId, input.sessionId, input.volcadoId, input.version,
    input.sourceSha256.toLowerCase(), input.eventTime, new Date(input.capturedAt).toISOString(),
    state, input.autoPublish, input.autoPublish, "cronica", JSON.stringify(representations), destinations, input.owner,
  ];

  try {
    const inserted = input.replayOnly ? {rows:[],rowCount:0} : await client.query(
      `INSERT INTO integration_handoff
        (intent_id, session_id, volcado_id, version, source_sha256, event_time, captured_at, state,
         auto_publish, publication_authorized, mode, representations, destinations, owner${personal?",publication_contract,consent_checkpoint_revision":""})\n       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12::jsonb,$13::text[],$14${personal?",$15,$16::uuid":""})
       ON CONFLICT (intent_id, session_id) DO NOTHING
       RETURNING intent_id`,
      personal?[...values,PERSONAL_PUBLICATION_CONTRACT,consentRevision]:values,
    );

    let row: any;
    if (inserted.rowCount === 1 && inserted.rows[0]) {
      const result = await client.query(
        `SELECT intent_id, session_id, volcado_id, version, source_sha256, event_time, captured_at, state,
                auto_publish, publication_authorized, mode, representations, destinations, owner${personal?",publication_contract,consent_checkpoint_revision":""}
           FROM integration_handoff WHERE intent_id=$1 AND session_id=$2`,
        [input.intentId, input.sessionId],
      );
      row = result.rows[0];
    } else {
      const existing = await client.query(
        `SELECT intent_id, session_id, volcado_id, version, source_sha256, event_time, captured_at, state,
                auto_publish, publication_authorized, mode, representations, destinations, owner${personal?",publication_contract,consent_checkpoint_revision":""}
           FROM integration_handoff WHERE intent_id=$1 AND session_id=$2 FOR UPDATE`,
        [input.intentId, input.sessionId],
      );
      row = existing.rows[0];
    }

    if (!row) throw new Error("integration_handoff_readback_missing");
    const actual = receiptFromRow(row);
    const actualRepresentations = typeof row.representations === "string" ? JSON.parse(row.representations) : row.representations;
    const actualDestinations = Array.isArray(row.destinations) ? row.destinations : [];
    const actualEnvelope = actualRepresentations?.capture_evidence;
    const actualPersonal=actualRepresentations?.personal_publication?.contract===PERSONAL_PUBLICATION_CONTRACT;
    if(actualPersonal!==personal)throw Error("integration_handoff_idempotency_conflict");
    if(actualPersonal){
      if(row.publication_contract!==PERSONAL_PUBLICATION_CONTRACT||row.consent_checkpoint_revision!==consentRevision)throw Error("integration_handoff_idempotency_conflict");
      actual.publicationContract=PERSONAL_PUBLICATION_CONTRACT;
    }
    const oldReplay = input.replayOnly && !actualEnvelope;
    const expectedRepresentations = oldReplay ? legacyRepresentations : representations;
    const expectedDestinations = oldReplay ? legacyDestinations : destinations;
    if(actualEnvelope){
      if(!input.evidence||!envelope)throw Error("integration_handoff_idempotency_conflict");
      let evidence: CronicaEvidence;
      try { evidence=leerEvidenciaCronica(actualEnvelope,identity); }
      catch { throw Error("integration_handoff_evidence_invalid"); }
      if(jsonCanonico(evidence)!==jsonCanonico(input.evidence)||actualEnvelope.sha256!==envelope.sha256)throw Error("integration_handoff_idempotency_conflict");
      actual.evidenceSha256=actualEnvelope.sha256;
    }
    // Randomized authenticated encryption must not make a valid retry conflict.
    const comparableActual = actualEnvelope ? {...actualRepresentations,capture_evidence:{version:actualEnvelope.version,sha256:actualEnvelope.sha256}} : actualRepresentations;
    const comparableExpected = !oldReplay&&envelope ? {...expectedRepresentations,capture_evidence:{version:envelope.version,sha256:envelope.sha256}} : expectedRepresentations;
    if (
      actual.intentId !== input.intentId ||
      actual.sessionId !== input.sessionId ||
      actual.volcadoId !== input.volcadoId ||
      actual.version !== input.version ||
      actual.sourceSha256 !== input.sourceSha256.toLowerCase() ||
      actual.eventTime !== input.eventTime ||
      actual.capturedAt !== new Date(input.capturedAt).toISOString() ||
      actual.owner !== input.owner ||
      actual.state !== state ||
      actual.autoPublish !== input.autoPublish ||
      actual.publicationAuthorized !== input.autoPublish ||
      actual.mode !== "cronica" ||
      jsonCanonico(comparableActual) !== jsonCanonico(comparableExpected) ||
      jsonCanonico(actualDestinations) !== jsonCanonico(expectedDestinations)
    ) {
      throw new Error("integration_handoff_idempotency_conflict");
    }
    return actual;
  } catch (error) {
    if (error instanceof Error && error.message.startsWith("integration_handoff_")) throw error;
    throw new Error("integration_handoff_persist_failed: " + (error instanceof Error ? error.message : String(error)));
  }
}
