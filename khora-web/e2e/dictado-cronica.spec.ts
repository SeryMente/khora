import { createHash } from "node:crypto";
import { test, expect } from "@playwright/test";

const owner = "synthetic-cronica-owner@example.invalid";
const textComplete = "Hoy a las 09:30, en el parque, al llegar, observé que estaba lloviendo y me sentí tranquila.";
const sha = (text: string) => createHash("sha256").update(text, "utf8").digest("hex");

async function openIngreso(page: any, archiveRequests: any[], checkpointSnapshots: any[]) {
  await page.route("**/api/dictado/checkpoint**", async (route: any) => {
    const request = route.request();
    if (request.method() === "GET") {
      const url = new URL(request.url());
      return route.fulfill({ json: url.searchParams.has("bootstrap") ? { owner } : { owner, items: [], recovery: null } });
    }
    const body = request.postDataJSON();
    checkpointSnapshots.push(body);
    return route.fulfill({ json: { ok: true, sessionId: body.sessionId, revisionId: body.revisionId, sha256: sha(body.texto+(body.parcial?"\n\n"+body.parcial:"")) } });
  });
  await page.route("**/api/dictado", async (route: any) => {
    if (route.request().method() !== "POST" || new URL(route.request().url()).pathname !== "/api/dictado") return route.fallback();
    const body = route.request().postDataJSON();
    archiveRequests.push(body);
    return route.fulfill({
      status: 201,
      contentType: "application/json",
      body: JSON.stringify({
        id: "8ac26f30-df72-45c9-8d9a-e34f7c45d75a",
        sessionId: body.sessionId,
        sha256: sha(body.texto),
        chars: body.texto.length,
        idempotent: false,
        ...(body.mode === "verbatim_ocp" ? { mode: body.mode } : {}),
        handoff: body.mode === "cronica" ? { state: body.autoPublish ? "queued" : "disabled" } : undefined,
      }),
    });
  });
  await page.route("**/api/dictado/lugares",async (route:any)=>route.fulfill({json:{places:[]}}));
  await page.route("**/api/dictado/lugares/reverse",async (route:any)=>route.fulfill({json:{status:"no_configurada"}}));
  await page.goto("/sistema/ingreso?modo=dictado");
  await expect(page.getByRole("heading", { name: "Ingreso", exact: true })).toBeVisible();
}

async function fillAndConfirm(page: any, value: string) {
  await page.getByRole("textbox", { name: "Texto de la captura" }).fill(value);
  const confirm = page.locator('[data-ui-id="ingreso.btn-confirmar-edicion"]');
  if (await confirm.count()) await confirm.click();
  await expect(page.locator('[data-ui-id="ingreso.btn-archivar"]')).toBeEnabled();
}

