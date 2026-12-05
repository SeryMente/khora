import { isKnownToponym } from "./toponimos";

/**
 * Conservative local compositional route. Lexical proposals are validated
 * against assertion scope, source offsets, slot consistency and episode.
 * This does not claim calibrated open-world semantic accuracy.
 */
type Slot = "date" | "time" | "place" | "moment";
type Span = { slot: Slot; start: number; end: number; key: string; clause: number; episode: number };
type Clause = { text: string; start: number; index: number; episode: number; sentence: number; question: boolean; speculative: boolean };
type Result = { eventTime: string | null; place: string | null; moment: string | null; what: string | null };
const nums = "cero uno dos tres cuatro cinco seis siete ocho nueve diez once doce trece catorce quince dieciseis diecisiete dieciocho diecinueve veinte veintiuno veintidos veintitres veinticuatro veinticinco veintiseis veintisiete veintiocho veintinueve treinta".split(" ");
const NUMBER = "(?:\\d{1,2}|treinta y uno|primero|una|un|" + nums.slice().reverse().join("|") + ")";
const months = "enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre".split(" ");
const MONTH = "(?:" + months.join("|") + "|setiembre)";
const MINUTE = "(?:\\d{1,2}|(?:treinta|cuarenta|cincuenta)\\s+y\\s+(?:uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve)|cuarenta|cincuenta|" + NUMBER.slice(3,-1) + ")";
function minute(s:string):number {
  const words=s.trim().split(/\s+/),tens:Record<string,number>={treinta:30,cuarenta:40,cincuenta:50};
  return words.length===3&&words[1]==="y"&&tens[words[0]]!==undefined?tens[words[0]]+num(words[2]):tens[s]??num(s);
}
const decades:Record<string,number>={veinte:20,treinta:30,cuarenta:40,cincuenta:50,sesenta:60,setenta:70,ochenta:80,noventa:90};
const hundreds:Record<string,number>={cien:100,ciento:100,doscientos:200,trescientos:300,cuatrocientos:400,quinientos:500,seiscientos:600,setecientos:700,ochocientos:800,novecientos:900};
const YEAR_UNDER_100="(?:(?:"+Object.keys(decades).join("|")+")(?:\\s+y\\s+(?:uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve))?|"+NUMBER+")";
const YEAR_LOW="(?:(?:"+Object.keys(hundreds).join("|")+")(?:\\s+"+YEAR_UNDER_100+")?|"+YEAR_UNDER_100+")";
const YEAR="(?:\\d{4}|(?:(?:un|uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve)\\s+)?mil(?:\\s+(?:y\\s+)?"+YEAR_LOW+")?)";
function parseYear(s:string):number {
  if(/^\d{4}$/.test(s))return Number(s);
  const [prefix,suffix=""]=s.split("mil");
  const multiplier=prefix.trim()?num(prefix.trim()):1;
  const words=suffix.trim().split(/\s+/).filter(Boolean);
  if(multiplier<1||multiplier>9)return NaN;
  let result=multiplier*1000;
  if(words[0]==="y")words.shift();
  if(words[0]&&hundreds[words[0]])result+=hundreds[words.shift()!];
  if(words[0]&&decades[words[0]]){
    result+=decades[words.shift()!];
    if(words[0]==="y")words.shift();
  }
  if(words.length){const rest=num(words.join(" "));if(rest<0||rest>31)return NaN;result+=rest;}
  return result;
}
function num(s: string): number { return /^\d+$/.test(s)?Number(s):["un","una","primero"].includes(s)?1:s==="treinta y uno"?31:nums.indexOf(s); }
function validDay(day:number,month:number,year?:number) {
  const max=[31,year===undefined?29:year%4===0&&(year%100!==0||year%400===0)?29:28,31,30,31,30,31,31,30,31,30,31][month-1];
  return day>=1&&day<=max&&(year===undefined||Number.isInteger(year)&&year>=1&&year<=9999);
}
function normalize(text:string){
  let value="",offset=0;const starts:number[]=[],ends:number[]=[];
  for(const ch of text){
    const n=ch.normalize("NFD").replace(/\p{M}/gu,"").toLowerCase();
    if(!n&&ends.length)ends[ends.length-1]=offset+ch.length;
    for(let i=0;i<n.length;i++){starts.push(offset);ends.push(offset+ch.length);}
    value+=n;offset+=ch.length;
  }
  return{value,starts,ends};
}
const REPAIR=/\b(?:me corrijo|perdon|rectifico|quise decir|me equivoque|mejor dicho|digo|retiro (?:ese|esa|el|la)|en realidad)\b/;
const UNKNOWN=/\b(?:no (?:se|recuerdo|puedo precisar|tengo claro)|desconozco|sin saber|no he identificado|no (?:lo|la) indique)\b/;
const IRREAL=/\b(?:quiza[s]?|tal vez|a lo mejor|supongamos|imaginemos|(?:me )?imagine que|(?:me )?imaginaba que|sone que|sonaba que|en (?:un|mi) sueno|fantasee|me gustaria|quisiera|desearia|deseo|hipotetic[oa]|si (?:fuera|estuviera|ocurriera|pasara|hubiera|hubiese|habria)|podria(?:s|n|mos)?|planeo|pienso en ir|voy a estar|iba a estar)\b/;
const EXAMPLE=/\b(?:ejemplo|inventad[oa]|inventando|fictici[oa]|simulacion|la palabra|una palabra|el campo\s+(?:(?:de\s+)?(?:fecha|hora|lugar|ubicacion|momento|contenido|texto|titulo|formulario|entrada))|una frase|me refiero a|(?:el|un|la) personaje|(?:en|de) la pelicula|(?:en|de) la novela|la cita que lei)\b/;
const BREAK=/\b(?:otro episodio|otro incidente|otra ocasion|otro acontecimiento|en otro momento|cambiando de tema)\b/;
const PLACE_HEAD=/^(?:casa|oficina|trabajo|escuela|colegio|universidad|parque|hospital|clinica|tienda|restaurante|calle|avenida|terminal|aeropuerto|estacion|cafeteria|cibercafe|ciber cafe|locutorio|centro|biblioteca|cuarto|habitacion|sala|zona|barrio|colonia|municipio|ciudad|pueblo|edificio|cubiculo|pasillo|patio|mostrador|puente|anden|plaza|jardin|comedor|cocina|recamara|vestibulo|recepcion|taller|almacen|bodega|consultorio|laboratorio|estacionamiento|carretera|banqueta|acera|esquina|escritorio|habitaculo|autobus|coche|auto|tren|metro|vehiculo|montana|playa|rio|bosque|campo|estadio|mercado|iglesia|hotel|piso|entrada|salida|escalera|ascensor|ventana|puerta)\b/;
const NONPLACE=/\b(?:problemas?|desacuerdo|dudas?|riesgo|peligro|proceso|contra|favor|contacto|mente|shock|crisis|espera|pausa|descanso|silencio|llamadas?|reunion virtual|chrome|zoom|internet|linea|teams|whatsapp|chatgpt|facebook|ejemplo|teoria|practica|abstracto|cuenta|consideracion|condiciones|estado|forma|modo|medio de|plena|proyectos?|funciones?|momentos?|situaciones?|conceptos?|ideas?|opiniones?|propuestas?|avances?|acuerdos?|objetivos?|planes?|sistemas?|programas?|asuntos?|conflictos?)\b/;
const PLACE_ANCHOR=/\b(?:estoy|estaba|estuve|estamos|estabamos|estuvimos|se encuentra|me encuentro|nos encontramos|me encontraba|nos encontrabamos|me hallo|me hallaba|nos hallamos|me ubico|ocurrio|sucedio|paso|tuvo lugar|me sente|vivo|vivia|trabajo|trabajaba|ocurre)\b/;
const EVENT_ANCHOR=/\b(?:ocurrio|sucedio|paso|tuvo lugar|recibi|me avisaron|note|observe|vi|escuche|me paso|me llego|acontecio|senti|me senti|pense|crei|oigo|siento|observo|recuerdo|recorde)\b/;
const STOP_PLACE=/\b(?:en|desde|junto a|cerca de|frente a|me queda[n]?|no encuentro|no me encuentro|me encuentro|me hallo|me siento|y bueno|(?:\p{L}{2,}(?:ando|iendo|yendo))|se (?:encuentra|ubica|llama|halla|realiza|hace)|en\s+(?:el|la|mi|un|una)\s+(?:computadora|ordenador|equipo|puesto|escritorio|mesa|fila|asiento)|estoy|estaba|cerrando|haciendo|preparando|acabando|terminando|esperando|trabajando|mientras|cuando|durante|antes de|despues de|porque|pero|aunque|y (?:estoy|estaba|me|vi|note|observe|recibi|entonces)|para|ocurrio|sucedio|paso|les cuento|hoy|ayer|a las|senti|me senti|pense|crei|oigo|siento|observo|recuerdo|recorde|escuche|note|observe|recibi|vi)\b/u;
const MOMENT_NOUN=/\b(?:pausa|descanso|llamadas?|turno|jornada|tareas?|trabajo|trayecto|camino|viaje|preparacion|cena|comida|desayuno|reunion|clase|sesion|actividad|ejercicio|entrevista|guardia|transicion|cambio|inicio|fin|espera|receso|intervalo|recreo|consulta|almuerzo|celebracion|descarga|carga)\b/;
const MOMENT_HEAD=/\b(?:mientras|durante|cuando|antes de|despues de|al|entre|en plena|en pleno|en medio del?|en el transcurso de|a mitad del?|a mediados de|a punto de|camino a|me quedaban|por la (?:manana|tarde|noche)|de madrugada|al mediodia|a medianoche)\b/g;
const GERUND=/\b\p{L}{2,}(?:ando|iendo|yendo)\b/u;
const INFINITIVE=/^\p{L}{2,}(?:ar|er|ir)(?:me|te|se|nos|lo|la|los|las)?\b/u;
const FINITE_ACTIVITY=/\b(?:estaba|estaban|acababa|acababan|iba|iban|\p{L}{2,}(?:aba|abas|aban|abamos|ia|ias|ian|iamos|aste|iste|aron|ieron))\b/u;
const RETRACTION=/\b(?:eso|esa (?:ubicacion|fecha|hora|informacion)|ese (?:lugar|dato|contexto)|lo (?:anterior|que dije))\s+(?:era|fue|es|resulto|no era|no fue)\s+(?:inventad[oa]|fictici[oa]|fals[oa]|un ejemplo|incorrect[oa]|una mentira)\b/;
const PLACE_METAPHOR=/\b(?:zona de confort|zona de riesgo|zona de peligro|recta final|trabajo de \p{L}+(?:ar|er|ir)|casa de que|sala virtual|atencion virtual|servicio virtual|entorno virtual|espacio virtual|en la nube|de mi imaginacion|en mi imaginacion|espacio virtual)\b/u;
const AMBIGUOUS_NAME=/^(?:paz|amor|victoria|esperanza|soledad|libertad|union|reforma|progreso|independencia|salud|justicia|igualdad|verdad|duda|confianza|silencio|espera|recreo|descanso|crisis|marcha|avance|alerta|guardia|trinidad|santa|santo|palma|palmas|buenavista|vista|luz|luna|sol|rosa|dolores|mercedes|santiago|san jose|la paz|la victoria|la esperanza|la union|la libertad|el progreso|la reforma)$/;
const TIME_BOUNDARY=/^(?:\s*$|\s*(?:de la |del |de madrugada|de hoy|de ayer|del dia|hora\b|horas\b|y (?:luego|entonces|despues)|(?:y|o)\s+a\s+las?|en punto|exactamente|aproximadamente|mas o menos|ocurrio|sucedio|paso|llegue|sali|entre|volvi|regrese|queda[n]?|falta[n]?|resta[n]?|recibi|note|observe|vi|senti|me\b|empezo|termino|estaba|estuve|estoy|trabajaba|escuche|hice|fui|tuve|vino|son[o]?|llamo|salio|llego)\b|\s*[:,.])/;
const DATE_EQUIVALENCE=/\b(?:hoy|ayer|anteayer)\s+(?:es|fue|era|estamos a)\b/;
const REPAIR_TIME=/\b(?:a\s+las?|son\s+las?|eran\s+las?)\b/;

