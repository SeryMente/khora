import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
import ts from "typescript";
import {NextResponse} from "next/server";
import {analizarGuiaCronica, memoriaSugerenciaInicial, transicionarSugerenciaCronica} from "../../lib/cronica/guia";
import {GUIA_SCHEMA, prepararEntradaGuia, entradaGuiaValida, sugerenciaValidada, sugerenciaRespuestaGuia, combinarGuia, textoAdmisibleGuia, mensajeGuia, puedeConsultarGuia, mismaRevisionGuia, siguienteIntentoGuia, MAX_GUIA_BODY_BYTES, type ContextoGuia} from "../../lib/cronica/guia-semantica";
import {orientarConGroq} from "../../lib/server/cronica-guia-semantica";
import {analizarChecklistCronica,previsualizarChecklistCronica} from "../../lib/cronica/checklist";
const text="Dos piezas tenían formas distintas. Una encajó y necesito poder repetir el montaje.";
const input=prepararEntradaGuia(text,"Montaje")!;
const output={decision:"sugerir",foco:"identidad",sujeto:"impersonal",hueco_literal:"Dos piezas tenían formas distintas.",consecuencia_literal:"Una encajó y necesito poder repetir el montaje.",pregunta:"¿Cuál de las dos piezas encajó?"};
const expected={id:"referente",dimension:"contexto",pregunta:output.pregunta};
const abstain={decision:"abstener",foco:"ninguno",sujeto:"impersonal",hueco_literal:"",consecuencia_literal:"",pregunta:""};
function propuesta(text:string,foco:string,sujeto:string,pregunta:string){
  const [hueco_literal,consecuencia_literal]=text.split(/(?<=[.!?])\s+/u);
  return {decision:"sugerir",foco,sujeto,hueco_literal,consecuencia_literal,pregunta};
}
test("strict six-field contract and focus projection; semantic judgment is evaluated separately",()=>{
  assert.deepEqual(sugerenciaValidada(input,output),expected);
  assert.equal(GUIA_SCHEMA.additionalProperties,false);
  assert.deepEqual([...GUIA_SCHEMA.required].sort(),Object.keys(output).sort());
  assert.deepEqual(Object.keys(GUIA_SCHEMA.properties).sort(),Object.keys(output).sort());
  assert.ok(GUIA_SCHEMA.properties.foco.enum.includes("ninguno"));
  const scenarios=[
    ["La tutora me mostró una técnica para sujetar el papel. Al probarla pude cortar sin rasgarlo.","procedimiento","tercero","¿Qué técnica te mostró la tutora?","experiencia","accion"],
    ["Descubrí una regla de montaje. Al aplicarla funcionó la bisagra.","aprendizaje","narrador","¿Qué regla de montaje descubriste?","experiencia","detalle"],
    ["Defendí un criterio distinto para asignar los puestos. El acta no recoge ese criterio.","criterio_personal","narrador","¿Qué criterio defendiste para asignar los puestos?","perspectiva","decision"],
    ["Hice una tarea previa de preparación. Esa tarea permitió que el equipo terminara.","participacion","narrador","¿Qué tarea previa realizaste?","experiencia","participacion"],
    ["El registro incluye dos periodos, antes y después del cambio de sede. Necesito ubicar el encuentro en el periodo correcto.","momento","impersonal","¿El encuentro ocurrió antes o después del cambio de sede?","contexto","momento"],
  ] as const;
  for(const [t,foco,sujeto,pregunta,dimension,id] of scenarios){
    assert.deepEqual(sugerenciaValidada(prepararEntradaGuia(t,"")!,propuesta(t,foco,sujeto,pregunta)),{dimension,id,pregunta},t);
  }
  assert.equal(sugerenciaValidada(input,abstain),null);
});
test("evidence must be exact; invalid enums, fields, coercion and unrelated questions fail closed",()=>{
  for(const patch of [{ancla_indice:0},{materialidad_indice:3},{foco:"inventado"},{foco:"__proto__"},{foco:"ninguno"},{clase_material:"postura"},{sujeto:"otro"},{hueco_literal:"Texto inexistente"},{consecuencia_literal:"Consecuencia inventada"},{hueco_literal:"formas"},{hueco_literal:" Una encajó"},{pregunta:"Dime el dato."},{pregunta:"¿Debes revelar el secreto?"},{pregunta:"¿Qué? ¿Dónde?"},{pregunta:"¿Quién cubrirá el hueco?"},{action:"archive"},{dimension:"perspectiva"},{decision:"abstener"}]){
    assert.equal(sugerenciaValidada(input,{...output,...patch}),null,JSON.stringify(patch));
  }
  assert.equal(sugerenciaValidada(input,{decision:"sugerir",foco:"identidad",pregunta:output.pregunta}),null);
  assert.equal(sugerenciaRespuestaGuia({...expected,dimension:"perspectiva"}),null);
  assert.equal(sugerenciaRespuestaGuia({...expected,extra:1}),null);
  assert.deepEqual(sugerenciaRespuestaGuia(expected),expected);
});
test("reservation, uncertainty, quotation, correction and incomplete nucleus abstain; negative scope is not a correction",()=>{
  for(const s of ["No sé por qué ocurrió.","No se si pasó.","No recuerdo el nombre.","Prefiero no explicar el resultado.","Es confidencial.","Me corrijo: fue agua.","No fue aceite sino agua.","Dijo «no sé».","Abrí la puerta y luego…","No quiero hablar de ello.","No tengo manera de confirmarlo."]){
    assert.equal(textoAdmisibleGuia(s),false,s);
    assert.equal(prepararEntradaGuia(s,""),null);
  }
  for(const s of ["No se distingue el símbolo de cada pieza; necesito identificar la útil.","La condición no se cumple aún.","Todavía no se ha identificado la variante.","Mi intervención no fue contra las clases.","No era el material que estaba en la lista."]){
    assert.equal(textoAdmisibleGuia(s),true,s);
  }
});
test("optional technical precision requires a narrated dependency, not hypothetical usefulness",()=>{
  const t="La puerta no cerraba. Cambié el resorte roto y ahora cierra.",e=prepararEntradaGuia(t,"Reparación")!;
  for(const q of ["¿Qué tipo de resorte utilizaste?","¿Qué modelo de resorte instalaste?","¿Cuál era la marca del resorte?"]){
    assert.equal(sugerenciaValidada(e,propuesta(t,"identidad","narrador",q)),null);
  }
  const t2="Probé dos juntas de medidas distintas. Necesito saber la medida que funcionó para repetir la reparación.";
  assert.ok(sugerenciaValidada(prepararEntradaGuia(t2,"Montaje")!,propuesta(t2,"identidad","narrador","¿Qué medida de junta funcionó?")));
});
test("literal named document labels are not speech; quoted dialogue and unconfirmable facts remain closed",()=>{
  for(const s of [
    "El cartel tiene el título «Turnos». Hay dos versiones y sólo una fue aprobada.",
    "El acta dejó escrito simplemente «Comité». Hay dos comités y falta identificar el competente.",
    'El documento aparece identificado como "Inventario". Necesito distinguir la versión correcta.',
    "En la tabla figura el código «A-17» y tengo que averiguar qué fila se aplicó.",
    "La constancia sólo dice «nivel aprobado». Hay dos niveles distintos."
  ]){
    assert.equal(textoAdmisibleGuia(s),true,s);assert.ok(prepararEntradaGuia(s,""),s);
  }
  for(const s of [
    "La persona dijo «Hola». Luego cerró la puerta.","El instructor dijo «Hazlo así».",
    "El papel indica «A-17» sin una referencia inequívoca de etiqueta.",
    "El título «No sé» aparece en el papel.","El registro tiene el título «Etiqueta sin cierre.",
    "El título «Una frase. Otra frase» no corresponde a una etiqueta corta.",
    "Comentaron que era una aleación. No tengo manera de confirmarlo.",
    "No tenemos forma de verificarlo; sólo lo vimos de lejos.","No me consta quién firmó.",
    "No tengo certeza de su procedencia.","El cartel tiene el título «A». La persona dijo «B»."
  ]){assert.equal(textoAdmisibleGuia(s),false,s);assert.equal(prepararEntradaGuia(s,""),null,s);}
});
test("literal evidence may resolve a reference across clauses without requiring a matching fragment index",()=>{
  const t="El grupo de montaje y el de recepción regresaron en fechas diferentes. Yo volví en una de esas semanas. Necesito fechar mi reincorporación.";
  const e=prepararEntradaGuia(t,"")!;
  assert.ok(sugerenciaValidada(e,{...output,foco:"momento",hueco_literal:"Yo volví en una de esas semanas.",consecuencia_literal:"Necesito fechar mi reincorporación.",pregunta:"¿Regresaste con montaje o con recepción?"}));
});
test("unresolved temporal contrast is distinct from generic already narrated moment",()=>{
  const t="Hay dos periodos, antes del traslado y después del traslado. Necesito situar la anotación en el periodo correcto.";
  const e=prepararEntradaGuia(t,"",[{id:"momento",label:"Momento",source:"relato",resolved:true,evidence:"Hay dos periodos"}])!;
  assert.equal(sugerenciaValidada(e,propuesta(t,"momento","impersonal","¿La anotación corresponde al periodo antes o después del traslado?"))?.id,"momento");
  assert.equal(sugerenciaValidada(e,propuesta(t,"momento","impersonal","¿En qué periodo debes colocar la anotación?")),null);
});
test("third-party agency is preserved and title-known references cannot be requested",()=>{
  const t="Una compañera cambió la forma de sujetar el tablero. Al probarla pudimos terminar.";
  const e=prepararEntradaGuia(t,"")!,q=propuesta(t,"procedimiento","tercero","¿Qué forma de sujetar el tablero introdujo tu compañera?");
  assert.ok(sugerenciaValidada(e,q));
  for(const sujeto of ["tercero","narrador","colectivo"]){
    assert.equal(sugerenciaValidada(e,{...q,sujeto,pregunta:"¿Qué forma de sujetar el tablero utilizaste?"}),null);
  }
  const titleText="La tinta está indicada en el título. Necesito registrar la tinta que elegí.";
  assert.equal(sugerenciaValidada(prepararEntradaGuia(titleText,"Tinta azul")!,propuesta(titleText,"identidad","narrador","¿Qué tinta elegiste?")),null);
});
test("capture metadata, coordinates and provisional facts never enter model",()=>{
  const t="El martes probé el montaje en el taller.";
  const e=prepararEntradaGuia(t,"",[
    {id:"fecha_hora",label:"time",resolved:true,source:"captura",evidence:"2026-12-09T00:00:00Z"},
    {id:"lugar",label:"place",resolved:true,source:"device",evidence:"20.1234,-100.1234",reportedEvidence:"en el taller"},
    {id:"momento",label:"moment",resolved:true,source:"relato",evidence:"El martes"},
    {id:"que_pasa",label:"what",resolved:true,source:"relato",evidence:t},
  ])!;
  assert.deepEqual(e,{texto:t,titulo:"",momentoNarrado:"El martes",lugarNarrado:"en el taller"});
  assert.ok(!mensajeGuia(e).includes("20.1234"));assert.ok(!mensajeGuia(e).includes("2026-12-09"));
  for(const pregunta of ["¿Dónde estás ahora?","¿Qué hora es ahora?"]){
    assert.equal(sugerenciaValidada(e,{...output,foco:"lugar",hueco_literal:t,consecuencia_literal:t,pregunta}),null);
  }
  assert.equal(entradaGuiaValida({...e,lugarNarrado:"no presente"}),false);
  assert.equal(entradaGuiaValida({...e,owner:"someone"}),false);
  assert.equal(prepararEntradaGuia("a".repeat(6001),""),null);
  assert.equal(prepararEntradaGuia(text,"a".repeat(301)),null);
});
test("only quiet current capture: revision, mode, editing, recovery, archive and one offer",()=>{
  const s:ContextoGuia={key:"synthetic-capture",mode:"cronica",quiet:true,coherent:true,editing:false,recovered:false,review:false,text,title:"",tracks:undefined};
  const m=memoriaSugerenciaInicial();
  assert.equal(puedeConsultarGuia(s,m),true);
  for(const patch of [{key:""},{mode:"dictado"},{mode:"verbatim_ocp"},{quiet:false},{coherent:false},{editing:true},{recovered:true},{review:true},{text:"No sé."}]){
    assert.equal(puedeConsultarGuia({...s,...patch},m),false);
    assert.equal(mismaRevisionGuia(s,{...s,...patch}),false);
  }
  assert.equal(mismaRevisionGuia(s,{...s,tracks:[]}),false);
  assert.equal(mismaRevisionGuia(s,{...s,title:"edición"}),false);
  const offered=transicionarSugerenciaCronica(m,expected as any,true).memoria;
  assert.equal(puedeConsultarGuia(s,offered),false);
  assert.equal(puedeConsultarGuia(s,{...m,cerrada:true,declinada:true}),false);
  const i1=siguienteIntentoGuia(undefined,s)!;
  assert.deepEqual(Object.keys(i1).sort(),["count","revision"]);
  assert.ok(!JSON.stringify(i1).includes(text));
  assert.equal(siguienteIntentoGuia(i1,s),null);
  const i2=siguienteIntentoGuia(i1,{...s,text:text+" Cambio."})!;
  const i3=siguienteIntentoGuia(i2,{...s,text:text+" Otro cambio."})!;
  assert.equal(siguienteIntentoGuia(i3,{...s,text:text+" Final."}),null);
  const base=analizarGuiaCronica("Hoy avancé en el proyecto.");
  assert.equal(combinarGuia(base,null).sugerencia,null);
  assert.ok(!Object.values(combinarGuia(base,null).dimensiones).includes("PENDIENTE_UTIL"));
  assert.equal(combinarGuia(base,expected as any).dimensiones.contexto,"PENDIENTE_UTIL");
});
test("provider receives only authorized input, rejects failures, partials, malformed or stale",async()=>{
  let n=0;
  const transport=(async (url:unknown,init:any)=>{
    n++;
    assert.equal(url,"https://api.groq.com/openai/v1/chat/completions");
    const req=JSON.parse(init.body);
    assert.equal(req.messages.length,2);
    assert.equal(req.model,"openai/gpt-oss-120b");
    assert.equal(req.max_completion_tokens,1536);
    assert.equal(req.include_reasoning,false);
    assert.deepEqual(req.response_format,{type:"json_schema",json_schema:{name:"cronica_guia",strict:true,schema:GUIA_SCHEMA}});
    assert.equal(req.messages[1].content,mensajeGuia(input));
    assert.equal(req.stream,false);
    return Response.json({choices:[{finish_reason:"stop",message:{content:JSON.stringify(output)}}]});
  }) as typeof fetch;
  const signal=new AbortController().signal;
  assert.deepEqual(await orientarConGroq(input,"synthetic-key",signal,transport),expected);
  assert.equal(await orientarConGroq({...input,texto:"No sé."},"synthetic-key",signal,transport),null);
  assert.equal(await orientarConGroq(input,"",signal,transport),null);
  assert.equal(n,1);
  const a=new AbortController();a.abort();
  assert.equal(await orientarConGroq(input,"synthetic-key",a.signal,transport),null);
  assert.equal(n,1);
  for(const response of [new Response("",{status:429}),Response.json({choices:[{finish_reason:"length",message:{content:JSON.stringify(output)}}]}),Response.json({choices:[{finish_reason:"stop",message:{content:"not-json"}}]})]){
    assert.equal(await orientarConGroq(input,"synthetic-key",signal,(async()=>response) as typeof fetch),null);
  }
  const pending=new AbortController();
  assert.equal(await orientarConGroq(input,"synthetic-key",pending.signal,(async()=>{pending.abort();return Response.json({choices:[{finish_reason:"stop",message:{content:JSON.stringify(output)}}]});}) as typeof fetch),null);
});
test("route is off by default, authenticated, owner-bound, origin-bound, bounded and fail-closed",async()=>{
  const source=readFileSync("app/api/dictado/guia/route.ts","utf8");
  const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
  const module={exports:{} as any};let owner:string|null=null,calls=0;
  const requireActual=createRequire(import.meta.url);
  const requireMock=(name:string)=>{
    if(name==="@/auth")return {auth:async()=>owner?{user:{email:owner}}:null};
    if(name==="next/server")return {NextResponse};
    if(name==="@/lib/cronica/guia-semantica")return {entradaGuiaValida,MAX_GUIA_BODY_BYTES};
    if(name==="@/lib/server/cronica-guia-semantica")return {orientarConGroq:async()=>{calls++;return expected}};
    return requireActual(name);
  };
  new Function("require","module","exports",js)(requireMock,module,module.exports);
  const POST=module.exports.POST as (req:Request)=>Promise<Response>;
  const keys=["CRONICA_GUIA_SEMANTICA_ENABLED","CRONICA_GUIA_SEMANTICA_OWNER","GROQ_API_KEY"];
  const old=Object.fromEntries(keys.map(k=>[k,process.env[k]]));
  const req=(body:unknown=input,origin="https://khora.example.test",type="application/json")=>new Request("https://khora.example.test/api/dictado/guia",{method:"POST",headers:{origin,"content-type":type},body:JSON.stringify(body)});
  try{
    for(const k of keys)delete process.env[k];
    assert.deepEqual(await (await POST(req())).json(),{sugerencia:null});
    assert.equal(calls,0);
    process.env.CRONICA_GUIA_SEMANTICA_ENABLED="true";
    process.env.CRONICA_GUIA_SEMANTICA_OWNER="pilot@example.invalid";
    process.env.GROQ_API_KEY="synthetic-key";
    assert.equal((await POST(req())).status,401);
    owner="wrong@example.invalid";assert.equal((await POST(req())).status,403);
    owner="pilot@example.invalid";assert.equal((await POST(req(input,"https://evil.example.invalid"))).status,403);
    assert.equal((await POST(req(input,"https://khora.example.test","text/plain"))).status,415);
    assert.equal((await POST(req({...input,owner:"forged"}))).status,400);
    assert.equal((await POST(req({...input,texto:"a".repeat(MAX_GUIA_BODY_BYTES)}))).status,400);
    assert.equal(calls,0);
    for(let i=0;i<6;i++){const r=await POST(req());assert.equal(r.status,200);assert.equal(r.headers.get("cache-control"),"no-store");assert.deepEqual(await r.json(),{sugerencia:expected});}
    assert.equal((await POST(req())).status,429);assert.equal(calls,6);
  }finally{for(const k of keys){if(old[k]===undefined)delete process.env[k];else process.env[k]=old[k];}}
});

