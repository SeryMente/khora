import test from "node:test";
import assert from "node:assert/strict";
import { analizarChecklistCronica, previsualizarChecklistCronica } from "../../lib/cronica/checklist.js";
import { CronicaSnapshotMetadataSchema } from "../../lib/cronica/contrato.js";
import { CronicaLugarSchema,esIPv4Publica,ubicacionIPv4,reconocerLugar,aplicarLugarConocido,recordarCandidato, type LugarConocido } from "../../lib/cronica/lugar.js";

const example = "Hoy a las 09:30, en el parque, al llegar, observé que estaba lloviendo y me sentí tranquila.";

test("Crónica reconoce las cuatro pistas desde texto local y cotidiano", () => {
  const result = analizarChecklistCronica(example);
  assert.equal(result.completeCount, 4);
  assert.deepEqual(result.tracks.map(track => track.resolved), [true, true, true, true]);
  assert.match(result.tracks[0].evidence || "", /hoy a las 09:30/i);
  assert.match(result.tracks[1].evidence || "", /en el parque/i);
  assert.match(result.tracks[2].evidence || "", /al llegar/i);
});

test("eventTime procede del relato y capturedAt permanece en un campo independiente", () => {
  const eventTime = analizarChecklistCronica(example).eventTime;
  const capturedAt = "2026-11-15T17:30:00.000Z";
  assert.equal(eventTime, "Hoy a las 09:30");
  assert.notEqual(eventTime, capturedAt);
  const metadata = CronicaSnapshotMetadataSchema.parse({
    mode: "cronica",
    autoPublish: true,
    publicationIntentId: "10dc7a9e-563c-4bd2-84a6-9e68f67c21fb",
    eventTime,
    capturedAt,
  });
  const recovered = JSON.parse(JSON.stringify(metadata));
  assert.equal(recovered.eventTime, eventTime);
  assert.equal(recovered.capturedAt, capturedAt);
});

test("pistas resueltas se revierten al editar y no dependen de estado persistente", () => {
  const complete = analizarChecklistCronica(example);
  assert.equal(complete.completeCount, 4);
  const edited = analizarChecklistCronica("No sé si mañana pasará algo.");
  assert.equal(edited.completeCount, 0);
  assert.deepEqual(edited.tracks.map(track => track.resolved), [false, false, false, false]);
  const restored = analizarChecklistCronica(example);
  assert.equal(restored.completeCount, 4);
});

test("Qué pasa admite hechos, acciones, emociones, sensaciones, observaciones e ideas", () => {
  for (const statement of [
    "Observé que la puerta estaba abierta.",
    "Trabajé toda la mañana y luego volví a casa.",
    "Me sentí aliviado al escuchar la noticia.",
    "Me duele la espalda desde ayer.",
    "Pienso que debemos intentarlo de otra manera.",
    "La lluvia inundó la calle.",
  ]) {
    const result = analizarChecklistCronica(statement);
    assert.equal(result.tracks.find(track => track.id === "que_pasa")?.resolved, true, statement);
  }
});

test("Qué pasa evita negaciones simples, hipótesis puras y terceros evidentes", () => {
  for (const statement of [
    "No pasó nada.",
    "Quizá mañana llueva.",
    "Tal vez podría salir más tarde.",
    "Él llegó temprano.",
    "Mi hermana dijo que no vendría.",
  ]) {
    const result = analizarChecklistCronica(statement);
    assert.equal(result.tracks.find(track => track.id === "que_pasa")?.resolved, false, statement);
  }
});

test("un checklist incompleto produce estado parcial, no un error ni una condición de bloqueo", () => {
  const incomplete = analizarChecklistCronica("Hoy es viernes.");
  assert.equal(incomplete.completeCount, 0);
  assert.equal(incomplete.tracks.length, 4);
  assert.equal("blocked" in incomplete, false);
});

test("el snapshot serializable conserva el valor del checkmark desactivado", () => {
  const snapshot = {
    sessionId: "d3f2357e-2364-44cf-973f-f7f2b24643ab",
    revisionId: "6dd03f1b-3ae2-4ea6-bbb5-001b57e83b43",
    clientAt: 1794763800000,
    texto: example,
    parcial: "",
    titulo: "",
    fuenteEntrada: "texto" as const,
    duracionSeg: 0,
    audioPartes: [],
    mode: "cronica" as const,
    autoPublish: false,
    publicationIntentId: "10dc7a9e-563c-4bd2-84a6-9e68f67c21fb",
    eventTime: analizarChecklistCronica(example).eventTime,
    capturedAt: "2026-11-15T17:30:00.000Z",
  };
  const persisted = JSON.parse(JSON.stringify(snapshot));
  const metadata = CronicaSnapshotMetadataSchema.parse(persisted);
  assert.equal(metadata.mode, "cronica");
  assert.equal(metadata.autoPublish, false);
  assert.equal(metadata.publicationIntentId, snapshot.publicationIntentId);
});


