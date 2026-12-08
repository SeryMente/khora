/** Local-only real Chromium + IndexedDB + synthetic microphone custody test.
 * Run: node --import tsx tests/browser/custodia-local.mjs
 * No login, production API, Blob, PostgreSQL or physical microphone is exercised.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import http from 'node:http';
import ts from 'typescript';
import { chromium } from 'playwright';
import { convertirAudioMp3, agruparPartesAudio } from '../../lib/server/audio-mp3.ts';
const source = await fs.readFile(new URL('../../lib/client/custodia-local.ts',import.meta.url),'utf8');
const js=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ES2022}}).outputText;
const server=http.createServer((req,res)=>{res.setHeader('Cache-Control','no-store');res.setHeader('Content-Type',req.url==='/store.js'?'text/javascript':'text/html');res.end(req.url==='/store.js'?js:'<!doctype html><title>Custodia local — aislada</title>');});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
let browser;let checks=0;
try {
 browser=await chromium.launch({headless:true,args:['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream']});
 const context=await browser.newContext({permissions:['microphone']});
 const page=await context.newPage();const url=`http://127.0.0.1:${server.address().port}`;
 await page.goto(url);
 const snapshot={sessionId:'11111111-1111-4111-8111-111111111111',revisionId:'22222222-2222-4222-8222-222222222222',clientAt:Date.now(),texto:'Texto manual único — áéíóú',parcial:'provisional',titulo:'Prueba sintética',fuenteEntrada:'texto',duracionSeg:0,audioPartes:[]};
 await page.evaluate(async s=>{const m=await import('/store.js');await m.guardarSnapshotLocal('owner-A',s);},snapshot);
 await page.reload();
 assert.deepEqual(await page.evaluate(async()=>{const m=await import('/store.js');return (await m.recuperarLocal('owner-A')).snapshots[0];}),snapshot);checks++;
 assert.equal(await page.evaluate(async()=>{const m=await import('/store.js');return (await m.recuperarLocal('owner-B')).snapshots.length;}),0);checks++;
 assert.equal(await page.evaluate(async text=>{const db=await new Promise((ok,no)=>{const r=indexedDB.open('khora-custodia-v1');r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error);});try{return await new Promise((ok,no)=>{const r=db.transaction('records').objectStore('records').getAll();r.onsuccess=()=>ok(JSON.stringify(r.result).includes(text));r.onerror=()=>no(r.error);});}finally{db.close();}},snapshot.texto),false);checks++;
 const second=await context.newPage();await second.goto(url);
 await Promise.all([page,second].map((p,i)=>p.evaluate(async i=>{const m=await import('/store.js');await m.guardarSnapshotLocal('racing-owner',{sessionId:'race-'+i,revisionId:'revision-'+i,clientAt:Date.now(),texto:'race-'+i,parcial:'',titulo:'',fuenteEntrada:'texto',duracionSeg:0,audioPartes:[]});},i)));
 assert.equal(await page.evaluate(async()=>{const m=await import('/store.js');return (await m.recuperarLocal('racing-owner')).snapshots.length;}),2);checks++;
 // Native IndexedDB regression: growing microphone snapshots are monotonic,
 // fixed parts cannot be replaced, and only an exact receipt can retire a copy.
 const protection=await page.evaluate(async()=>{
  const m=await import('/store.js'),o='integrity-fixture',sid='part-session';
  const put=(v,growing=false)=>m.guardarAudioLocal(o,sid,1,new Blob([v],{type:'audio/webm'}),{},growing);
  const reject=async f=>{try{await f();return false;}catch{return true;}};
  const digest=async v=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(v))),b=>b.toString(16).padStart(2,'0')).join('');
  await put('prefix',true);await put('prefix tail',true);
  const conflict=await reject(()=>put('other bytes',true));
  const shorter=await reject(()=>put('prefix',true));
  const wrongAck=await reject(async()=>m.confirmarAudioLocal(o,sid,1,await digest('prefix')));
  const missingAck=await reject(()=>m.confirmarAudioLocal(o,sid,1));
  const retained=await (await m.recuperarLocal(o)).audios[0].blob.text();
  await m.confirmarAudioLocal(o,sid,1,await digest('prefix tail'));
  return {conflict,shorter,wrongAck,missingAck,retained,remaining:(await m.recuperarLocal(o)).audios.length};
 });
 assert.deepEqual(protection,{conflict:true,shorter:true,wrongAck:true,missingAck:true,retained:'prefix tail',remaining:0});checks++;
 const contenders=await Promise.allSettled([page,second].map((p,i)=>p.evaluate(async i=>{const m=await import('/store.js');await m.guardarAudioLocal('part-race','same-part',1,new Blob(['racer-'+i]),{});},i)));
 assert.equal(contenders.filter(r=>r.status==='fulfilled').length,1);checks++;
 assert.equal(await page.evaluate(async()=>{const m=await import('/store.js');return (await m.recuperarLocal('part-race')).audios[0].blob.text();}),contenders[0].status==='fulfilled'?'racer-0':'racer-1');checks++;
 // Synthetic records in a fresh Playwright context only; never the operator's profile.
 const recovery=await page.evaluate(async()=>{
  const m=await import('/store.js'), owner='recovery-fixture';
  const change=async(store,key,fn)=>{
   const db=await new Promise((ok,no)=>{const r=indexedDB.open('khora-custodia-v1');r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error);});
   try{await new Promise((ok,no)=>{const t=db.transaction(store,'readwrite'),s=t.objectStore(store),r=s.get(key);r.onsuccess=()=>{const v=fn(r.result);if(v===undefined)s.delete(key);else s.put(v,key);};t.oncomplete=ok;t.onabort=()=>no(t.error);});}finally{db.close();}
  };
  const reject=async f=>{try{await f();return false;}catch{return true;}};
  await m.guardarAudioLocal(owner,'damaged',1,new Blob(['damaged']),{});
  await m.guardarAudioLocal(owner,'healthy',1,new Blob(['healthy']),{});
  await change('records',owner+':audio:damaged:1',r=>{new Uint8Array(r.data)[0]^=1;return r;});
  const inv=await m.recuperarLocal(owner,{permitirParcial:true});
  const healthy=await m.recuperarLocal(owner,{sessionId:'healthy'});
  const blockedDamaged=await reject(()=>m.recuperarLocal(owner,{sessionId:'damaged'}));
  const keyOwner='missing-key-fixture';
  await m.guardarAudioLocal(keyOwner,'old',1,new Blob(['original']),{});
  await change('keys',keyOwner,()=>undefined);
  const blockedWrite=await reject(()=>m.guardarAudioLocal(keyOwner,'new',1,new Blob(['new']),{}));
  const noKey=await m.recuperarLocal(keyOwner,{permitirParcial:true});
  return {partial:inv.incidencias.length,readable:inv.audios.length,healthy:await healthy.audios[0].blob.text(),blockedDamaged,blockedWrite,keyIncidents:noKey.incidencias.map(i=>i.reason)};
 });
 assert.deepEqual(recovery,{partial:1,readable:1,healthy:'healthy',blockedDamaged:true,blockedWrite:true,keyIncidents:['local_key_unavailable']});checks++;
 const revisionRace=await Promise.allSettled([page,second].map((p,i)=>p.evaluate(async i=>{const m=await import('/store.js');await m.guardarSnapshotLocal('immutable-cut-fixture',{sessionId:'cut',revisionId:'fixed',clientAt:1,texto:'cut-'+i,parcial:'',titulo:'',fuenteEntrada:'texto',duracionSeg:0,audioPartes:[]},true);},i)));
 assert.equal(revisionRace.filter(r=>r.status==='fulfilled').length,1);checks++;
 assert.equal(await page.evaluate(async()=>{const m=await import('/store.js');return (await m.recuperarLocal('immutable-cut-fixture')).snapshots[0].texto;}),revisionRace[0].status==='fulfilled'?'cut-0':'cut-1');checks++;
 // Closure proof regressions on real IndexedDB with independently computed receipt hashes.
 const closeCases=await page.evaluate(async()=>{
  const m=await import('/store.js');
  const digest=async text=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text))),b=>b.toString(16).padStart(2,'0')).join('');
  const owner='closure-fixture',sessionId='closure-session';
  const original={sessionId,revisionId:'r1',clientAt:1,texto:'texto original',parcial:'parcial',titulo:'Título',fuenteEntrada:'texto',duracionSeg:0,audioPartes:[]};
  const proof=async snap=>({checkpoint:{owner,sessionId,revisionId:snap.revisionId,snapshotJson:JSON.stringify(snap),sha256:await digest(snap.texto+(snap.parcial?'\n\n'+snap.parcial:''))},archive:{id:'archive-fixture',sessionId,sha256:await digest(snap.texto)},archiveText:snap.texto});
  const p=await proof(original),partial={...original,texto:'',parcial:'solo parcial'};
  const cases=[
   ['no-proof',original,undefined,false],['exact',original,p,true],
   ['newer',{...original,revisionId:'r2',clientAt:2,texto:'texto posterior'},p,false],
   ['same-id-different-text',{...original,texto:'otro'},p,false],
   ['other-owner',original,{...p,checkpoint:{...p.checkpoint,owner:'other'}},false],
   ['wrong-checkpoint-digest',original,{...p,checkpoint:{...p.checkpoint,sha256:'a'.repeat(64)}},false],
   ['wrong-revision',original,{...p,checkpoint:{...p.checkpoint,revisionId:'wrong'}},false],
   ['wrong-archive-digest',original,{...p,archive:{...p.archive,sha256:'b'.repeat(64)}},false],
   ['wrong-session',original,{...p,archive:{...p.archive,sessionId:'other'}},false],
   ['changed-title',{...original,titulo:'otro'},p,false],['partial-only',partial,await proof(partial),true]
  ];
  const results=[];
  for(const [name,snap,receipt,want] of cases){
   await m.guardarSnapshotLocal(owner,snap);
   const removed=await m.cerrarSnapshotLocal(owner,sessionId,receipt);
   const rows=(await m.recuperarLocal(owner,{sessionId})).snapshots;
   results.push({name,pass:removed===want&&(want?rows.length===0:rows.length===1&&JSON.stringify(rows[0])===JSON.stringify(snap))});
  }
  return results;
 });
 assert.equal(closeCases.length,11);
 for(const result of closeCases){assert.equal(result.pass,true,result.name);checks++;}
 const captures=await page.evaluate(async()=>{
  const m=await import('/store.js'),recordings=[];
  for(let take=0;take<2;take++){
   const stream=await navigator.mediaDevices.getUserMedia({audio:true});const recorder=new MediaRecorder(stream);const chunks=[];
   recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};
   const stopped=new Promise((resolve,reject)=>{recorder.onstop=resolve;recorder.onerror=reject;});
   recorder.start(1000);await new Promise(resolve=>setTimeout(resolve,3100));recorder.stop();await stopped;stream.getTracks().forEach(t=>t.stop());
   for(const chunk of chunks){const part=recordings.length+1;await m.guardarAudioLocal('owner-A','audio-session',part,chunk,{upload:{fuenteAudio:'microphone'}});recordings.push(Array.from(new Uint8Array(await chunk.arrayBuffer())));}
  }
  return recordings;
 });
 await page.reload();
 const recovered=await page.evaluate(async()=>{const m=await import('/store.js');const r=await m.recuperarLocal('owner-A');return Promise.all(r.audios.sort((a,b)=>a.part-b.part).map(async a=>Array.from(new Uint8Array(await a.blob.arrayBuffer()))));});
 assert.deepEqual(recovered,captures);checks++;
 const groups=agruparPartesAudio(captures.map(b=>Buffer.from(b)));assert.equal(groups.length,2);checks++;
 const mp3=await convertirAudioMp3(groups);assert.ok(mp3.duracionSeg>5.5 && mp3.duracionSeg<7);assert.ok(mp3.bytes.length>100);checks++;
 const firstDigest=(await import('node:crypto')).createHash('sha256').update(Buffer.from(captures[0])).digest('hex');
 await page.evaluate(async ({digest,snapshot})=>{const m=await import('/store.js');await m.confirmarAudioLocal('owner-A','audio-session',1,digest);const owner='owner-A',sessionId=snapshot.sessionId;const checkpoint={owner,sessionId,revisionId:snapshot.revisionId,snapshotJson:JSON.stringify(snapshot),sha256:await m.sha256TextoLocal(snapshot.texto+"\n\n"+snapshot.parcial)};const archive={id:"synthetic-archive",sessionId,sha256:await m.sha256TextoLocal(snapshot.texto)};if(!await m.cerrarSnapshotLocal(owner,sessionId,{checkpoint,archive,archiveText:snapshot.texto}))throw Error("exact_snapshot_cleanup_failed");},{digest:firstDigest,snapshot});
 const remaining=await page.evaluate(async()=>{const m=await import('/store.js');const r=await m.recuperarLocal('owner-A');return {snapshots:r.snapshots.length,audios:r.audios.length};});
 assert.deepEqual(remaining,{snapshots:0,audios:captures.length-1});checks++;
 console.log(JSON.stringify({status:'PASS',checks,synthetic:true,realIndexedDB:true,recordings:groups.length,parts:captures.length,mp3Seconds:mp3.duracionSeg,productionServices:false}));
 await context.close();
} finally {if(browser)await browser.close();await new Promise(resolve=>server.close(resolve));}