test("UI Crónica: cuatro pistas, hora relatada separada y handoff autorizado por defecto", async ({ page }) => {
  const archiveRequests: any[] = [];
  const checkpointSnapshots: any[] = [];
  await openIngreso(page, archiveRequests, checkpointSnapshots);

  await expect(page.locator('[data-ui-id="ingreso.cronica-checklist"]')).toHaveCount(0);
  await page.locator('[data-ui-id="ingreso.modalidad-cronica"]').click();
  await page.locator("[data-cronica-evidence] summary").click();
  await expect(page.locator('[data-ui-id="ingreso.cronica-checklist"]')).toBeVisible();
  await expect(page.locator('[data-ui-id="ingreso.cronica-checklist"]').getByText("1/4 pistas")).toBeVisible();
  await expect(page.locator('[data-ui-id="ingreso.cronica-checklist"] time')).toHaveAttribute("datetime", /^\d{4}-\d{2}-\d{2}T/);
  const toggle = page.getByLabel("Publicar automáticamente al archivar (Crónica y microblog)");
  await expect(toggle).toBeChecked();

  await fillAndConfirm(page, textComplete);
  const checklist = page.locator('[data-ui-id="ingreso.cronica-checklist"]');
  await expect(checklist.getByText("4/4 pistas")).toBeVisible();
  for (const label of ["Fecha y hora", "Lugar", "Momento", "Contenido del relato"]) await expect(checklist.getByText(label, { exact: true })).toBeVisible();

  await expect.poll(() => checkpointSnapshots.some(snapshot => snapshot.mode === "cronica" && snapshot.autoPublish === true)).toBe(true);
  const snapshot = checkpointSnapshots.find(value => value.mode === "cronica" && value.autoPublish === true);
  expect(snapshot.publicationIntentId).toMatch(/^[0-9a-f-]{36}$/i);
  expect(snapshot.eventTime).toContain("Hoy a las 09:30");
  expect(snapshot.capturedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  expect(snapshot.cronicaContextoTemporal).toMatchObject({timeZone:expect.any(String),utcOffsetMinutes:expect.any(Number)});
  expect(snapshot.eventTime).not.toBe(snapshot.capturedAt);

  const post = page.waitForResponse(response => response.url().endsWith("/api/dictado") && response.request().method() === "POST" && response.status() === 201);
  await page.locator('[data-ui-id="ingreso.btn-archivar"]').click();
  await post;
  expect(archiveRequests).toHaveLength(1);
  expect(archiveRequests[0].mode).toBe("cronica");
  expect(archiveRequests[0].autoPublish).toBe(true);
  expect(archiveRequests[0].publicationIntentId).toBe(snapshot.publicationIntentId);
  expect(archiveRequests[0].eventTime).toBe(snapshot.eventTime);
  expect(archiveRequests[0].capturedAt).toBe(snapshot.capturedAt);
  expect(archiveRequests[0].cronicaContextoTemporal).toEqual(snapshot.cronicaContextoTemporal);
  await expect(page.getByText("Captura archivada", { exact: true })).toBeVisible();
});

test("UI Crónica incompleta y checkmark desactivado: permite archivar sin autorizar handoff", async ({ page }) => {
  const archiveRequests: any[] = [];
  const checkpointSnapshots: any[] = [];
  await openIngreso(page, archiveRequests, checkpointSnapshots);
  await page.locator('[data-ui-id="ingreso.modalidad-cronica"]').click();
  await page.locator("[data-cronica-evidence] summary").click();
  const toggle = page.getByLabel("Publicar automáticamente al archivar (Crónica y microblog)");
  await expect(toggle).toBeChecked();
  await toggle.uncheck();
  await fillAndConfirm(page, "No sé si mañana pasará algo.");
  await expect(page.locator('[data-ui-id="ingreso.cronica-checklist"]').getByText("1/4 pistas")).toBeVisible();
  const archive = page.locator('[data-ui-id="ingreso.btn-archivar"]');
  await expect(archive).toBeEnabled();
  const post = page.waitForResponse(response => response.url().endsWith("/api/dictado") && response.request().method() === "POST" && response.status() === 201);
  await archive.click();
  await post;
  expect(archiveRequests[0].mode).toBe("cronica");
  expect(archiveRequests[0].autoPublish).toBe(false);
  expect(archiveRequests[0].publicationIntentId).toMatch(/^[0-9a-f-]{36}$/i);
  expect(archiveRequests[0].capturedAt).toBeTruthy();
  expect(archiveRequests[0].eventTime).toBeNull();
});

test("Dictado normal mantiene interfaz y payload sin autorización de Integración", async ({ page }) => {
  const archiveRequests: any[] = [];
  const checkpointSnapshots: any[] = [];
  await openIngreso(page, archiveRequests, checkpointSnapshots);
  await expect(page.locator('[data-ui-id="ingreso.cronica-checklist"]')).toHaveCount(0);
  await expect(page.locator('[data-ui-id="ingreso.cronica-auto-publish"]')).toHaveCount(0);
  await fillAndConfirm(page, "Texto normal de Dictado que se conserva sin cambios de modalidad.");
  const post = page.waitForResponse(response => response.url().endsWith("/api/dictado") && response.request().method() === "POST" && response.status() === 201);
  await page.locator('[data-ui-id="ingreso.btn-archivar"]').click();
  await post;
  expect(archiveRequests).toHaveLength(1);
  expect(archiveRequests[0]).not.toHaveProperty("mode");
  expect(archiveRequests[0]).not.toHaveProperty("autoPublish");
  expect(archiveRequests[0]).not.toHaveProperty("publicationIntentId");
});


test("UI Crónica natural: actualización y revocación inmediata durante edición", async ({ page }) => {
  const archiveRequests: any[] = [];
  const snapshots: any[] = [];
  await openIngreso(page, archiveRequests, snapshots);
  await page.locator('[data-ui-id="ingreso.modalidad-cronica"]').click();
  await page.locator("[data-cronica-evidence] summary").click();
  const editor=page.getByRole("textbox",{name:"Texto de la captura"});
  const panel=page.locator('[data-ui-id="ingreso.cronica-checklist"]');
  const row=(label:string)=>panel.locator("li").filter({has:page.getByText(label,{exact:true})});
  await editor.fill("Hoy es jueves tres de diciembre de dos mil veintiséis, son las nueve y cuarto de la noche. Me encuentro en queretaro, haciendo una pausa entre llamadas.");
  for(const label of ["Fecha y hora","Lugar","Momento"])await expect(row(label).getByLabel("Pista resuelta")).toBeVisible();
  await editor.fill("Estoy en casa. Esa ubicación era inventada.");
  await expect(row("Fecha y hora").getByLabel("Pista resuelta")).toBeVisible();
  for(const label of ["Lugar","Momento","Contenido del relato"])await expect(row(label).getByLabel("Pista pendiente")).toBeVisible();
  await editor.fill("Estoy en casa. Me corrijo: en la oficina.");
  await expect(row("Lugar").getByLabel("Pista resuelta")).toBeVisible();
  await expect(row("Lugar")).toContainText("en la oficina");
  await editor.fill("No estoy en la oficina.");
  await expect(row("Lugar").getByLabel("Pista pendiente")).toBeVisible();
  await fillAndConfirm(page,"Tengo una idea.");
  await expect(page.locator('[data-ui-id="ingreso.btn-archivar"]')).toBeEnabled();
});

test("UI Crónica: cada pista muestra suficiencia progresiva reversible", async ({page})=>{
  await openIngreso(page,[],[]);
  await page.locator('[data-ui-id="ingreso.modalidad-cronica"]').click();
  await page.locator("[data-cronica-evidence] summary").click();
  const editor=page.getByRole("textbox",{name:"Texto de la captura"});
  const moment=page.getByRole("meter",{name:"Momento: suficiencia"});
  const place=page.getByRole("meter",{name:"Lugar: suficiencia"});
  await expect(page.getByRole("meter",{name:"Fecha y hora: suficiencia"})).toHaveAttribute("aria-valuenow","3");
  await expect(moment).toHaveAttribute("aria-valuenow","0");
  await editor.fill("Al llegar, observé la puerta.");
  await expect(moment).toHaveAttribute("aria-valuenow","1");
  await editor.fill("Estoy cerrando la jornada.");
  await expect(moment).toHaveAttribute("aria-valuenow","2");
  await editor.fill("Estoy cerrando la jornada preparando el informe.");
  await expect(moment).toHaveAttribute("aria-valuenow","3");
  await editor.fill("Estoy en punto digital norte es un cibercafé aquí en Puebla.");
  await expect(place).toHaveAttribute("aria-valuenow","3");
  await expect(moment).toHaveAttribute("aria-valuenow","0");
  await fillAndConfirm(page,"No estoy en la oficina.");
  await expect(place).toHaveAttribute("aria-valuenow","0");
});
test.use({permissions:["microphone"],launchOptions:{args:["--use-fake-device-for-media-stream","--use-fake-ui-for-media-stream"]}});

test.describe("Crónica ASR sintético",()=>{
  test("provisional visible no certifica, definitivo marca y retractación provisional desmarca",async({page})=>{
    await page.addInitScript(()=>{
      const w=window as any;const lab=w.__cronicaASR={instances:[] as any[]};
      class Recognition{
        active=false; finals:any[]=[];
        onstart?:()=>void;onend?:()=>void;onresult?:(e:any)=>void;
        constructor(){lab.instances.push(this);}
        start(){this.active=true;this.finals=[];setTimeout(()=>this.onstart?.(),0);}
        stop(){this.active=false;setTimeout(()=>this.onend?.(),0);}
        abort(){this.stop();}
      }
      w.SpeechRecognition=w.webkitSpeechRecognition=Recognition;
    });
    await page.route("**/api/eventos",route=>route.fulfill({json:{ok:true,results:[]}}));
    await openIngreso(page,[],[]);
    await page.locator('[data-ui-id="ingreso.modalidad-cronica"]').click();
    await page.locator("[data-cronica-evidence] summary").click();
    await page.locator('[data-ui-id="ingreso.btn-iniciar"]').click();
    await expect(page.locator('[data-ui-id="ingreso.status-listening"]')).toContainText("Micrófono activo");
    const field=page.getByRole("textbox",{name:"Texto de la captura"});
    const row=page.locator('[data-ui-id="ingreso.cronica-checklist"] li').filter({has:page.getByText("Lugar",{exact:true})});
    async function emit(text:string,final:boolean){
      await page.evaluate(({text,final})=>{
        const rec=[...(window as any).__cronicaASR.instances].reverse().find((r:any)=>r.active);
        if(!rec)throw Error("recognizer unavailable");
        const result:any=[{transcript:text,confidence:1}];result.isFinal=final;
        const resultIndex=rec.finals.length;const results=[...rec.finals,result];if(final)rec.finals.push(result);
        rec.onresult?.({resultIndex,results});
      },{text,final});
    }
    await emit("Estoy en casa.",false);
    await expect(field).toHaveValue("Estoy en casa.");
    await expect(row.getByLabel("Pista provisional")).toBeVisible();
    await expect(row.getByLabel("Pista resuelta")).toHaveCount(0);
    await emit("Estoy en casa.",true);
    await expect(row.getByLabel("Pista resuelta")).toBeVisible();
    await emit("No estoy en casa.",false);
    await expect(field).toHaveValue(/No estoy en casa/);
    await expect(row.getByLabel("Pista pendiente")).toBeVisible();
  });
  test("live report resolves four tracks through interim and final recognition",async({page})=>{
    await page.addInitScript(()=>{
      const w=window as any;const lab=w.__cronicaASR={instances:[] as any[]};
      class Recognition{
        active=false; finals:any[]=[];
        onstart?:()=>void;onend?:()=>void;onresult?:(e:any)=>void;
        constructor(){lab.instances.push(this);}
        start(){this.active=true;this.finals=[];setTimeout(()=>this.onstart?.(),0);}
        stop(){this.active=false;setTimeout(()=>this.onend?.(),0);}
        abort(){this.stop();}
      }
      w.SpeechRecognition=w.webkitSpeechRecognition=Recognition;
    });
    await page.route("**/api/eventos",route=>route.fulfill({json:{ok:true,results:[]}}));
    await openIngreso(page,[],[]);
    await page.locator('[data-ui-id="ingreso.modalidad-cronica"]').click();
    await page.locator("[data-cronica-evidence] summary").click();
    await page.locator('[data-ui-id="ingreso.btn-iniciar"]').click();
    await expect(page.locator('[data-ui-id="ingreso.status-listening"]')).toContainText("Micrófono activo");
    const field=page.getByRole("textbox",{name:"Texto de la captura"});
    const panel=page.locator('[data-ui-id="ingreso.cronica-checklist"]');
    const narrative="Bueno esta es una prueba en vivo de la función de crónica y lo que voy a probar es que las pistas se resuelvan mientras voy dictando a ver por ejemplo es 12 es 7 de noviembre del 2025 7 de noviembre de 2025 es viernes y me encuentro en el centro vecinal fila 2 en la computadora a la que suelo acercarme a trabajar y utilizar estoy cerrando la jornada son las 4:39 queda poco menos de una hora me siento cansado aunque motivado fin de la prueba";
    async function emit(text:string,final:boolean){
      await page.evaluate(({text,final})=>{
        const rec=[...(window as any).__cronicaASR.instances].reverse().find((r:any)=>r.active);
        if(!rec)throw Error("recognizer unavailable");
        const result:any=[{transcript:text,confidence:1}];result.isFinal=final;
        const resultIndex=rec.finals.length;const results=[...rec.finals,result];if(final)rec.finals.push(result);
        rec.onresult?.({resultIndex,results});
      },{text,final});
    }
    const row=(label:string)=>panel.locator("li").filter({has:page.getByText(label,{exact:true})});
    const beforeHour=narrative.slice(0,narrative.indexOf(" son las"));
    await emit(beforeHour,false);
    await expect(field).toHaveValue(beforeHour);
    await expect(row("Lugar").getByLabel("Pista provisional")).toBeVisible();
    await expect(row("Momento").getByLabel("Pista provisional")).toBeVisible();
    await expect(row("Fecha y hora").getByLabel("Pista resuelta")).toBeVisible();
    await emit(narrative,false);
    await expect(field).toHaveValue(narrative);
    await expect(panel.getByLabel("Pista provisional",{exact:true})).toHaveCount(3);
    await expect(panel.getByLabel("Pista resuelta",{exact:true})).toHaveCount(1);
    await emit(narrative,true);
    await expect(panel.getByLabel("Pista resuelta",{exact:true})).toHaveCount(4);
    await expect(panel.getByLabel("Pista provisional",{exact:true})).toHaveCount(0);
  });

  test("second ASR failure: automatic clock, exact spatial head, meaningful content and revocation",async({page})=>{
    const snapshots:any[]=[];
    await openIngreso(page,[],snapshots);
    await page.locator('[data-ui-id="ingreso.modalidad-cronica"]').click();
    await page.locator("[data-cronica-evidence] summary").click();
    const panel=page.locator('[data-ui-id="ingreso.cronica-checklist"]'),editor=page.getByRole("textbox",{name:"Texto de la captura"});
    const row=(label:string)=>panel.locator("li").filter({has:page.getByText(label,{exact:true})});
    const timestamp=await panel.locator("time").getAttribute("datetime");
    expect(timestamp).toBeTruthy();
    await expect(panel.getByText("1/4 pistas")).toBeVisible();
    const narrative="Bien esta es otra prueba del método de crónica voy a empezar diciendo la fecha es 7 de noviembre del 2025 a las 5 10 de la tarde este nombre es centro vecinal me encuentro terminando el turno me quedan veinte minutos de trabajo y bueno motivado por por los avances en varios proyectos verificando si esto funciona no encuentro en el Centro Vecinal CV fila 2";
    await editor.fill(narrative);
    await expect(panel.getByText("4/4 pistas")).toBeVisible();
    await expect(row("Fecha y hora")).toContainText("7 de noviembre del 2025 a las 5 10 de la tarde");
    await expect(row("Lugar")).toContainText("en el Centro Vecinal CV fila 2");
    await expect(row("Momento")).toContainText("terminando el turno");
    await expect(row("Contenido del relato")).toContainText("motivado por por los avances en varios proyectos");
    await editor.fill("Estoy en varios proyectos verificando la oficina.");
    await expect(row("Lugar").getByLabel("Pista pendiente")).toBeVisible();
    await editor.fill("Estoy en casa.");
    await expect(row("Contenido del relato").getByLabel("Pista pendiente")).toBeVisible();
    await editor.fill(" ");
    await expect(panel.getByText("1/4 pistas")).toBeVisible();
    await expect(panel.locator("time")).toHaveAttribute("datetime",timestamp!);
  });

});

test("UI Crónica: test real sin puntuación, estado de interfaz no invalida el relato",async({page})=>{
  await openIngreso(page,[],[]);
  await page.locator('[data-ui-id="ingreso.modalidad-cronica"]').click();
  await page.locator("[data-cronica-evidence] summary").click();
  const editor=page.getByRole("textbox",{name:"Texto de la captura"});
  await editor.fill("Esta es una grabación de prueba auténtica para el modo dictado me encuentro en cv Centro Vecinal fila 2 y no no se marcó el lugar son las 8:24 de la mañana empieza el turno aunque un poco tarde me siento animado me siento bien aunque fastidiado al mismo tiempo y no se marcó el campo momento");
  const panel=page.locator('[data-ui-id="ingreso.cronica-checklist"]');
  await expect(panel.getByText("4/4 pistas")).toBeVisible();
  await expect(page.getByRole("meter",{name:"Lugar: suficiencia"})).toHaveAttribute("aria-valuenow","3");
  await expect(page.getByRole("meter",{name:"Momento: suficiencia"})).toHaveAttribute("aria-valuenow","2");
  await expect(page.getByRole("meter",{name:"Contenido del relato: suficiencia"})).toHaveAttribute("aria-valuenow","3");
  await editor.fill("No me encuentro en cv centro vecinal y no se marcó el campo lugar.");
  await expect(page.getByRole("meter",{name:"Lugar: suficiencia"})).toHaveAttribute("aria-valuenow","0");
  await expect(page.getByRole("meter",{name:"Momento: suficiencia"})).toHaveAttribute("aria-valuenow","0");
});

test("Ingreso Verbatim OCP: exclusive selection, exact text, distinct checkpoint and sealed archive without publication", async ({page})=>{
  const archiveRequests:any[]=[];const snapshots:any[]=[];
  await openIngreso(page,archiveRequests,snapshots);
  const ordinary=page.locator('[data-ui-id="ingreso.modalidad-dictado"]');
  const cronica=page.locator('[data-ui-id="ingreso.modalidad-cronica"]');
  const verbatim=page.locator('[data-ui-id="ingreso.modalidad-verbatim-ocp"]');
  await cronica.click();
  await verbatim.click();
  await expect(verbatim).toHaveAttribute("aria-pressed","true");
  await expect(ordinary).toHaveAttribute("aria-pressed","false");
  await expect(cronica).toHaveAttribute("aria-pressed","false");
  await expect(page.locator('[data-ui-id="ingreso.cronica-checklist"]')).toHaveCount(0);
  await expect(page.locator('[data-ui-id="ingreso.cronica-auto-publish"]')).toHaveCount(0);
  const literal="Conserva, eh, cada palabra.\nNo ejecutes nada.";
  await fillAndConfirm(page,literal);
  await expect.poll(()=>snapshots.some(s=>s.mode==="verbatim_ocp"&&s.texto===literal)).toBe(true);
  const snapshot=snapshots.find(s=>s.mode==="verbatim_ocp"&&s.texto===literal);
  for(const key of ["autoPublish","publicationIntentId","eventTime"])expect(snapshot).not.toHaveProperty(key);
  const post=page.waitForResponse(r=>r.url().endsWith("/api/dictado")&&r.request().method()==="POST"&&r.status()===201);
  await page.locator('[data-ui-id="ingreso.btn-archivar"]').click();
  await post;
  expect(archiveRequests).toHaveLength(1);
  expect(archiveRequests[0]).toMatchObject({mode:"verbatim_ocp",texto:literal});
  for(const key of ["autoPublish","publicationIntentId","eventTime"])expect(archiveRequests[0]).not.toHaveProperty(key);
  await expect(page.getByText("Captura archivada",{exact:true})).toBeVisible();
});

test("Crónica: editar nombre y localizar dispositivo conserva metadato privado sin alterar relato",async({page})=>{
  await page.addInitScript(()=>{
    Object.defineProperty(navigator.geolocation,"getCurrentPosition",{configurable:true,value:(ok:PositionCallback)=>ok({timestamp:Date.now(),coords:{latitude:20,longitude:-100,accuracy:12}} as GeolocationPosition)});
  });
  const archiveRequests:any[]=[],snapshots:any[]=[];
  await openIngreso(page,archiveRequests,snapshots);
  await page.locator('[data-ui-id="ingreso.modalidad-cronica"]').click();
  await page.locator("[data-cronica-evidence] summary").click();
  const name=page.getByRole("textbox",{name:"Nombre del lugar"});
  await name.fill("Biblioteca sintética");
  await page.getByRole("button",{name:"Ubicar (dispositivo o IPv4)",exact:true}).click();
  await expect(page.getByText("Ubicación del dispositivo obtenida.",{exact:true})).toBeVisible();
  await expect.poll(()=>snapshots.some(s=>s.cronicaLugar?.name==="Biblioteca sintética"&&s.cronicaLugar?.position?.source==="device")).toBe(true);
  await expect(page.getByLabel("Texto de la captura")).toHaveValue("");
  await page.getByRole("button",{name:"Quitar ubicación",exact:true}).click();
  await expect.poll(()=>snapshots.at(-1)?.cronicaLugar?.position===null).toBe(true);
  await expect(name).toHaveValue("Biblioteca sintética");
  await name.fill("");
  await expect.poll(()=>snapshots.at(-1)?.cronicaLugar?.name==="").toBe(true);
});
test("Crónica: si ubicación del dispositivo falla, consulta aproximación IPv4 una vez",async({page})=>{
  await page.addInitScript(()=>{
    Object.defineProperty(navigator.geolocation,"getCurrentPosition",{configurable:true,value:(_ok:PositionCallback,fail:PositionErrorCallback)=>fail({code:1,message:"Denied"} as GeolocationPositionError)});
  });
  const snapshots:any[]=[];await openIngreso(page,[],snapshots);
  let requests=0;
  await page.route("**/api/dictado/checkpoint?ubicacion=1",async route=>{
    requests++;await route.fulfill({json:{position:{source:"ipv4",observedAt:"2026-12-07T10:00:00Z",city:"Ciudad sintética",region:"QUE",country:"MX"}}});
  });
  await page.locator('[data-ui-id="ingreso.modalidad-cronica"]').click();
  await page.locator("[data-cronica-evidence] summary").click();
  await page.getByRole("button",{name:"Ubicar (dispositivo o IPv4)",exact:true}).click();
  await expect(page.getByText("Ubicación IPv4 aproximada obtenida; puede corresponder a un proxy o VPN.",{exact:true})).toBeVisible();
  await expect.poll(()=>snapshots.some(s=>s.cronicaLugar?.position?.source==="ipv4")).toBe(true);
  expect(requests).toBe(1);
  await expect(page.getByRole("textbox",{name:"Nombre del lugar"})).toHaveValue("");
});
test("Crónica: inicio del dictado reconoce nombre y dirección sin copiar coordenadas históricas",async({page})=>{
  await page.addInitScript(()=>{
    Object.defineProperty(navigator.geolocation,"getCurrentPosition",{configurable:true,value:(ok:PositionCallback)=>ok({timestamp:Date.now(),coords:{latitude:20,longitude:-100,accuracy:10}} as GeolocationPosition)});
    const w=window as any;class Recognition{onstart?:()=>void;onend?:()=>void;start(){this.onstart?.();}stop(){this.onend?.();}abort(){this.stop();}}w.SpeechRecognition=w.webkitSpeechRecognition=Recognition;
  });
  await page.route("**/api/eventos",route=>route.fulfill({json:{ok:true,results:[]}}));
  const snapshots:any[]=[];await openIngreso(page,[],snapshots);
  await page.route("**/api/dictado/lugares",async route=>route.fulfill({json:{places:[{id:"e88c02c1-e013-4c59-a9ee-c4b4e486a832",name:"Biblioteca sintética",anchor:{latitude:20,longitude:-100,accuracyM:9},address:"Calle sintética 12"}]}}));
  await page.locator('[data-ui-id="ingreso.modalidad-cronica"]').click();
  await page.locator("[data-cronica-evidence] summary").click();
  await page.locator('[data-ui-id="ingreso.btn-iniciar"]').click();
  await expect(page.getByRole("textbox",{name:"Nombre del lugar"})).toHaveValue("Biblioteca sintética");
  await expect(page.getByRole("textbox",{name:"Dirección exacta"})).toHaveValue("Calle sintética 12");
  await expect.poll(()=>snapshots.some(s=>s.cronicaLugar?.address?.source==="catalogo"&&s.cronicaLugar?.position?.accuracyM===10)).toBe(true);
});
test("Crónica: pregunta dirección antes de archivar; cancelar no bloquea ni inventa dato",async({page})=>{
  const requests:any[]=[],snapshots:any[]=[];await openIngreso(page,requests,snapshots);
  await page.locator('[data-ui-id="ingreso.modalidad-cronica"]').click();
  await page.locator("[data-cronica-evidence] summary").click();
  await fillAndConfirm(page,"Crónica sintética de prueba.");
  let asked=false;page.once("dialog",async d=>{asked=true;expect(d.message()).toContain("dirección exacta");expect(requests.length).toBe(0);await d.dismiss();});
  await page.locator('[data-ui-id="ingreso.btn-archivar"]').click();
  await expect.poll(()=>requests.length).toBe(1);
  expect(asked).toBe(true);expect(requests[0].cronicaLugar.addressOmitted).toBe(true);expect(requests[0].cronicaLugar.address).toBeUndefined();
});
test("Crónica: dirección aportada al archivar se conserva en checkpoint y payload privado",async({page})=>{
  const requests:any[]=[],snapshots:any[]=[];await openIngreso(page,requests,snapshots);
  await page.locator('[data-ui-id="ingreso.modalidad-cronica"]').click();
  await page.locator("[data-cronica-evidence] summary").click();
  await fillAndConfirm(page,"Crónica sintética de prueba.");
  page.once("dialog",async d=>d.accept("Calle sintética 44, localidad"));
  await page.locator('[data-ui-id="ingreso.btn-archivar"]').click();
  await expect.poll(()=>requests.length).toBe(1);
  expect(requests[0].cronicaLugar.address).toEqual({value:"Calle sintética 44, localidad",source:"manual"});
  expect(snapshots.some(s=>s.cronicaLugar?.address?.value==="Calle sintética 44, localidad")).toBe(true);
});
for(const decision of ["confirmar","omitir"] as const){
test(`Crónica: Geoapify requiere consentimiento; propone dirección sin afirmar exactitud (${decision})`,async({page})=>{
  await page.addInitScript(()=>{Object.defineProperty(navigator.geolocation,"getCurrentPosition",{configurable:true,value:(ok:PositionCallback)=>ok({timestamp:Date.now(),coords:{latitude:20,longitude:-100,accuracy:10}} as GeolocationPosition)});});
  const requests:any[]=[],snapshots:any[]=[];await openIngreso(page,requests,snapshots);
  let reverseCalls=0;
  await page.route("**/api/dictado/lugares/reverse",async route=>{
    reverseCalls++;const body=route.request().postDataJSON();expect(body.consent).toBe(true);expect(Object.keys(body).sort()).toEqual(["consent","positionAt","sessionId"]);
    return route.fulfill({json:{status:"sugerida",suggestion:{source:"geoapify",value:"Calle sintética 42, ciudad",positionAt:body.positionAt}}});
  });
  await page.locator('[data-ui-id="ingreso.modalidad-cronica"]').click();
  await page.locator("[data-cronica-evidence] summary").click();
  const consent=page.getByRole("checkbox",{name:"Autorizar búsqueda de dirección con Geoapify"});await expect(consent).not.toBeChecked();
  await page.getByRole("button",{name:"Ubicar (dispositivo o IPv4)",exact:true}).click();
  await expect(page.getByText("Ubicación del dispositivo obtenida.",{exact:true})).toBeVisible();
  expect(reverseCalls).toBe(0);
  await consent.check();
  await expect(page.getByText("Dirección sugerida (no verificada): Calle sintética 42, ciudad",{exact:true})).toBeVisible();
  await expect(page.getByRole("textbox",{name:"Dirección exacta"})).toHaveValue("");
  await fillAndConfirm(page,"Crónica sintética de prueba.");
  let asked=false;page.once("dialog",async d=>{asked=true;expect(d.message()).toContain("dirección aproximada");expect(d.defaultValue()).toBe("Calle sintética 42, ciudad");// Playwright requires the actual text to emulate accepting the prefilled prompt.
    await d.accept(decision==="confirmar"?d.defaultValue():"");});
  await page.locator('[data-ui-id="ingreso.btn-archivar"]').click();
  await expect.poll(()=>requests.length).toBe(1);
  expect(asked).toBe(true);expect(reverseCalls).toBe(1);
  if(decision==="confirmar"){
    expect(requests[0].cronicaLugar.address).toEqual({value:"Calle sintética 42, ciudad",source:"manual"});
    expect(requests[0].cronicaLugar.addressOmitted).toBe(false);
    expect(snapshots.some(s=>s.cronicaLugar?.address?.value==="Calle sintética 42, ciudad"&&s.cronicaLugar.address.source==="manual")).toBe(true);
  }else{
    expect(requests[0].cronicaLugar.address).toBeUndefined();
    expect(requests[0].cronicaLugar.addressOmitted).toBe(true);
    expect(snapshots.some(s=>s.cronicaLugar?.addressOmitted===true&&!s.cronicaLugar.address)).toBe(true);
  }
  expect(requests[0].cronicaLugar.suggestedAddress.source).toBe("geoapify");
  expect(snapshots.some(s=>s.cronicaLugar?.suggestedAddress?.value==="Calle sintética 42, ciudad")).toBe(true);
});
}

test("MB-DIC-01: guía principal de tres dimensiones, sugerencia reversible y archivo sin requisito adicional",async({page})=>{
  const requests:any[]=[];
  await openIngreso(page,requests,[]);
  await page.locator('[data-ui-id="ingreso.modalidad-cronica"]').click();
  const panel=page.locator('[data-ui-id="ingreso.cronica-checklist"]');
  const detail=panel.locator("[data-cronica-evidence]");
  const dim=(id:string)=>panel.locator('[data-cronica-dimension="'+id+'"]');
  const prompt=panel.locator("[data-cronica-suggestion]");
  await expect(panel.locator("[data-cronica-dimension]")).toHaveCount(3);
  await expect(detail).not.toHaveAttribute("open","");
  await expect(panel.getByText("Momento",{exact:true})).toBeHidden();
  const editor=page.getByRole("textbox",{name:"Texto de la captura"});
  await editor.fill("Hoy descansé.");
  await expect(dim("experiencia")).toHaveAttribute("data-state","SATISFECHO");
  await expect(dim("perspectiva")).toHaveAttribute("data-state","NO_NECESARIO");
  await expect(prompt).toHaveCount(0);
  await editor.fill("Avancé en el proyecto.");
  await expect(dim("contexto")).toHaveAttribute("data-state","PENDIENTE_UTIL");
  await expect(prompt).toContainText("¿A qué proyecto te refieres?");
  await editor.fill("Avancé en el proyecto Aurora.");
  await expect(prompt).toHaveCount(0);
  await expect(dim("contexto")).toHaveAttribute("data-state","SATISFECHO");
  await editor.fill("Avancé en el proyecto.");
  await expect(panel.getByRole("list",{name:"Orientación autobiográfica"})).toHaveAttribute("data-analysis-current","true");
  await expect(dim("contexto")).toHaveAttribute("data-state","INDETERMINADO");
  await expect(prompt).toHaveCount(0);
  await editor.fill("Pasó algo.");
  await expect(panel.getByRole("list",{name:"Orientación autobiográfica"})).toHaveAttribute("data-analysis-current","true");
  await expect(dim("experiencia")).toHaveAttribute("data-state","INDETERMINADO");
  await expect(prompt).toHaveCount(0);
  await fillAndConfirm(page,"No recuerdo cuándo ocurrió.");
  await expect(dim("experiencia")).not.toHaveAttribute("data-state","PENDIENTE_UTIL");
  await expect(prompt).toHaveCount(0);
  await page.getByLabel("Publicar automáticamente al archivar (Crónica y microblog)").uncheck();
  await page.locator('[data-ui-id="ingreso.btn-archivar"]').click();
  await expect(page.getByText("Captura archivada",{exact:true})).toBeVisible();
  expect(requests).toHaveLength(1);
  expect(requests[0].texto).toBe("No recuerdo cuándo ocurrió.");
  expect(requests[0].autoPublish).toBe(false);
});

test("MB-DIC-01: descartar una sugerencia no altera texto ni permite otra",async({page})=>{
  await openIngreso(page,[],[]);
  await page.locator('[data-ui-id="ingreso.modalidad-cronica"]').click();
  const editor=page.getByRole("textbox",{name:"Texto de la captura"});
  const suggestion=page.locator("[data-cronica-suggestion]");
  await editor.fill("Avancé en el proyecto.");
  await expect(suggestion).toContainText("¿A qué proyecto te refieres?");
  await page.getByRole("button",{name:"Omitir sugerencia"}).click();
  await expect(suggestion).toHaveCount(0);
  await expect(page.locator('[data-cronica-dimension="contexto"]')).toHaveAttribute("data-state","NO_NECESARIO");
  await expect(editor).toHaveValue("Avancé en el proyecto.");
  await editor.fill("Pasó algo.");
  await expect(page.getByRole("list",{name:"Orientación autobiográfica"})).toHaveAttribute("data-analysis-current","true");
  await expect(page.locator('[data-cronica-dimension="experiencia"]')).toHaveAttribute("data-state","INDETERMINADO");
  await expect(suggestion).toHaveCount(0);
});

test("MB-DIC-01: una insuficiencia clara no interrumpe una captura ASR activa (sintético)",async({page})=>{
  await page.addInitScript(()=>{
    const w=window as any;const lab=w.__guiaASR={instances:[] as any[]};
    class Recognition{
      active=false;
      onstart?:()=>void;onend?:()=>void;onresult?:(e:any)=>void;
      constructor(){lab.instances.push(this);}
      start(){this.active=true;setTimeout(()=>this.onstart?.(),0);}
      stop(){this.active=false;setTimeout(()=>this.onend?.(),0);}
      abort(){this.stop();}
    }
    w.SpeechRecognition=w.webkitSpeechRecognition=Recognition;
  });
  await page.route("**/api/eventos",route=>route.fulfill({json:{ok:true,results:[]}}));
  await openIngreso(page,[],[]);
  await page.locator('[data-ui-id="ingreso.modalidad-cronica"]').click();
  await page.locator('[data-ui-id="ingreso.btn-iniciar"]').click();
  await expect(page.locator('[data-ui-id="ingreso.status-listening"]')).toContainText("Micrófono activo");
  await page.evaluate(()=>{
    const recognition=[...(window as any).__guiaASR.instances].reverse().find((r:any)=>r.active);
    if(!recognition)throw Error("recognizer unavailable");
    const result:any=[{transcript:"Avancé en el proyecto.",confidence:1}];result.isFinal=true;
    recognition.onresult?.({resultIndex:0,results:[result]});
  });
  await expect(page.getByRole("textbox",{name:"Texto de la captura"})).toHaveValue("Avancé en el proyecto.");
  await expect(page.locator('[data-cronica-dimension="experiencia"]')).toHaveAttribute("data-state","SATISFECHO");
  await expect(page.locator("[data-cronica-suggestion]")).toHaveCount(0);
  await expect(page.locator('[data-cronica-dimension="contexto"]')).not.toHaveAttribute("data-state","PENDIENTE_UTIL");
});

test("MB-DIC-01 RQ02: orientación de relato natural, corrección y archivo libre",async({page})=>{
  const requests:any[]=[];
  await openIngreso(page,requests,[]);
  await page.locator('[data-ui-id="ingreso.modalidad-cronica"]').click();
  const editor=page.getByRole("textbox",{name:"Texto de la captura"});
  const suggestion=page.locator("[data-cronica-suggestion]");
  const text="En el ensayo del grupo intervine de una manera distinta. Quiero registrar cuál fue mi aportación.";
  await editor.fill(text);
  await expect(suggestion).toContainText("¿En qué consistió tu intervención?");
  await expect(page.locator('[data-cronica-dimension="experiencia"]')).toHaveAttribute("data-state","PENDIENTE_UTIL");
  await expect(editor).toHaveValue(text);
  const resolved="En el ensayo del grupo propuse cambiar el ritmo de la segunda estrofa.";
  await editor.fill(resolved);
  await expect(suggestion).toHaveCount(0);
  await expect(page.getByRole("list",{name:"Orientación autobiográfica"})).toHaveAttribute("data-analysis-current","true");
  await fillAndConfirm(page,resolved);
  await page.getByLabel("Publicar automáticamente al archivar (Crónica y microblog)").uncheck();
  await page.locator('[data-ui-id="ingreso.btn-archivar"]').click();
  await expect(page.getByText("Captura archivada",{exact:true})).toBeVisible();
  expect(requests).toHaveLength(1);
  expect(requests[0].texto).toBe(resolved);
  expect(requests[0].autoPublish).toBe(false);
});

test("MB-DIC-01 semántica: piloto explícito, respuesta de revisión y archivo libre", async({page})=>{
  const archives:any[]=[],calls:any[]=[];
  const pilot=process.env.NEXT_PUBLIC_CRONICA_GUIA_SEMANTICA_ENABLED==="true";
  await page.route("**/api/dictado/guia",async route=>{
    calls.push(route.request().postDataJSON());
    return route.fulfill({json:{sugerencia:{id:"referente",dimension:"contexto",pregunta:"¿Cuál de las dos piezas encajó?"}}});
  });
  await openIngreso(page,archives,[]);
  await page.locator('[data-ui-id="ingreso.modalidad-cronica"]').click();
  const text="Dos piezas tenían formas distintas. Una encajó y necesito poder repetir el montaje.";
  await fillAndConfirm(page,text);
  const list=page.getByRole("list",{name:"Orientación autobiográfica"});
  await expect(list).toHaveAttribute("data-analysis-current","true");
  const suggestion=page.locator("[data-cronica-suggestion]");
  if(!pilot){
    await expect(suggestion).toHaveCount(0);
    expect(calls).toHaveLength(0);
  }else{
    await expect(suggestion).toContainText("¿Cuál de las dos piezas encajó?");
    expect(calls).toHaveLength(1);
    expect(calls[0].texto).toBe(text);
    expect(Object.keys(calls[0]).sort()).toEqual(["lugarNarrado","momentoNarrado","texto","titulo"]);
    await page.getByRole("button",{name:"Omitir sugerencia"}).click();
    await expect(suggestion).toHaveCount(0);
    await fillAndConfirm(page,text+" La pieza redonda encajó.");
    await expect(list).toHaveAttribute("data-analysis-current","true");
    await expect(suggestion).toHaveCount(0);
    expect(calls).toHaveLength(1);
  }
  await expect(page.locator('[data-ui-id="ingreso.btn-archivar"]')).toBeEnabled();
});
