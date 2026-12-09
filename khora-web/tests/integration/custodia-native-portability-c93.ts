/** Synthetic native PostgreSQL portability proof. Never accepts a remote DB. */
import assert from 'node:assert/strict';
import { readFile,writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { NextRequest } from 'next/server';
import { getDb } from '../../lib/server/neon';
import { POST,GET } from '../../app/api/dictado/checkpoint/route';
import { cifrarBytes,descifrarBytes,descifrarTexto } from '../../lib/server/cripto';

const mode=process.argv[2], file=process.argv[3], object=process.argv[4];
const source=mode==='seed'||mode==='audit-source';
assert.ok(source||mode==='restore','invalid phase');
const expectedUrl='postgresql://custodia_ci:custodia_ci@localhost:'+(source?'5432/custodia_source':'5433/custodia_target');
assert.equal(process.env.DATABASE_URL,expectedUrl,'loopback fixture only');
assert.equal(process.env.PLAYWRIGHT_TEST_RUN,'1');
assert.equal(process.env.X_KHORA_KEY,'deadbeef'.repeat(8),'synthetic key only');
assert.ok(file&&object);
const db=getDb(), sessionId='00000000-0000-4000-8000-000000000931', foreign='00000000-0000-4000-8000-000000000932';
const rev=(n:number)=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const audio=Buffer.from('KHORA C93 synthetic object only\n');
const sha=(b:Buffer|string)=>createHash('sha256').update(b).digest('hex');
const part={parte:1,bytes:audio.length,sha256:sha(audio),verificado:true};
const draft={sessionId,revisionId:rev(1),clientAt:100,texto:'C93 texto íntegro: áéíóú 😀',parcial:'parcial',titulo:'Prueba sintética',fuenteEntrada:'microfono',duracionSeg:5,audioPartes:[] as typeof part[]};
const latest={...draft,revisionId:rev(3),clientAt:300,texto:'C93 último estado exacto 😀',audioPartes:[part],corteAudio:{hastaParte:1,finMs:5000}};
const origin='http://localhost';
const post=(body:unknown)=>POST(new NextRequest(origin+'/api/dictado/checkpoint',{method:'POST',body:JSON.stringify(body),headers:{origin,'content-type':'application/json'}}));
const get=(q:string)=>GET(new NextRequest(origin+'/api/dictado/checkpoint'+q));
async function migration(){
 const base=await readFile('lib/server/volcados.ts','utf8');
 const ddl=base.match(/"(CREATE TABLE IF NOT EXISTS volcado \([^\n]+?)"\.replace/)?.[1];assert.ok(ddl);
 const code=await readFile('lib/server/dictado.ts','utf8');
 const schema=code.match(/const SESSION_TABLES_SQL = \x60([\s\S]*?)\x60;/)?.[1];assert.ok(schema);
 const alters=code.match(/const ALTERS = \[([\s\S]*?)\];/)?.[1];assert.ok(alters);
 const c=await db.connect();
 try{await c.query('BEGIN');await c.query(ddl.replace('(%ARCHIVADO%)',"'archivado'"));await c.query(schema);
 for(const m of alters.matchAll(/"([^"]+)"/g))await c.query(m[1]);
 for(const f of ['030_custodia_continua.sql','031_custodia_reconciliacion.sql','036_checkpoint_vigente.sql'])await c.query(await readFile('db/migrations/'+f,'utf8'));
 await c.query('COMMIT');}catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}
}
async function fingerprint(){
 const c=await db.connect();
 try{
 await c.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');await c.query("SET LOCAL TIME ZONE 'UTC'");
 const tables=(await c.query("SELECT tablename FROM pg_tables WHERE schemaname='public' ORDER BY tablename")).rows;
 const out=[];
 for(const {tablename} of tables){
 assert.match(tablename,/^[a-z_][a-z_0-9]*$/);
 const r=await c.query('SELECT count(*)::int AS n, encode(sha256(convert_to(coalesce(string_agg(d,\'\' ORDER BY d),\'\'),\'UTF8\')),\'hex\') AS h FROM (SELECT encode(sha256(convert_to(to_jsonb(t)::text,\'UTF8\')),\'hex\') AS d FROM public."'+tablename+'" t) x');
 out.push({table:tablename,...r.rows[0]});
 }
 const constraints=(await c.query("SELECT conname,pg_get_constraintdef(oid) AS definition FROM pg_constraint WHERE conrelid='public.dictado_checkpoint'::regclass ORDER BY conname")).rows;
 const triggers=(await c.query("SELECT tgname,pg_get_triggerdef(oid) AS definition,tgenabled FROM pg_trigger WHERE tgrelid='public.dictado_checkpoint'::regclass AND NOT tgisinternal ORDER BY tgname")).rows;
 assert.equal(triggers.length,2);assert.ok(triggers.every(t=>t.tgenabled==='O'));assert.ok(constraints.some(c=>c.conname==='dictado_checkpoint_one_per_session'&&c.definition.includes('DEFERRABLE INITIALLY DEFERRED')));
 await c.query('COMMIT');return {tables:out,constraints,triggers};
 }catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}
}
async function checkLatest(){
 const rows=(await db.query('SELECT revision_id,texto,snapshot,sha256 FROM dictado_checkpoint WHERE session_id=$1',[sessionId])).rows;
 assert.equal(rows.length,1);assert.equal(rows[0].revision_id,latest.revisionId);
 assert.ok(rows[0].texto.startsWith('khc1.'));assert.equal(descifrarTexto(rows[0].texto),latest.texto+'\n\n'+latest.parcial);assert.equal(rows[0].sha256,sha(latest.texto+'\n\n'+latest.parcial));
 const res=await get('?sessionId='+sessionId);assert.equal(res.status,200);const result=await res.json();assert.equal(result.owner,'test@example.com');assert.equal(result.recovery.texto,latest.texto);assert.equal(result.recovery.parcial,latest.parcial);assert.equal(result.recovery.audioPartes.length,1);assert.equal(result.recovery.audioPartes[0].sha256,part.sha256);
 assert.equal((await get('?revisions=1&sessionId='+foreign)).status,404);
 return rows[0];
}
async function run(){
 const dbname=(await db.query('SELECT current_database() AS db,version() AS version')).rows[0];assert.equal(dbname.db,source?'custodia_source':'custodia_target');
 if(mode==='seed'){
 assert.equal((await db.query("SELECT count(*)::int AS n FROM pg_tables WHERE schemaname='public'")).rows[0].n,0);
 await migration();
 assert.equal((await post(draft)).status,200);
 await writeFile(object,cifrarBytes(audio),{flag:'wx'});
 await db.query("INSERT INTO dictado_audio_parte(session_id,part_index,blob_url,bytes,sha256,fuente_audio,mime_type,estado,start_ms,end_ms,duracion_ms,estado_verificacion) VALUES($1,1,'https://synthetic.invalid/c93-object',$2,$3,'microphone','audio/webm','almacenado',0,5000,5000,'verificado')",[sessionId,part.bytes,part.sha256]);
 const races=await Promise.all([post({...latest,revisionId:rev(2),clientAt:200,texto:'intermedio'}),post(latest)]);
 assert.ok([200,409].includes(races[0].status));assert.equal(races[1].status,200);
 await db.query("INSERT INTO dictado_session(session_id,custodia_owner) VALUES($1,'other@example.com')",[foreign]);
 await checkLatest();
 const manifest=await fingerprint();await writeFile(file,JSON.stringify(manifest),{flag:'wx'});
 console.log(JSON.stringify({phase:mode,status:'PASS',nativePostgres:dbname.version,tableCount:manifest.tables.length,concurrentWrites:races.map(r=>r.status),manifestSha256:sha(JSON.stringify(manifest)),objectSha256:sha(await readFile(object))}));
 }else{
 const expected=JSON.parse(await readFile(file,'utf8'));const observed=await fingerprint();assert.deepEqual(observed,expected,'dump/restore rowsets, constraints, triggers');
 const row=await checkLatest();const cipher=await readFile(object);assert.deepEqual(descifrarBytes(cipher),audio);
 if(mode==='restore'){
  const k=process.env.X_KHORA_KEY;process.env.X_KHORA_KEY='wrong-key-for-c93-synthetic-only';
  try{assert.throws(()=>descifrarTexto(row.texto));assert.throws(()=>descifrarBytes(cipher));}finally{process.env.X_KHORA_KEY=k;}
  assert.equal((await post({...latest,revisionId:rev(4),clientAt:299})).status,409);
  assert.equal((await post(latest)).status,200);
  const successor={...latest,revisionId:rev(5),clientAt:500,texto:'C93 después de restaurar'};
  assert.equal((await post(successor)).status,200);
  const r=(await db.query('SELECT revision_id,texto FROM dictado_checkpoint WHERE session_id=$1',[sessionId])).rows;
  assert.equal(r.length,1);assert.equal(r[0].revision_id,successor.revisionId);assert.equal(descifrarTexto(r[0].texto),successor.texto+'\n\n'+successor.parcial);
 }
 console.log(JSON.stringify({phase:mode,status:'PASS',nativePostgres:dbname.version,tableCount:observed.tables.length,manifestSha256:sha(JSON.stringify(observed)),objectSha256:sha(cipher),newWriter:mode==='restore'}));
 }
}
run().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>db.end());