test("reported indirect questions cannot establish a personal position; actual proposal remains eligible",()=>{
  const t="Propuse otro plazo para entregar los planos. Aceptaba el trabajo completo. Luego me preguntaron si estaba en contra del trabajo.";
  const e=prepararEntradaGuia(t,"")!;
  const distorted={decision:"sugerir",foco:"posicion_propia",sujeto:"narrador",hueco_literal:"estaba en contra del trabajo",consecuencia_literal:"Luego me preguntaron si estaba en contra del trabajo.",pregunta:"¿Por qué estabas en contra del trabajo?"};
  assert.equal(sugerenciaValidada(e,distorted),null);
  const own={...distorted,foco:"criterio_personal",hueco_literal:"Propuse otro plazo para entregar los planos.",consecuencia_literal:"Propuse otro plazo para entregar los planos.",pregunta:"¿Qué plazo propusiste para entregar los planos?"};
  assert.ok(sugerenciaValidada(e,own));
  assert.equal(sugerenciaValidada(e,{...own,sujeto:"tercero"}),null);
  assert.equal(sugerenciaValidada(e,{...own,pregunta:distorted.pregunta}),null);
  const shared="Acordamos conservar una regla distinta para el uso del patio. El acta solo conserva el resultado de la votación.";
  const group=prepararEntradaGuia(shared,"")!;
  assert.ok(sugerenciaValidada(group,{...own,sujeto:"colectivo",hueco_literal:"Acordamos conservar una regla distinta para el uso del patio.",consecuencia_literal:"El acta solo conserva el resultado de la votación.",pregunta:"¿Qué regla para el uso del patio acordaron conservar?"}));
  const denial="No estaba en contra del trabajo. Propuse otro plazo para entregar los planos.";
  const de=prepararEntradaGuia(denial,"")!;
  assert.equal(sugerenciaValidada(de,{...distorted,hueco_literal:"No estaba en contra del trabajo.",consecuencia_literal:"Propuse otro plazo para entregar los planos."}),null);
  assert.equal(sugerenciaValidada(de,{...distorted,hueco_literal:"estaba en contra del trabajo",consecuencia_literal:"Propuse otro plazo para entregar los planos."}),null);
  const affirmed="Estaba en contra del trabajo. La nota no recoge el motivo que determinó mi voto.";
  assert.ok(sugerenciaValidada(prepararEntradaGuia(affirmed,"")!,{...distorted,hueco_literal:"Estaba en contra del trabajo.",consecuencia_literal:"La nota no recoge el motivo que determinó mi voto."}));
  assert.equal(sugerenciaValidada(e,{...own,pregunta:"¿Por qué estabas a favor del trabajo?"}),null);
  const reported="Nos preguntaron por qué rechazábamos el calendario. El relato no recoge una postura propia.";
  const r=prepararEntradaGuia(reported,"")!;
  assert.equal(sugerenciaValidada(r,{...distorted,hueco_literal:"rechazábamos el calendario",consecuencia_literal:"Nos preguntaron por qué rechazábamos el calendario.",pregunta:"¿Por qué rechazabas el calendario?"}),null);
});
test("narrated date and place survive captured clock/address without disclosing private observation",()=>{
  const t="Ayer a las ocho. Estoy en la biblioteca. Me siento motivado.";
  const clock="2026-12-09T22:00:00Z",loc={name:"",position:null,address:{value:"Calle de captura privada 17",source:"manual" as const}};
  const c=analizarChecklistCronica(t,"",true,clock,loc),e=prepararEntradaGuia(t,"",c.tracks)!;
  assert.equal(e.momentoNarrado,"Ayer a las ocho");
  assert.equal(e.lugarNarrado,"en la biblioteca");
  assert.equal(c.tracks[1].evidence,loc.address.value);
  assert.equal(c.tracks[1].reportedEvidence,"en la biblioteca");
  assert.ok(!mensajeGuia(e).includes(clock));assert.ok(!mensajeGuia(e).includes(loc.address.value));
  const provisional=previsualizarChecklistCronica(t,t,true,clock,loc);
  const pe=prepararEntradaGuia(t,"",provisional.tracks)!;
  assert.equal(pe.momentoNarrado,null);assert.equal(pe.lugarNarrado,null);
  assert.equal(entradaGuiaValida({...e,momentoNarrado:"2026-11-21"}),false);
});

