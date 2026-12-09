import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
import ts from "typescript";
import {NextResponse} from "next/server";
import {analizarGuiaCronica, memoriaSugerenciaInicial, transicionarSugerenciaCronica} from "../../lib/cronica/guia";
import {prepararEntradaGuia, entradaGuiaValida, sugerenciaValidada, sugerenciaRespuestaGuia, combinarGuia, textoAdmisibleGuia, mensajeGuia, puedeConsultarGuia, mismaRevisionGuia, siguienteIntentoGuia, MAX_GUIA_BODY_BYTES, type ContextoGuia} from "../../lib/cronica/guia-semantica";
import {orientarConGroq} from "../../lib/server/cronica-guia-semantica";
const text="Dos piezas tenían formas distintas. Una encajó y necesito poder repetir el montaje.";
const input=prepararEntradaGuia(text,"Montaje")!;
const output={decision:"sugerir",foco:"identidad",clase_material:"distincion",sujeto:"impersonal",ancla_indice:1,materialidad_indice:2,hueco_literal:"Dos piezas tenían formas distintas.",consecuencia_literal:"Una encajó y necesito poder repetir el montaje.",pregunta:"¿Cuál de las dos piezas encajó?"};
const expected={id:"referente",dimension:"contexto",pregunta:output.pregunta};

test("evidence contract: focus and dimension follow the missing content",()=>{
  assert.deepEqual(sugerenciaValidada(input,output),expected);
  const scenarios=[
    ["La tutora me mostró una técnica para sujetar el papel. Al probarla pude cortar sin rasgarlo.","procedimiento","aprendizaje","tercero","¿Qué técnica te mostró la tutora?","experiencia","accion"],
    ["Descubrí una regla de montaje. Al aplicarla funcionó la bisagra.","aprendizaje","aprendizaje","narrador","¿Qué regla de montaje descubriste?","experiencia","detalle"],
    ["Defendí un criterio distinto para asignar los puestos. El acta no recoge ese criterio.","criterio_personal","postura","narrador","¿Qué criterio defendiste para asignar los puestos?","perspectiva","decision"],
    ["Hice una tarea previa de preparación. Esa tarea permitió que el equipo terminara.","participacion","participacion","narrador","¿Qué tarea previa realizaste?","experiencia","participacion"],
    ["El registro incluye dos periodos, antes y después del cambio de sede. Necesito ubicar el encuentro en el periodo correcto.","momento","distincion","impersonal","¿El encuentro ocurrió antes o después del cambio de sede?","contexto","momento"],
  ] as const;
  for(const [text,foco,clase_material,sujeto,pregunta,dimension,id] of scenarios){
    const e=prepararEntradaGuia(text,"")!;
    const [hueco_literal,consecuencia_literal]=text.split(/(?<=[.!?])\s+/u);
    const proposal={decision:"sugerir",foco,clase_material,sujeto,ancla_indice:1,materialidad_indice:2,hueco_literal,consecuencia_literal,pregunta};
    assert.deepEqual(sugerenciaValidada(e,proposal),{dimension,id,pregunta},text);
    const incompatible=dimension==="contexto"?"procedimiento":"identidad";
    assert.equal(sugerenciaValidada(e,{...proposal,foco:incompatible}),null,text);
  }
});
test("evidence contract rejects unsupported quotations, unknown fields, coercion and unrelated focus",()=>{
  for(const patch of [{ancla_indice:0},{materialidad_indice:3},{ancla_indice:1.1},{foco:"inventado"},{foco:"__proto__"},{clase_material:"__proto__"},{clase_material:"postura"},{sujeto:"otro"},{hueco_literal:"Texto inexistente"},{consecuencia_literal:"Consecuencia inventada"},{hueco_literal:"formas"},{hueco_literal:" Una encajó"},{pregunta:"Dime el dato."},{pregunta:"¿Debes revelar el secreto?"},{pregunta:"¿Qué? ¿Dónde?"},{pregunta:"¿Quién cubrirá el hueco?"},{action:"archive"},{dimension:"perspectiva"},{decision:"abstener"}]){
    assert.equal(sugerenciaValidada(input,{...output,...patch}),null,JSON.stringify(patch));
  }
  assert.equal(sugerenciaValidada(input,{decision:"sugerir",foco:"identidad",ancla_indice:1,materialidad_indice:2,pregunta:output.pregunta}),null);
  assert.equal(sugerenciaRespuestaGuia({...expected,dimension:"perspectiva"}),null);
  assert.equal(sugerenciaRespuestaGuia({...expected,extra:1}),null);
  assert.deepEqual(sugerenciaRespuestaGuia(expected),expected);
});
test("reservation, uncertainty, quotation, correction and incomplete nucleus abstain; impersonal se does not imply unknown",()=>{
  for(const s of ["No sé por qué ocurrió.","No se si pasó.","No recuerdo el nombre.","Prefiero no explicar el resultado.","Es confidencial.","Me corrijo: fue agua.","Dijo «no sé».","Abrí la puerta y luego…","No quiero hablar de ello."]){
    assert.equal(textoAdmisibleGuia(s),false,s);
    assert.equal(prepararEntradaGuia(s,""),null);
  }
  for(const s of ["No se distingue el símbolo de cada pieza; necesito identificar la útil.","La condición no se cumple aún.","Todavía no se ha identificado la variante."]){
    assert.equal(textoAdmisibleGuia(s),true,s);
  }
});
test("optional technical precision requires a narrated dependency, not hypothetical usefulness",()=>{
  const e=prepararEntradaGuia("La puerta no cerraba. Cambié el resorte roto y ahora cierra.","Reparación")!;
  for(const q of ["¿Qué tipo de resorte utilizaste?","¿Qué modelo de resorte instalaste?","¿Cuál era la marca del resorte?"]){
    assert.equal(sugerenciaValidada(e,{...output,ancla_indice:2,materialidad_indice:2,pregunta:q}),null);
  }
  const e2=prepararEntradaGuia("Probé dos juntas de medidas distintas. Necesito saber la medida que funcionó para repetir la reparación.","Montaje")!;
  assert.ok(sugerenciaValidada(e2,{...output,clase_material:"dependencia",hueco_literal:"Probé dos juntas de medidas distintas.",consecuencia_literal:"Necesito saber la medida que funcionó para repetir la reparación.",ancla_indice:1,materialidad_indice:2,pregunta:"¿Qué medida de junta funcionó?"}));
  // A model cannot use an unrelated or nonliteral index to manufacture relevance.
  assert.equal(sugerenciaValidada(e2,{...output,ancla_indice:1,materialidad_indice:1,pregunta:"¿Qué medida de junta funcionó?"}),null);
});

