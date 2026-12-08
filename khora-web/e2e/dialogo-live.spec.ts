import { test, expect, type Request as PlaywrightRequest } from "@playwright/test";
import { createHash } from "node:crypto";

const owner="synthetic-dialogue-owner@example.invalid";
test("Debugging abre diálogo en vivo con micrófono implícito y organización bloqueada",async({page})=>{
  await page.route("**/api/dictado/checkpoint**",async(route)=>{
    const request=route.request();
    if(request.method()==="GET"){
      const url=new URL(request.url());
      return route.fulfill({json:url.searchParams.has("bootstrap")?{owner}:{owner,items:[],recovery:null}});
    }
    const body=request.postDataJSON();
    return route.fulfill({json:{ok:true,sessionId:body.sessionId,revisionId:body.revisionId,sha256:createHash("sha256").update(body.texto+(body.parcial?"\n\n"+body.parcial:""),"utf8").digest("hex")}});
  });
  await page.goto("/sistema/ingreso?modo=dictado");
  await expect(page.getByRole("heading",{name:"Ingreso",exact:true})).toBeVisible();
  await expect(page.getByRole("button",{name:"Iniciar dictado",exact:true})).toBeVisible();
  await page.getByRole("button",{name:"Debugging",exact:true}).click();
  await expect(page.getByRole("group",{name:"Debugging",exact:true})).toBeVisible();
  const organizer=page.getByRole("checkbox",{name:"Organizar como diálogo"});
  await expect(organizer).toBeChecked();
  await expect(organizer).toBeDisabled();
  await expect(page.getByRole("button",{name:"Iniciar dictado",exact:true})).toBeVisible();
  await expect(page.getByLabel("Texto de la captura")).toBeEditable();
  await expect(page.getByRole("checkbox")).toHaveCount(1);
  const maya=page.getByRole("link",{name:"Abrir Maya",exact:true});
  await expect(maya).toBeVisible();
  await expect(maya).toHaveAttribute("href","https://app.sesame.com/");
  await expect(maya).toHaveAttribute("target","_blank");
  await expect(maya).toHaveAttribute("rel","noopener noreferrer");
  await expect(page.getByRole("link",{name:"Abrir Maya",exact:true})).toHaveCount(1);
  await expect(page.getByRole("button",{name:"Iniciar dictado",exact:true})).toBeEnabled();
  await expect(page.getByRole("group",{name:"Audio de ambas fuentes"})).toHaveCount(0);
});

/** Real WebAudio, AudioWorklet, MediaRecorder and IndexedDB; synthetic signals and mocked
 * API/provider. No microphone, external Maya tab, external quota or production data. */
