import type { CronicaTrack } from "./checklist";

/** Guidance only. Never decides archive eligibility, edits the original or assigns a personal score. */
export type DimensionCronica = "contexto" | "experiencia" | "perspectiva";
export type EstadoGuiaCronica = "SATISFECHO" | "PENDIENTE_UTIL" | "NO_NECESARIO" | "INDETERMINADO";
export type SugerenciaCronica = {
  id: "proyecto" | "documento" | "actividad" | "obra" | "acontecimiento" | "decision" | "opinion" | "preferencia" | "referente" | "noticia" | "reunion" | "participacion" | "curso" | "solicitud" | "lugar" | "momento" | "procedencia" | "respuesta" | "detalle" | "accion" | "observacion" | "duda";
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

// Local compositional recognition of an explicitly requested, unresolved detail.
// Separate the narrator's recording intent, the interrogative/identifier and its
// discourse antecedent. No inferred facts, generated free-form question, history,
// network or evaluation of the person. Ambiguous antecedents fail closed.
type Foco = SugerenciaCronica["id"];
const VOCABULARIO: ReadonlyArray<readonly [Foco, RegExp]> = [
  ["curso", /\b(?:cursos?|asignaturas?|materias?|seminarios?)\b/u],
  ["reunion", /\b(?:reunion(?:es)?|encuentros?|sesion(?:es)?)\b/u],
  ["documento", /\b(?:documentos?|informes?|borrador(?:es)?|archivos?|contratos?)\b/u],
  ["proyecto", /\b(?:proyectos?|iniciativas?)\b/u],
  ["solicitud", /\b(?:solicitud(?:es)?|tramites?|peticion(?:es)?)\b/u],
  ["actividad", /\b(?:actividades|actividad|tareas?)\b/u],
  ["obra", /\b(?:obras?)\b/u],
  ["lugar", /\b(?:sedes?|sitios?|lugares?|ubicacion(?:es)?|localidades?)\b/u],
  ["momento", /\b(?:dias?|fechas?|momentos?|horas?)\b/u],
  ["procedencia", /\b(?:personas?|remitentes?|coordinador(?:es)?|coordinadoras?|autor(?:es)?|autoras?)\b/u],
  ["participacion", /\b(?:intervencion(?:es)?|aportacion(?:es)?|participacion(?:es)?|contribucion(?:es)?)\b/u],
  ["respuesta", /\b(?:respuestas?|contestacion(?:es)?|reacciones?|resultados?)\b/u],
  ["detalle", /\b(?:partes?|piezas?|detalles?|componentes?|elementos?)\b/u],
  ["decision", /\b(?:decision(?:es)?|eleccion(?:es)?)\b/u],
  ["opinion", /\b(?:opinion(?:es)?|posturas?|posiciones?|valoracion(?:es)?)\b/u],
  ["preferencia", /\b(?:preferencias?)\b/u],
  ["duda", /\b(?:dudas?|interrogantes?)\b/u],
  ["acontecimiento", /\b(?:acontecimientos?|sucesos?|incidentes?|hechos?)\b/u],
  ["observacion", /\b(?:observacion(?:es)?|senales?|mensajes?|inscripcion(?:es)?)\b/u],
  ["accion", /\b(?:accion(?:es)?|experiencia(?:s)?|aprendizajes?)\b/u],
  ["noticia", /\b(?:noticias?)\b/u],
];
const INTENCION = /(?:^|[,;]\s*|\b(?:y|pero)\s+)(?:(?:lo que\s+)?(?:quiero|quisiera|necesito|tengo que|debo|me interesa|me gustaria|es importante|pretendo|busco)\s+(?:(?:que (?:el registro|la nota|el relato)\s+)?(?:distinga|identifique|precise|aclare)|(?:dejar (?:constancia|anotado|registrado|claro)|registrar|documentar|anotar|recordar|conservar|identificar(?:lo|la|los|las)?|distinguir(?:lo|la|los|las)?|precisar|aclarar|especificar))\b|(?:(?:aun|todavia)\s+)?no he (?:escrito|anotado|registrado|indicado|precisado|especificado)\b)/gu;
const INDICADOR_IDENTIDAD = /\b(?:identific(?:ar(?:lo|la|los|las)?|a|ue)|distinguir(?:lo|la|los|las)?|distinga|dejar claro)\b/u;
const INTERROGATIVO = /\bq_(?:que|cual(?:es)?|quien(?:es)?|cuando|donde|como)\b/gu;
const ANAFORA = /^(?:fue|era|es|se trataba de)\s+(?:el|la|un|una)\s+[\p{L}]+\s+que\s+(?:mencione|mencionamos|comente|comentamos|cite|citamos|recorde|recordamos|relate|relatamos)\b[^:;]*$/u;
const RAZON = /^(?:porque|para|aunque|pues|ya que|dado que|puesto que|cuando|no adjudicarme|no atribuirme)\b/u;
const APOSICION = /[:=]/u;
const RESERVA_EXTRA = /\b(?:no (?:lo |la |los |las )?(?:revelare|contare|dire|detallare|especificare|compartire|divulgare)|mantener(?:lo|la)? (?:en secreto|en privado)|no (?:lo |la )?se con certeza|prefiero que quede entre)\b/u;
function textoInterrogativo(s: string) {
  // Keep interrogative diacritics before accent normalization. Declarative
  // "quiero registrar que llegué" must never become an information request.
  return normalizar(s.toLocaleLowerCase("es").replace(/(?<![\p{L}\p{N}_])(?:qué|cuál(?:es)?|quién(?:es)?|cuándo|dónde|cómo)(?![\p{L}\p{N}_])/gu, w => "q_" + normalizar(w)));
}
function focos(text: string): Foco[] {
  return VOCABULARIO.filter(([,pattern]) => pattern.test(text)).map(([id]) => id);
}
function focoAntecedente(text: string): Foco | null {
  // Resolve only a bounded, explicit referent. Prefer a demonstrative or an
  // explicitly contrasted entity; otherwise demand a single distinct type.
  const bound = Array.from(text.matchAll(/\b(?:aquell[oa]s?|es[ea]s?|est[ea]s?|un[oa] de (?:mis |las |los )?(?:(?:dos|tres|varias|varios)\s+)?)\s*([\p{L}]+)/gu))
    .flatMap(m => focos(m[1]));
  const unique = [...new Set(bound)];
  if (unique.length === 1) return unique[0];
  if (unique.length > 1) return null;
  const all = [...new Set(focos(text))];
  return all.length === 1 ? all[0] : null;
}
function focoInterrogado(target: string, antecedent: string): Foco | null {
  const wh = [...target.matchAll(INTERROGATIVO)];
  if (wh.length !== 1) return null;
  const prefix = target.slice(0,wh[0].index).trim();
  if (prefix && !/^(?:(?:de|sobre|a|en|precisamente|exactamente|bien|es)\s*)+$/u.test(prefix)) return null;
  const q = wh[0][0];
  const rest = target.slice(wh[0].index! + q.length).trim();
  if (!rest && !/q_(?:cuando|donde|quien)/u.test(q)) return null;
  if (q.startsWith("q_quien")) return "procedencia";
  if (q === "q_donde") return "lugar";
  if (q === "q_cuando") return "momento";
  // Content nouns take precedence over the background's nouns. Do not
  // mistake "qué día ocurrió" or "qué parte cambié" for the whole experience.
  const noun = rest.replace(/^(?:(?:fue|es|era|son|fueron|ahora|concretamente|exactamente|mi|mis|la|el|las|los|una|un)\s+)*/u,"");
  const direct = VOCABULARIO.find(([,pattern]) => {
    const m = pattern.exec(noun); return m?.index === 0;
  });
  if (direct) return direct[0];
  if (q === "q_cual" || q === "q_cuales") {
    if (/^(?:elegi|escogi|opte|decidi|seleccione)\b/u.test(rest)) return "decision";
    if (/^(?:prefiero|preferi|me (?:resulto|parecio|funciono|gusto) mejor|me gusto mas)\b/u.test(rest)) return "preferencia";
    return focoAntecedente(antecedent);
  }
  if (/^(?:paso|ocurrio|sucedio|acontecio)\b/u.test(rest)) return "acontecimiento";
  if (/^(?:hice|hicimos|realice|realizamos|aprendi|aprendimos|probe|intente)\b/u.test(rest)) return "accion";
  if (/^(?:decia|decian|vi|vimos|observe|observamos|lei|leimos|escuche|escuchamos|note|percibi|contenia)\b/u.test(rest)) return "observacion";
  return null;
}
function identificadorPresente(id: Foco, before: string, rawBefore: string, tracks: readonly CronicaTrack[]): boolean {
  // A material question is unnecessary if an explicit answer is already
  // present. Never equate observed capture metadata with a narrated fact.
  const facts: Partial<Record<Foco, RegExp>> = {
    decision: /\b(?:(?:mi|la) decision (?:fue|es)\s+\S|(?:elegi|escogi|opte por|seleccione)\s+(?!entre\b|una? de\b|cual\b|q_)[\p{L}]+)/u,
    preferencia: /\b(?:(?:mi|la) preferencia (?:fue|es)\s+\S|prefiero\s+(?!no\b)\S)/u,
    opinion: /\b(?:mi|la) (?:postura|opinion|posicion) (?:fue|es)\s+\S/u,
    respuesta: /\b(?:(?:me|nos) (?:respondieron|contestaron) (?:que|con)\s+\S|(?:la|su) respuesta (?:fue|es)\s+\S)/u,
    participacion: /\b(?:mi (?:aportacion|intervencion|participacion|contribucion) (?:fue|es|consistio en)\s+\S|yo (?:propuse|sugeri|prepare|realice|construi)\s+\S)/u,
    acontecimiento: /\blo que (?:paso|ocurrio|sucedio) fue\s+[\p{L}]/u,
    accion: /\blo que hice fue\s+[\p{L}]/u,
    detalle: /\b(?:cambie|reemplace|sustitui) (?:el|la|los|las)\s+[\p{L}]/u,
    observacion: /\b(?:la senal|el mensaje|la inscripcion) (?:decia|contenia|indicaba)\s+[\p{L}]/u,
    duda: /\bmi duda (?:es|era|fue)\s+[\p{L}]/u,
    momento: /\b(?:\d{1,2}\s+de\s+(?:enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre)|\d{4}-\d{2}-\d{2})\b/u,
  };
  if (facts[id]?.test(before)) return true;
  if (id === "momento") {
    const t = confirmada(tracks,"fecha_hora");
    const date = t?.source === "relato" ? t.evidence : t?.reportedProvisional ? null : t?.reportedEvidence;
    if (date && facts.momento!.test(normalizar(date))) return true;
  }
  if (["curso","reunion","documento","proyecto","solicitud","actividad","obra","lugar","procedencia"].includes(id)) {
    const vocab = VOCABULARIO.find(([key]) => key===id)?.[1];
    if (vocab) {
      const words = rawBefore.matchAll(/\b([\p{L}]+)\s+(?:de\s+)?([\p{Lu}][\p{L}\p{N}-]*)\b/gu);
      for (const m of words) if (vocab.test(normalizar(m[1]))) return true;
      // A specific prepositional name is often already identifying; contrast
      // markers and situational complements are not identities.
      if (id === "curso" || id === "documento" || id === "proyecto" || id === "solicitud") {
        const concrete = new RegExp(vocab.source + "\\s+de\\s+(?!(?:hoy|ayer|anteayer|esta|este|esa|ese|aquel|la|el|los|las|mi|mis|un|una|trabajo|estudio|la otra|otro|otra)\\b)[\\p{L}]+","u");
        if (concrete.test(before)) return true;
      }
    }
  }
  return false;
}
function vacioExplicito(raw: string, tracks: readonly CronicaTrack[]): Foco | null {
  const clauses = raw.split(/(?<=[.!…])\s+|[\r\n]+/u).map(c=>c.trim()).filter(Boolean);
  const normalized = clauses.map(textoInterrogativo);
  const found: Foco[] = [];
  for (let i=Math.max(0,clauses.length-2);i<clauses.length;i++) {
    const cl = normalized[i];
    // Do not ignore a subsequent possible answer. The only permitted tail
    // is a still-anaphoric reference, never an arbitrary extra assertion.
    const after = normalized.slice(i+1).map(c=>c.replace(/[.!…]+$/u,"").trim());
    if (after.length && !(after.length===1 && ANAFORA.test(after[0]))) continue;
    const matches = [...cl.matchAll(INTENCION)];
    if (matches.length!==1) continue;
    const m = matches[0], end = m.index!+m[0].length;
    const before = [...normalized.slice(0,i),cl.slice(0,m.index)].join(" ");
    const rawBefore = clauses.slice(0,i).join(" ")+" "+clauses[i].slice(0,m.index);
    let target = cl.slice(end).replace(/[.!…]+$/u,"").trim();
    if ((!target && !/(?:identificar|distinguir)(?:lo|la|los|las)\b/u.test(m[0])) || APOSICION.test(target) || RESERVA_EXTRA.test(cl)) continue;
    // A comma may introduce a reason or reserve about a different detail,
    // not an answer. Otherwise abstain rather than discard information.
    const comma = target.search(/[,;]/u);
    if (comma>=0) {
      if (!RAZON.test(target.slice(comma+1).trim())) continue;
      target=target.slice(0,comma).trim();
    }
    const intent = m[0];
    let id: Foco|null = null;
    if (/^(?:es\s+)?lo que (?:paso|ocurrio|sucedio|acontecio)\b/u.test(target)) {
      if (/\b(?:paso|ocurrio|sucedio|acontecio) algo\b/u.test(before)) id="acontecimiento";
    }
    else if ([...target.matchAll(INTERROGATIVO)].length) id=focoInterrogado(target,before);
    else if (INDICADOR_IDENTIDAD.test(intent)) {
      // Identify/differentiate requires a named type or an unambiguous
      // anaphor. "Registrar que..." is deliberately outside this grammar.
      const nominal=target.replace(/^(?:mi|mis|el|la|los|las|un|una|ese|esa|este|esta|aquel|aquella|de|otra|otro|otras|otros)\s+/u,"");
      const direct=VOCABULARIO.find(([,re])=>re.exec(nominal)?.index===0);
      if (direct) {
        const noun=direct[1].exec(nominal)![0];
        const tail=nominal.slice(noun.length).trim();
        // A concrete name/complement can already identify the entity. Only
        // a reason or explicit contrast is admissible after a bare noun.
        if (!tail || RAZON.test(tail) || (/\bdisting(?:uir|a)/u.test(intent) && /^(?:de|del)\b/u.test(tail) && /\b(?:resto|demas|otra|otro|otras|otros)\b/u.test(tail))) id=direct[0];
      }
      else if (/^(?:de\s+(?:las?|los?|otras?|otros?|la otra|el otro)\b|(?:ese|esa|este|esta)\s+[\p{L}]+|(?:porque|para|cuando)\b)/u.test(target) || /(?:identificar|distinguir)(?:lo|la|los|las)\b/u.test(intent)) {
        const fromTarget=focos(target.replace(/\b(?:de la otra|de el otro|de las otras|de los otros)\b/gu,""));
        if (fromTarget.length===1) id=fromTarget[0];
        else id=focoAntecedente(before+" "+after.join(" "));
      }

    }
    if (id && !identificadorPresente(id,before,rawBefore,tracks) && !/\b(?:y|pero|o)\s+/u.test(target)) found.push(id);
  }
  // An explicit unfinished account of a material event is distinct from a
  // bare conjunction or an arbitrary ellipsis. The ellipsis alone is never
  // enough; require a preceding assertion that something happened.
  const last=normalized.at(-1)??"";
  if (/^lo que (?:paso|ocurrio|sucedio|acontecio) fue(?:\s*[.…]+)$/u.test(last) &&
      /\b(?:paso|ocurrio|sucedio|acontecio) algo\b/u.test(normalized.slice(0,-1).join(" ")) &&
      !/\b(?:no recuerdo|no se|no quiero)\b/u.test(normalized.join(" "))) found.push("acontecimiento");
  const unique=[...new Set(found)];
  return unique.length===1?unique[0]:null;
}

function pregunta(id: SugerenciaCronica["id"]): SugerenciaCronica {
  const preguntas: Record<SugerenciaCronica["id"], { dimension: DimensionCronica; pregunta: string }> = {
    curso: { dimension: "contexto", pregunta: "¿A qué curso o asignatura te refieres?" },
    solicitud: { dimension: "contexto", pregunta: "¿De qué solicitud o trámite se trata?" },
    lugar: { dimension: "contexto", pregunta: "¿En qué lugar ocurrió?" },
    momento: { dimension: "contexto", pregunta: "¿Cuándo ocurrió el hecho?" },
    procedencia: { dimension: "contexto", pregunta: "¿De quién procedió la información?" },
    respuesta: { dimension: "experiencia", pregunta: "¿Qué respuesta recibiste?" },
    detalle: { dimension: "experiencia", pregunta: "¿Qué parte o detalle quieres registrar?" },
    accion: { dimension: "experiencia", pregunta: "¿Qué hiciste?" },
    observacion: { dimension: "experiencia", pregunta: "¿Qué observaste o qué decía?" },
    duda: { dimension: "perspectiva", pregunta: "¿Qué duda quieres dejar registrada?" },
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
  const abstener = reservado || RESERVA_EXTRA.test(norm) || REPARACION.test(norm) || /[¿?"«»“”]/u.test(raw);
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
  const explicito = vacioExplicito(raw, tracks);
  if (explicito) {
    base.sugerencia = pregunta(explicito);
  } else if (generico && !cierreGenerico) {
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
