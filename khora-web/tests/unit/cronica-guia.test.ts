import { test } from "node:test";
import assert from "node:assert/strict";
import { analizarGuiaCronica, guiaCronicaBasica, memoriaSugerenciaInicial, transicionarSugerenciaCronica } from "../../lib/cronica/guia";
import type { CronicaTrack } from "../../lib/cronica/checklist";

test("Crónica A+B: las tres dimensiones se mantienen indeterminadas sin relato", () => {
  assert.deepEqual(analizarGuiaCronica(""), guiaCronicaBasica());
});
test("un referente materialmente ausente activa Contexto, no exige una perspectiva", () => {
  const g = analizarGuiaCronica("Avancé en el proyecto.");
  assert.deepEqual(g.dimensiones, {contexto:"PENDIENTE_UTIL", experiencia:"SATISFECHO", perspectiva:"NO_NECESARIO"});
  assert.equal(g.sugerencia?.pregunta, "¿A qué proyecto te refieres?");
  assert.equal(analizarGuiaCronica("Trabajé en el documento.").sugerencia?.id, "documento");
  assert.equal(analizarGuiaCronica("Continuamos en la actividad.").sugerencia?.id, "actividad");
});
test("registro ordinario, breve y colectivo: no exige extensión, mérito ni emoción", () => {
  for (const t of ["Hoy descansé.", "Dormí.", "Trabajamos en Aurora.", "Leí.", "Me gustó la película."]) {
    const g = analizarGuiaCronica(t);
    assert.equal(g.dimensiones.experiencia, "SATISFECHO", t);
    assert.equal(g.sugerencia, null, t);
  }
  assert.equal(analizarGuiaCronica("Trabajamos en Aurora.").dimensiones.contexto, "SATISFECHO");
  assert.equal(analizarGuiaCronica("Hoy descansé.").dimensiones.perspectiva, "NO_NECESARIO");
  assert.equal(analizarGuiaCronica("Me gustó la película.").dimensiones.perspectiva, "SATISFECHO");
});
test("la reserva, desconocimiento, cita, pregunta, corrección y título posible hacen abstenerse", () => {
  for (const t of [
    "No recuerdo cuándo ocurrió.", "Avancé en el proyecto. No quiero dar detalles.",
    "Avancé en el proyecto. Prefiero no decir cuál.", "Avancé en el proyecto. Es confidencial.",
    "«Avancé en el proyecto»", "¿Avancé en el proyecto?", "Avancé en el proyecto. Me corrijo: Aurora.",
    "No sé qué ocurrió.", "Mi decisión fue... No la voy a revelar.",
  ]) assert.equal(analizarGuiaCronica(t).sugerencia, null, t);
  assert.equal(analizarGuiaCronica("Avancé en el proyecto.", "Aurora").sugerencia, null);
  assert.equal(analizarGuiaCronica("Avancé en el proyecto.", "Crónica").sugerencia?.id, "proyecto");
});
test("reversible: la edición cambia Contexto, Experiencia y Perspectiva sin estado pegajoso", () => {
  assert.equal(analizarGuiaCronica("Avancé en el proyecto.").dimensiones.contexto,"PENDIENTE_UTIL");
  assert.equal(analizarGuiaCronica("Avancé en el proyecto Aurora.").dimensiones.contexto,"SATISFECHO");
  assert.equal(analizarGuiaCronica("Hoy descansé.").dimensiones.contexto,"NO_NECESARIO");
  assert.equal(analizarGuiaCronica("Pasó algo.").dimensiones.experiencia,"PENDIENTE_UTIL");
  assert.equal(analizarGuiaCronica("Vi una película.").dimensiones.experiencia,"SATISFECHO");
  assert.equal(analizarGuiaCronica("No quiero hablar de ello.").dimensiones.experiencia,"NO_NECESARIO");
  assert.equal(analizarGuiaCronica("Mi decisión fue...").dimensiones.perspectiva,"PENDIENTE_UTIL");
  assert.equal(analizarGuiaCronica("Decidí descansar.").dimensiones.perspectiva,"SATISFECHO");
  assert.equal(analizarGuiaCronica("Hoy descansé.").dimensiones.perspectiva,"NO_NECESARIO");
});
test("metadato de captura no reemplaza contexto relatado y evidencia provisional no certifica", () => {
  const capture: CronicaTrack[] = [
    {id:"fecha_hora",label:"Fecha y hora",resolved:true,evidence:"2026-12-08T21:00:00Z",source:"captura"},
    {id:"lugar",label:"Lugar",resolved:true,evidence:"coordenadas observadas",source:"device"},
    {id:"momento",label:"Momento",resolved:false,evidence:"cerrando el turno",provisional:true},
  ];
  assert.equal(analizarGuiaCronica("Avancé en el proyecto.", "", capture).sugerencia?.id,"proyecto");
  const verified: CronicaTrack[] = [{id:"momento",label:"Momento",resolved:true,evidence:"durante el turno",source:"relato"}];
  assert.equal(analizarGuiaCronica("Hoy descansé.", "", verified).dimensiones.contexto,"SATISFECHO");
  assert.equal(analizarGuiaCronica("Avancé en el proyecto.", "", verified).sugerencia?.id, "proyecto"); // a circumstance does not identify the project
});
test("una sugerencia no solicitada, nunca durante captura activa ni después de resolverla", () => {
  const q = analizarGuiaCronica("Avancé en el proyecto.").sugerencia!;
  const second = analizarGuiaCronica("Pasó algo.").sugerencia!;
  const speaking = transicionarSugerenciaCronica(memoriaSugerenciaInicial(), q, false);
  assert.equal(speaking.visible,null);
  assert.equal(speaking.memoria.ofrecida,null);
  const pause = transicionarSugerenciaCronica(speaking.memoria,q,true);
  assert.equal(pause.visible?.id,"proyecto");
  const resumed=transicionarSugerenciaCronica(pause.memoria,q,false);
  assert.equal(resumed.visible,null);
  assert.equal(resumed.memoria.cerrada,true);
  assert.equal(transicionarSugerenciaCronica(resumed.memoria,q,true).visible,null);
  const resolved = transicionarSugerenciaCronica(pause.memoria,null,true);
  assert.equal(resolved.memoria.cerrada,true);
  assert.equal(transicionarSugerenciaCronica(resolved.memoria,second,true).visible,null);
  assert.equal(transicionarSugerenciaCronica(pause.memoria,second,true).visible,null);
  const omitted = transicionarSugerenciaCronica(pause.memoria,q,true,true);
  assert.equal(omitted.visible,null);
  assert.equal(omitted.memoria.declinada,true);
  assert.equal(transicionarSugerenciaCronica(omitted.memoria,q,true).visible,null);
});