test("Crónica: temporal spoken composition, spatial role and activity", () => {
  const text = "Es quince de marzo de dos mil veintiséis, son las ocho y media de la noche. Estoy en zona norte, haciendo una pausa entre tareas.";
  const result = analizarChecklistCronica(text);
  assert.deepEqual(result.tracks.slice(0,3).map(t=>t.resolved),[true,true,true]);
  for(const track of result.tracks.slice(0,3)) {
    assert.ok(track.evidence);
    assert.ok(text.includes(track.evidence!),track.id);
  }
});
test("Crónica: context remains conservative for questions, abstractions, speculation and negation", () => {
  const samples: [string, string][] = [
    ["¿Estoy en la oficina?", "lugar"],
    ["Quizá mañana esté en el parque.", "lugar"],
    ["Estoy en problemas.", "lugar"],
    ["Me dijeron que Juan estaba en la biblioteca.", "lugar"],
    ["No estoy en mi casa.", "lugar"],
    ["Estoy en casa. No estoy en casa.", "lugar"],
    ["No sé dónde ocurrió.", "lugar"],
    ["No ocurrió hoy a las nueve.", "fecha_hora"],
    ["El 31 de febrero a las ocho ocurrió.", "fecha_hora"],
    ["Hoy a las 25:71.", "fecha_hora"],
    ["¿Hoy a las ocho?", "fecha_hora"],
    ["Hoy ocurrió un episodio. Otro episodio ocurrió a las ocho.", "fecha_hora"],
    ["Quizá estuviera trabajando.", "momento"],
    ["«Mientras trabajaba» era solo un ejemplo.", "momento"],
  ];
  for(const [text,field] of samples) {
    assert.equal(analizarChecklistCronica(text).tracks.find(t=>t.id===field)?.resolved,false,text);
  }
});
test("Crónica: corrections replace evidence, unresolved repair retracts it", () => {
  const place=(text:string)=>analizarChecklistCronica(text).tracks.find(t=>t.id==="lugar");
  assert.equal(place("Estoy en casa.")?.resolved,true);
  assert.equal(place("Estoy en casa. Perdón.")?.resolved,false);
  assert.equal(place("Estoy en casa. Me corrijo: en la oficina.")?.evidence,"en la oficina");
  assert.equal(place("Estoy en casa. Retiro ese lugar: no recuerdo dónde.")?.resolved,false);
  assert.equal(place("Estoy en casa. Estoy en la oficina.")?.resolved,false);
  assert.equal(place("Estoy en casa. No estoy en casa.")?.resolved,false);
});
test("Crónica: repeated analysis is deterministic and does not infer missing facts", () => {
  const text="Son las seis y cuarto del 12 de mayo. Estoy en el patio. Acabando el turno, escuché un ruido.";
  const result=analizarChecklistCronica(text);
  assert.deepEqual(result,analizarChecklistCronica(text));
  assert.equal(result.eventTime!==null,true);
  assert.equal(analizarChecklistCronica("Hoy sucedió algo.").eventTime,null);
  assert.equal(analizarChecklistCronica("A las seis sucedió algo.").eventTime,null);
  assert.equal(analizarChecklistCronica("x".repeat(80001)).tracks.slice(0,3).some(t=>t.resolved),false);
});


test("Crónica: distingue texto provisional, confirma y revoca sin retener evidencia obsoleta", () => {
  const place=(text:string,partial="")=>analizarChecklistCronica(text,partial).tracks.find(t=>t.id==="lugar");
  assert.equal(place("Estoy en casa.","Estoy en casa.")?.resolved,false);
  assert.equal(place("Estoy en casa.")?.resolved,true);
  assert.equal(place("Estoy en casa. No estoy en casa.","No estoy en casa.")?.resolved,false);
  assert.equal(place("Estoy en casa. Me corrijo: en la oficina.","Me corrijo: en la oficina.")?.resolved,false);
  assert.equal(place("Estoy en casa. Me corrijo: en la oficina.")?.evidence,"en la oficina");
  assert.equal(place("Estoy en casa. Escuché un ruido.","Escuché un ruido.")?.evidence,"en casa");
});
test("Crónica: fechas equivalentes, cantidades, homónimos y topónimos ASR", () => {
  for(const text of ["Hoy es jueves 3 de diciembre de 2026, son las nueve y cuarto de la noche.","Son las dos de la tarde; hoy es lunes.","Hoy a las ocho. Me corrijo, a las nueve."]) {
    assert.ok(analizarChecklistCronica(text).eventTime,text);
  }
  for(const text of ["Hoy llamé a las tres personas que quedaban.","Hoy es lunes 3 de diciembre de 2026, son las nueve.","Ayer a las ocho y a las nueve, no sé cuál era.","Si hubiera sido hoy a las ocho, habría llegado."]) {
    assert.equal(analizarChecklistCronica(text).eventTime,null,text);
  }
  for(const text of ["Me encuentro en queretaro.","El accidente ocurrió en madrid.","Estoy en la sala de espera.","Estoy cerca del puente."]) {
    assert.equal(analizarChecklistCronica(text).tracks.find(t=>t.id==="lugar")?.resolved,true,text);
  }
  for(const text of ["Estoy en paz.","Estoy en la zona de confort.","Estoy en una sala virtual de Zoom.","Estoy en casa. Esa ubicación era inventada."]) {
    assert.equal(analizarChecklistCronica(text).tracks.find(t=>t.id==="lugar")?.resolved,false,text);
  }
});
test("Crónica: todas las pistas nuevas quedan respaldadas por un fragmento exacto", () => {
  const text="📝 Ayer por la tarde, estaba en la biblioteca, mientras preparaba el trabajo.";
  const result=analizarChecklistCronica(text);
  for(const t of result.tracks.slice(0,3))if(t.resolved){assert.ok(t.evidence&&text.includes(t.evidence),t.id);}
  assert.equal(result.completeCount,result.tracks.filter(t=>t.resolved).length);
});