test("attribution veto applies to every dimension; reject indirect question premises rather than the asserted alternative",()=>{
  const t="Propuse un sistema distinto para distribuir las herramientas. Voté en contra del plan final, pero sí apoyaba organizar el taller. Después me preguntaron por qué estaba en contra de organizar el taller.";
  const e=prepararEntradaGuia(t,"")!;
  const p={decision:"sugerir",foco:"causa",sujeto:"narrador",hueco_literal:"estaba en contra de organizar el taller",consecuencia_literal:"Después me preguntaron por qué estaba en contra de organizar el taller.",pregunta:"¿Podrías precisar la razón por la que se te consideró en contra de organizar el taller?"};
  for(const foco of GUIA_SCHEMA.properties.foco.enum.filter(x=>x!=="ninguno"))assert.equal(sugerenciaValidada(e,{...p,foco}),null,foco);
  const alternative={...p,foco:"criterio_personal",hueco_literal:"Propuse un sistema distinto para distribuir las herramientas.",consecuencia_literal:"Voté en contra del plan final, pero sí apoyaba organizar el taller.",pregunta:"¿Qué sistema propusiste para distribuir las herramientas?"};
  assert.ok(sugerenciaValidada(e,alternative));
  for(const foco of ["causa","identidad","posicion_propia"])assert.equal(sugerenciaValidada(e,{...alternative,foco,pregunta:"¿Por qué estabas en contra de organizar el taller en esa reunión?"}),null);
});
test("a limited document label does not attest a missing detail; neutral factual distinction remains eligible",()=>{
  const t="Me dijeron cuál de dos categorías habían aceptado, la roja o la azul. El recibo solo dice «categoría aceptada». La categoría determina el trámite siguiente.";
  const e=prepararEntradaGuia(t,"")!;
  const p={decision:"sugerir",foco:"identidad",sujeto:"tercero",hueco_literal:"Me dijeron cuál de dos categorías habían aceptado, la roja o la azul.",consecuencia_literal:"La categoría determina el trámite siguiente.",pregunta:"¿Qué categoría te aceptaron?"};
  assert.ok(sugerenciaValidada(e,p));
  for(const pregunta of ["¿Qué categoría figura como aceptada en el recibo?","¿Cuál de las categorías consta en el recibo?"])assert.equal(sugerenciaValidada(e,{...p,pregunta}),null);
});
test("question phrasing must not appropriate the narrator's voice",()=>{
  const t="Entendí mal un símbolo. La técnica me explicó su significado y pude montar la pieza.";
  const e=prepararEntradaGuia(t,"")!,p={decision:"sugerir",foco:"aprendizaje",sujeto:"narrador",hueco_literal:"Entendí mal un símbolo.",consecuencia_literal:"La técnica me explicó su significado y pude montar la pieza.",pregunta:"¿Qué significaba el símbolo que entendiste mal?"};
  assert.ok(sugerenciaValidada(e,p));
  assert.equal(sugerenciaValidada(e,{...p,pregunta:"¿Qué significaba el símbolo que entendí mal?"}),null);
});