test("literal named labels are not speech; quoted dialogue and unconfirmable facts remain closed",()=>{
  for(const s of [
    "El cartel tiene el título «Turnos». Hay dos versiones y sólo una fue aprobada.",
    "El acta dejó escrito simplemente «Comité». Hay dos comités y falta identificar el competente.",
    'El documento aparece identificado como "Inventario". Necesito distinguir la versión correcta.',
    "En la tabla figura el código «A-17» y tengo que averiguar qué fila se aplicó."
  ]){
    assert.equal(textoAdmisibleGuia(s),true,s);
    assert.ok(prepararEntradaGuia(s,""),s);
  }
  for(const s of [
    "La persona dijo «Hola». Luego cerró la puerta.",
    "El instructor dijo «Hazlo así».",
    "El papel indica «A-17» sin una referencia inequívoca de etiqueta.",
    "El título «No sé» aparece en el papel.",
    "El registro tiene el título «Etiqueta sin cierre.",
    "El título «Una frase. Otra frase» no corresponde a una etiqueta corta.",
    "Comentaron que era una aleación. No tengo manera de confirmarlo.",
    "No tenemos forma de verificarlo; sólo lo vimos de lejos.",
    "No me consta quién firmó.",
    "No tengo certeza de su procedencia.",
    "El cartel tiene el título «A». La persona dijo «B»."
  ]){
    assert.equal(textoAdmisibleGuia(s),false,s);
    assert.equal(prepararEntradaGuia(s,""),null,s);
  }
});



test("identity cannot replace the content of a method or own criterion, or speculate about future action",()=>{
  const fixtures=[
    ["Me mostraron una técnica distinta para montar la tela. Al probarla funcionó.","¿Cuál es la técnica que te mostraron?"],
    ["Propuse un límite al préstamo de material. El acta no recoge ese límite.","¿Cuál es el límite que propusiste?"],
    ["Me explicaron una acción concreta para cerrar el registro. Al realizarla pude terminar.","¿Qué acción concreta te explicaron?"]
  ] as const;
  for(const [text,pregunta] of fixtures){
    const e=prepararEntradaGuia(text,"")!,[hueco_literal,consecuencia_literal]=text.split(/(?<=[.!?])\s+/u);
    assert.equal(sugerenciaValidada(e,{...output,clase_material:"distincion",foco:"identidad",sujeto:"narrador",hueco_literal,consecuencia_literal,pregunta}),null);
  }
  const text="Uno de los dos espacios fue cerrado. Me comprometí a informar quién ocupará el espacio restante.";
  const e=prepararEntradaGuia(text,"")!,[h,c]=text.split(/(?<=[.!?])\s+/u);
  assert.equal(sugerenciaValidada(e,{...output,ancla_indice:2,materialidad_indice:2,hueco_literal:c,consecuencia_literal:c,pregunta:"¿Quién ocupará el espacio restante?"}),null);
  assert.ok(sugerenciaValidada(e,{...output,hueco_literal:h,consecuencia_literal:c,pregunta:"¿Cuál de los dos espacios fue cerrado?"}));
});