test("Crónica: compositional regression matrix (synthetic, not population calibration)",()=>{
const cases: {id:string;field:string;expected:boolean;text:string;kind?:string}[]=[];
function add(field:string,expected:boolean,text:string,kind?:string){cases.push({id:"PROP-"+(cases.length+1),field,expected,text,kind});}
const dates=["Hoy","Ayer","Anteayer","El 15 de marzo","El tres de abril","El 7 de noviembre","El primero de enero","03/12/2026","El domingo pasado","Esta mañana"];
const times=["a las ocho","a las 17:30","a las nueve y media","a las seis y cuarto","a medianoche","al mediodía","por la tarde"];
const places=["en la biblioteca","en el patio","en la oficina","en el pasillo","en el cuarto","en el parque","en el vestíbulo","en madrid","en monterrey","en queretaro","en el puente","en zona norte"];
const moments=["mientras preparaba la cena","durante una pausa","al finalizar la jornada","entre llamadas","después de apagar la computadora","a mitad del turno","en el transcurso de la reunión","acabando el trabajo","cuando estaba por salir"];
for(const date of dates.slice(0,9))for(const time of times){
 const phrase=date+" "+time;
 add("fecha_hora",true,phrase+", recibí una noticia.","date-hour-composition");
 for(const p of ["No ocurrió ","¿Ocurrió ","Si hubiera ocurrido ","En un ejemplo inventado se lee "])add("fecha_hora",false,p+phrase+(p.startsWith("¿")?"?":"."));
}
for(const place of places) {
 const phrase="Me encuentro "+place+".";
 add("lugar",true,phrase,"physical-predicate");
 add("lugar",true,phrase.toUpperCase(),"case-metamorphic");
 add("lugar",false,"No me encuentro "+place+".","negation");
 add("lugar",false,"¿Me encuentro "+place+"?","question");
 add("lugar",false,"Quizá me encuentre "+place+".","hypothesis");
 add("lugar",false,phrase+" Esa ubicación era inventada.","retraction");
}
for(const moment of moments){
 add("momento",true,moment+", recibí un aviso.","activity");
 add("momento",false,"¿"+moment+"?","question");
 add("momento",false,"No fue "+moment+".","negation");
 add("momento",false,moment+". Retiro ese contexto: no sé cuándo fue.","retraction");
 add("momento",false,"Como ejemplo inventado: "+moment+".","metalinguistic");
}
for(const quantity of ["dos","tres","cuatro","cinco","seis","siete","ocho","nueve","diez","once","doce","13"]){
 for(const object of ["personas","tiendas","empresas","familias","alumnas","vecinas","cajas","puertas","mesas","partes"])add("fecha_hora",false,"Hoy entregué el material a las "+quantity+" "+object+".","quantity-not-time");
}
for(const state of ["paz","amor","esperanza","silencio","riesgo","dudas","confianza","proceso","problemas","estado de alerta","la nube","la zona de confort","el centro de atención virtual","el camino de la recuperación","la fase de preparación","una sala virtual","la oficina de mi imaginación"])add("lugar",false,"Estoy en "+state+".","abstract-not-place");

assert.equal(cases.length,569);
for(const c of cases){
  const t=analizarChecklistCronica(c.text).tracks.find(t=>t.id===c.field);
  assert.equal(t?.resolved,c.expected,c.id+" "+c.text);
  if(t?.resolved)assert.ok(t.evidence&&c.text.includes(t.evidence),c.id+" source span");
}
});

