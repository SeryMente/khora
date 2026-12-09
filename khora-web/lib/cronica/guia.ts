import type { CronicaTrack } from "./checklist";

/** Guidance only. Never decides archive eligibility, edits the original or assigns a personal score. */
export type DimensionCronica = "contexto" | "experiencia" | "perspectiva";
export type EstadoGuiaCronica = "SATISFECHO" | "PENDIENTE_UTIL" | "NO_NECESARIO" | "INDETERMINADO";
export type SugerenciaCronica = {
  id: "proyecto" | "documento" | "actividad" | "obra" | "acontecimiento" | "decision" | "opinion" | "preferencia" | "referente" | "noticia" | "reunion" | "participacion";
  dimension: DimensionCronica;
  pregunta: string;
};
export type GuiaCronica = {
  dimensiones: Record<DimensionCronica, EstadoGuiaCronica>;
  sugerencia: SugerenciaCronica | null;
};
export type MemoriaSugerenciaCronica = { ofrecida: SugerenciaCronica["id"] | null; cerrada: boolean; declinada?: boolean };
export const GUIA_CRONICA_PAUSA_MS = 900;
export const guiaCronicaBasica = (): GuiaCronica => ({
  dimensiones: { contexto: "INDETERMINADO", experiencia: "INDETERMINADO", perspectiva: "INDETERMINADO" },
  sugerencia: null,
});
export const memoriaSugerenciaInicial = (): MemoriaSugerenciaCronica => ({ ofrecida: null, cerrada: false });

const normalizar = (value: string) => value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/\s+/gu, " ").trim();
// Abstain on reserved, declined, uncertain, speculative, quoted or repaired narration.
// A broad abstention is preferable to requesting a private or already clarified detail.
const RESERVA = /\b(?:no (?:lo )?(?:recuerdo|se(?!\s+(?:identifica|indica|especifica|describe|menciona|precisa)\b)|quiero|deseo|puedo|voy a (?:decir|contar|mencionar|explicar|revelar|precisar|detallar|especificar))|no estoy segur[oa]|prefiero (?:no|reservar|mantener)|desconozco|reservad[oa]|confidencial|privad[oa]|secreto|omitir|omito|sin (?:dar|entrar en) detalles|no viene al caso|no importa|no es (?:relevante|importante)|no hace falta)\b/u;
const REPARACION = /\b(?:me corrijo|corrijo|rectifico|quise decir|en realidad|perdon|no fue|no era|no es eso)\b/u;
const EXPERIENCIA = /^(?:(?:hoy|ayer|anteayer|esta manana|esta tarde|esta noche|anoche)\s+)?(?:descanse|descansamos|dormi|dormimos|comi|comimos|camine|caminamos|trabaje|trabajamos|avance|avanzamos|continue|continuamos|termine|terminamos|retome|retomamos|segui|seguimos|lei|leimos|escribi|escribimos|hice|hicimos|vi|vimos|observe|observamos|pense|pensamos|recorde|recordamos|fui|fuimos|llegue|llegamos|decidi|decidimos|tome una decision|tomamos una decision|me senti|me siento|estoy|estaba|quiero|prefiero|me gusto|me gusta|no me gusto|no me gusta)\b/u;
const PERSPECTIVA = /(?:^|[.!;]\s+)(?:(?:hoy|ayer|anoche|esta manana|esta tarde)\s+)?(?:yo\s+)?(?:me gust[oa]|no me gust[oa]|me senti|me siento|prefiero|decidi|mi decision (?:fue|es)|mi opinion (?:fue|es)|considero|creo que|pienso que|me parece|me preocupa|me alegra|quiero|tengo dudas|no estoy de acuerdo|estoy de acuerdo|observe que|note que|percibi)\s+\S|(?:^|[.!;]\s+)(?:me gusta|me gusto|no me gusta|no me gusto)\b/u;
const GENERICO = /^(?:(?:hoy|ayer|anteayer|esta manana|esta tarde|anoche)\s+)?(?:(?:yo|nosotros|nosotras)\s+)?(?:avance|avanzamos|trabaje|trabajamos|continue|continuamos|segui|seguimos|retome|retomamos|termine|terminamos|progrese|progresamos|estuve trabajando|estuvimos trabajando|he estado trabajando|hemos estado trabajando|he avanzado|hemos avanzado|hice cambios|hicimos cambios|hice ajustes|hicimos ajustes|me dedique|nos dedicamos)(?:\s+(?:un poco|mucho|bastante|algo))?\s+(?:(?:en|con|a)\s+)?(?:al|el|la|un|una|este|esta|ese|esa|mi|nuestro|nuestra)\s+(proyecto|documento|informe|actividad|obra)$/u;
// Normalize a leading, punctuated discourse marker only in the analysis copy.
const quitarMuletillas = (s: string) => s.replace(/^(?:(?:bueno|este|eh|em|mmm|pues|a ver|o sea|digamos|entonces)\s*[,;]\s*)+/u, "").trim();
const TITULO_GENERICO = /^(?:(?:cronica|registro|dictado)(?: de (?:hoy|ayer|trabajo))?|dia de trabajo|trabajo de (?:hoy|ayer)|jornada de trabajo|resumen del dia)$/u;
const CONTINUACION_GENERICA = /^(?:(?:todavia|aun|ahora)\s+)?(?:necesito|necesitamos|tengo que|tenemos que|falta|queda|debo|debemos)\s+(?:terminar|revisar|completar|continuar|finalizar|mejorar|ajustar)\s+(?:el diseno|la revision|el borrador|la documentacion|las pruebas|la implementacion|el trabajo|el informe|el documento|la actividad|la tarea)$/u;
const ACONTECIMIENTO = /^(?:(?:hoy|ayer|anteayer|anoche)\s+)?(?:paso algo|ocurrio algo|sucedio algo|me paso algo|nos paso algo|quiero dejar constancia de lo ocurrido)$/u;
const POSICION_INCOMPLETA = /^mi (decision|opinion|preferencia)(?: sobre [\p{L}\p{N} -]{1,60})? (?:fue|es)$/u;
const REFERENTE = /\b(?:proyecto|obra|actividad|documento|informe)\s+(?:[\p{Lu}\p{N}][\p{L}\p{N}-]+|de(?:l)?\s+(?!hoy\b|ayer\b|esto\b|eso\b|aquello\b)[\p{L}\p{N}][\p{L}\p{N}-]*)/u;