test("perspectiva no se atribuye a partir de una cita o una voz ajena", () => {
  for (const t of ["Mi amiga dijo: «Prefiero el silencio».", "Mi amigo dice que me gusta el ruido.", "¿Me gusta la música?"]) {
    assert.notEqual(analizarGuiaCronica(t).dimensiones.perspectiva, "SATISFECHO");
    assert.equal(analizarGuiaCronica(t).sugerencia,null);
  }
});

test("referentes ausentes materialmente ligados a una experiencia o decisión",()=>{
  const cases=[
    ["Hicimos ajustes en el informe.","documento"],
    ["Me dediqué al proyecto.","proyecto"],
    ["He estado trabajando en el documento.","documento"],
    ["Yo avancé bastante en el proyecto.","proyecto"],
    ["Avanzamos en la obra.","obra"],
    ["Aquello cambió mi decisión.","referente"],
    ["Cambié mi postura respecto a eso.","referente"],
    ["Recibimos una noticia que nos hizo cambiar de planes; no especifiqué cuál.","noticia"],
    ["Tuve una aportación clave en Aurora, pero no indiqué cuál.","participacion"],
    ["Lo que hicimos en esa reunión fue relevante; no especifiqué cuál.","reunion"],
  ] as const;
  for(const [t,id] of cases)assert.equal(analizarGuiaCronica(t).sugerencia?.id,id,t);
});
test("la mera falta de precisión o un fragmento interrumpido no justifican una intervención",()=>{
  for(const t of [
    "Empecé a escribir una carta y...",
    "Tuve una aportación clave en Aurora, pero no voy a detallarla.",
    "Recibimos una noticia, pero prefiero no contar cuál.",
    "No sé identificar cuál fue la reunión.",
    "Aquello cambió mi decisión, no viene al caso.",
    "En aquella reunión decidimos cambiar de local.",
    "Estuvimos trabajando en el proyecto de restauración de muebles.",
  ])assert.equal(analizarGuiaCronica(t).sugerencia,null,t);
  assert.notEqual(analizarGuiaCronica("Estoy...").dimensiones.experiencia,"SATISFECHO");
  assert.equal(analizarGuiaCronica("Avancé en el proyecto. Prefiero reservarlo.").sugerencia,null);
});