test("Crónica: refuses imagined or attributed places, unrelated event times and invalid calendars",()=>{
  const examples: [string,string][]=[
    ["lugar","Me imaginé que estaba en casa."],
    ["lugar","Soñé que estaba en Madrid."],
    ["lugar","El personaje estaba en casa."],
    ["fecha_hora","Hoy compré algo. La cita que leí decía a las cuatro."],
    ["fecha_hora","Hoy cuento lo que pasó en otro lugar. El tren sale a las cinco."],
    ["fecha_hora","Hoy es jueves 31 de febrero, son las ocho."],
    ["fecha_hora","Hoy es 29 de febrero de 2025, son las ocho."],
    ["fecha_hora","Hoy es veintinueve de febrero de dos mil veinticinco, son las ocho."],
    ["fecha_hora","Hoy es lunes tres de diciembre de dos mil veintiseis, son las nueve."],
    ["fecha_hora","Hoy son las 29:45, son las nueve."]
  ];
  for(const [field,text] of examples)assert.equal(analizarChecklistCronica(text).tracks.find(t=>t.id===field)?.resolved,false,text);
  for(const text of ["Es veintinueve de febrero de dos mil veinticuatro, son las ocho.","Ayer fue el incidente. Hablo de ese mismo incidente: ocurrió a las nueve de la noche.","Son las dos de la tarde; hoy es lunes."])assert.ok(analizarChecklistCronica(text).eventTime,text);
  assert.equal(analizarChecklistCronica("No solo no estaba trabajando, estaba descansando.").tracks.find(t=>t.id==="momento")?.resolved,true);
});

test("Cronica: stale editor revisions or nonmatching provisional tails cannot certify marks",()=>{
  const text = "Hoy a las ocho estaba en la oficina mientras preparaba la cena.";
  const target = ["fecha_hora","lugar","momento"];
  const resolved = (partial = "", coherent = true) =>
    analizarChecklistCronica(text,partial,coherent).tracks.filter(t=>target.includes(t.id)&&t.resolved).map(t=>t.id);
  assert.deepEqual(resolved(),target);
  assert.deepEqual(resolved("No estoy ahi."),[]);
  assert.deepEqual(resolved("",false),[]);
  assert.deepEqual(resolved("mientras preparaba la cena.",false),[]);
  assert.deepEqual(resolved("mientras preparaba la cena."),["fecha_hora","lugar"]);
});

// Structural surrogate of the live incident; no operator-specific details.
const liveSpeechRegression = "Bueno esta es una prueba en vivo de la función de crónica y lo que voy a probar es que las pistas se resuelvan mientras voy dictando a ver por ejemplo es 12 es 7 de noviembre del 2025 7 de noviembre de 2025 es viernes y me encuentro en el centro vecinal fila 2 en la computadora a la que suelo acercarme a trabajar y utilizar estoy cerrando la jornada son las 4:39 queda poco menos de una hora me siento cansado aunque motivado fin de la prueba";

test("live Crónica: metadiscourse, disfluency, repeated date, nested workstation, ongoing activity and distant hour",()=>{
  const variants=[
    liveSpeechRegression,
    liveSpeechRegression.replace("4:39","cuatro y treinta y nueve"),
    liveSpeechRegression.replace("4:39","cuatro treinta y nueve"),
    liveSpeechRegression.replace("y me encuentro","\n\nMe encuentro").replace("estoy cerrando",". Estoy cerrando").replace("son las",". Son las"),
    "Es 7 de noviembre de 2025. Me encuentro en el centro vecinal, en la computadora. Estoy cerrando la jornada. Son las cuatro y treinta y nueve. Me siento cansado.",
    "Es 7 de noviembre de 2025. "+("He revisado documentos y organizado las notas del día. ".repeat(5))+"Me encuentro en la biblioteca. Estoy cerrando la jornada. Son las 16:39."
  ];
  for(const text of variants){
    const result=analizarChecklistCronica(text);
    assert.deepEqual(result.tracks.slice(0,3).map(t=>t.resolved),[true,true,true],text);
    const event=result.eventTime!;
    assert.ok(event.length<=180);
    for(const fragment of event.split(" · "))assert.ok(text.includes(fragment),fragment);
    assert.match(result.tracks[1].evidence||"",/centro vecinal|biblioteca/);
    assert.match(result.tracks[2].evidence||"",/cerrando la jornada/);
  }
  const original=analizarChecklistCronica(liveSpeechRegression);
  assert.equal(original.tracks[1].evidence,"en el centro vecinal fila 2");
  assert.equal(original.tracks[2].evidence,"cerrando la jornada");
});
test("live Crónica: abstain on invented, mismatched weekday, attributed or contradictory scene evidence",()=>{
  const samples:[string,string][]=[
    ["fecha_hora","Esta es una prueba en vivo a ver por ejemplo inventado es 7 de noviembre de 2025 y son las cuatro."],
    ["fecha_hora","Es 7 de noviembre de 2025 7 de noviembre de 2025 es lunes y me encuentro en la biblioteca son las cuatro."],
    ["fecha_hora","Es 7 de noviembre de 2025. Otro episodio ocurrió. Son las cuatro."],
    ["fecha_hora","Hoy cuento lo que pasó en otro lugar. El tren sale a las cinco."],
    ["lugar","Estoy en casa estoy en la oficina."],
    ["lugar","Me dijeron que me encuentro en la oficina."],
    ["lugar","No me encuentro en la oficina."],
    ["lugar","Como ejemplo inventado: me encuentro en un centro comunitario."],
    ["momento","Como ejemplo inventado: estoy cerrando la jornada."],
    ["momento","No estoy cerrando la jornada."]
  ];
  for(const [id,text] of samples)assert.equal(analizarChecklistCronica(text).tracks.find(t=>t.id===id)?.resolved,false,text);
});
test("live Crónica: provisional marks never become persisted or stale confirmed evidence",()=>{
  const live=previsualizarChecklistCronica(liveSpeechRegression,liveSpeechRegression);
  assert.deepEqual(live.tracks.slice(0,3).map(t=>[t.resolved,t.provisional]),[[false,true],[false,true],[false,true]]);
  assert.equal(live.eventTime,null);
  assert.equal(live.completeCount,0);
  assert.equal(live.tracks[3].provisional,true);
  const final=previsualizarChecklistCronica(liveSpeechRegression);
  assert.equal(final.completeCount,4);
  assert.ok(final.tracks.every(t=>!t.provisional));
  assert.equal(previsualizarChecklistCronica(liveSpeechRegression,"otra revisión",false).tracks.slice(0,3).some(t=>t.provisional||t.resolved),false);
  assert.equal(previsualizarChecklistCronica("Estoy en casa. No estoy en casa.","No estoy en casa.").tracks[1].resolved,false);
  assert.equal(previsualizarChecklistCronica("Estoy en casa. No estoy en casa.","No estoy en casa.").tracks[1].provisional,undefined);
});