// A demonstrative explicitly affecting a decision or an explicitly unnamed consequential
// event is not equivalent to merely having an unspecific diary entry. Abstain on truncation alone.
const VINCULO_INCOMPLETO = /^(?:lo de (?:hoy|ayer|anteayer|anoche)|aquello|eso)\s+(?:cambio|ha cambiado|modifico|hizo cambiar)\s+mi\s+(?:decision|opinion|preferencia|postura|plan|planes)$/u;
const POSICION_REFERENTE = /^(?:(?:hoy|ayer|anoche)\s+)?(?:he cambiado|cambie|modifique|he modificado)\s+mi\s+(?:opinion|decision|preferencia|postura)\s+(?:sobre|respecto de|respecto a|acerca de)\s+(?:eso|aquello|lo de ayer)$/u;
const NOTICIA_INCOMPLETA = /^(?:(?:hoy|ayer|anoche)\s+)?(?:recibi|recibimos|me dieron|nos dieron)\s+una noticia\s+(?:y|que)\s+(?:me|nos)\s+hizo\s+cambiar de planes[;,]\s*(?:pero\s+)?no\s+(?:indique|indicamos|especifique|especificamos|explique|explicamos)\s+cual$/u;
const REUNION_INCOMPLETA = /^lo que (?:hicimos|hice|ocurrio|paso) en (?:aquella|esa) reunion (?:fue|ha sido) (?:importante|decisivo|decisiva|relevante)[;,]\s*(?:pero\s+)?no\s+(?:se identifica|se indica|indique|indicamos|especifique|especificamos)\s+cual$/u;
const PARTICIPACION_INCOMPLETA = /^(?:(?:hoy|ayer|anoche)\s+)?(?:tuve|he tenido)\s+una\s+(?:intervencion|participacion|aportacion)\s+(?:decisiva|importante|clave|determinante)\s+en\s+[\p{L}\p{N}][\p{L}\p{N} -]{0,100}[;,]\s*pero\s+no\s+(?:explique|indique|especifique|detalle)\s+cual$/u;
const EXPERIENCIA_ADICIONAL = /^(?:(?:hoy|ayer|anteayer|anoche|esta manana|esta tarde)\s+)?(?:cocine|cocinamos|redacte|redactamos|recibi|recibimos|revise|revisamos|viaje|viajamos|escuche|escuchamos|empece|empezamos|aprendi|aprendimos|me interesa|he cambiado|cambie|modifique|he modificado|me contaron|me dijeron|nos dijeron)\b/u;
const VERBO_INCOMPLETO = /^(?:(?:hoy|ayer|anoche)\s+)?(?:estoy|estaba|quiero|prefiero|me senti|me siento|decidi|considero|pienso|creo|recibi|empece)$/u;