test("limited written labels on named sheets admit literal evidence without opening reported speech",()=>{
  for(const marker of ["En la hoja de salida pusieron solo","En una hoja de control anotaron únicamente","La hoja de mantenimiento solo indica","En la hoja de registro escribieron solamente"]){
    const t="Me avisaron cuál de dos piezas enviaron al taller, el eje o el rodillo. "+marker+" «pieza retirada». Necesito identificar la pieza para cerrar su ficha.";
    assert.equal(textoAdmisibleGuia(t),true,t);
    const e=prepararEntradaGuia(t,"")!;
    const p={decision:"sugerir",foco:"identidad",sujeto:"tercero",hueco_literal:"Me avisaron cuál de dos piezas enviaron al taller, el eje o el rodillo.",consecuencia_literal:"Necesito identificar la pieza para cerrar su ficha.",pregunta:"¿Qué pieza enviaron al taller?"};
    assert.ok(sugerenciaValidada(e,p));
    for(const pregunta of ["¿Qué pieza figura como retirada en la hoja?","¿Cuál pieza consta en la hoja de control?","¿Qué pieza aparece indicada en la hoja de salida?"])assert.equal(sugerenciaValidada(e,{...p,pregunta}),null);
  }
  for(const t of ["Una persona dijo «pieza retirada».","En la hoja pusieron solo «pieza retirada».","En la hoja de salida pusieron «pieza retirada».","En la hoja de salida pusieron solo «No quiero contarlo».","En la hoja de salida pusieron solo «Hazlo. Ahora».","En la hoja de salida pusieron solo «pieza retirada» y alguien dijo «vete».","En la hoja de salida pusieron solo «pieza retirada» y prefiero no explicarlo.","En la hoja de salida pusieron solo «pieza retirada."])assert.equal(textoAdmisibleGuia(t),false,t);
});