test("MB-D04: una actividad genérica concluida no obliga a identificar proyecto ni completar datos",()=>{
 for(const t of ["Ayer terminé un proyecto.","Hoy completé un informe.","Terminamos una actividad."]){
  const g=analizarGuiaCronica(t);
  assert.equal(g.sugerencia,null,t);
  assert.equal(g.dimensiones.experiencia,"SATISFECHO",t);
  assert.equal(g.dimensiones.perspectiva,"NO_NECESARIO",t);
 }
 assert.equal(analizarGuiaCronica("Ayer avancé en el proyecto.").sugerencia?.id,"proyecto");
});
test("MB-D04: distinguir valoración explícita, referente ausente y relato suficiente",()=>{
 const v=analizarGuiaCronica("Lo de ayer fue complicado.");
 assert.equal(v.sugerencia?.id,"acontecimiento");
 assert.equal(v.dimensiones.experiencia,"PENDIENTE_UTIL");
 assert.equal(v.dimensiones.perspectiva,"SATISFECHO");
 const fragment=analizarGuiaCronica("Estaba pensando en esto, pero...");
 assert.equal(fragment.sugerencia?.id,"referente");
 assert.equal(fragment.dimensiones.experiencia,"INDETERMINADO");
 for(const t of ["Ayer terminé un proyecto.","Empecé a escribir una carta y...","Estaba pensando en esto, pero prefiero reservarlo.","Lo de ayer fue complicado. No quiero hablar de ello."]){
  assert.equal(analizarGuiaCronica(t).sugerencia,null,t);
 }
});
test("MB-D04: expectativa e interacción relatada son experiencias sin afirmar hechos ajenos",()=>{
 const futuro=analizarGuiaCronica("Creo que mañana me mudaré.");
 assert.equal(futuro.dimensiones.experiencia,"SATISFECHO");
 assert.equal(futuro.dimensiones.perspectiva,"SATISFECHO");
 assert.equal(futuro.sugerencia,null);
 const relato=analizarGuiaCronica("Hoy alguien me habló de un problema.");
 assert.equal(relato.dimensiones.experiencia,"SATISFECHO");
 assert.equal(relato.dimensiones.perspectiva,"NO_NECESARIO");
 assert.equal(relato.sugerencia,null);
});
test("contexto relativo anclado no equipara captura a acontecimiento ni identifica un referente",()=>{
 const capture:CronicaTrack[]=[{id:"fecha_hora",label:"Fecha y hora",resolved:true,evidence:"2026-12-08T21:00:00Z",source:"captura"}];
 assert.equal(analizarGuiaCronica("Hoy descansé.","",capture).dimensiones.contexto,"SATISFECHO");
 assert.equal(analizarGuiaCronica("Ayer terminé un proyecto.","",capture).sugerencia,null);
 assert.equal(analizarGuiaCronica("Ayer avancé en el proyecto.","",capture).sugerencia?.id,"proyecto");
 assert.equal(analizarGuiaCronica("Me gustó la película.","",capture).dimensiones.contexto,"NO_NECESARIO");
});

test("MB-D20/D21: muletillas iniciales y continuación genérica no identifican un referente",()=>{
 for(const [t,title,id] of [
  ["Avancé en el proyecto. Todavía necesito terminar el diseño.","","proyecto"],
  ["Bueno, hoy avancé en el proyecto.","","proyecto"],
  ["Avancé en el proyecto.","Día de trabajo","proyecto"],
  ["Hoy trabajé en el documento. Aún falta revisar el borrador.","","documento"],
  ["Eh, pues, trabajamos en la actividad.","Registro de trabajo","actividad"],
 ] as const){
  const g=analizarGuiaCronica(t,title);
  assert.equal(g.sugerencia?.id,id,t);
  assert.equal(g.dimensiones.contexto,"PENDIENTE_UTIL",t);
 }
});
test("MB-D20/D21: preservar abstención ante aclaración posible, reserva y contexto suficiente",()=>{
 for(const [t,title] of [
  ["Avancé en el proyecto. Es Aurora.",""],
  ["Avancé en el proyecto. Todavía necesito terminar el diseño de Aurora.",""],
  ["Avancé en el proyecto. Todavía necesito terminar el diseño. No quiero dar detalles.",""],
  ["Avancé en el proyecto. Me corrijo: Aurora.",""],
  ["Avancé en el proyecto. Revisé el diseño para Aurora.",""],
  ["Avancé en el proyecto.","Aurora"],
  ["Bueno, hoy descansé.",""],
  ["Mi colega dijo: «Bueno, hoy avancé en el proyecto».",""],
  ["Este proyecto me interesa.",""],
  ["Avancé en el proyecto. ¿Necesito terminar el diseño?",""],
 ] as const)assert.equal(analizarGuiaCronica(t,title).sugerencia,null,t);
});

