import { verificarCierreCaptura } from "../../lib/audio/custodia";
import test from "node:test";
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { setDbForTesting, resetDbForTesting } from "../../lib/server/neon";
import { encolarTrabajosCaptura, esperaReintento, procesarTrabajoCustodia } from "../../lib/server/custodia-trabajos";
import { firmaManifiestoAudio } from "../../lib/server/audio-mp3";
import { cifrarTexto, descifrarTexto } from "../../lib/server/cripto";
import { poseeVolcado, poseeSesion } from "../../lib/server/custodia-acceso";
import { toolKhoraLeerAudio } from "../../lib/server/mcp-audios";
const sha=(s:string)=>createHash("sha256").update(s).digest("hex");
const source={texto:"Texto íntegro.\n  Con espacios.\n",volcado_id:randomUUID(),version:1,sha256:"",caracteres:0,titulo:"Provisional",sessionId:randomUUID(),usuario:"test@example.com",tituloAutomatico:true};source.sha256=sha(source.texto);source.caracteres=source.texto.length;
test("la espera de reintento es acotada y crece",()=>{assert.equal(esperaReintento(1),30);assert.equal(esperaReintento(2),60);assert.equal(esperaReintento(100),21600);});
test("encolar conserva payload cifrado e identidades independientes",async()=>{const calls:any[]=[];await encolarTrabajosCaptura({query:async(s,p)=>{calls.push(p);return {rows:[]};}},source);assert.equal(calls.length,1);assert.match(calls[0][0],/^titulo:/);for(const p of calls){assert.ok(!p[4].includes(source.texto));assert.deepEqual(JSON.parse(descifrarTexto(p[4])),source);}});
test("título manual no solicita título IA",async()=>{const calls:any[]=[];await encolarTrabajosCaptura({query:async(s,p)=>{calls.push(p);return {rows:[]};}},{...source,tituloAutomatico:false});assert.equal(calls.length,0);});
test("un trabajador sin lease no ejecuta servicios",async()=>{let calls=0;setDbForTesting({query:async()=>{calls++;return {rows:[]};}});try{assert.equal(await procesarTrabajoCustodia(source.usuario),false);assert.equal(calls,1);}finally{resetDbForTesting();}});
test("la cola conserva trabajos historicos sin reclamarlos",async()=>{
 const calls:any[]=[];
 setDbForTesting({query:async(s:string,p:any[])=>{calls.push({s,p});assert.match(s,/tipo='titulo'/);return {rows:[]};}});
 try{assert.equal(await procesarTrabajoCustodia(source.usuario),false);assert.equal(calls.length,1);}finally{resetDbForTesting();}
});
test("texto vacio no crea trabajos secundarios",async()=>{
 const calls:any[]=[];await encolarTrabajosCaptura({query:async(s,p)=>{calls.push(p);return {rows:[]};}},{...source,texto:"  "});assert.equal(calls.length,0);
});
test("huella de MP3 fija prefijo y estado de cierre",()=>{const p={part_index:1,bytes:12,sha256:'a'.repeat(64)};const first=firmaManifiestoAudio(source.sessionId,[p],false);assert.notEqual(first,firmaManifiestoAudio(source.sessionId,[p],true));assert.notEqual(first,firmaManifiestoAudio(source.sessionId,[p,{...p,part_index:2}],false));assert.equal(first,firmaManifiestoAudio(source.sessionId,[p],false));});
test("propietario ausente nunca consulta ni reclama registros",async()=>{setDbForTesting({query:async()=>{throw Error("No consultar");}});try{assert.equal(await poseeVolcado("",source.volcado_id),false);assert.equal(await poseeSesion("",source.sessionId),false);}finally{resetDbForTesting();}});
test("consulta de propietario usa parámetro y no acepta resultado vacío",async()=>{const q:any[]=[];setDbForTesting({query:async(s:string,p:any[])=>{q.push([s,p]);return {rows:[]};}});try{assert.equal(await poseeVolcado(source.usuario,source.volcado_id),false);assert.equal(await poseeSesion(source.usuario,source.sessionId),false);assert.ok(q.every(([s,p])=>s.includes("=$2")&&p[1]===source.usuario));}finally{resetDbForTesting();}});
test("Chrome exige identidad, cuenta final y todas las partes verificadas",()=>{const id=source.sessionId,p=[{parte:1,verificado:true}],e={status:"stopped",sessionId:id,finalPartCount:1};assert.equal(verificarCierreCaptura(e,id,p),true);for(const bad of [{...e,finalPartCount:undefined},{...e,sessionId:"otra"},{...e,status:"error"},{...e,finalPartCount:2}])assert.equal(verificarCierreCaptura(bad,id,p),false);assert.equal(verificarCierreCaptura(e,id,[{parte:1,verificado:false}]),false);});