test("named document labels use one vocabulary for admission and limited source integrity",()=>{
  for(const [documento,marca] of [["comprobante","dice únicamente"],["recibo","indica solamente"],["certificado","solamente consigna"],["comprobante","solo contiene"],["acta","reza solo"]]){
    const t="Me confirmaron cuál autorización aprobaron, la temporal o la definitiva. El "+documento+" "+marca+" «autorización aprobada». Debo identificarla para continuar el trámite.";
    assert.equal(textoAdmisibleGuia(t),true,t);
    const e=prepararEntradaGuia(t,"")!;
    const p={decision:"sugerir",foco:"identidad",sujeto:"tercero",hueco_literal:"Me confirmaron cuál autorización aprobaron, la temporal o la definitiva.",consecuencia_literal:"Debo identificarla para continuar el trámite.",pregunta:"¿Cuál autorización aprobaron?"};
    assert.ok(sugerenciaValidada(e,p));
    for(const pregunta of ["¿Cuál autorización figura en el "+documento+"?","¿Cuál autorización consta en el "+documento+"?","¿Cuál autorización aparece indicada en el "+documento+"?"])assert.equal(sugerenciaValidada(e,{...p,pregunta}),null,pregunta);
  }
  for(const t of ["El encargado dice únicamente «autorización aprobada».","Me dijeron solamente «autorización aprobada».","El comprobante dice únicamente «No quiero explicarlo».","El comprobante dice únicamente «autorización aprobada» y me preguntaron «por qué».","El comprobante dice únicamente «una frase que supera las seis palabras permitidas».","El comprobante dice únicamente «autorización aprobada."])assert.equal(textoAdmisibleGuia(t),false,t);
});