// Completion of an indefinite task can be a self-contained, deliberately generic record.
const CIERRE_GENERICO = /^(?:(?:hoy|ayer|anteayer|anoche|esta manana|esta tarde)\s+)?(?:(?:yo|nosotros|nosotras)\s+)?(?:termine|terminamos|complete|completamos|conclui|concluimos|finalice|finalizamos)\s+(?:un|una)\s+(?:proyecto|documento|informe|actividad|obra)$/u;
// A valuation with no named experience is not the experience itself.
const VALORACION_SIN_NUCLEO = /^(?:lo de (?:hoy|ayer|anteayer|anoche)|aquello|eso)\s+(?:fue|era|ha sido|es)\s+(?:complicad[oa]|dificil|important[e]|relevante|decisiv[oa]|agradable|desagradable|interesante|preocupante|sorprendente)$/u;
// An unresolved demonstrative PLUS a truncated thought is stronger evidence than ellipsis alone.
const PENSAMIENTO_SIN_REFERENTE = /^(?:(?:hoy|ayer|anoche)\s+)?(?:estaba pensando|estabamos pensando|pense|pensamos|estoy pensando)\s+en\s+(?:esto|eso|aquello)[,;]\s*(?:pero|aunque)$/u;
const INTERACCION_RELATADA = /^(?:(?:hoy|ayer|anteayer|anoche|esta manana|esta tarde)\s+)?(?:alguien|una persona|un amigo|una amiga|un colega|una colega)\s+me\s+(?:hablo|conto|dijo)\s+\S/u;
const ANCLA_RELATIVA = /^(?:hoy|ayer|anteayer|anoche|esta manana|esta tarde|esta noche|manana)(?:\s|$)|^(?:creo que|pienso que|espero que)\s+(?:manana|hoy)\s+/u;

function confirmada(tracks: readonly CronicaTrack[], id: CronicaTrack["id"]) {
  const t = tracks.find(t => t.id === id);
  return t?.resolved && !t.provisional && t.evidence ? t : undefined;
}
function pregunta(id: SugerenciaCronica["id"]): SugerenciaCronica {
  const preguntas: Record<SugerenciaCronica["id"], { dimension: DimensionCronica; pregunta: string }> = {
    proyecto: { dimension: "contexto", pregunta: "¿A qué proyecto te refieres?" },
    documento: { dimension: "contexto", pregunta: "¿A qué documento te refieres?" },
    actividad: { dimension: "contexto", pregunta: "¿A qué actividad te refieres?" },
    obra: { dimension: "contexto", pregunta: "¿A qué obra te refieres?" },
    referente: { dimension: "contexto", pregunta: "¿A qué te refieres?" },
    noticia: { dimension: "contexto", pregunta: "¿Qué noticia recibiste?" },
    reunion: { dimension: "contexto", pregunta: "¿A qué reunión te refieres?" },
    participacion: { dimension: "experiencia", pregunta: "¿En qué consistió tu intervención?" },
    acontecimiento: { dimension: "experiencia", pregunta: "¿Qué ocurrió?" },
    decision: { dimension: "perspectiva", pregunta: "¿Qué decisión quieres dejar registrada?" },
    opinion: { dimension: "perspectiva", pregunta: "¿Qué opinión quieres dejar registrada?" },
    preferencia: { dimension: "perspectiva", pregunta: "¿Qué preferencia quieres dejar registrada?" },
  };
  return { id, ...preguntas[id] };
}

/** A+B initial local candidate: explicit missing referents, not a general semantic model.
 * Existing extraction is reused only as evidence of the current visible revision.
 * Capture time and observed capture location do not prove an event's time or place. */
