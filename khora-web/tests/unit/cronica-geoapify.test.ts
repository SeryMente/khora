import test from "node:test";
import assert from "node:assert/strict";
import { sugerenciaGeoapify,consultarGeoapify } from "../../lib/cronica/geoapify";
import { CronicaLugarSchema,recordarCandidato,type PosicionDispositivo } from "../../lib/cronica/lugar";
import { GEOAPIFY_LIMITS } from "../../lib/server/cronica-geoapify";
const pos:PosicionDispositivo={source:"device",latitude:20,longitude:-100,accuracyM:12,observedAt:"2026-12-07T12:00:00Z"};
const good={formatted:"Calle de prueba 42, Ciudad sintética, México",street:"Calle de prueba",housenumber:"42",country:"México",city:"Ciudad sintética",lat:20,lon:-100,result_type:"building",distance:5};
test("Geoapify: sólo propone una dirección completa, próxima y plausible",()=>{
 const suggestion=sugerenciaGeoapify({results:[good]},pos);
 assert.equal(suggestion?.value,good.formatted);assert.equal(suggestion?.source,"geoapify");assert.equal(suggestion?.positionAt,pos.observedAt);
 for(const changed of [{...good,housenumber:undefined},{...good,housenumber:"S/N"},{...good,result_type:"street"},{...good,lat:20.01},{...good,distance:200},{...good,rank:{confidence:0.2}},{...good,city:undefined}]){
  assert.equal(sugerenciaGeoapify({results:[changed]},pos),null);
 }
 assert.equal(sugerenciaGeoapify({results:[good,good]},pos),null);
 assert.equal(sugerenciaGeoapify({results:[good]},{...pos,accuracyM:100}),null);
 assert.equal(sugerenciaGeoapify({},pos),null);
 const l=CronicaLugarSchema.parse({name:"Lugar sintético",position:pos,suggestedAddress:suggestion});
 assert.equal(l.address,undefined);
 assert.equal(recordarCandidato(l,"d6c49a94-aa0b-4ea0-b5ee-c6eab2a7f262")?.address,undefined);
});
test("Geoapify: destino fijo, no redirect ni caché, máximo un intento y fallback sin error",async()=>{
 let calls=0;
 const request:typeof fetch=async(input,opts)=>{
  calls++;const url=new URL(String(input));
  assert.equal(url.origin,"https://api.geoapify.com");assert.equal(url.pathname,"/v1/geocode/reverse");
  assert.equal(url.searchParams.get("apiKey"),"synthetic-key");assert.equal(url.searchParams.get("lat"),"20.00000");
  assert.equal(url.searchParams.get("limit"),"1");assert.equal(opts?.redirect,"error");assert.equal(opts?.cache,"no-store");assert.ok(opts?.signal);
  return Response.json({results:[good]});
 };
 assert.equal((await consultarGeoapify(pos,"synthetic-key",request))?.value,good.formatted);
 assert.equal(calls,1);assert.equal(await consultarGeoapify(pos,"",request),null);assert.equal(calls,1);
 const fail:typeof fetch=async()=>{calls++;return new Response("",{status:429});};
 assert.equal(await consultarGeoapify(pos,"synthetic-key",fail),null);assert.equal(calls,2);
 const network:typeof fetch=async()=>{throw Error("red");};
 assert.equal(await consultarGeoapify(pos,"synthetic-key",network),null);
 assert.ok(GEOAPIFY_LIMITS.global24h<3000);assert.ok(GEOAPIFY_LIMITS.minIntervalMs>=200);
});

test("Geoapify: sugerencia debe corresponder a la posición de esta captura y no reaprender un lugar eliminado",()=>{
 const suggestion=sugerenciaGeoapify({results:[good]},pos)!;
 assert.equal(CronicaLugarSchema.safeParse({name:"Lugar",position:null,suggestedAddress:suggestion}).success,false);
 assert.equal(CronicaLugarSchema.safeParse({name:"Lugar",position:{...pos,observedAt:"2026-12-07T12:10:00Z"},suggestedAddress:suggestion}).success,false);
 assert.equal(recordarCandidato({name:"Lugar",position:pos,rememberPlace:false},"d6c49a94-aa0b-4ea0-b5ee-c6eab2a7f262"),null);
});