// Structural surrogate of the second real failure; no private transcript.
const secondLiveRegression = "Bien esta es otra prueba del método de crónica voy a empezar diciendo la fecha es 7 de noviembre del 2025 a las 5 10 de la tarde este nombre es centro vecinal me encuentro terminando el turno me quedan veinte minutos de trabajo y bueno motivado por por los avances en varios proyectos verificando si esto funciona no encuentro en el Centro Vecinal CV fila 2";

test("Crónica v3: deterministic timestamp, independent reported time, absence and revision isolation",()=>{
  const clock="2025-11-07T23:10:42.000Z";
  const empty=analizarChecklistCronica("","",true,clock);
  assert.equal(empty.completeCount,1);
  assert.equal(empty.tracks[0].evidence,clock);
  assert.equal(empty.tracks[0].source,"captura");
  assert.equal(empty.eventTime,null);
  const sample="Ayer a las ocho. Estoy en la biblioteca. Me siento motivado.";
  const result=analizarChecklistCronica(sample,"",true,clock);
  assert.equal(result.tracks[0].evidence,clock);
  assert.equal(result.tracks[0].reportedEvidence,"Ayer a las ocho");
  assert.equal(result.eventTime,"Ayer a las ocho");
  const revised=analizarChecklistCronica("","different",false,clock);
  assert.deepEqual(revised.tracks.map(t=>t.resolved),[true,false,false,false]);
  assert.equal(revised.eventTime,null);
  for(const missing of [null,"","yesterday","2025-02-29T12:00:00Z","2025-11-07T25:00:00Z","2025-11-07T12:00:00","2025-11-07T12:00:00+29:99"]){
    const r=analizarChecklistCronica("","",true,missing);
    assert.equal(r.tracks[0].resolved,false,missing||"missing");
    assert.equal(r.eventTime,null);
  }
  const fallback=analizarChecklistCronica("Es 7 de noviembre de 2025 a las 5 10 de la tarde");
  assert.equal(fallback.tracks[0].source,"relato");
  assert.ok(fallback.eventTime);
  const preview=previsualizarChecklistCronica(sample,sample,true,clock);
  assert.equal(preview.tracks[0].resolved,true);
  assert.equal(preview.tracks[0].reportedEvidence,"Ayer a las ocho");
  assert.equal(preview.tracks[0].reportedProvisional,true);
  assert.equal(preview.eventTime,null);
  assert.equal(preview.completeCount,1);
  assert.equal(preview.tracks[3].provisional,true);
});
test("Crónica v3: temporal ASR variants, ranges, quantities and no fabricated date",()=>{
  let n=0;
  for(let h=1;h<=12;h++)for(const minute of [0,5,10,25,39,59]){
    const mm=String(minute).padStart(2,"0");
    for(const separator of [":"," "," y "," con "]){
      const text="Es 7 de noviembre del 2025 a las "+h+separator+mm+" de la tarde.";
      const r=analizarChecklistCronica(text);
      assert.ok(r.eventTime,text);
      assert.ok(text.includes(r.eventTime!),text);
      n++;
    }
  }
  assert.equal(n,288);
  for(const text of ["Hoy a las 5 70 de la tarde.","Hoy a las 15 10 de la tarde.","Hoy entregué material a las cinco diez personas.","Hoy entregué material a las 5 10 cajas.","Hoy a las 0 10 de la tarde.","A las cinco diez de la tarde."]){
    assert.equal(analizarChecklistCronica(text).eventTime,null,text);
  }
});
test("Crónica v3: the second report has literal, bounded, non-abstract evidence",()=>{
  const r=analizarChecklistCronica(secondLiveRegression);
  assert.equal(r.completeCount,4);
  assert.equal(r.eventTime,"7 de noviembre del 2025 a las 5 10 de la tarde");
  assert.equal(r.tracks[1].evidence,"en el Centro Vecinal CV fila 2");
  assert.equal(r.tracks[2].evidence,"terminando el turno");
  assert.equal(r.tracks[3].evidence,"motivado por por los avances en varios proyectos");
  for(const track of r.tracks)assert.ok(track.evidence&&secondLiveRegression.includes(track.evidence),track.id);
  const neg=["Estoy en varios proyectos verificando la oficina.","Estoy trabajando en proyectos de la biblioteca.","Estoy en casa no me encuentro en casa.","No encuentro en el centro vecinal.","El centro vecinal es conocido. No me encuentro en el centro vecinal.","Estoy en una oficina virtual."];
  for(const text of neg)assert.equal(analizarChecklistCronica(text).tracks[1].resolved,false,text);
  for(const place of ["la biblioteca","el centro vecinal fila 2","el parque","la oficina","el hospital","el patio"]){
    for(const suffix of [" verificando si funciona."," y bueno motivado por los avances en varios proyectos."," en la computadora."]){
      const text="Estoy en "+place+suffix;
      assert.equal(analizarChecklistCronica(text).tracks[1].evidence,"en "+place,text);
    }
  }
});
test("Crónica v3: content frames need real evidence rather than time, place or metalinguistic cues",()=>{
  for(const text of ["Motivado por los avances en varios proyectos.","Verificando si esto funciona.","Me quedan veinte minutos de trabajo.","No pude terminar el informe.","Hoy fue un día tranquilo.","El accidente ocurrió en Madrid.","Me siento bien.","Me duele la espalda.","Pienso que necesito aprender otra forma.","Me sentí aliviada.","Trabajé toda la mañana."]){
    const t=analizarChecklistCronica(text).tracks[3];
    assert.equal(t.resolved,true,text);
    assert.ok(t.evidence&&text.includes(t.evidence),text);
  }
  for(const text of ["Estoy en casa.","Estoy cerrando la jornada.","Hoy es 7 de noviembre a las cinco.","Como ejemplo inventado: me siento motivado.","No sé si mañana pasará algo.","¿Me siento cansado?","Me siento motivado. Lo anterior era inventado.","Él llegó temprano.","Mi hermana dijo que no vendría."]){
    assert.equal(analizarChecklistCronica(text).tracks[3].resolved,false,text);
  }
});

