import test from "node:test";
import assert from "node:assert/strict";
import { setDbForTesting,resetDbForTesting } from "../../lib/server/neon";
import { cifrarTexto,esTextoCifrado } from "../../lib/server/cripto";
import { listarLugares,recordarLugarArchivado,eliminarLugar } from "../../lib/server/cronica-lugares";
import { reservarConsultaGeo,direccionDeCaptura,GEOAPIFY_LIMITS } from "../../lib/server/cronica-geoapify";
const owner="synthetic-a@example.invalid",other="synthetic-b@example.invalid";
const id="27fe9f6b-ced2-4d20-bb7e-9223a41dd917",id2="77de95d4-69b1-48a5-9de6-3cf04810839f";
const pos={source:"device" as const,latitude:20,longitude:-100,accuracyM:8,observedAt:new Date().toISOString()};
test("Crónica: almacenamiento cifrado y readback, deduplicación y aislamiento por usuario",async()=>{
 const places:Array<{usuario:string;lugar_id:string;payload_encrypted:string}>=[];
 const snapshots=new Map<string,string>();
 const snapshot=(sessionId:string)=>cifrarTexto(JSON.stringify({sessionId,mode:"cronica",cronicaLugar:{name:"Biblioteca sintética",position:pos,address:{value:"Calle sintética 42",source:"manual"}}}));
 snapshots.set(owner+id,snapshot(id));snapshots.set(owner+id2,snapshot(id2));
 let tx=false,locks=0,commits=0;
 const query=async(sql:string,values:any[]=[])=>{
  if(sql.startsWith("CREATE TABLE"))return {rows:[]};
  if(sql==="BEGIN"){assert.equal(tx,false);tx=true;return {rows:[]};}
  if(sql==="COMMIT"){assert.equal(tx,true);tx=false;commits++;return {rows:[]};}
  if(sql==="ROLLBACK"){tx=false;return {rows:[]};}
  if(sql.includes("pg_advisory_xact_lock")){assert.ok(tx);assert.equal(values[0],"khora-cronica-lugares:"+owner);locks++;return {rows:[]};}
  if(sql.startsWith("SELECT c.snapshot")){assert.match(sql,/usuario=\$2/);assert.match(sql,/estado='complete'/);const s=snapshots.get(values[1]+values[0]);return {rows:s?[{snapshot:s}]:[]};}
  if(sql.startsWith("SELECT lugar_id")){assert.match(sql,/usuario=\$1/);return {rows:places.filter(r=>r.usuario===values[0]&&(values.length===1||r.lugar_id===values[1]))};}
  if(sql.startsWith("INSERT INTO khora_cronica_lugares")){assert.ok(tx);assert.ok(esTextoCifrado(values[2]));assert.ok(!values[2].includes("Biblioteca"));const r={usuario:values[0],lugar_id:values[1],payload_encrypted:values[2]};let at=places.findIndex(p=>p.usuario===r.usuario&&p.lugar_id===r.lugar_id);if(at<0)places.push(r);else places[at]=r;return {rows:[]};}
  if(sql.startsWith("DELETE FROM khora_cronica_lugares")){assert.ok(tx);for(let i=places.length-1;i>=0;i--)if(places[i].usuario===values[0]&&places[i].lugar_id===values[1])places.splice(i,1);return {rows:[]};}
  if(sql.startsWith("SELECT 1 FROM khora_cronica_lugares"))return {rows:places.filter(p=>p.usuario===values[0]&&p.lugar_id===values[1])};
  throw Error("consulta no prevista");
 };
 const mock={query,connect:async()=>({query,release(){}})};setDbForTesting(mock);
 try{
  assert.equal(await recordarLugarArchivado(other,id),"insuficiente");
  assert.equal(await recordarLugarArchivado(owner,id),"guardado");
  assert.equal(places.length,1);assert.equal((await listarLugares(owner))[0].address,"Calle sintética 42");
  assert.deepEqual(await listarLugares(other),[]);
  assert.equal(await recordarLugarArchivado(owner,id2),"conocido");
  assert.equal(places.length,1);
  await eliminarLugar(owner,id);assert.deepEqual(await listarLugares(owner),[]);
  assert.equal(locks,3);assert.equal(commits,3);
 }finally{resetDbForTesting();}
});
test("Geoapify: reserva cerrada por cupo, ritmo y sesión; ausencia de clave no consulta datos",async()=>{
 const rows=new Map<string,string>();let ownerCount=0,total=0,last=99999,tx=false;
 const oldKey=process.env.GEOAPIFY_API_KEY;delete process.env.GEOAPIFY_API_KEY;
 const query=async(sql:string,values:any[]=[])=>{
  if(sql.startsWith("CREATE TABLE"))return {rows:[]};
  if(sql==="BEGIN"){assert.ok(!tx);tx=true;return {rows:[]};}
  if(sql==="COMMIT"||sql==="ROLLBACK"){assert.ok(tx);tx=false;return {rows:[]};}
  if(sql.includes("pg_advisory_xact_lock")){assert.ok(tx);return {rows:[]};}
  if(sql.startsWith("DELETE FROM khora_cronica_geo_requests")){assert.match(sql,/48 hours/);return {rows:[]};}
  if(sql.startsWith("SELECT count")){assert.match(sql,/24 hours/);return {rows:[{total,owner_count:ownerCount,last_ms:last}]};}
  if(sql.startsWith("INSERT INTO khora_cronica_geo_requests")){assert.equal(values.length,2);if(rows.has(values[0]))return {rows:[]};rows.set(values[0],values[1]);return {rows:[{session_id:values[0]}]};}
  throw Error("no consultar capturas con servicio no configurado");
 };
 setDbForTesting({query,connect:async()=>({query,release(){}})});
 try{
  assert.deepEqual(await direccionDeCaptura(owner,id,pos.observedAt),{status:"no_configurada"});
  assert.equal(await reservarConsultaGeo(owner,id),true);
  assert.equal(await reservarConsultaGeo(owner,id),false);
  ownerCount=GEOAPIFY_LIMITS.owner24h;assert.equal(await reservarConsultaGeo(owner,id2),false);
  ownerCount=0;total=GEOAPIFY_LIMITS.global24h;assert.equal(await reservarConsultaGeo(owner,id2),false);
  total=0;last=100;assert.equal(await reservarConsultaGeo(owner,id2),false);
  assert.equal(rows.size,1);assert.equal(tx,false);
 }finally{if(oldKey===undefined)delete process.env.GEOAPIFY_API_KEY;else process.env.GEOAPIFY_API_KEY=oldKey;resetDbForTesting();}
});