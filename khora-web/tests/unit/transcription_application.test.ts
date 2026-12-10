import test from "node:test";
import assert from "node:assert/strict";
import {transcriptionApplication,transcriptionSourceKey,transcriptionViewKey} from "../../lib/client/transcription-application";
import type {SegmentoReconciliado} from "../../lib/transcripcion/reconciliar";
const partial={exito:true,estadoTranscripcion:"parcial",textoFinal:"Texto incompleto",motivoReconciliacion:"OK"};
const full={...partial,estadoTranscripcion:"completo"};
const empty=()=>({text:"",partial:"",pending:"",segments:[] as SegmentoReconciliado[]});
const segment={id:"s1",texto:"Texto anterior completo",estado:"editado_manual" as const,modificadoManualmente:true};
test("partial preserves visible ASR, manual edits, pending and segments independently",()=>{
 for(const v of [{...empty(),text:"Vista previa completa"},{...empty(),partial:"Cola ASR"},{...empty(),pending:"Pendiente"},{...empty(),segments:[segment]}]){
  const before=JSON.stringify(v),r=transcriptionApplication(true,partial,v);
  assert.equal(r.state,"parcial");assert.equal(r.segments,undefined);assert.equal(r.clearPending,false);assert.match(r.message,/parcial/i);assert.equal(JSON.stringify(v),before);
 }
});
test("empty audio import may show partial text only as provisional",()=>{
 const r=transcriptionApplication(true,partial,empty());assert.equal(r.state,"parcial");assert.equal(r.clearPending,false);assert.equal(r.segments?.[0].estado,"whisper_provisional");assert.equal(r.segments?.[0].texto,"Texto incompleto");
});
test("failed, missing, or contradictory status never applies text",()=>{
 for(const [ok,d] of [[false,full],[true,{...full,exito:false}],[true,{...full,estadoTranscripcion:"fallido"}],[true,{...full,estadoTranscripcion:undefined}],[true,{...full,textoFinal:42}]] as const){
  const r=transcriptionApplication(ok,d,empty());assert.equal(r.state,"fallido");assert.equal(r.segments,undefined);assert.equal(r.clearPending,false);
 }
});
test("complete new import remains authoritative; manual text is not replaced by raw reply",()=>{
 const r=transcriptionApplication(true,full,empty());assert.equal(r.state,"completo");assert.equal(r.segments?.[0].estado,"autoritativo_whisper");assert.equal(r.clearPending,true);
 const v={...empty(),text:segment.texto,segments:[segment]};
 const protectedResult=transcriptionApplication(true,{...full,textoFinal:"Texto cambiado completo"},v);
 assert.equal(protectedResult.segments?.[0].texto,segment.texto);
});
test("empty response or unmatched standalone preview cannot erase existing text",()=>{
 for(const d of [{...full,textoFinal:""},{...full,textoFinal:"Otro texto"}]){
  const r=transcriptionApplication(true,d,{...empty(),text:"Texto que no figura en segmentos"});assert.equal(r.segments,undefined);assert.equal(r.clearPending,false);
 }
});
test("scope key changes for mode, source, recording, upload, part replacement and verification",()=>{
 const p={parte:1,url:"https://example.invalid/a",bytes:12,sha256:"a".repeat(64),verificado:true,fuenteAudio:"microphone",start_ms:0,end_ms:100};
 const v={mode:"cronica",inputMode:"microfono",source:"microfono",active:false,pending:0,parts:[p]};
 const key=transcriptionSourceKey(v);
 for(const changed of [{...v,mode:"dictado"},{...v,inputMode:"ninguno"},{...v,source:"audio_archivo"},{...v,active:true},{...v,pending:1},{...v,parts:[]},{...v,parts:[{...p,bytes:13}]},{...v,parts:[{...p,sha256:"b".repeat(64)}]},{...v,parts:[{...p,verificado:false}]},{...v,parts:[{...p,url:"https://example.invalid/b"}]},{...v,parts:[{...p,end_ms:200}]}])assert.notEqual(transcriptionSourceKey(changed),key);
 const other={...p,parte:2};assert.equal(transcriptionSourceKey({...v,parts:[p,other]}),transcriptionSourceKey({...v,parts:[other,p]}));
});
test("view key invalidates ABA edits, partial changes and edited segment metadata",()=>{
 const v={...empty(),text:"Mismo texto",editEpoch:1,editing:false,segments:[segment]};
 const key=transcriptionViewKey(v);
 for(const changed of [{...v,editEpoch:3},{...v,editing:true},{...v,text:"Otro"},{...v,partial:"Nueva cola"},{...v,pending:"Nueva cola"},{...v,segments:[{...segment,estado:"provisional_asr" as const}]},{...v,segments:[{...segment,modificadoManualmente:false}]}])assert.notEqual(transcriptionViewKey(changed),key);
});