test("Crónica: named physical premises with unpunctuated apposition and city",()=>{
  const text="Bien me encuentro en punto digital norte es un cibercafé aquí en Puebla es estoy cerrando la jornada";
  const track=analizarChecklistCronica(text).tracks[1];
  assert.equal(track.resolved,true);
  assert.equal(track.evidence,"en punto digital norte es un cibercafé aquí en Puebla");
  assert.equal(track.sufficiency,3);
  for(const bad of ["No me encuentro en punto digital norte es un cibercafé aquí en Puebla.", "Estoy en varios proyectos es un cibercafé.", "Estoy en punto digital norte es un cibercafé virtual."]){
    assert.equal(analizarChecklistCronica(bad).tracks[1].resolved,false,bad);
  }
  assert.equal(analizarChecklistCronica("Estoy en punto digital norte es un cibercafé aquí en Puebla. Estoy en la oficina.").tracks[1].resolved,false);
});
test("Crónica: ordinal evidence levels remain reversible and nonblocking",()=>{
  const get=(text:string,id:string)=>analizarChecklistCronica(text).tracks.find(t=>t.id===id)!;
  assert.equal(get("","momento").sufficiency,0);
  assert.equal(get("Al llegar, observé la puerta.","momento").sufficiency,1);
  assert.equal(get("Estoy cerrando la jornada.","momento").sufficiency,2);
  assert.equal(get("Estoy cerrando la jornada preparando el informe.","momento").sufficiency,3);
  assert.equal(get("Estoy en la biblioteca.","lugar").sufficiency,1);
  assert.equal(get("Me siento bien.","que_pasa").sufficiency,1);
  assert.equal(get("Me siento motivado por los avances.","que_pasa").sufficiency,3);
  assert.equal(analizarChecklistCronica("","",true,"2026-01-01T12:00:00Z").tracks[0].sufficiency,3);
  const interim="Estoy cerrando la jornada preparando el informe.";
  const provisional=previsualizarChecklistCronica(interim,interim).tracks[2];
  assert.equal(provisional.sufficiency,3);
  assert.equal(provisional.resolved,false);
  assert.equal(provisional.provisional,true);
  assert.equal(analizarChecklistCronica(interim,interim,false).tracks[2].sufficiency,0);
});