// Explicit real-test framing can introduce a factual first-person report.
// A generic example, fictional setup or quotation remains non-assertive.
function reportStart(value:string):number {
  const intro=/^\s*(?:bueno[,.\s]+)?(?:esta es|esto es|estoy (?:haciendo|realizando)|(?:voy a|vamos a) (?:hacer|realizar))\s+una prueba\s+(?:en vivo|real)\b/.exec(value);
  if(!intro)return 0;
  const pivot=/\b(?:a ver|vamos a ver|veamos)(?:[\s,.:]+por ejemplo)?[\s,.:]+(?=(?:es|hoy|son\s+las?|me encuentro|estoy)\b)/g;
  pivot.lastIndex=intro[0].length;
  const m=pivot.exec(value.slice(0,1800));
  if(!m)return 0;
  const lead=value.slice(0,m.index);
  if(IRREAL.test(lead)||/\b(?:inventad[oa]|inventando|fictici[oa]|simulacion|personaje|cita que lei|no es real)\b/.test(lead))return 0;
  return m.index+m[0].length;
}
// Delimit explicit current-speaker assertions in punctuation-poor ASR.
// Never split a speculative sentence or escape an attribution/negation scope.
const ASSERTION_HEAD=/\b(?:y\s+)?(?:me encuentro|me hallo|me ubico|nos encontramos|estoy\s+(?:en\b|cerca de\b|\p{L}{2,}(?:ando|iendo|yendo)\b)|son\s+las?\b|me siento\b)/gu;
const ATTRIBUTION=/\b(?:dije|dijo|dijeron|escribi|se lee|dice que|me dijeron|me conto|me contaron)\b/;
// A finite declaration can describe the same activity phase as a gerund.
// Keep the subject concrete; a bare phase verb is not a temporal context.
const PHASE_SUBJECT="(?:el|la|mi|mis|nuestro|nuestra|este|esta|un|una)\\s+(?:jornada|turno|sesion|reunion|clase|guardia|trabajo|viaje|trayecto|actividad|tarea|ejercicio|descanso|pausa|consulta|entrevista|proyecto|entrenamiento)";
const PHASE_VERB="(?:comienza|empieza|inicia|arranca|termina|acaba|finaliza|concluye|se reanuda|se inicia|se termina|comenzo|empezo|inicio|termino|finalizo|concluyo)";
const PHASE_FIRST="(?:comienzo|empiezo|inicio|arranco|termino|acabo|finalizo|concluyo|retomo|reanudo|cierro)";
const PHASE_SOURCE="\\b(?:"+PHASE_VERB+"\\s+"+PHASE_SUBJECT+"|"+PHASE_SUBJECT+"\\s+"+PHASE_VERB+"|"+PHASE_FIRST+"\\s+"+PHASE_SUBJECT+")\\b";
export function hasPhaseDeclaration(text:string):boolean{return new RegExp(PHASE_SOURCE,"u").test(text);}
const PHASE_SUBORDINATE=/\b(?:cuando|mientras|si|que|porque|antes de|despues de|en cuanto|hasta que|como)\s*$/;
// Only explicit checklist-status commentary in a recognizable UI context
// is a boundary. Do not erase a hypothesis, quotation, or attribution.
const UI_CONTEXT=/\b(?:checklist|check\s+mar(?:ks|s)|modo (?:de )?(?:dictado|cronica)|funcion cronica|(?:campo|pista)\s+(?:de\s+)?(?:momento|lugar|fecha|hora|ubicacion|contenido|cronica))\b/;
const UI_STATUS=/\b(?:y\s+)?(?:no\s+){0,3}(?:se\s+(?:marco|marcaron|marca|marcan|activo|activa|resolvio|resuelve|completo|completa|detecto|detecta)|(?:me\s+)?(?:marco|marca|detecta|detecto|reconoce|reconocio))\s+(?:(?:el|la)\s+)?(?:(?:campo|pista|checklist)\s+(?:de\s+)?)?(?:fecha\s+y\s+hora|fecha|hora|lugar|ubicacion|momento|contenido del relato|que pasa)\b/gu;
const UI_FIELD_FIRST=/\b(?:y\s+)?(?:el|la)\s+(?:campo|pista|checklist)\s+(?:(?:de|del)\s+)?(?:fecha\s+y\s+hora|fecha|hora|lugar|ubicacion|momento|contenido del relato|que pasa)\s+(?:no\s+){0,3}(?:se\s+(?:marco|marca|activo|activa|resolvio|resuelve|completo|completa|detecto|detecta)|funciono|funciona|fallo|falla)\b/gu;
function interfaceBoundaries(sentence:string,question:boolean){
  if(question||IRREAL.test(sentence)||ATTRIBUTION.test(sentence)||!UI_CONTEXT.test(sentence)||/["\u00ab\u00bb\u201c\u201d]/u.test(sentence))return [];
  const matches=[...sentence.matchAll(UI_STATUS),...sentence.matchAll(UI_FIELD_FIRST)].map(m=>({index:m.index!,length:m[0].length})).sort((a,b)=>a.index-b.index||b.length-a.length);
  const disjoint:{index:number;length:number}[]=[];
  for(const match of matches){
    const last=disjoint[disjoint.length-1];
    if(last&&match.index<last.index+last.length)last.length=Math.max(last.index+last.length,match.index+match.length)-last.index;
    else disjoint.push(match);
  }
  return disjoint;
}
const SUBORDINATE_END=/\b(?:no|nunca|jamas|ni|si|que|como|dije|dijo|dijeron|creo|pienso|supongo|imagino|recuerdo)\s*$/;
function split(value:string):Clause[]{
  const clauses:Clause[]=[];const first=reportStart(value);let start=first,episode=0,sentence=0;
  for(const m of value.slice(first).matchAll(/[.!?;\n]+|$/g)){
    const end=first+m.index!;
    if(end>start){
      const entire=value.slice(start,end);
      const question=m[0].includes("?")||entire.includes("¿");
      const feedback=interfaceBoundaries(entire,question);
      let narrative=entire;
      for(const part of feedback.slice().reverse())narrative=narrative.slice(0,part.index)+" ".repeat(part.length)+narrative.slice(part.index+part.length);
      const speculative=IRREAL.test(entire)||EXAMPLE.test(narrative);
      let cursor=0;
      const delimiters=[...entire.matchAll(/,+/g)].map(m=>({index:m.index!,length:m[0].length})).concat(feedback,{index:entire.length,length:0}).sort((a,b)=>a.index-b.index);
      for(const part of delimiters){
        if(part.index<cursor)continue;
        const stop=part.index;
        if(stop>cursor){
          const raw=entire.slice(cursor,stop),boundaries=[0];
          if(!question&&!speculative&&!/["«»“”]/u.test(raw)){
            const heads=[...raw.matchAll(ASSERTION_HEAD)].map(m=>({pos:m.index!,phase:false}))
              .concat([...raw.matchAll(new RegExp(PHASE_SOURCE,"gu"))].map(m=>({pos:m.index!,phase:true}))).sort((a,b)=>a.pos-b.pos);
            for(const head of heads){
              const pos=head.pos;
              if(pos===boundaries[boundaries.length-1])continue;
              if(!raw.slice(0,pos).trim())continue;
              const prefix=raw.slice(boundaries[boundaries.length-1],pos);
              if((head.phase&&PHASE_SUBORDINATE.test(prefix))||SUBORDINATE_END.test(prefix)||ATTRIBUTION.test(prefix)||/\b(?:no|nunca|jamas|ni|sin)\s+(?:\p{L}+\s+){0,3}$/u.test(prefix))continue;
              boundaries.push(pos);
            }
          }
          boundaries.push(raw.length);
          for(let j=0;j<boundaries.length-1;j++){
            const offset=boundaries[j],text=raw.slice(offset,boundaries[j+1]);
            if(!text.trim())continue;
            if(BREAK.test(text))episode++;
            clauses.push({text,start:start+cursor+offset,index:clauses.length,episode,sentence,question,speculative});
          }
        }
        cursor=stop+part.length;
      }
    }
    start=end+m[0].length;sentence++;
  }
  return clauses;
}
function repairSlots(t:string):Slot[]{
  const slots:Slot[]=[];
  if(/\b(?:fecha|hora|cuando|dia)\b/.test(t))slots.push("date","time");
  if(/\b(?:donde|lugar|ubicacion)\b/.test(t))slots.push("place");
  if(/\b(?:momento|contexto|actividad)\b/.test(t))slots.push("moment");
  return slots.length?slots:["date","time","place","moment"];
}
// Shared evidence boundaries: stop at independent assertions and never
// return half words, even when a long unpunctuated ASR clause exceeds a cap.
const SCENE_END=/\b(?:me quedan?|me siento|me senti|me encuentro|me hallo|estoy|estaba|son las?|eran las?|no encuentro|no me encuentro|y bueno|pero|aunque|y (?:entonces|luego|despues|ahora|me)|fin de la prueba)\b/u;
function boundedEnd(t:string,from:number,limit:number):number {
  const tail=t.slice(from),next=SCENE_END.exec(tail);
  let end=Math.min(t.length,from+limit,next?from+next.index:t.length);
  if(end<t.length&&/[\p{L}\p{N}]/u.test(t[end-1]??"")&&/[\p{L}\p{N}]/u.test(t[end]??""))
    while(end>from&&!/\s/.test(t[end-1]))end--;
  while(end>from&&/[\s,:-]/.test(t[end-1]))end--;
  return end;
}
const AFFECT_WORD="(?:motivad[oa]s?|cansad[oa]s?|agotad[oa]s?|content[oa]s?|feliz|felices|triste[s]?|tranquil[oa]s?|aliviad[oa]s?|preocupad[oa]s?|nervios[oa]s?|frustrad[oa]s?|emocionad[oa]s?|satisfech[oa]s?|orgullos[oa]s?|decepcionad[oa]s?|ansios[oa]s?|animad[oa]s?|desanimad[oa]s?|confundid[oa]s?|abrumad[oa]s?|fastidiad[oa]s?|molest[oa]s?|irritad[oa]s?|inquiet[oa]s?|bien|mal)";
const AFFECT_SELF="(?:me siento|me senti|estoy|estaba|ando|me encuentro)";
const AFFECT_DEGREE="(?:(?:muy|bastante|algo|realmente|un poco)\\s+)?";
const AFFECT_FIRST=new RegExp("^(?:no\\s+)?"+AFFECT_SELF+"\\s+"+AFFECT_DEGREE+"("+AFFECT_WORD+")\\b","u");
const AFFECT_NEXT=new RegExp("^\\s*(?:,\\s*)?(?:(?:y|pero|aunque|tambien|a la vez|al mismo tiempo|sin embargo)\\s+(?:(?:"+AFFECT_SELF+"|sigo)\\s+)?|"+AFFECT_SELF+"\\s+)"+AFFECT_DEGREE+"("+AFFECT_WORD+")\\b","u");
const AFFECT_TRAILER=/^\s+(?:al mismo tiempo|a la vez|simultaneamente)\b/u;
function affectSequence(t:string):{end:number;distinct:number}{
  const first=AFFECT_FIRST.exec(t);if(!first)return{end:0,distinct:0};
  const key=(word:string)=>word==="felices"?"feliz":word.replace(/(?:[oa]s?|s)$/,"");
  const states=new Set([key(first[1])]);let end=first[0].length;
  for(let n=0;n<8;n++){
    const next=AFFECT_NEXT.exec(t.slice(end));if(!next)break;
    states.add(key(next[1]));end+=next[0].length;
  }
  const trailer=AFFECT_TRAILER.exec(t.slice(end));if(trailer&&states.size>1)end+=trailer[0].length;
  return {end,distinct:states.size};
}
export function countCoordinatedAffects(t:string):number{return affectSequence(t.trim()).distinct;}
type ContentFrame = { kind: "emotion"|"sensation"|"observation"|"reflection"|"action"|"fact"|"circumstance"; pattern: RegExp; priority:number; needsComplement:boolean };
// Proposals are semantic frames, not sufficient standalone keywords:
// predicate, speaker/scope, complements, evidence boundary and retraction
// must agree. The original text is never rewritten.
const CONTENT_FRAMES:ContentFrame[]=[
  {kind:"emotion",pattern:/\b(?:(?:no\s+)?(?:me siento|me senti|estoy|estaba|ando|me encuentro)\s+(?:muy\s+|un poco\s+|bastante\s+|algo\s+|realmente\s+)?(?:motivad[oa]s?|cansad[oa]s?|agotad[oa]s?|content[oa]s?|feliz|felices|triste[s]?|tranquil[oa]s?|aliviad[oa]s?|preocupad[oa]s?|nervios[oa]s?|frustrad[oa]s?|emocionad[oa]s?|satisfech[oa]s?|orgullos[oa]s?|decepcionad[oa]s?|ansios[oa]s?|animad[oa]s?|desanimad[oa]s?|confundid[oa]s?|abrumad[oa]s?|fastidiad[oa]s?|molest[oa]s?|irritad[oa]s?|inquiet[oa]s?|bien|mal)|(?:me siento|me senti)\s+(?!en\b|como\b|aqui\b|ahi\b)\p{L}+)\b/gu,priority:100,needsComplement:false},
  {kind:"emotion",pattern:/\b(?:motivad[oa]s?|cansad[oa]s?|agotad[oa]s?|aliviad[oa]s?|preocupad[oa]s?|frustrad[oa]s?|emocionad[oa]s?|satisfech[oa]s?|orgullos[oa]s?|decepcionad[oa]s?|ansios[oa]s?|animad[oa]s?|desanimad[oa]s?|abrumad[oa]s?|feliz|triste|tranquil[oa])(?=\s+(?:por|con|de|aunque|porque|y)\b)/gu,priority:95,needsComplement:true},
  {kind:"sensation",pattern:/\b(?:me duele[n]?|me arde|me molesta|siento|senti|tengo (?:dolor|hambre|sed|sueno|frio|calor|mareo|nausea[s]?|cansancio|miedo|alegria|tristeza|ansiedad|energia))\b/gu,priority:90,needsComplement:false},
  {kind:"observation",pattern:/\b(?:observe|observo|note|noto|vi|veo|escuche|escucho|me di cuenta|me percate|he notado|me sorprende|me preocupa|me alegra|me cuesta|descubri|comprobe|constate|me llamo la atencion)\b/gu,priority:85,needsComplement:true},
  {kind:"reflection",pattern:/\b(?:pense|pienso|creo|considero|reflexiono|me parece|me pregunto|se me ocurrio|se me ocurre|tengo una idea|decidi|he decidido|me propongo|quiero entender)\b/gu,priority:80,needsComplement:true},
  {kind:"action",pattern:/\b(?:no pude|no logre|trabaje|hice|termine|complete|resolvi|prepare|organice|aprendi|escribi|lei|hable|comi|camine|fui|estuve|llegue|sali|volvi|regrese|recibi|encontre|entregue|consegui|intente|construi|repare|corrigi|ayude|verificando|comprobando|probando|evaluando|revisando|resolviendo|corrigiendo|aprendiendo|escribiendo|organizando|preparando|avanzando|trabajando|construyendo|arreglando|investigando|analizando|intentando|he (?:terminado|avanzado|logrado|resuelto|aprendido|comprobado|trabajado|revisado))\b/gu,priority:70,needsComplement:true},
  {kind:"fact",pattern:/\b(?:se (?:rompio|cayo|detuvo|apago|encendio|abrio|cerro|perdio|gano|inundo)|llovio|temblo|sono|aparecio|desaparecio|inundo|fallo|funciono|crecio|cayo|murio|nacio|comenzo|empezo|termino|ocurrio|sucedio|hubo|hay|existe|fue un dia (?:tranquilo|dificil|intenso|productivo|agotador|complicado|largo|agradable))\b/gu,priority:60,needsComplement:false},
  {kind:"circumstance",pattern:/\b(?:me quedan?|me faltan?|me sobran?|llevo)\s+(?:\d+|\p{L}+)\s+(?:minutos?|horas?|dias?|semanas?)\s+(?:de|para)\b/gu,priority:50,needsComplement:true},
];
const THIRD_PERSON=/^\s*(?:él|ella|ellos|ellas|ese hombre|esa mujer|esa persona|mi (?:hermano|hermana|jefe|jefa|pareja|amigo|amiga))\b/iu;
const PURE_META=/\b(?:voy a (?:empezar|comenzar) diciendo|voy a dictar|lo que voy a probar|la prueba consiste en|fin de la prueba|la palabra|el campo|el checklist)\b/;
const EMPTY_CONTENT=/^(?:no\s+(?:paso|ocurrio|sucedio|hay|hice|vi|senti|siento|sucedia)\s+(?:nada|ningun\s+\w+|ninguna\s+\w+)?|nada\s+(?:paso|ocurrio|sucedio))[\s.!?]*$/;
function extractContent(text:string,starts:number[],ends:number[],clauses:Clause[],quotes:[number,number][]):string|null{
  type ContentSpan={priority:number;start:number;end:number;kind:ContentFrame["kind"];sentence:number;episode:number};
  let best:ContentSpan|null=null;
  const emotions:ContentSpan[]=[];
  for(const c of clauses){
    const t=c.text,raw=text.slice(starts[c.start],ends[c.start+t.length-1]).trim();
    // A factual retraction may itself contain a word like "inventado".
    // Apply it before discarding speculative/example clauses.
    const retract=RETRACTION.exec(t);
    if(!c.question&&retract&&!IRREAL.test(t)&&!ATTRIBUTION.test(t)&&
      /\b(?:eso|lo anterior|lo que dije|ese dato|ese contexto)\b/.test(retract[0])&&
      !quotes.some(([a,b])=>c.start+retract.index<b&&c.start+retract.index+retract[0].length>a)){best=null;emotions.length=0;continue;}
    if(c.question||c.speculative||UNKNOWN.test(t)||EMPTY_CONTENT.test(t.trim()))continue;
    const explicitOther=THIRD_PERSON.test(raw)||(!/^(?:hoy|ayer|anteayer|manana|anoche|esta|este|el|la|los|las)\b/.test(t.trim())&&
      /^[A-ZÁÉÍÓÚÑ][\p{Ll}]{1,24}\s+(?:llegó|dijo|hizo|fue|vino|salió|entró|comió|trabajó|llamó|cambió|rompió|avisó)\b/u.test(raw));
    if(explicitOther&&!/\b(?:me siento|me senti|observe|note|me di cuenta|yo)\b/.test(t))continue;
    for(const frame of CONTENT_FRAMES){
      for(const m of t.matchAll(frame.pattern)){
        const pos=m.index!,endHead=pos+m[0].length,prefix=t.slice(0,pos),tail=t.slice(endHead);
        if(ATTRIBUTION.test(prefix)||/\b(?:supongamos|imaginemos|si|quizas?|tal vez|a lo mejor)\s+(?:\p{L}+\s+){0,4}$/u.test(prefix))continue;
        if(/\b(?:no|nunca|jamas|ni)\s*$/.test(prefix)&&!["emotion","sensation","reflection","action"].includes(frame.kind))continue;
        const actualSpeaker=/\b(?:me|yo|estoy|estaba|trabaje|he|mi|motivad[oa]|siento|pense)\b/.test(prefix);
        if(frame.kind==="emotion"&&/^(?:motivad|cansad|agotad|aliviad|preocupad|frustrad|emocionad|satisfech|orgullos|decepcionad|ansios|animad|desanimad|abrumad|feliz|triste|tranquil)/.test(m[0])&&
          prefix.trim()&&!actualSpeaker&&!/\b(?:bueno|ademas|tambien|y)\s*$/.test(prefix))continue;
        if(frame.kind==="action"&&PURE_META.test(prefix.slice(-110))&&/\b(?:voy a|para|lo que)\b/.test(prefix.slice(-45)))continue;
        if(frame.needsComplement&&!tail.trim()&&!/^(?:tengo una idea|trabaje)$/.test(m[0]))continue;
        if(/^\s*(?:nada|ningun[oa]?s?)\b/.test(tail)&&frame.kind==="fact")continue;
        if(frame.kind==="action"&&/^(?:fui|estuve|llegue|sali|volvi|regrese)$/.test(m[0])&&/^\s*(?:en|a|de|del)\b/.test(tail)&&!/\b(?:porque|para|con|despues)\b/.test(tail))continue;
        let start=pos;
        if(/\bno\s*$/.test(prefix)&&["emotion","sensation","reflection","action"].includes(frame.kind))start=prefix.lastIndexOf("no");
        let end=Math.max(endHead,boundedEnd(t,endHead,145));
        if(frame.kind==="emotion"){
          const group=affectSequence(t.slice(start));
          if(group.distinct>1&&group.end<=145)end=Math.max(end,start+group.end);
          const nextAction=/\b(?:verificando|comprobando|revisando|evaluando|probando|trabajando)\b/.exec(t.slice(endHead,end));
          if(nextAction)end=endHead+nextAction.index;
        }
        if(frame.needsComplement&&end===endHead&&!/^(?:tengo una idea|trabaje)$/.test(m[0]))continue;
        const a=c.start+start,b=c.start+end;
        if(quotes.some(([q0,q1])=>a<q1&&b>q0)||starts[a]===undefined||ends[b-1]===undefined)continue;
        const original=text.slice(starts[a],ends[b-1]).trim();
        if(!original||original.length>180)continue;
        const candidate:ContentSpan={priority:frame.priority,start:a,end:b,kind:frame.kind,sentence:c.sentence,episode:c.episode};
        if(frame.kind==="emotion"&&frame.priority===100&&emotions.length<128)emotions.push(candidate);
        if(!best||frame.priority>best.priority||(frame.priority===best.priority&&a>best.start))best=candidate;
      }
    }
  }
  if(!best)return null;
  if(best.kind==="emotion"){
    // Join adjacent accepted self-reports in the same scene, never leap
    // over a separate fact, UI comment, negation, or retraction.
    const chosen=best;
    let a=chosen.start,b=chosen.end;
    const normalized=normalize(text).value;
    for(const previous of emotions.filter(e=>e.sentence===chosen.sentence&&e.episode===chosen.episode&&e.start<a).sort((x,y)=>y.start-x.start)){
      if(previous.end>a||!/^\s*(?:,\s*)?(?:(?:y|pero|aunque|tambien|sin embargo|a la vez|al mismo tiempo)\s*)?$/.test(normalized.slice(previous.end,a)))continue;
      const candidate=normalized.slice(previous.start,b);
      if(ends[b-1]-starts[previous.start]>180||countCoordinatedAffects(candidate)<2)continue;
      a=previous.start;
    }
    return text.slice(starts[a],ends[b-1]).trim();
  }
  return text.slice(starts[best.start],ends[best.end-1]).trim();
}
export function extractEvidence(text:string):Result{
  const empty={eventTime:null,place:null,moment:null,what:null};
  if(!text.trim()||text.length>80000)return empty;
  const {value,starts,ends}=normalize(text);
  const clauses=split(value);
  if(clauses.length>1024)return empty;
  const accepted:Record<Slot,Span[]>={date:[],time:[],place:[],moment:[]};
  let pending:Slot[]|null=null,repairSeen=false,lastTimeRepair=-1,overflow=false,invalidDate=false,invalidTime=false;
  const quotes:[number,number][]=[];
  for(const m of value.matchAll(/"[^"]*(?:"|$)|«[^»]*(?:»|$)|“[^”]*(?:”|$)/g))quotes.push([m.index!,m.index!+m[0].length]);
  if(quotes.length>256)return empty;
  function offer(slot:Slot,c:Clause,start:number,end:number,key?:string,corroboratedMention=false){
    if(c.question||c.speculative||start<0||end<=start||end>c.text.length)return;
    const a=c.start+start,b=c.start+end;
    if(quotes.some(([q0,q1])=>a<q1&&b>q0))return;
    const prefix=c.text.slice(0,start);
    if(/\b(?:no|nunca|jamas|ni|sin)\b/.test(prefix)&&!/\b(?:no solo|no obstante)\b/.test(prefix)&&!(slot==="place"&&corroboratedMention))return;
    if(UNKNOWN.test(c.text)||IRREAL.test(c.text)||EXAMPLE.test(c.text)||/\b(?:dije|dijo|dijeron|escribi|se lee|dice que)\b/.test(prefix))return;
    if(/\b(?:no (?:fue|era|paso|ocurrio|sucedio|estaba|estoy|es el contexto|era el contexto)|ni siquiera)\b/.test(c.text))return;
    if(starts[a]===undefined||ends[b-1]===undefined)return;
    const span:Span={slot,start:starts[a],end:ends[b-1],key:key??value.slice(a,b).trim().replace(/\s+/g," "),clause:c.index,episode:c.episode};
    if(span.end<=span.start||span.end>text.length||!text.slice(span.start,span.end).trim())return;
    if(pending?.includes(slot)){accepted[slot]=[];pending=pending.filter(s=>s!==slot);repairSeen=true;if(slot==="time"){lastTimeRepair=c.index;invalidTime=false;}if(slot==="date")invalidDate=false;}
    if(accepted[slot].length>=64){overflow=true;return;}
    if(!accepted[slot].some(s=>s.start===span.start&&s.end===span.end))accepted[slot].push(span);
  }
  for(const c of clauses){
    const t=c.text;
    if(REPAIR.test(t)||/^\s*no\s*$/.test(t)){
      pending=repairSlots(t);repairSeen=false;
      if(UNKNOWN.test(t)||/\bretiro\b/.test(t))for(const s of pending)accepted[s]=[];
    }
    if(c.question)continue;
    if(RETRACTION.test(t)){for(const slot of repairSlots(t))accepted[slot]=[];continue;}
    if(/\bno (?:estoy|estaba|estuve|estamos|me encuentro|me encontraba)\b/.test(t))accepted.place=[];
    if(/\bno (?:fue|paso|ocurrio|sucedio|era)\b/.test(t)){accepted.date=[];accepted.time=[];}
    if(/\bno (?:estaba|estuve|estabamos)\b/.test(t))accepted.moment=[];
    if(/\bno (?:se|recuerdo) cual (?:era|fue|es)\b/.test(t)){accepted.date=[];accepted.time=[];continue;}
    if(UNKNOWN.test(t)){
      if(REPAIR.test(t)||/\b(?:fecha|hora|cuando|donde|lugar|ubicacion|momento|contexto)\b/.test(t))for(const s of repairSlots(t))accepted[s]=[];
      continue;
    }
    const dayPattern=new RegExp("\\b("+NUMBER+")\\s+de\\s+("+MONTH+")(?:\\s+(?:de|del)\\s+("+YEAR+"))?\\b","g");
    for(const m of t.matchAll(dayPattern)){
      const day=num(m[1]),month=months.indexOf(m[2]==="setiembre"?"septiembre":m[2])+1,year=m[3]?parseYear(m[3]):undefined;
      if(validDay(day,month,year))offer("date",c,m.index!,m.index!+m[0].length,"d:"+day+":"+month+":"+(year??""));
      else if(!c.speculative)invalidDate=true;
    }
    for(const m of t.matchAll(/\b(\d{1,2})[/-](\d{1,2})(?:[/-](\d{2,4}))?\b/g)){
      if(validDay(Number(m[1]),Number(m[2]),m[3]?.length===4?Number(m[3]):undefined))offer("date",c,m.index!,m.index!+m[0].length);
      else if(!c.speculative)invalidDate=true;
    }
    for(const m of t.matchAll(/\b(?:hoy|anteayer|ayer|pasado manana|(?:el|este|el pasado|el proximo|es|fue|era)\s+(?:lunes|martes|miercoles|jueves|viernes|sabado|domingo)(?:\s+pasado)?|esta\s+(?:manana|tarde|noche)|anoche)\b/g)){
      offer("date",c,m.index!,m.index!+m[0].length);
      if(/^(?:esta |anoche)/.test(m[0]))offer("time",c,m.index!,m.index!+m[0].length);
    }
    const hourPattern=new RegExp("\\b(?:(?:a|son|eran|es|era|cerca de|alrededor de|como a|a eso de)\\s+las?)\\s+("+NUMBER+")(?::(\\d{2})|\\s+(y media|y cuarto|menos cuarto|y "+MINUTE+"|con "+MINUTE+"|"+MINUTE+"))?(?:\\s*(am|pm|hrs?)(?=\\s|$))?(?:\\s+de\\s+la\\s+(manana|tarde|noche|madrugada))?\\b","g");
    for(const m of t.matchAll(hourPattern)){
      const spoken=m[3];
      const bareMinutes=spoken&&!/^(?:y |con |menos )/.test(spoken);
      // ASR omits punctuation/conjunctions. A day-period, or a nearby
      // explicit calendar declaration and a temporal boundary, grounds the pair.
      const following=t.slice(m.index!+m[0].length);
      const calendarAnchor=accepted.date.some(s=>s.clause===c.index&&s.start<starts[c.start+m.index!]);
      if(bareMinutes&&!/^(?:son|eran|es|era)\s/.test(m[0])&&!m[4]&&!m[5]&&!(calendarAnchor&&TIME_BOUNDARY.test(following)))continue;
      if(bareMinutes&&!m[4]&&!m[5]&&!TIME_BOUNDARY.test(following))continue;
      const h=num(m[1]),mins=m[2]?Number(m[2]):spoken==="y media"?30:spoken==="y cuarto"?15:spoken==="menos cuarto"?45:spoken?minute(spoken.replace(/^(?:y|con) /,"")):0;
      if(h<0||h>23||mins<0||mins>59||!Number.isFinite(h)||!Number.isFinite(mins)){if(!c.speculative)invalidTime=true;continue;}
      if((m[4]&&/^[ap]/.test(m[4])||m[5])&&(h<1||h>12)){if(!c.speculative)invalidTime=true;continue;}
      const suffix=t.slice(m.index!+m[0].length);
      if(/^:\d/.test(suffix))continue;
      const explicit=/^(?:son|eran|es|era)\s/.test(m[0])||Boolean(m[2]||m[3]||m[4]||m[5]);
      if(!explicit&&!TIME_BOUNDARY.test(suffix))continue;
      // An hour phrase can also be a determiner + count; require a temporal continuation.
      if(!TIME_BOUNDARY.test(suffix)&&/^\s+(?:personas|tiendas|empresas|cosas|llamadas|tareas|veces|horas de trabajo|manzanas)\b/.test(suffix))continue;
      offer("time",c,m.index!,m.index!+m[0].length);
    }
    for(const m of t.matchAll(/\b(?:por la (?:manana|tarde|noche)|de madrugada|al mediodia|a medianoche)\b/g))
      offer("time",c,m.index!,m.index!+m[0].length);
    // Enumerate independent spatial phrases with bounded noun heads and
    // a nearby semantic role. An embedded physical keyword is not a head.
    const prep=/\b(?:en|desde|dentro del?|junto al?|debajo del?|encima del?|cerca del?|frente al?|al lado del?)\s+/gu;
    let appositionEnd=-1;
    for(const m of t.matchAll(prep)){
      if(m.index!<appositionEnd)continue;
      const from=m.index!+m[0].length,tail=t.slice(from);
      // ASR can omit punctuation between a business name and its physical
      // classification. A direct present-location assertion plus an explicit
      // physical apposition is sufficient to retain the literal name, even
      // when the name is not in the toponym lexicon. It does not verify GPS.
      const apposition=/^((?:[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*\s+){1,7}?)(?:es|se trata de)\s+(?:un|una|el|la)\s+(cibercafe|ciber cafe|locutorio|cafeteria|biblioteca|restaurante|hotel|tienda|hospital|clinica|centro comunitario|centro vecinal|escuela|universidad|parque)\b/u.exec(tail);
      const before=t.slice(0,m.index!);
      if(apposition&&new RegExp(PLACE_ANCHOR.source+"\\s*$").test(before)&&
        !NONPLACE.test(apposition[1])&&!PLACE_METAPHOR.test(apposition[0])&&
        !/^\s+(?:virtual(?:es)?|imaginari[oa]s?|fictici[oa]s?|metaforic[oa]s?)\b/.test(tail.slice(apposition[0].length))){
        let end=from+apposition[0].length;
        const local=/^\s+(?:aqui|ahi|alla)\s+en\s+((?:[\p{L}\p{N}]+(?:\s+|$)){1,4})/u.exec(t.slice(end));
        if(local){
          const words=local[1].trim().split(/\s+/u);
          for(let n=words.length;n>0;n--){
            const city=words.slice(0,n).join(" ");
            if(isKnownToponym(city)&&!AMBIGUOUS_NAME.test(city)){
              end+=local[0].indexOf(local[1])+city.length;break;
            }
          }
        }
        offer("place",c,m.index!,end);
        appositionEnd=end;continue;
      }
      const words=tail.match(/^[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*(?:\s+[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*){0,17}/u)?.[0];
      if(!words)continue;
      const stop=STOP_PLACE.exec(words);
      let noun=(stop?words.slice(0,stop.index):words).trim().replace(/\s+(?:y|o|de|del|se)$/,"").trim();
      if(!noun)continue;
      let object=noun.replace(/^(?:el|la|los|las|mi|mis|tu|tus|su|sus|un|una)\s+/,"").trim();
      const objectAt=from+noun.indexOf(object),first=object.match(/^[a-z]{2,5}\s+/)?.[0];
      // ASR can lowercase a spelled-out acronym. Require exact initials
      // of a following recognized physical head; never strip arbitrary tokens.
      if(first){
        const literalHead=text.slice(starts[c.start+objectAt],ends[c.start+objectAt+first.trim().length-1]);
        const remainder=object.slice(first.length);
        const initials=remainder.split(/\s+/).filter(word=>!["de","del","la","el","las","los","y"].includes(word)).slice(0,first.trim().length).map(word=>word[0]).join("");
        if(PLACE_HEAD.test(remainder)&&(/^[A-Z\u00c1\u00c9\u00cd\u00d3\u00da\u00d1]{2,5}$/.test(literalHead)||initials===first.trim()))object=remainder;
      }
      const phrase=m[0]+noun;
      if(PLACE_METAPHOR.test(phrase)||/\b(?:virtual(?:es)?|imaginari[oa]s?|fictici[oa]s?|metaforic[oa]s?)\b/.test(object))continue;
      const physical=PLACE_HEAD.test(object)&&(!NONPLACE.test(object)||/^(?:sala de espera|cuarto de descanso|zona de descanso)\b/.test(object));
      if(NONPLACE.test(object)&&!physical)continue;
      const prefix=t.slice(0,m.index!),suffix=t.slice(m.index!+phrase.length),near=prefix.slice(-110);
      const adjacentRole=new RegExp(PLACE_ANCHOR.source+"(?:\\s+(?:aqui|ahi|alla|ahora|actualmente|justo|precisamente|sentad[oa]|ubicad[oa]|trabajando|fisicamente)){0,4}\\s*$").test(near);
      const repaired=REPAIR.test(near)||/^\s*sino\s*$/.test(prefix);
      const firstPhrase=!prefix.trim(),subsequentEvent=EVENT_ANCHOR.test(suffix.slice(0,90));
      const named=isKnownToponym(object)&&!AMBIGUOUS_NAME.test(object);
      // "No encuentro en..." can denote a negative search, not absence.
      // A repeated named physical mention plus a present activity permits
      // the literal place mention; it never repairs the user's words or
      // certifies the speaker's actual position.
      const core=object.match(/^[\p{L}]+\s+[\p{L}]+/u)?.[0];
      const prior=clauses.filter(k=>k.index<c.index&&k.episode===c.episode&&!k.question&&!k.speculative).map(k=>k.text).join(" ")+" "+prefix;
      const priorHead=core&&prior.match(new RegExp("\\b"+core.replace(/\s+/g,"\\s+")+"\\b","u"));
      const corroborated=Boolean(physical&&core&&priorHead&&/\bno encuentro\s*$/.test(near)&&
        /\b(?:me encuentro|estoy|me hallo)\s+\p{L}{2,}(?:ando|iendo|yendo)\b/u.test(prior)&&
        !/\bno (?:me encuentro|estoy|me hallo)\b/.test(prior)&&!ATTRIBUTION.test(prior));
      if(/\bno (?:me encuentro|estoy|estaba|me hallo)\b/.test(t)&&!corroborated)continue;
      if((physical&&(adjacentRole||repaired||firstPhrase||subsequentEvent||corroborated))||
        (named&&(adjacentRole||repaired||subsequentEvent)))
        offer("place",c,m.index!,m.index!+phrase.length,undefined,corroborated);
    }
    // Prefer the outer activity clause over its nested modifiers.
    let momentOffered=false;
    for(const m of t.matchAll(MOMENT_HEAD)){
      const tail=t.slice(m.index!+m[0].length).trimStart();
      const h=m[0];
      if(/^(?:por la |de madrugada|al mediodia|a medianoche)/.test(h)){offer("moment",c,m.index!,m.index!+h.length);momentOffered=true;break;}
      if(!tail||EXAMPLE.test(tail))continue;
      const activity=GERUND.test(tail)||FINITE_ACTIVITY.test(tail)||MOMENT_NOUN.test(tail)||INFINITIVE.test(tail);
      const sufficient=h==="al"?INFINITIVE.test(tail)||/^(?:mediodia|amanecer|anochecer)\b/.test(tail):
        h==="cuando"?FINITE_ACTIVITY.test(tail)||GERUND.test(tail)||/^(?:llegue|sali|termine|volvi|regrese|desperte)\b/.test(tail):
        h==="entre"?MOMENT_NOUN.test(tail):
        activity||/^(?:la manana|la tarde|la noche|el dia)\b/.test(tail);
      if(sufficient){
        offer("moment",c,m.index!,boundedEnd(t,m.index!+m[0].length,120));momentOffered=true;break;
      }
    }
    if(!momentOffered){
      const phase=new RegExp(PHASE_SOURCE,"u").exec(t);
      if(phase&&/^\s*(?:(?:y|ahora|hoy|ya|justo|apenas|bueno|bien|entonces)\s+)*$/.test(t.slice(0,phase.index))){
        offer("moment",c,phase.index,boundedEnd(t,phase.index+phase[0].length,120));
        momentOffered=true;
      }
    }
    const gerund=GERUND.exec(t);
    if(!momentOffered&&gerund&&(/^\s*\p{L}{2,}(?:ando|iendo|yendo)\b/u.test(t)||(/^\s*(?:y\s+)?(?:yo\s+)?(?:estoy|estaba|estamos|estabamos|me encuentro|me encontraba|me hallo|me hallaba)\b/.test(t)&&! /\bque\b/.test(t.slice(0,gerund.index)))))
      offer("moment",c,gerund.index,boundedEnd(t,gerund.index+gerund[0].length,120));
  }
  // A bare repair marker is pending, not a reason to keep an old green mark.
  if(overflow)return empty;
  if(pending&&!repairSeen)for(const s of pending)accepted[s]=[];
  function unique(slot:Slot):Span|null{
    const spans=accepted[slot];if(!spans.length)return null;
    const distinct=new Set(spans.map(s=>s.episode+":"+s.key));
    if(distinct.size!==1){
      // Repeated full calendar dates and a compatible attached weekday agree.
      if(slot==="date"&&spans.every(s=>s.episode===spans[0].episode)){
        const absolute=spans.filter(s=>s.key.startsWith("d:"));
        const weekdays=spans.filter(s=>/\b(?:lunes|martes|miercoles|jueves|viernes|sabado|domingo)\b/.test(s.key));
        const relative=spans.filter(s=>/^(?:hoy|ayer|anteayer)$/.test(s.key));
        if(absolute.length&&new Set(absolute.map(s=>s.key)).size===1&&weekdays.length&&
          absolute.length+weekdays.length+relative.length===spans.length&&new Set(relative.map(s=>s.key)).size<=1&&
          relative.every(s=>absolute.some(a=>a.clause===s.clause&&DATE_EQUIVALENCE.test(clauses[s.clause].text)))&&
          weekdays.every(w=>absolute.some(a=>Math.abs(w.clause-a.clause)<=1))){
          const representative=absolute[absolute.length-1], [,day,month,year]=representative.key.split(":");
          if(year){
            const dt=new Date(0);dt.setUTCFullYear(Number(year),Number(month)-1,Number(day));
            const weekday=["domingo","lunes","martes","miercoles","jueves","viernes","sabado"][dt.getUTCDay()];
            if(weekdays.every(w=>new RegExp("\\b"+weekday+"\\b").test(w.key)))return representative;
            return null;
          }
        }
      }
      if(slot==="date"&&spans.length<=3&&spans.every(s=>s.clause===spans[0].clause&&s.episode===spans[0].episode)&&DATE_EQUIVALENCE.test(clauses[spans[0].clause].text)){
        const absolute=spans.filter(s=>s.key.startsWith("d:"));
        const relative=spans.filter(s=>/^(?:hoy|ayer|anteayer)$/.test(s.key));
        const weekday=spans.filter(s=>/\b(?:lunes|martes|miercoles|jueves|viernes|sabado|domingo)\b/.test(s.key));
        if(absolute.length<=1&&relative.length===1&&weekday.length<=1&&absolute.length+relative.length+weekday.length===spans.length){
          if(absolute[0]&&weekday[0]){
            const [,day,month,year]=absolute[0].key.split(":");
            if(year){
              const w=["domingo","lunes","martes","miercoles","jueves","viernes","sabado"][new Date(Date.UTC(Number(year),Number(month)-1,Number(day))).getUTCDay()];
              if(!weekday[0].key.includes(w))return null;
            }
          }
          const representative=absolute[0]??relative[0];
          return {...representative,start:Math.min(...spans.map(s=>s.start)),end:Math.max(...spans.map(s=>s.end))};
        }
      }
      return null;
    }
    return spans[spans.length-1];
  }
  function literal(s:Span|null):string|null{
    if(!s)return null;const raw=text.slice(s.start,s.end).trim();return raw&&raw.length<=180?raw:null;
  }
  const date=unique("date"),time=unique("time");let eventTime:string|null=null;
  if(!invalidDate&&!invalidTime&&date&&time&&date.episode===time.episode){
    const a=Math.min(date.start,time.start),b=Math.max(date.end,time.end);
    const repaired=lastTimeRepair===time.clause&&date.clause<=time.clause&&clauses.slice(date.clause+1,time.clause+1).some(c=>REPAIR.test(c.text)||REPAIR_TIME.test(c.text));
    const dc=clauses[date.clause],tc=clauses[time.clause];
    const explicitCoreference=/\b(?:ese mismo (?:incidente|episodio|hecho|evento|acontecimiento)|esa misma (?:situacion|ocasion)|aquel mismo (?:hecho|evento))\b/.test(tc.text);
    const dateSurface=normalize(text.slice(date.start,date.end)).value.trim();
    const trimDatePrefix=(v:string)=>v.trim().replace(/^(?:es|era|fue|el dia|dia|el)\s+/,"");
    const dateDeclaration=trimDatePrefix(dc.text)===trimDatePrefix(dateSurface);
    const timeDeclaration=/^\s*(?:(?:son|eran|es|era|a|cerca de|alrededor de|como a|a eso de)\s+las?\b|por la (?:manana|tarde|noche)\b|de madrugada\b|al mediodia\b|a medianoche\b)/.test(tc.text);
    const adjacent=Math.abs(date.clause-time.clause)<=1;
    const linked=dc.index===tc.index||adjacent&&(explicitCoreference||dc.sentence===tc.sentence&&(timeDeclaration||dateDeclaration)||dateDeclaration&&timeDeclaration);
    if((linked||repaired)&&b-a<=180)eventTime=text.slice(a,b).trim()||null;
    // A directly asserted current calendar date and current clock can enclose
    // several other facts in the same scene. Preserve both literal fragments.
    if(!eventTime){
      const currentDate=accepted.date.some(s=>{
        if(s.episode!==date.episode)return false;
        const c=clauses[s.clause],prefix=normalize(text.slice(starts[c.start],s.start)).value;
        return (s.key.startsWith("d:")&&/(?:^|\b(?:es|estamos a|hoy es))\s*(?:el dia\s+)?$/.test(prefix.trimStart())||
          s.key==="hoy"&&/^\s*(?:bueno\s+)?hoy\b/.test(c.text));
      });
      const currentClock=/^\s*(?:y\s+)?(?:son|es)\s+las?\b/.test(tc.text);
      const between=clauses.slice(Math.min(date.clause,time.clause),Math.max(date.clause,time.clause)+1);
      const scene=between.every(c=>!c.question&&!c.speculative&&!ATTRIBUTION.test(c.text)&&
        !/\b(?:al dia siguiente|el dia anterior|la semana pasada|el mes pasado|el ano pasado|en aquel momento|en aquella ocasion|en ese otro momento|pasado manana|anteayer|ayer)\b/.test(c.text));
      const dl=literal(date),tl=literal(time);
      if(currentDate&&currentClock&&scene&&dl&&tl){
        const joined=dl+" · "+tl;
        if(joined.length<=180)eventTime=joined;
      }
    }
  }
  const place=unique("place"),moment=unique("moment");
  const what=extractContent(text,starts,ends,clauses,quotes);
  const episodes=new Set([eventTime?date?.episode:undefined,place?.episode,moment?.episode].filter(x=>x!==undefined));
  if(episodes.size>1)return {...empty,what};
  return{eventTime,place:literal(place),moment:literal(moment),what};
}