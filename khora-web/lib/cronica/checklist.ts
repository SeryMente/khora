import { extractEvidence } from "./evidencia";

export type CronicaTrackId = "fecha_hora" | "lugar" | "momento" | "que_pasa";

export type CronicaTrack = {
  id: CronicaTrackId;
  label: string;
  resolved: boolean;
  evidence: string | null;
  /** Live-only evidence from a coherent interim recognition result. */
  provisional?: boolean;
};

export type CronicaChecklist = {
  eventTime: string | null;
  tracks: CronicaTrack[];
  completeCount: number;
};

function hasWhatHappened(text: string): boolean {
  const normalized = text.trim();
  if (!normalized) return false;

  // A bare denial or a purely hypothetical statement is not evidence of an event.
  if (/^(?:no\s+(?:pasó|ocurrió|sucedió|hay|hice|vi|sentí|siento|sucedía)\s+(?:nada|ningún\s+\w+|ninguna\s+\w+)?|nada\s+(?:pasó|ocurrió|sucedió))[.!?\s]*$/i.test(normalized)) return false;
  if (/^(?:quizá|quizás|tal\s+vez|a\s+lo\s+mejor|supongo\s+que|imagino\s+que|podría\s+ser\s+que|sería\s+posible\s+que)\b/i.test(normalized)) return false;

  // Exclude unmistakable third-person-only subjects; a speaker's own account remains valid.
  if (/^(?:él|ella|ellos|ellas|ese\s+hombre|esa\s+mujer|esa\s+persona|mi\s+(?:hermano|hermana|jefe|jefa|pareja|amigo|amiga))\b/i.test(normalized)) return false;
  if (/^(?:[A-ZÁÉÍÓÚÑ][\p{Ll}]{1,24})\s+(?:llegó|dijo|hizo|fue|vino|salió|entró|comió|trabajó|llamó|cambió|rompió|avisó)\b/u.test(normalized)) return false;

  return /\b(?:pasó|ocurrió|sucedió|hubo|hay|existe|se\s+(?:rompió|cayó|detuvo|apagó|encendió|abrió|cerró|perdió|ganó|mojó|inundó)|estoy|estaba|tengo|tenía|hice|fui|estuve|llegué|salí|volví|regresé|trabajé|hablé|comí|caminé|vi|veo|observé|observo|noté|noto|escuché|escucho|sentí|siento|pensé|pienso|creo|me\s+siento|me\s+duele|me\s+alegra|me\s+preocupa|me\s+sorprende|me\s+cuesta|se\s+me\s+ocurrió|se\s+me\s+ocurre|llovió|tembló|sonó|apareció|desapareció|inundó|comenzó|empezó|terminó|llegó|salió|entró|llamó|cambió|falló|funcionó|creció|cayó|murió|nació)(?=$|[^\p{L}\p{N}_])/iu.test(normalized);
}

/**
 * Recomputed from the current editor text on every edit.
 * Resolved tracks are therefore reversible and can never gate archiving.
 */
export function analizarChecklistCronica(text: string, provisionalTail = "", revisionCoherent = true): CronicaChecklist {
  const full = extractEvidence(text);
  // Interim ASR may retract a mark, but it must not certify a new one.
  // Only strip a tail proven to be the exact visible, whitespace-delimited suffix.
  const tail = provisionalTail.trim();
  const visible = text.trimEnd();
  const boundary = visible.length - tail.length;
  const hasVisibleTail = Boolean(tail && boundary >= 0 && visible.endsWith(tail) && (boundary === 0 || /\s/u.test(visible[boundary - 1])));
  const stable = hasVisibleTail ? extractEvidence(visible.slice(0, boundary).trimEnd()) : full;
  // A mismatched tail or a transient editor revision is not proof of stability.
  const eligible = revisionCoherent && (!tail || hasVisibleTail);
  const agree = (key: keyof typeof full) => eligible && full[key] !== null && stable[key] === full[key] ? full[key] : null;
  const eventTime = agree("eventTime");
  const place = agree("place");
  const moment = agree("moment");
  const what = hasWhatHappened(text);
  const tracks: CronicaTrack[] = [
    { id: "fecha_hora", label: "Fecha y hora", resolved: Boolean(eventTime), evidence: eventTime },
    { id: "lugar", label: "Lugar", resolved: Boolean(place), evidence: place },
    { id: "momento", label: "Momento", resolved: Boolean(moment), evidence: moment },
    { id: "que_pasa", label: "Qué pasa", resolved: what, evidence: what ? "Relato con un hecho, acción, emoción, sensación, observación o idea." : null },
  ];
  return { eventTime, tracks, completeCount: tracks.filter(track => track.resolved).length };
}

/** Visual feedback from the current coherent interim transcript. A provisional
 * mark never changes completeCount, eventTime or checkpoint metadata. */
export function previsualizarChecklistCronica(text: string, provisionalTail = "", revisionCoherent = true): CronicaChecklist {
  const confirmed=analizarChecklistCronica(text,provisionalTail,revisionCoherent);
  const tail=provisionalTail.trim(),visible=text.trimEnd(),boundary=visible.length-tail.length;
  if(!revisionCoherent||!tail||boundary<0||!visible.endsWith(tail)||(boundary>0&&!/\s/u.test(visible[boundary-1])))return confirmed;
  const preview=analizarChecklistCronica(text);
  return {...confirmed,tracks:confirmed.tracks.map((track,index)=>
    !track.resolved&&preview.tracks[index].resolved
      ? {...track,provisional:true,evidence:preview.tracks[index].evidence}
      : track)};
}