test("Crónica 005: real-test framing, lowercase institutional initials, finite phase, coordinated affect and UI commentary",()=>{
  const sample="Esta es una grabación de prueba auténtica para el modo dictado me encuentro en cv Centro Vecinal fila 2 y no no se marcó el lugar son las 8:24 de la mañana empieza el turno aunque un poco tarde me siento animado me siento bien aunque fastidiado al mismo tiempo y no se marcó el campo momento";
  const r=analizarChecklistCronica(sample,"",true,"2026-01-01T14:24:00Z");
  assert.deepEqual(r.tracks.map(t=>t.sufficiency),[3,3,2,3]);
  assert.equal(r.tracks[1].evidence,"en cv Centro Vecinal fila 2");
  assert.equal(r.tracks[2].evidence,"empieza el turno");
  assert.equal(r.tracks[3].evidence,"me siento animado me siento bien aunque fastidiado al mismo tiempo");
  for(const t of r.tracks.slice(1))assert.ok(sample.includes(t.evidence!));
  const preview=previsualizarChecklistCronica(sample,sample,true,"2026-01-01T14:24:00Z");
  assert.deepEqual(preview.tracks.map(t=>t.resolved),[true,false,false,false]);
  assert.deepEqual(preview.tracks.slice(1).map(t=>t.provisional),[true,true,true]);
});
test("Crónica 005: compositional variants and abstention preserve evidence",()=>{
  const get=(text:string,slot:number)=>analizarChecklistCronica(text).tracks[slot];
  const sites=["cv centro vecinal fila 2","hg hospital general piso 3","cs centro de salud local 5","cd centro deportivo fila 1"];
  for(const site of sites){
    assert.equal(get("Me encuentro en "+site+".",1).sufficiency,3,site);
    assert.equal(get("No me encuentro en "+site+".",1).resolved,false,site);
    assert.equal(get("Quizá me encuentre en "+site+".",1).resolved,false,site);
  }
  assert.equal(get("Me encuentro en zz centro vecinal.",1).resolved,false);
  assert.equal(get("Estoy en el campo.",1).resolved,true);
  for(const phrase of ["Comienza la jornada","La jornada comienza","Empieza el turno","Inicio mi turno","Termina la sesión","Retomo mi trabajo"]){
    assert.equal(get(phrase+".",2).sufficiency,2,phrase);
    assert.equal(get("No "+phrase.toLowerCase()+".",2).resolved,false,phrase);
    assert.equal(get("Como ejemplo inventado: "+phrase+".",2).resolved,false,phrase);
  }
  assert.equal(get("Inicio mi turno preparando el informe.",2).sufficiency,3);
  assert.equal(get("Me encuentro en cv centro vecinal fila 2 y no se marcó el campo lugar.",1).sufficiency,3);
  assert.equal(get("El campo lugar no se marcó me encuentro en la biblioteca.",1).resolved,true);
  assert.equal(get("El checklist del lugar no funcionó me encuentro en la biblioteca.",1).resolved,true);
  for(const phrase of ["Como ejemplo inventado del checklist me encuentro en cv centro vecinal y no se marcó el campo lugar.","No me encuentro en cv centro vecinal y no se marcó el campo lugar.","Me dijeron que estaba en cv centro vecinal y no se marcó el campo lugar.","¿Me encuentro en cv centro vecinal y no se marcó el campo lugar?"]){
    assert.equal(get(phrase,1).resolved,false,phrase);
  }
  assert.equal(get("Estoy en la biblioteca. No estoy en la biblioteca.",1).resolved,false);
});
test("Crónica 005: multiple compatible feelings, not repetition or third-party inference",()=>{
  const get=(text:string)=>analizarChecklistCronica(text).tracks[3];
  assert.equal(get("Me siento bien.").sufficiency,1);
  assert.equal(get("Me siento bien me siento bien.").sufficiency,1);
  assert.equal(get("Me siento bien aunque fastidiado.").sufficiency,2);
  assert.equal(get("Me siento animado me siento bien aunque fastidiado al mismo tiempo.").sufficiency,3);
  assert.equal(get("Me siento bien aunque mi hermano está fastidiado.").sufficiency,1);
  assert.equal(get("Me siento motivada. Lo anterior era inventado.").resolved,false);
  assert.equal(get("Como ejemplo inventado: me siento bien aunque fastidiado.").resolved,false);
});

test("Verbatim OCP metadata survives checkpoint validation independently of Crónica",()=>{
  assert.deepEqual(CronicaSnapshotMetadataSchema.parse({mode:"verbatim_ocp"}),{mode:"verbatim_ocp"});
  assert.equal(CronicaSnapshotMetadataSchema.safeParse({mode:"other"}).success,false);
});