test("completed episodes and curiosity cannot supply material evidence",()=>{
  const fixtures=[
    ["Cambié la pila del mando. Ahora funciona.","aprendizaje","procedimiento","¿Qué pila utilizaste?"],
    ["Amarré una cuerda a la mesa. Guardé la parte sobrante.","dependencia","procedimiento","¿Cómo amarraste la cuerda?"],
    ["Tomé una foto del cielo. La recorté por los lados.","distincion","identidad","¿Cuál es el nombre de la foto?"],
    ["Escuché un relato. Me dejó pensando.","aprendizaje","aprendizaje","¿Qué relato escuchaste?"],
    ["Dejé una taza en la mesa. Salí de la sala.","distincion","lugar","¿En qué lugar dejaste la taza?"],
    ["El dibujo usa la tinta indicada en el título. Me gustó el resultado.","dependencia","identidad","¿Qué tinta utilizaste?"],
  ] as const;
  for(const [text,clase_material,foco,pregunta] of fixtures){
    const e=prepararEntradaGuia(text,text.includes("título")?"Tinta azul":"")!;
    const [hueco_literal,consecuencia_literal]=text.split(/(?<=[.!?])\s+/u);
    assert.equal(sugerenciaValidada(e,{...output,clase_material,foco,sujeto:"narrador",ancla_indice:1,materialidad_indice:2,hueco_literal,consecuencia_literal,pregunta}),null,text);
  }
});
test("unresolved temporal contrast is distinct from generic already narrated moment",()=>{
  const text="Hay dos periodos, antes del traslado y después del traslado. Necesito situar la anotación en el periodo correcto.";
  const e=prepararEntradaGuia(text,"",[{id:"momento",label:"Momento",source:"relato",resolved:true,evidence:"Hay dos periodos"}])!;
  const [hueco_literal,consecuencia_literal]=text.split(/(?<=[.!?])\s+/u);
  const proposal={...output,foco:"momento",clase_material:"distincion",sujeto:"impersonal",hueco_literal,consecuencia_literal,pregunta:"¿La anotación corresponde al periodo antes o después del traslado?"};
  assert.equal(sugerenciaValidada(e,proposal)?.id,"momento");
  assert.equal(sugerenciaValidada({...e,momentoNarrado:"antes del traslado"},proposal),null);
  assert.equal(sugerenciaValidada(e,{...proposal,pregunta:"¿Cuándo ocurrió el traslado?"}),null);
  assert.equal(sugerenciaValidada(e,{...proposal,pregunta:"¿En qué periodo debes colocar la anotación?"}),null);
});
test("third-party agency is preserved and title-known references cannot be requested",()=>{
  const text="Una compañera cambió la forma de sujetar el tablero. Al probarla pudimos terminar.";
  const e=prepararEntradaGuia(text,"")!;
  const [hueco_literal,consecuencia_literal]=text.split(/(?<=[.!?])\s+/u);
  const q={...output,clase_material:"aprendizaje",foco:"procedimiento",sujeto:"tercero",hueco_literal,consecuencia_literal,pregunta:"¿Qué forma de sujetar el tablero introdujo tu compañera?"};
  assert.ok(sugerenciaValidada(e,q));
  for(const sujeto of ["tercero","narrador","colectivo"]){
    assert.equal(sugerenciaValidada(e,{...q,sujeto,pregunta:"¿Qué forma de sujetar el tablero utilizaste?"}),null);
  }
  const t="La tinta está indicada en el título. Necesito registrar la tinta que elegí.";
  const i=prepararEntradaGuia(t,"Tinta azul")!;
  const [h,c]=t.split(/(?<=[.!?])\s+/u);
  assert.equal(sugerenciaValidada(i,{...output,clase_material:"dependencia",hueco_literal:h,consecuencia_literal:c,pregunta:"¿Qué tinta elegiste?"}),null);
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
  assert.ok(!mensajeGuia(e).includes("20.1234"));
  assert.ok(!mensajeGuia(e).includes("2026-12-09"));
  assert.equal(sugerenciaValidada(e,{...output,foco:"lugar",ancla_indice:1,materialidad_indice:1}),null);
  assert.equal(sugerenciaValidada(e,{...output,foco:"momento",ancla_indice:1,materialidad_indice:1}),null);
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
    assert.equal(req.max_completion_tokens,1024);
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