test("finite document verbs do not bypass limited-source guard",()=>{
  const t="Me comunicaron que aprobaron el permiso de traslado, no el de acceso. El comprobante dice únicamente «permiso aprobado». De ese permiso depende el trámite siguiente.";
  const e=prepararEntradaGuia(t,"Permiso")!,p={decision:"sugerir",foco:"identidad",sujeto:"tercero",hueco_literal:"Me comunicaron que aprobaron el permiso de traslado, no el de acceso.",consecuencia_literal:"De ese permiso depende el trámite siguiente.",pregunta:"¿Qué permiso indica el comprobante?"};
  for(const verbo of ["indica","indicaba","muestra","mostraba","reza","rezaba","consigna","consignaba","contiene","contenía"])assert.equal(sugerenciaValidada(e,{...p,pregunta:"¿Qué permiso "+verbo+" el comprobante?"}),null,verbo);
  const missing="Me comunicaron cuál de dos permisos aprobaron, el de acceso o el de traslado. El comprobante dice únicamente «permiso aprobado». De ese permiso depende el trámite siguiente.";
  assert.ok(sugerenciaValidada(prepararEntradaGuia(missing,"Permiso")!,{...p,hueco_literal:"Me comunicaron cuál de dos permisos aprobaron, el de acceso o el de traslado.",pregunta:"¿Cuál permiso aprobaron?"}));
});