test("orientación contextual: intención explícita, pregunta subordinada y antecedente en discurso",()=>{
  const examples=[
    ["Volví a una de las asignaturas pendientes. Necesito precisar cuál retomé.","curso","contexto"],
    ["En la reunión intervine de forma distinta. Quisiera dejar constancia de cuál fue mi aportación.","participacion","experiencia"],
    ["Comparé varias rutas y tengo una preferencia. Necesito recordar cuál prefiero.","preferencia","perspectiva"],
    ["En el trayecto pasó algo decisivo. Lo que sucedió fue…","acontecimiento","experiencia"],
    ["El incidente ocurrió la semana pasada. Necesito precisar cuándo ocurrió.","momento","contexto"],
    ["Quiero identificar el proyecto para distinguirlo de los demás.","proyecto","contexto"],
    ["Recibí una contestación. Quiero documentar qué respuesta obtuve.","respuesta","experiencia"],
  ] as const;
  for(const [text,id,dimension] of examples){
    const result=analizarGuiaCronica(text);
    assert.equal(result.sugerencia?.id,id,text);
    assert.equal(result.dimensiones[dimension],"PENDIENTE_UTIL",text);
    assert.equal(transicionarSugerenciaCronica(memoriaSugerenciaInicial(),result.sugerencia,false).visible,null);
  }
});
test("orientación contextual: una afirmación, respuesta presente, ambigüedad o reserva no son vacíos",()=>{
  for(const t of [
    "Quiero registrar que llegué temprano.",
    "Quiero recordar qué curso retomé: matemáticas.",
    "Quiero anotar qué curso retomé. Fue Historia.",
    "Retomé el curso de francés. Quiero registrar cuál retomé.",
    "Mi decisión fue tomar el tren. Quiero recordar cuál elegí.",
    "Me respondieron que sí. Necesito registrar qué respuesta recibí.",
    "Llegué a casa. Mi amiga quiere registrar qué hizo.",
    "Mi amiga dijo que quiere recordar qué curso retomó.",
    "Quiero recordar qué pasó y qué decisión tomé.",
    "Empecé a ordenar mis cuadernos y…",
    "Quisiera anotar cuál fue mi intervención, pero es privada.",
    "Necesito registrar qué dijo el mensaje. No lo voy a revelar.",
    "No quiero registrar qué curso retomé.",
  ])assert.equal(analizarGuiaCronica(t).sugerencia,null,t);
  assert.equal(analizarGuiaCronica("Quiero anotar qué día ocurrió.","Incidente del 5 de noviembre").sugerencia,null);
});
test("orientación contextual: fecha capturada no responde por fecha narrada",()=>{
  const t="El incidente ocurrió la semana pasada. Necesito precisar cuándo ocurrió.";
  const capture:CronicaTrack[]=[{id:"fecha_hora",label:"Fecha y hora",resolved:true,evidence:"2026-12-09T16:00:00Z",source:"captura"}];
  assert.equal(analizarGuiaCronica(t,"",capture).sugerencia?.id,"momento");
  assert.equal(analizarGuiaCronica(t,"",[{...capture[0],reportedEvidence:"2026-12-02"}]).sugerencia,null);
});

test("orientación contextual: identidad explícita y relleno de foco no deben producir redundancia",()=>{
  for(const text of [
    "Quiero identificar el proyecto Aurora.",
    "Quiero identificar el curso de francés.",
    "Ayer me caí y me lastimé el brazo. Lo que quiero conservar es lo que ocurrió allí.",
    "Mi aportación fue redactar el acta. Quiero registrar cuál fue mi intervención.",
    "La señal decía salida. Quiero recordar qué decía.",
    "Sustituí la bombilla. Quiero anotar qué parte cambié.",
    "Quiero recordar qué hice ayer y fui al cine.",
  ]) assert.equal(analizarGuiaCronica(text).sugerencia,null,text);
  assert.equal(analizarGuiaCronica("Volví al borrador que revisamos ayer. Necesito identificarlo.").sugerencia?.id,"documento");
  assert.equal(analizarGuiaCronica("Participé en la jornada. Quiero que el registro distinga mi aportación del trabajo de los demás.").sugerencia?.id,"participacion");
});