test("Crónica: nombre manual, relato y geolocalización tienen procedencias independientes",()=>{
  const position={source:"device" as const,observedAt:"2026-12-07T10:00:00Z",latitude:20,longitude:-100,accuracyM:12};
  const location={name:"Biblioteca de prueba",position};
  const r=analizarChecklistCronica("Estoy en casa.","",true,null,location);
  const place=r.tracks.find(t=>t.id==="lugar")!;
  assert.equal(place.source,"manual");assert.equal(place.evidence,"Biblioteca de prueba");assert.equal(place.reportedEvidence,"en casa");
  assert.deepEqual(CronicaSnapshotMetadataSchema.parse({mode:"cronica",cronicaLugar:location}).cronicaLugar,location);
  const device=analizarChecklistCronica("","",true,null,{name:"",position}).tracks[1];
  assert.equal(device.source,"device");assert.equal(device.sufficiency,2);
  assert.equal(analizarChecklistCronica("","",true,null,{name:"",position:null}).tracks[1].resolved,false);
  assert.equal(CronicaLugarSchema.safeParse({name:"",position:{...position,latitude:91}}).success,false);
  assert.equal(CronicaLugarSchema.safeParse({name:"",position:{...position,ipv4:"8.8.8.8"}}).success,false);
});
test("Crónica: IPv4 aproximada solo con cabeceras Vercel de IP pública y sin exponer dirección",()=>{
  const now="2026-12-07T10:00:00Z";
  const headers=new Headers({"x-vercel-forwarded-for":"8.8.8.8","x-vercel-ip-city":"Ciudad%20de%20prueba","x-vercel-ip-country-region":"QUE","x-vercel-ip-country":"MX"});
  const result=ubicacionIPv4(headers,true,now);
  assert.deepEqual(result,{source:"ipv4",observedAt:now,city:"Ciudad de prueba",region:"QUE",country:"MX"});
  assert.equal(ubicacionIPv4(headers,false,now),null);
  assert.equal(JSON.stringify(result).includes("8.8.8.8"),false);
  const r=analizarChecklistCronica("","",true,null,{name:"",position:result}).tracks[1];
  assert.equal(r.source,"ipv4");assert.equal(r.sufficiency,1);
  for(const ip of ["127.0.0.1","192.168.1.1","10.0.0.1","172.16.0.1","100.64.0.1","169.254.0.1","192.0.2.1","198.51.100.1","203.0.113.1","224.1.1.1","::1","8.8.8.8, 1.1.1.1","01.2.3.4"]){
    assert.equal(esIPv4Publica(ip),false,ip);headers.set("x-vercel-forwarded-for",ip);assert.equal(ubicacionIPv4(headers,true,now),null,ip);
  }
});
test("Crónica: catálogo exige precisión, cercanía única y compatibilidad con nombre manual",()=>{
 const position={source:"device" as const,observedAt:"2026-12-07T10:00:00Z",latitude:20,longitude:-100,accuracyM:10};
 const p:LugarConocido={id:"e88c02c1-e013-4c59-a9ee-c4b4e486a832",name:"Biblioteca sintética",anchor:{latitude:20,longitude:-100,accuracyM:10},address:"Calle sintética 12"};
 assert.equal(reconocerLugar(position,[p])?.id,p.id);
 assert.equal(reconocerLugar({...position,accuracyM:100},[p]),null);
 assert.equal(reconocerLugar({...position,latitude:20.1},[p]),null);
 assert.equal(reconocerLugar(position,[p,{...p,id:"3c7a1f14-f894-48c0-8b4d-784b71b84f59",name:"Lugar vecino"}]),null);
 assert.equal(reconocerLugar(position,[p],"Otro lugar"),null);
 assert.equal(reconocerLugar({source:"ipv4",observedAt:position.observedAt,city:"Ciudad",region:null,country:"MX"},[p]),null);
 const resolved=aplicarLugarConocido({name:"",position},p);
 assert.deepEqual(resolved.position,position);assert.equal(resolved.address?.source,"catalogo");
 assert.equal(analizarChecklistCronica("","",true,null,resolved).tracks[1].source,"catalogo");
 assert.deepEqual(CronicaLugarSchema.parse(resolved),resolved);
 assert.equal(aplicarLugarConocido({name:"",position,address:{value:"Dirección corregida",source:"manual"}},p).address?.value,"Dirección corregida");
 assert.equal(recordarCandidato({name:"",position:null,addressOmitted:true},p.id),null);
 assert.equal(recordarCandidato({name:"Lugar sin GPS",position:null,address:{value:"Calle 9",source:"manual"}},p.id)?.anchor,null);
 assert.deepEqual(recordarCandidato(resolved,p.id)?.anchor,p.anchor);
});