test("a complete provider response must not clear a tail absent from the reconciled text",()=>{
 const s={id:"s",texto:"Texto completo anterior",estado:"provisional_asr" as const};
 for(const tail of [{pending:"cola aún no incorporada",partial:""},{pending:"",partial:"cola aún no incorporada"}]){
  const r=transcriptionApplication(true,{...full,textoFinal:s.texto},{...empty(),...tail,text:s.texto+" cola aún no incorporada",segments:[s]});
  assert.equal(r.state,"completo");assert.equal(r.clearPending,false);assert.equal(r.segments,undefined);
 }
 const r=transcriptionApplication(true,{...full,textoFinal:s.texto+" cola incluida"},{...empty(),text:s.texto+" cola incluida",pending:"cola incluida",segments:[s]});
 assert.equal(r.clearPending,true);assert.ok(r.segments?.map(x=>x.texto).join(" ").includes("cola incluida"));
});
test("partial response does not remove an empty but unresolved tail or fabricate nonempty content",()=>{
 const r=transcriptionApplication(true,{...partial,textoFinal:""},empty());assert.equal(r.state,"parcial");assert.equal(r.segments,undefined);assert.equal(r.clearPending,false);
});

test("a pending word is not satisfied by a substring of another word",()=>{
 const s={id:"s",texto:"Sigue también",estado:"provisional_asr" as const};
 const r=transcriptionApplication(true,{...full,textoFinal:s.texto},{...empty(),text:s.texto+" bien",pending:"bien",segments:[s]});
 assert.equal(r.clearPending,false);assert.equal(r.segments,undefined);
});
test("a visible divergent preview not represented by current segments is retained",()=>{
 const s={id:"s",texto:"Vista anterior",estado:"provisional_asr" as const};
 const r=transcriptionApplication(true,{...full,textoFinal:"Vista diferente"},{...empty(),text:"Edición visible",segments:[s]});
 assert.equal(r.clearPending,false);assert.equal(r.segments,undefined);
});
test("late responses are rejected by the actual client when any captured source/view scope changes",async()=>{
 const {transcribeStoredSessionForOrigin}=await import("../../lib/client/authoritative-transcription");
 const part={parte:1,url:"https://example.invalid/a",bytes:12,sha256:"a".repeat(64),verificado:true};
 for(const cause of ["mode","manifest","edit"]){
  let source={mode:"cronica",inputMode:"ninguno",source:"audio_archivo",active:false,pending:0,parts:[part]};
  let view={...empty(),text:"Texto protegido",editing:false,editEpoch:1};
  const sk=transcriptionSourceKey(source),vk=transcriptionViewKey(view);
  let calls=0;
  const response=await transcribeStoredSessionForOrigin("session-1",view.text,{gate:{mode:"legacy"},currentOrigin:"https://example.invalid",isCurrent:()=>transcriptionSourceKey(source)===sk&&transcriptionViewKey(view)===vk,fetchImpl:async()=>{
    calls++;if(cause==="mode")source={...source,mode:"dictado"};if(cause==="manifest")source={...source,parts:[{...part,sha256:"b".repeat(64)}]};if(cause==="edit")view={...view,editEpoch:3};
    return Response.json(full);
  }});
  assert.equal(calls,1);assert.equal(response.status,409);assert.equal(response.ok,false);assert.equal(transcriptionApplication(response.ok,response.data,view).segments,undefined);
 }
});