test("Diálogo: dos señales sintéticas independientes y drenaje ASR antes del sello",async({page})=>{
  test.setTimeout(90_000);
  const snapshots:Array<any>=[],uploads:Array<{source:string;part:number;bytes:number;sha:string}>=[];
  const windows:Array<{source:string;sequence:number;state:string;hz:number;bytes:number;sessionId:string}>=[];
  let fallbackCalls=0,chromeRelease:()=>void=()=>{};
  const holdChrome=new Promise<void>(resolve=>{chromeRelease=resolve;});
  let held=false;
  await page.addInitScript(()=>{
    const tones:MediaStream[]=[];
    const source=async(frequency:number)=>{
      const context=new AudioContext();
      const oscillator=context.createOscillator(),destination=context.createMediaStreamDestination();
      oscillator.frequency.value=frequency;oscillator.connect(destination);oscillator.start();
      await context.resume();
      tones.push(destination.stream);
      return destination.stream;
    };
    Object.defineProperty(navigator.mediaDevices,"getDisplayMedia",{configurable:true,value:()=>source(880)});
    Object.defineProperty(navigator.mediaDevices,"getUserMedia",{configurable:true,value:()=>source(440)});
    Object.defineProperty(window,"__dialogoSyntheticStreams",{value:tones});
  });
  const readMultipart=async(req:PlaywrightRequest)=>{
    const buffer=req.postDataBuffer();if(!buffer)throw Error("missing test multipart");
    return new Request("http://synthetic.invalid",{method:"POST",headers:{"content-type":req.headers()["content-type"]},body:new Uint8Array(buffer)}).formData();
  };
  await page.route("**/api/dictado/checkpoint**",async route=>{
    const req=route.request();
    if(req.method()==="GET"){
      const url=new URL(req.url());
      return route.fulfill({json:url.searchParams.has("bootstrap")?{owner}:{owner,items:[],recovery:null}});
    }
    const s=req.postDataJSON();snapshots.push(s);
    return route.fulfill({json:{ok:true,sessionId:s.sessionId,revisionId:s.revisionId,sha256:createHash("sha256").update(s.texto+(s.parcial?"\n\n"+s.parcial:""),"utf8").digest("hex")}});
  });
  await page.route("**/api/audio",async route=>{
    const form=await readMultipart(route.request()),file=form.get("audio");if(!(file instanceof Blob))throw Error("missing test original");
    const bytes=Buffer.from(await file.arrayBuffer()),sha=createHash("sha256").update(bytes).digest("hex");
    const source=String(form.get("fuenteAudio")),part=Number(form.get("parte"));
    uploads.push({source,part,bytes:bytes.length,sha});
    return route.fulfill({json:{verificado:true,sha256:sha,bytes:bytes.length,url:"https://synthetic.invalid/original-"+part}});
  });
  await page.route("**/api/transcribir/dialogo",async route=>{
    fallbackCalls++;
    return route.fulfill({json:{exito:false,turnos:[]}});
  });
  await page.route("**/api/transcribir/dialogo/segmento",async route=>{
    const form=await readMultipart(route.request()),file=form.get("audio");if(!(file instanceof Blob))throw Error("missing test WAV");
    const source=String(form.get("fuente")),sequence=Number(form.get("sequence")),sessionId=String(form.get("sessionId"));
    const wav=Buffer.from(await file.arrayBuffer()),start=Number(form.get("startMs")),end=Number(form.get("endMs"));
    const state=snapshots.filter(s=>s.sessionId===sessionId).at(-1)?.dialogo?.estado;
    let hz=0;
    if(sequence===1){
      // Count upward zero crossings over a one-second interior region (ignore startup).
      for(let i=44+3200*2;i<44+(3200+16000)*2;i+=2){
        if(wav.readInt16LE(i-2)<=0&&wav.readInt16LE(i)>0)hz++;
      }
    }
    windows.push({source,sequence,state,hz,bytes:wav.length,sessionId});
    if(source==="chrome_tab"&&sequence===1&&!held){held=true;await holdChrome;}
    return route.fulfill({json:{fuente:source,sequence,segmentos:sequence===1?[{start_ms:start,end_ms:Math.min(end,start+1000),texto:source==="microphone"?"Operador sintético":"Respuesta sintética Chrome"}]:[]}});
  });
  try{
    await page.goto("/sistema/ingreso?modo=dialogo");
    const begin=page.getByRole("button",{name:"Iniciar dictado",exact:true}),stop=page.getByRole("button",{name:"Detener dictado",exact:true});
    await expect(begin).toBeEnabled();
    await begin.click();await expect(stop).toBeVisible();
    await expect.poll(()=>windows.some(w=>w.source==="chrome_tab"&&w.sequence===1),{timeout:25_000}).toBe(true);
    await expect(page.getByLabel("Texto de la captura")).toHaveValue(/Operador sintético/);
    await expect(page.getByLabel("Texto de la captura")).not.toHaveValue(/Respuesta sintética Chrome/);
    const mic=windows.find(w=>w.source==="microphone"&&w.sequence===1)!,tab=windows.find(w=>w.source==="chrome_tab"&&w.sequence===1)!;
    expect(mic.sessionId).toBe(tab.sessionId);
    expect(mic.bytes).toBe(208044);expect(tab.bytes).toBe(208044);
    expect(mic.hz).toBeGreaterThan(400);expect(mic.hz).toBeLessThan(480);
    expect(tab.hz).toBeGreaterThan(800);expect(tab.hz).toBeLessThan(960);
    expect(["preparando","grabando"]).toContain(mic.state);expect(["preparando","grabando"]).toContain(tab.state);
    await stop.click();
    await expect(page.getByText("Terminando y conservando audio…",{exact:true})).toBeVisible();
    expect(snapshots.filter(s=>s.sessionId===mic.sessionId).every(s=>["preparando","grabando"].includes(s.dialogo.estado))).toBe(true);
    chromeRelease();
    await expect(page.getByLabel("Texto de la captura")).toHaveValue(/Salida Chrome: Respuesta sintética Chrome/,{timeout:35_000});
    await expect.poll(()=>snapshots.filter(s=>s.sessionId===mic.sessionId).at(-1)?.dialogo?.estado,{timeout:35_000}).toBe("detenido");
    await expect(page.getByRole("button",{name:"Archivar como volcado",exact:true})).toBeEnabled();
    const final=snapshots.filter(s=>s.sessionId===mic.sessionId).at(-1);
    expect(final.dialogo.segmentosRaw.some((x:any)=>x.fuente==="microphone"&&x.texto==="Operador sintético")).toBe(true);
    expect(final.dialogo.segmentosRaw.some((x:any)=>x.fuente==="chrome_tab"&&x.texto==="Respuesta sintética Chrome")).toBe(true);
    expect(new Set(uploads.map(p=>p.source))).toEqual(new Set(["microphone","chrome_tab"]));
    expect(final.audioPartes.length).toBe(uploads.length);expect(final.dialogo.partesEsperadas).toBe(uploads.length);
    expect(uploads.every(p=>p.bytes>0&&/^[a-f0-9]{64}$/.test(p.sha))).toBe(true);
    expect(windows.every(w=>w.sessionId===mic.sessionId&&["preparando","grabando"].includes(w.state))).toBe(true);
    expect(fallbackCalls).toBe(0);
    const local=await page.evaluate(()=>new Promise<{audio:number;encrypted:boolean}>((resolve,reject)=>{
      const op=indexedDB.open("khora-custodia-v1");
      op.onerror=()=>reject(op.error);
      op.onsuccess=()=>{const db=op.result,req=db.transaction("records").objectStore("records").getAll();
        req.onerror=()=>{db.close();reject(req.error);};
        req.onsuccess=()=>{const rows=req.result;resolve({audio:rows.filter(x=>x.kind==="audio").length,encrypted:rows.every(x=>x.data instanceof ArrayBuffer&&!x.blob&&!x.texto)});db.close();};
      };
    }));
    expect(local.audio).toBe(uploads.length);expect(local.encrypted).toBe(true);
    expect(await page.evaluate(()=>((window as any).__dialogoSyntheticStreams as MediaStream[]).every(s=>s.getTracks().every(t=>t.readyState==="ended")))).toBe(true);
  }finally{chromeRelease();}
});
