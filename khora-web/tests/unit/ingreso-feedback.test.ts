import test from "node:test";
import assert from "node:assert/strict";
import { recordSchema } from "../../lib/contracts/dictado-experience.js";
import { encodeIngresoFeedback,decodeIngresoFeedback,makeIngresoRecord,ingresoCorpus,manualLevel,feedbackSnapshot,FEEDBACK_LABELS,type IngresoFeedback } from "../../lib/contracts/ingreso-feedback.js";
const session="10dc7a9e-563c-4bd2-84a6-9e68f67c21fb",id="d3f2357e-2364-44cf-973f-f7f2b24643ab";
const base:IngresoFeedback={v:1,target:"lugar",mode:"cronica",snapshot:"a".repeat(64),linked:true,auto:0,provisional:false,manual:3,excerpt:"Estoy en la biblioteca",comment:"La automatización no reconoció el lugar"};
test("feedback scoped, encrypted existing comment contract, valid and reversible",()=>{
  const record=makeIngresoRecord(id,session,null,base);
  assert.equal(recordSchema.safeParse(record).success,true);
  assert.deepEqual(decodeIngresoFeedback(record.data.kind==="feedback"?record.data.comment:""),base);
  const rows=ingresoCorpus([record,record]);
  assert.equal(rows.length,1);
  assert.equal(manualLevel(rows,session,base.snapshot!,"lugar"),3);
  assert.equal(manualLevel(rows,session,"b".repeat(64),"lugar"),null);
  assert.equal(manualLevel(rows,"different",base.snapshot!,"lugar"),null);
  assert.equal(manualLevel(rows,session,base.snapshot!,"momento"),null);
  const newest=makeIngresoRecord("6dd03f1a-92cd-41c2-a83b-469e20ca8ef5",session,null,{...base,manual:0,comment:""});
  assert.equal(manualLevel(ingresoCorpus([newest,record]),session,base.snapshot!,"lugar"),0);
});
test("reject malformed, false linkage, blank reports and oversize payload",()=>{
  assert.equal(decodeIngresoFeedback("plain comment"),null);
  assert.equal(decodeIngresoFeedback("KHORA_INGRESO_FEEDBACK_V1\n{bad}"),null);
  assert.throws(()=>encodeIngresoFeedback({...base,linked:false}));
  assert.throws(()=>encodeIngresoFeedback({...base,snapshot:null}));
  assert.throws(()=>encodeIngresoFeedback({...base,target:"titulo"}));
  assert.throws(()=>encodeIngresoFeedback({...base,manual:null,comment:""}));
  assert.throws(()=>encodeIngresoFeedback({...base,comment:"x".repeat(501)}));
  assert.throws(()=>encodeIngresoFeedback({...base,comment:'"'.repeat(500)}));
});
test("all thirteen contextual scopes, explicit excerpt and stable revision digest",async()=>{
  assert.equal(Object.keys(FEEDBACK_LABELS).length,13);
  const p={...base,target:"titulo" as const,manual:null,auto:null,excerpt:"",comment:"El título no refleja el contenido"};
  const r=makeIngresoRecord(id,session,null,p);
  assert.equal(recordSchema.safeParse(r).success,true);
  assert.equal(ingresoCorpus([r])[0].feedback.excerpt,"");
  assert.notEqual(await feedbackSnapshot("A","B","cronica"),await feedbackSnapshot("A!","B","cronica"));
  assert.equal(await feedbackSnapshot("A","B","cronica"),await feedbackSnapshot("A","B","cronica"));
});

test("Verbatim OCP feedback retains its own mode without changing the 13 anchors",()=>{
  const value:IngresoFeedback={...base,target:"texto",mode:"verbatim_ocp",auto:null,manual:null,provisional:false,comment:"Conserva las palabras literales",excerpt:""};
  const record=makeIngresoRecord(id,session,null,value);
  assert.deepEqual(ingresoCorpus([record])[0].feedback,value);
});