export function analizarGuiaCronica(texto: string, titulo = "", tracks: readonly CronicaTrack[] = []): GuiaCronica {
  const base = guiaCronicaBasica();
  const raw = texto.trim();
  if (!raw) return base;
  const norm = normalizar(raw);
  const sentence = quitarMuletillas(norm.replace(/[.!?:…]+$/u, "").trim());
  const reservado = RESERVA.test(norm);
  const abstener = reservado || REPARACION.test(norm) || /[¿?"«»“”]/u.test(raw);
  const clausulas = sentence.split(/[.!…]+\s+/u).map(quitarMuletillas);
  // Only extend a generic first clause when every following clause is demonstrably generic.
  // A potentially identifying continuation must suppress the question, not be discarded.
  const generico = GENERICO.exec(sentence) ?? (clausulas.length > 1 && clausulas.slice(1).every(c => CONTINUACION_GENERICA.test(c)) ? GENERICO.exec(clausulas[0]) : null);
  const cierreGenerico = CIERRE_GENERICO.test(sentence);
  const valoracionSinNucleo = VALORACION_SIN_NUCLEO.test(sentence);
  const pensamientoSinReferente = PENSAMIENTO_SIN_REFERENTE.test(sentence);
  const acontecimiento = ACONTECIMIENTO.test(sentence) || valoracionSinNucleo;
  const posicion = POSICION_INCOMPLETA.exec(sentence);
  const vinculo = VINCULO_INCOMPLETO.test(sentence) || POSICION_REFERENTE.test(sentence);
  const noticia = NOTICIA_INCOMPLETA.test(sentence);
  const reunion = REUNION_INCOMPLETA.test(sentence);
  const participacion = PARTICIPACION_INCOMPLETA.test(sentence);
  // A title can contain the missing referent; do not prompt on a potentially answered question.
  // It is not itself evidence of what occurred.
  const title = normalizar(titulo).replace(/[.!?:…]+$/u, "").trim();
  const tituloPuedeAclarar = Boolean(title && title !== sentence && !TITULO_GENERICO.test(title));
  const momento = confirmada(tracks, "momento");
  const lugar = confirmada(tracks, "lugar");
  const fecha = confirmada(tracks, "fecha_hora");
  const contextoReferido = Boolean(momento ||
    (fecha?.source === "captura" && ANCLA_RELATIVA.test(sentence)) ||
    (lugar && (lugar.source === "relato" || (lugar.reportedEvidence && !lugar.reportedProvisional))) ||
    (fecha && (fecha.source === "relato" || (fecha.reportedEvidence && !fecha.reportedProvisional))) ||
    (!generico && REFERENTE.test(raw)) ||
    /\b(?:en|sobre|para|con)\s+\p{Lu}[\p{L}\p{N}-]+/u.test(raw));
  const perspectiva = Boolean(!posicion && !/[¿?"«»“”]/u.test(raw) && !REPARACION.test(norm) && (PERSPECTIVA.test(sentence) || POSICION_REFERENTE.test(sentence) || VINCULO_INCOMPLETO.test(sentence) || valoracionSinNucleo));
  const experiencia = Boolean(!acontecimiento && !posicion && !participacion && !pensamientoSinReferente && !VERBO_INCOMPLETO.test(sentence) && (confirmada(tracks, "que_pasa") || EXPERIENCIA.test(sentence) || EXPERIENCIA_ADICIONAL.test(sentence) || generico || cierreGenerico || vinculo || noticia || reunion || perspectiva || INTERACCION_RELATADA.test(sentence)));
  base.dimensiones.contexto = contextoReferido ? "SATISFECHO" : (experiencia || reservado ? "NO_NECESARIO" : "INDETERMINADO");
  base.dimensiones.experiencia = experiencia ? "SATISFECHO" : reservado ? "NO_NECESARIO" : "INDETERMINADO";
  base.dimensiones.perspectiva = perspectiva ? "SATISFECHO" : experiencia || reservado ? "NO_NECESARIO" : "INDETERMINADO";
  if (abstener || tituloPuedeAclarar) return base;
  if (generico && !cierreGenerico) {
    const id = generico[1] === "proyecto" ? "proyecto" : ["documento", "informe"].includes(generico[1]) ? "documento" : generico[1] === "obra" ? "obra" : "actividad";
    base.sugerencia = pregunta(id);
  } else if (participacion) {
    base.sugerencia = pregunta("participacion");
  } else if (noticia) {
    base.sugerencia = pregunta("noticia");
  } else if (reunion) {
    base.sugerencia = pregunta("reunion");
  } else if (vinculo || pensamientoSinReferente) {
    base.sugerencia = pregunta("referente");
  } else if (acontecimiento) {
    base.sugerencia = pregunta("acontecimiento");
  } else if (posicion) {
    const id = posicion[1] as "decision" | "opinion" | "preferencia";
    base.sugerencia = pregunta(id);
  }
  if (base.sugerencia) base.dimensiones[base.sugerencia.dimension] = "PENDIENTE_UTIL";
  return base;
}

/** One unsolicited question per capture, including after edits. Resolved, irrelevant or
 * declined questions cannot return or be replaced. Analysis is not a reason to interrupt speech. */
export function transicionarSugerenciaCronica(
  memoria: MemoriaSugerenciaCronica,
  sugerencia: SugerenciaCronica | null,
  puedeMostrar: boolean,
  descartar = false,
): { memoria: MemoriaSugerenciaCronica; visible: SugerenciaCronica | null } {
  if (memoria.cerrada || descartar || (memoria.ofrecida !== null && (!puedeMostrar || sugerencia?.id !== memoria.ofrecida))) {
    return { memoria: { ...memoria, cerrada: true, ...(descartar ? { declinada: true } : {}) }, visible: null };
  }
  if (!puedeMostrar || !sugerencia) return { memoria, visible: null };
  return { memoria: { ofrecida: sugerencia.id, cerrada: false }, visible: sugerencia };
}