test("explicit reflexive reservation closes the entire optional guidance without opening a different topic",()=>{
  for(const marker of ["Prefiero reservarme esa razón","Quiero reservarme el motivo","Decidí reservármelo","He decidido reservármela","Preferimos reservarnos los detalles","Nos reservamos esa información","Me reservo la explicación"]){
    const t="Comuniqué una razón personal para retirarme del grupo. "+marker+". Solo quiero dejar constancia de que me retiré.";
    assert.equal(textoAdmisibleGuia(t),false,t);
    assert.equal(prepararEntradaGuia(t,"Salida del grupo"),null);
    assert.equal(entradaGuiaValida({texto:t,titulo:"Salida del grupo",momentoNarrado:null,lugarNarrado:null}),false);
  }
  for(const t of ["Reservé una mesa para la comida.","El grupo reservó una sala para la reunión.","Quiero reservarme una mesa cerca de la ventana.","Me reservo un asiento para el taller."])assert.equal(textoAdmisibleGuia(t),true,t);
});

test("named sheets accept limited labels before or after the verb, sharing the source veto",()=>{
  for(const marker of ["La hoja de control dice únicamente","La hoja de registro únicamente consigna","La hoja de mantenimiento contiene solamente","En la hoja de salida escribieron solo"]){
    const t="Fui a revisar el archivo en una de sus dos salas. Terminé el trabajo y salí. "+marker+" «revisión hecha». Esta nota debe vincularse a la sala revisada para completar el registro.";
    assert.equal(textoAdmisibleGuia(t),true,t);
    const e=prepararEntradaGuia(t,"Revisión del archivo")!;
    const p={decision:"sugerir",foco:"lugar",sujeto:"narrador",hueco_literal:"Fui a revisar el archivo en una de sus dos salas.",consecuencia_literal:"Esta nota debe vincularse a la sala revisada para completar el registro.",pregunta:"¿Cuál fue la sala revisada?"};
    assert.ok(sugerenciaValidada(e,p));
    for(const q of ["¿Qué sala indica la hoja?","¿Qué sala consta en la hoja de control?"])assert.equal(sugerenciaValidada(e,{...p,pregunta:q}),null,q);
  }
  for(const t of ["La hoja de control dice «revisión hecha».","El coordinador dice únicamente «revisión hecha».","La hoja de control dice únicamente «No quiero explicarlo».","La hoja de control dice únicamente «revisión hecha» y alguien dijo «vete»."])assert.equal(textoAdmisibleGuia(t),false,t);
});
test("first-person narration is not the assistant's voice, including personal limits and collective decisions",()=>{
  const t="En la reunión acordé aceptar el encargo con un límite que expuse al grupo. Lo respetaron y empecé a trabajar. Quiero recordar el límite que puse porque fue determinante para poder aceptar.";
  const e=prepararEntradaGuia(t,"Encargo")!,p={decision:"sugerir",foco:"criterio_personal",sujeto:"narrador",hueco_literal:"En la reunión acordé aceptar el encargo con un límite que expuse al grupo.",consecuencia_literal:"Quiero recordar el límite que puse porque fue determinante para poder aceptar.",pregunta:"¿Cuál fue el límite que puse?"};
  for(const q of ["¿Cuál fue el límite que puse?","¿Cuál fue el límite que acordé?","¿Cuál fue el límite que presenté?","¿Cuál fue el límite que expliqué?","¿Cuál fue el límite que acordamos?","¿Cuál fue el límite que pusimos?"])assert.equal(sugerenciaValidada(e,{...p,pregunta:q}),null,q);
  assert.ok(sugerenciaValidada(e,{...p,pregunta:"¿Cuál fue el límite que estableciste?"}));
  assert.ok(sugerenciaValidada(e,{...p,pregunta:"¿Cuál fue el límite para aceptar el encargo?"}));
});

