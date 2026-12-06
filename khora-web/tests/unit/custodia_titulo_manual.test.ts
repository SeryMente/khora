import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";

// Real route declarations, isolated HTTP/auth/DB/AI boundaries. No external data.
const owner="owner@example.invalid", other="other@example.invalid";
function fixture() {
  let email: string | null=owner, fail=false, duringGeneration:(()=>Promise<void>)|null=null;
  const entries = new Map([
    ["entry-a",{id:"entry-a",usuario:owner,titulo:null as string|null,folio:1,texto:"original a",sha256:"original hash",audio:"original audio",version:4}],
    ["entry-b",{id:"entry-b",usuario:other,titulo:"Otro",folio:2,texto:"original b",sha256:"other hash",audio:"other audio",version:7}],
  ]);
  const incidents=new Map([["entry-a",{type:"titulo_ausente",state:"abierto"}]]);
  const audit:any[]=[];
  const queries:any[]=[];
  let aiCalls=0, decryptCalls=0;
  const source=readFileSync("app/api/dictado-archivo/titulo/route.ts","utf8");
  const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},reportDiagnostics:true});
  assert.equal(js.diagnostics?.filter(d=>d.category===ts.DiagnosticCategory.Error).length,0);
  const db={query:async(sql:string,params:any[])=>{
    queries.push({sql,params});
    if(fail)throw Error("fixture failure");
    if(sql.startsWith("SELECT folio")){
      assert.match(sql,/WHERE id::text=\$1 AND usuario=\$2/);
      const row=entries.get(params[0]);
      return {rows:row&&row.usuario===params[1]?[{folio:row.folio,titulo:row.titulo,texto:params[2]?row.texto:null}]:[]};
    }
    assert.match(sql,/UPDATE volcado SET titulo=\$2 WHERE id::text=\$1 AND usuario=\$3/);
    assert.match(sql,/titulo IS NOT DISTINCT FROM \$5::text/);
    assert.match(sql,/i.tipo='titulo_ausente'/);
    assert.match(sql,/INSERT INTO volcado_incidente_auditoria/);
    assert.doesNotMatch(sql,/SET\s+(texto|sha256|audio|version)\b/i);
    const [id,title,user,manual,prior,code]=params;
    const row=entries.get(id);
    if(!row||row.usuario!==user||(!manual&&row.titulo!==prior))return {rows:[]};
    row.titulo=title;
    const incident=incidents.get(id);
    if(incident?.state==="abierto") {incident.state="resuelto";audit.push({id,code});}
    return {rows:[{id,titulo:title}]};
  }};
  const module={exports:{} as Record<string,(r:Request)=>Promise<Response>>};
  const mocks:Record<string,unknown>={
    "next/server":{NextResponse:Response},
    "@/auth":{auth:async()=>email?{user:{email}}:null},
    "@/lib/server/neon":{getDb:()=>db},
    "@/lib/server/cripto":{descifrarTexto:(s:string)=>{decryptCalls++;return s;}},
    "@/lib/server/titulos":{generarTituloConGarantia:async()=>{aiCalls++;if(duringGeneration)await duringGeneration();return {title:"Título IA",nivel:"ia"};}},
  };
  new Function("require","module","exports",js.outputText)((name:string)=>{assert.ok(Object.hasOwn(mocks,name),name);return mocks[name];},module,module.exports);
  const call=(method:"PATCH"|"POST",body:unknown)=>module.exports[method](new Request("https://fixture.invalid/api/dictado-archivo/titulo",{method,body:JSON.stringify(body),headers:{"Content-Type":"application/json"}}));
  return {call,entries,incidents,audit,queries,stats:()=>({aiCalls,decryptCalls}),setEmail:(v:string|null)=>{email=v;},fail:()=>{fail=true;},onGenerate:(fn:()=>Promise<void>)=>{duringGeneration=fn;}};
}
test("manual title authenticates before any database access",async()=>{const f=fixture();f.setEmail(null);assert.equal((await f.call("PATCH",{id:"entry-a",titulo:"X"})).status,401);assert.equal(f.queries.length,0);});
test("manual title validates empty, whitespace, non-string and >500 character input",async()=>{const f=fixture();for(const body of [{id:"entry-a",titulo:""},{id:"entry-a",titulo:"   "},{id:"entry-a",titulo:7},{id:"entry-a",titulo:"x".repeat(501)},{titulo:"x"}])assert.equal((await f.call("PATCH",body)).status,400);assert.equal(f.queries.length,0);});
test("manual title is owner scoped and has no AI dependency",async()=>{const f=fixture();const r=await f.call("PATCH",{id:"entry-b",titulo:"Ajeno"});assert.equal(r.status,404);assert.equal(f.entries.get("entry-b")?.titulo,"Otro");assert.deepEqual(f.stats(),{aiCalls:0,decryptCalls:0});});
test("manual title saves exact trimmed Unicode and preserves all original fields",async()=>{const f=fixture();const before={...f.entries.get("entry-a")};const r=await f.call("PATCH",{id:"entry-a",titulo:"  Mi crónica ñ  "});assert.equal(r.status,200);assert.deepEqual(await r.json(),{id:"entry-a",title:"Mi crónica ñ"});assert.deepEqual(f.entries.get("entry-a"),{...before,titulo:"Mi crónica ñ"});assert.deepEqual(f.stats(),{aiCalls:0,decryptCalls:0});assert.deepEqual(f.audit,[{id:"entry-a",code:"titulo_asignado_manualmente"}]);assert.equal(f.incidents.get("entry-a")?.state,"resuelto");});
test("repeated save does not duplicate incident audit",async()=>{const f=fixture();for(let n=0;n<2;n++)assert.equal((await f.call("PATCH",{id:"entry-a",titulo:"Manual"})).status,200);assert.equal(f.audit.length,1);});
test("database failure does not acknowledge a successful save",async()=>{const f=fixture();f.fail();const r=await f.call("PATCH",{id:"entry-a",titulo:"Manual"});assert.equal(r.status,500);assert.equal(f.entries.get("entry-a")?.titulo,null);assert.equal((await r.json()).error,"titulo_no_guardado");});
test("automatic generation begun before manual save cannot overwrite it",async()=>{const f=fixture();f.onGenerate(async()=>{assert.equal((await f.call("PATCH",{id:"entry-a",titulo:"Título humano"})).status,200);});assert.equal((await f.call("POST",{id:"entry-a"})).status,409);assert.equal(f.entries.get("entry-a")?.titulo,"Título humano");});
test("explicit generation remains available for owner",async()=>{const f=fixture();const r=await f.call("POST",{id:"entry-a"});assert.equal(r.status,200);assert.equal(f.entries.get("entry-a")?.titulo,"Título IA");assert.equal(f.stats().aiCalls,1);});
test("text-only generation used by Dictado retains contract without writes",async()=>{const f=fixture();const r=await f.call("POST",{texto:"fixture de dictado"});assert.equal(r.status,200);assert.equal(f.queries.length,0);assert.equal((await r.json()).title,"Título IA");});
test("automatic route rejects unrelated owner before generation",async()=>{const f=fixture();assert.equal((await f.call("POST",{id:"entry-b"})).status,404);assert.equal(f.stats().aiCalls,0);});