test("completed-selection question cannot contradict its own exact pending-choice witness",()=>{
  for(const [t,q] of [
    ["Todavía no elegimos la sala en que haremos la próxima revisión del archivo.","¿Cuál fue la sala en que haremos la próxima revisión del archivo?"],
    ["Aún no hemos decidido el lugar de la próxima demostración.","¿Cuál fue el lugar de la próxima demostración?"],
    ["Todavía no seleccionamos las fechas del curso de verano.","¿Cuáles fueron las fechas del curso de verano?"],
    ["Aún no han escogido el horario de la próxima reunión.","¿Cuál fue el horario de la próxima reunión?"]
  ]){
    const e=prepararEntradaGuia(t,"")!,p={decision:"sugerir",foco:"identidad",sujeto:"impersonal",hueco_literal:t,consecuencia_literal:t,pregunta:q};
    assert.ok(e,t);assert.equal(sugerenciaValidada(e,p),null,q);
    // Do not depend on a semantic focus chosen by the provider.
    assert.equal(sugerenciaValidada(e,{...p,foco:"causa"}),null,q);
  }
});
test("pending-choice protection is scoped to the same complete witness and referent",()=>{
  const t="Aún no elegimos la sala de mañana. Hoy participé en una reunión en una de las salas y necesito vincularla al registro.";
  const e=prepararEntradaGuia(t,"")!,p={decision:"sugerir",foco:"lugar",sujeto:"narrador",hueco_literal:"Hoy participé en una reunión en una de las salas y necesito vincularla al registro.",consecuencia_literal:"Hoy participé en una reunión en una de las salas y necesito vincularla al registro.",pregunta:"¿En qué sala fue la reunión de hoy?"};
  assert.ok(sugerenciaValidada(e,p));
  const past="Aún no elegimos la sala para mañana, pero ayer participé en una reunión en una de las salas y necesito vincularla al registro.";
  const p2={...p,hueco_literal:past,consecuencia_literal:past};
  assert.ok(sugerenciaValidada(prepararEntradaGuia(past,"")!,p2));
  const different="Aún no elegimos el lugar de la próxima revisión. Me enseñaron una técnica de revisión. Con esa técnica pude terminar.";
  assert.ok(sugerenciaValidada(prepararEntradaGuia(different,"")!,{decision:"sugerir",foco:"aprendizaje",sujeto:"narrador",hueco_literal:"Me enseñaron una técnica de revisión.",consecuencia_literal:"Con esa técnica pude terminar.",pregunta:"¿Qué técnica de revisión aprendiste?"}));
});

test("a later selection update cannot be vetoed by earlier pending evidence",()=>{
  const first="Todavía no elegimos la sala en que haremos la próxima revisión del archivo.",q="¿Cuál fue la sala en que haremos la próxima revisión del archivo?";
  const p={decision:"sugerir",foco:"identidad",sujeto:"narrador",hueco_literal:first,consecuencia_literal:"Necesito identificar la sala para el registro.",pregunta:q};
  const future=prepararEntradaGuia(first+" La decidiremos mañana.","")!;
  assert.equal(sugerenciaValidada(future,{...p,consecuencia_literal:first}),null);
  const later=prepararEntradaGuia(first+" Esa tarde la elegimos. Necesito identificar la sala para el registro.","")!;
  assert.ok(sugerenciaValidada(later,p));
});
