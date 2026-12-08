import { test, expect } from "@playwright/test";

// Chromium-generated media only: no physical microphone or production provider.
test.use({ permissions: ["microphone"], launchOptions: { args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"] } });
const profile = "synthetic-owner-for-e2e";
test.beforeEach(async ({ page }) => {
  // Current checkpoint GET contract: a synthetic owner is required even with no recovery.
  await page.route("**/api/dictado/checkpoint**", async route => {
    await route.fulfill({ json: route.request().method() === "GET"
      ? { owner: "synthetic-custody-owner@example.invalid", recovery: null }
      : { ok: true } });
  });

  await page.route("**/api/dictado-experience", async route => {
    if (route.request().method() === "POST") return route.fulfill({ json: { ok: true, id: route.request().postDataJSON().id, status: "saved" } });
    await route.fulfill({ json: { records: [], profileKey: profile, truncated: false, retentionDays: 90, summary: { sessions: 0, ended: 0, protectedChecks: 0, protectedChanges: 0, paintSamples: 0, paintP50: null, paintP95: null, shown: 0, sampled: { total: 0, pleasant: 0, neutral: 0, aversive: 0, commentOnly: 0 }, voluntary: { total: 0, pleasant: 0, neutral: 0, aversive: 0, commentOnly: 0 } } } });
  });
  await page.goto("/sistema/ingreso?modo=dictado");
});
test("comentario libre solo: captura humana por teclado, envío privado y acuse", async ({ page }) => {
  await page.getByRole("button", { name: "Dar opinión", exact: true }).click();
  const input = page.getByRole("textbox", { name: "Comentario adicional" });
  await input.pressSequentially("Me agrada el ritmo; quiero conservar esta fluidez.", { delay: 4 });
  const request = page.waitForRequest(r => r.url().endsWith("/api/dictado-experience") && r.method() === "POST");
  await page.getByRole("button", { name: "Enviar opinión", exact: true }).click();
  const r = await request;
  expect(r.postDataJSON().data.rating).toBe(null);
  expect(r.postDataJSON().data.comment).toBe("Me agrada el ritmo; quiero conservar esta fluidez.");
  expect(r.headers()["x-khora-experience-profile"]).toBe(profile);
  await expect(page.getByRole("region", { name: "Calidad del dictado" }).getByRole("status")).toHaveText("Opinión guardada.");
});
test("opcional, vacío no enviable y omitir no envía comentario", async ({ page }) => {
  let posts = 0; page.on("request", r => { if (r.url().endsWith("/api/dictado-experience") && r.method() === "POST") posts++; });
  await page.getByRole("button", { name: "Dar opinión", exact: true }).click();
  await expect(page.getByRole("button", { name: "Enviar opinión", exact: true })).toBeDisabled();
  await page.getByRole("textbox", { name: "Comentario adicional" }).pressSequentially("Borrador no enviado");
  await page.getByRole("button", { name: "Omitir", exact: true }).click();
  expect(posts).toBe(0);
});
test("error de entrega: conserva comentario y no simula guardado", async ({ page }) => {
  await page.route("**/api/dictado-experience", async route => {
    if (route.request().method() === "POST") return route.fulfill({ status: 503, json: { error: "No se pudo guardar. Reintenta." } });
    await route.fallback();
  });
  await page.getByRole("button", { name: "Dar opinión", exact: true }).click();
  await page.getByRole("textbox", { name: "Comentario adicional" }).pressSequentially("Quiero que esto se conserve");
  await page.getByRole("button", { name: "Enviar opinión", exact: true }).click();
  await expect(page.getByRole("region", { name: "Calidad del dictado" }).getByRole("status")).toContainText("No se pudo guardar");
  await expect(page.getByRole("textbox", { name: "Comentario adicional" })).toHaveValue("Quiero que esto se conserve");
});
test("panel distingue medición ausente y no captura texto por defecto", async ({ page }) => {
  await page.getByRole("button", { name: "Calidad del dictado", exact: true }).click();
  await expect(page.getByLabel("Activar mediciones y encuestas breves del dictado")).not.toBeChecked();
  await expect(page.getByText("Sin comprobaciones suficientes", { exact: false })).toBeVisible();
  await expect(page.getByText("No es tiempo desde que hablaste.", { exact: false })).toBeVisible();
});

test("encuesta muestreada: solo después de detener, sin foco forzado ni texto en métricas", async ({ page }) => {
  await page.addInitScript((key) => {
    localStorage.setItem("khora:experience:v1:" + key, JSON.stringify({ enabled: true, sampling: { day: "", count: 0, last: 0 } }));
    const w = window as any;
    class Recognition {
      onstart?: () => void; onend?: () => void;
      start() { setTimeout(() => this.onstart?.(), 0); }
      stop() { setTimeout(() => this.onend?.(), 0); }
    }
    w.SpeechRecognition = w.webkitSpeechRecognition = Recognition;

    const original = crypto.getRandomValues.bind(crypto);
    crypto.getRandomValues = ((a: any) => { if (a instanceof Uint32Array && a.length === 1) { a[0] = 0; return a; } return original(a); }) as typeof crypto.getRandomValues;
  }, profile);
  await page.clock.install();
  const payloads: any[] = [];
  page.on("request", r => { if (r.url().endsWith("/api/dictado-experience") && r.method() === "POST") payloads.push(r.postDataJSON()); });
  await page.reload();
  await page.getByRole("button", { name: "Calidad del dictado", exact: true }).click();
  await expect(page.getByLabel("Activar mediciones y encuestas breves del dictado")).toBeChecked();
  await page.locator('[data-ui-id="ingreso.btn-iniciar"]').click();
  await page.clock.runFor(100);
  await expect(page.getByRole("button", { name: "Dar opinión", exact: true })).toBeDisabled();
  await page.clock.runFor(61_000);
  await expect(page.getByRole("textbox", { name: "Comentario adicional" })).toHaveCount(0);
  await page.locator('[data-ui-id="ingreso.btn-detener"]').click();
  await page.clock.runFor(1000);
  await expect(page.getByRole("textbox", { name: "Comentario adicional" })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Comentario adicional" })).not.toBeFocused();
  await expect.poll(() => payloads.some(p => p.data.kind === "session")).toBe(true);
  expect(payloads.filter(p => p.data.kind === "session").every(p => p.data.metrics.duration_ms >= 60_000)).toBe(true);
  expect(payloads.every(p => p.data.kind !== "feedback")).toBe(true);
});


test("cambio de perfil: no hereda consentimiento ni borradores; salida limpia datos", async ({ page }) => {
  await page.getByRole("button", { name: "Calidad del dictado", exact: true }).click();
  await page.getByLabel("Activar mediciones y encuestas breves del dictado").check();
  await page.getByRole("button", { name: "Dar opinión", exact: true }).click();
  await page.getByRole("textbox", { name: "Comentario adicional" }).fill("Borrador de otra cuenta");
  await page.route("**/api/dictado-experience", async route => {
    await route.fulfill({ json: { records: [], profileKey: "new-profile", truncated: false, retentionDays: 90 } });
  });
  await page.getByRole("button", { name: "Calidad del dictado", exact: true }).click();
  await page.getByRole("button", { name: "Calidad del dictado", exact: true }).click();
  await expect(page.getByLabel("Activar mediciones y encuestas breves del dictado")).not.toBeChecked();
  await expect(page.getByRole("textbox", { name: "Comentario adicional" })).toHaveCount(0);
  await page.route("**/api/dictado-experience", async route => { await route.fulfill({ status: 401, json: { error: "Inicia sesión." } }); });
  await page.getByRole("button", { name: "Calidad del dictado", exact: true }).click();
  await page.getByRole("button", { name: "Calidad del dictado", exact: true }).click();
  await expect(page.getByRole("button", { name: "Dar opinión", exact: true })).toBeDisabled();
  await expect(page.getByRole("region", { name: "Calidad del dictado" }).getByRole("status")).toContainText("Inicia sesión");
});
test("preferencia corrupta no activa recopilación", async ({ page }) => {
  await page.addInitScript(key => localStorage.setItem("khora:experience:v1:" + key, JSON.stringify({ enabled: true, sampling: { day: "", count: -10, last: "ayer" } })), profile);
  await page.reload();
  await page.getByRole("button", { name: "Calidad del dictado", exact: true }).click();
  await expect(page.getByLabel("Activar mediciones y encuestas breves del dictado")).not.toBeChecked();
});

test("cuota de almacenamiento: consentimiento falla cerrado sin activar captura", async ({ page }) => {
  await page.addInitScript(() => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function(key: string, value: string) {
      if (key.startsWith("khora:experience:v1:")) throw new DOMException("Synthetic quota", "QuotaExceededError");
      return original.call(this, key, value);
    };
  });
  await page.reload();
  await page.getByRole("button", { name: "Calidad del dictado", exact: true }).click();
  const checkbox = page.getByLabel("Activar mediciones y encuestas breves del dictado");
  await checkbox.click();
  await expect(checkbox).not.toBeChecked();
  await expect(page.getByRole("region", { name: "Calidad del dictado" }).getByRole("status")).toContainText("No se pudo conservar la preferencia");
});

test("eventos duplicados y tardíos no crean sesiones fantasma", async ({ page }) => {

  await page.getByRole("button", { name: "Calidad del dictado", exact: true }).click();
  await page.getByLabel("Activar mediciones y encuestas breves del dictado").check();
  const payloads: any[] = [];
  page.on("request", r => { if (r.url().endsWith("/api/dictado-experience") && r.method() === "POST") payloads.push(r.postDataJSON()); });
  await page.evaluate(() => {
    const sessionId = "77777777-7777-4777-8777-777777777777";
    for (const eventName of ["RESULTADO_FINAL_RECIBIDO", "DICTADO_INICIO_SOLICITADO", "DICTADO_INICIO_SOLICITADO", "DICTADO_DETENIDO", "DICTADO_DETENIDO", "RESULTADO_FINAL_RECIBIDO", "DICTADO_DETENIDO"]) {
      window.dispatchEvent(new CustomEvent("khora:dictado:observation", { detail: { sessionId, eventName } }));
    }
    window.dispatchEvent(new CustomEvent("khora:dictado:observation", { detail: null }));
  });
  // This case tests deduplication, not timer installation after mount. Use the real delivery action.
  await page.getByRole("button", { name: "Actualizar / reintentar pendientes", exact: true }).click();

  await expect.poll(() => payloads.filter(r => r.data.kind === "session").length).toBe(1);
  const session = payloads.find(r => r.data.kind === "session");
  expect(session.data.metrics.final_results).toBe(0);
  await expect.poll(() => payloads.filter(r => r.data.kind === "invitation").length).toBe(1);
});

test("reintentos simultáneos no solapan POST ni duplican IDs", async ({ page }) => {
  let release!: () => void;
  const gate = new Promise<void>(r => { release = r; });
  const ids: string[] = [];
  await page.route("**/api/dictado-experience", async route => {
    if (route.request().method() !== "POST") return route.fallback();
    const id = route.request().postDataJSON().id; ids.push(id);
    if (ids.length === 1) await gate;
    await route.fulfill({ json: { ok: true, id } });
  });
  await page.getByRole("button", { name: "Calidad del dictado", exact: true }).click();
  await page.getByLabel("Activar mediciones y encuestas breves del dictado").check();
  await page.evaluate(() => {
    const sessionId = "88888888-8888-4888-8888-888888888888";
    for (const eventName of ["DICTADO_INICIO_SOLICITADO", "DICTADO_DETENIDO"]) window.dispatchEvent(new CustomEvent("khora:dictado:observation", { detail: { sessionId, eventName } }));
  });
  await page.getByRole("button", { name: "Actualizar / reintentar pendientes", exact: true }).click();
  await expect.poll(() => ids.length).toBe(1);
  await page.getByRole("button", { name: "Actualizar / reintentar pendientes", exact: true }).click();
  await page.getByRole("button", { name: "Actualizar / reintentar pendientes", exact: true }).click();
  expect(ids).toHaveLength(1);
  release();
  await expect.poll(() => ids.length).toBe(2);
  expect(new Set(ids).size).toBe(2);
});

test("retroalimentación contextual: corrección manual, lectura confirmada, edición invalida y comentarios discretos",async({page})=>{
  const records:any[]=[];
  await page.route("**/api/dictado-experience",async route=>{
    if(route.request().method()==="POST"){
      const row=route.request().postDataJSON();
      records.unshift({...row,savedAt:new Date().toISOString()});
      return route.fulfill({json:{ok:true,id:row.id,status:"saved"}});
    }
    await route.fulfill({json:{records,profileKey:profile,truncated:false,retentionDays:90}});
  });
  await page.reload();
  await page.locator('[data-ui-id="ingreso.modalidad-cronica"]').click();
  await page.locator("[data-cronica-evidence] summary").click();
  const editor=page.getByRole("textbox",{name:"Texto de la captura"});
  await editor.fill("Es el tramo de arranque del día.");
  for(const name of ["Pantalla de Ingreso","Sección de captura","Controles de dictado","Título","Transcripción","Confirmar edición","Estado de salvaguarda","Archivar","Modo Crónica","Fecha y hora","Lugar","Momento","Contenido del relato"]){
    await expect(page.getByRole("button",{name:"Retroalimentación: "+name,exact:true})).toBeVisible();
  }
  await page.getByRole("button",{name:"Retroalimentación: Momento",exact:true}).click();
  await expect(page.getByRole("dialog",{name:"Momento"})).toBeVisible();
  await page.getByRole("combobox",{name:"Nivel manual"}).selectOption("2");
  await page.getByRole("textbox",{name:"Comentario de retroalimentación"}).fill("Debe reconocer el inicio.");
  await page.getByText("Adjuntar ejemplo (opcional)",{exact:true}).click();
  await page.getByRole("textbox",{name:"Fragmento de ejemplo"}).fill("Es el tramo de arranque del día.");
  await page.getByRole("button",{name:"Guardar retroalimentación"}).click();
  await expect(page.getByText("Retroalimentación guardada y verificada.")).toBeVisible();
  await expect(page.getByRole("meter",{name:"Momento: suficiencia"})).toHaveAttribute("aria-valuenow","2");
  await expect(page.getByLabel("Pista marcada manualmente")).toBeVisible();
  expect(records).toHaveLength(1);
  const stored=JSON.parse(records[0].data.comment.split("\n")[1]);
  expect(stored).toMatchObject({target:"momento",auto:0,manual:2,excerpt:"Es el tramo de arranque del día.",linked:true});
  await editor.fill("Nueva revisión.");
  await expect(page.getByLabel("Pista marcada manualmente")).toHaveCount(0);
  await page.getByRole("button",{name:"Retroalimentación: Título",exact:true}).click();
  await expect(page.getByRole("textbox",{name:"Comentario de retroalimentación"})).toBeVisible();
  await expect(page.getByRole("combobox",{name:"Nivel manual"})).toHaveCount(0);
  await page.getByRole("button",{name:"Cancelar"}).click();
  expect(records).toHaveLength(1);
});
test("retroalimentación contextual: fallo de guardado no marca pista ni pierde borrador",async({page})=>{
  await page.route("**/api/dictado-experience",async route=>{
    if(route.request().method()==="POST")return route.fulfill({status:503,json:{error:"fallo sintético"}});
    return route.fulfill({json:{records:[],profileKey:profile,truncated:false,retentionDays:90}});
  });
  await page.reload();
  await page.locator('[data-ui-id="ingreso.modalidad-cronica"]').click();
  await page.locator("[data-cronica-evidence] summary").click();
  await page.getByRole("textbox",{name:"Texto de la captura"}).fill("Es el tramo de arranque del día.");
  await page.getByRole("button",{name:"Retroalimentación: Momento",exact:true}).click();
  await page.getByRole("combobox",{name:"Nivel manual"}).selectOption("1");
  await page.getByRole("textbox",{name:"Comentario de retroalimentación"}).fill("Borrador");
  await page.getByRole("button",{name:"Guardar retroalimentación"}).click();
  await expect(page.getByText("No se confirmó el guardado.",{exact:false})).toBeVisible();
  await expect(page.getByRole("textbox",{name:"Comentario de retroalimentación"})).toHaveValue("Borrador");
  await expect(page.getByLabel("Pista marcada manualmente")).toHaveCount(0);
});

test("voz de comentarios: solo por acción expresa, aislada de la transcripción y sin envío al cancelar",async({page})=>{
  await page.addInitScript(()=>{
    const w=window as any;
    w.__feedbackSpeechStarts=0;
    class Recognition {
      lang="";continuous=false;interimResults=false;
      onresult?: (event:any)=>void;onend?:()=>void;onerror?:()=>void;
      start(){w.__feedbackSpeechStarts++;setTimeout(()=>this.onresult?.({resultIndex:0,results:[{isFinal:true,0:{transcript:"Comentario de voz sintético"}}]}),0);}
      stop(){this.onend?.();}
      abort(){this.onend?.();}
    }
    w.SpeechRecognition=w.webkitSpeechRecognition=Recognition;
  });
  let posts=0;
  page.on("request",r=>{if(r.url().endsWith("/api/dictado-experience")&&r.method()==="POST")posts++;});
  await page.reload();
  const editor=page.getByRole("textbox",{name:"Texto de la captura"});
  await editor.fill("Texto original intacto");
  await page.getByRole("button",{name:"Retroalimentación: Transcripción",exact:true}).click();
  expect(await page.evaluate(()=>(window as any).__feedbackSpeechStarts)).toBe(0);
  await page.getByRole("button",{name:"Dictar comentario",exact:true}).click();
  await expect(page.getByRole("textbox",{name:"Comentario de retroalimentación"})).toHaveValue("Comentario de voz sintético");
  await page.getByRole("button",{name:"Detener voz",exact:true}).click();
  await page.getByRole("button",{name:"Cancelar",exact:true}).click();
  await expect(editor).toHaveValue("Texto original intacto");
  expect(posts).toBe(0);
});
test("Crónica: checkbox directo sin comentario, desmarcado y reintento idempotente",async({page})=>{
  const records:any[]=[];const attempted:string[]=[];let fail=false;
  await page.route("**/api/dictado-experience",async route=>{
    if(route.request().method()==="POST"){
      const row=route.request().postDataJSON();attempted.push(row.id);
      if(fail)return route.fulfill({status:503,json:{error:"fallo sintético"}});
      if(!records.some(r=>r.id===row.id))records.unshift({...row,savedAt:new Date().toISOString()});
      return route.fulfill({json:{ok:true,id:row.id,status:"saved"}});
    }
    return route.fulfill({json:{records,profileKey:profile,truncated:false,retentionDays:90}});
  });
  await page.reload();
  await page.locator('[data-ui-id="ingreso.modalidad-cronica"]').click();
  await page.locator("[data-cronica-evidence] summary").click();
  const editor=page.getByRole("textbox",{name:"Texto de la captura"});
  await editor.fill("Es el tramo de arranque del día.");
  const checkbox=page.getByRole("checkbox",{name:"Marca manual: Momento",exact:true});
  await expect(checkbox).not.toBeChecked();
  await expect(page.getByRole("button",{name:"Retroalimentación: Momento",exact:true})).toBeEnabled();
  await checkbox.check();
  await expect(page.getByText("Marca manual guardada y verificada.")).toBeVisible();
  await expect(checkbox).toBeChecked();
  await expect(page.getByRole("meter",{name:"Momento: suficiencia"})).toHaveAttribute("aria-valuenow","1");
  expect(records).toHaveLength(1);
  expect(JSON.parse(records[0].data.comment.split("\n")[1])).toMatchObject({target:"momento",auto:0,manual:1,comment:"",linked:true});
  await expect(page.getByRole("dialog")).toHaveCount(0);
  fail=true;
  await checkbox.uncheck();
  await expect(page.getByText("No se confirmó el guardado.",{exact:false})).toBeVisible();
  await expect(page.getByText("Marca pendiente de confirmación",{exact:true})).toBeVisible();
  expect(records).toHaveLength(1);
  fail=false;
  await page.getByRole("button",{name:"Reintentar marca",exact:true}).click();
  await expect(page.getByText("Marca manual guardada y verificada.")).toBeVisible();
  await expect(checkbox).not.toBeChecked();
  expect(attempted[1]).toBe(attempted[2]);
  expect(records).toHaveLength(2);
  expect(JSON.parse(records[0].data.comment.split("\n")[1]).manual).toBe(0);
  await editor.fill("Otra revisión.");
  await expect(page.getByLabel("Pista desmarcada manualmente")).toHaveCount(0);
});

test("Retroalimentación anclada y compacta en móvil y escritorio",async({page})=>{
  for(const width of [375,1280]){
    await page.setViewportSize({width,height:812});
    const trigger=page.getByRole("button",{name:"Retroalimentación: Transcripción",exact:true});
    await trigger.scrollIntoViewIfNeeded();
    await trigger.click();
    const panel=page.getByRole("dialog",{name:"Transcripción",exact:true});
    await expect(panel).toBeVisible();
    await expect(panel).toHaveAttribute("aria-modal","false");
    const a=await trigger.boundingBox(),b=await panel.boundingBox();
    expect(a).not.toBeNull();expect(b).not.toBeNull();
    expect(a!.width).toBeLessThan(40);
    expect(b!.x).toBeGreaterThanOrEqual(0);expect(b!.x+b!.width).toBeLessThanOrEqual(width+1);
    expect(b!.y).toBeGreaterThanOrEqual(0);expect(b!.y+b!.height).toBeLessThanOrEqual(813);
    expect(Math.min(Math.abs(b!.y-a!.y-a!.height),Math.abs(a!.y-b!.y-b!.height))).toBeLessThanOrEqual(12);
    await page.getByRole("button",{name:"Cancelar",exact:true}).click();
    await expect(panel).toHaveCount(0);
    await expect(trigger).toBeFocused();
  }
});

test("Anotaciones editoriales: jerarquía visual, acceso táctil/teclado y cuatro vistas reales",async({page},testInfo)=>{
  await page.setViewportSize({width:1280,height:960});
  await page.locator('[data-ui-id="ingreso.modalidad-cronica"]').click();
  await page.locator("[data-cronica-evidence] summary").click();
  const editor=page.getByRole("textbox",{name:"Texto de la captura"});
  await editor.fill("Comienza mi turno en el centro vecinal. Me siento tranquilo y motivado.");
  const hooks=page.locator("[data-feedback-hook]");
  const trigger=page.getByRole("button",{name:"Retroalimentación: Transcripción",exact:true});
  await expect(hooks).toHaveCount(13);
  await expect(trigger).toBeEnabled();
  let posts=0;page.on("request",r=>{if(r.url().endsWith("/api/dictado-experience")&&r.method()==="POST")posts++;});
  const panel=page.getByRole("dialog",{name:"Transcripción",exact:true});
  const comment=page.getByRole("textbox",{name:"Comentario de retroalimentación"});
  for(const width of [1280,375]){
    await page.setViewportSize({width,height:960});
    for(const theme of ["dark","light"]){
      await page.evaluate(value=>{document.documentElement.dataset.theme=value;(document.activeElement as HTMLElement|null)?.blur();},theme);
      await page.mouse.move(0,0);
      await trigger.scrollIntoViewIfNeeded();
      const dot=trigger.locator("[data-feedback-dot]"),glyph=trigger.locator("[data-feedback-glyph]");
      await expect(dot).toHaveCSS("opacity",width===1280?"1":"0");
      await expect(glyph).toHaveCSS("opacity",width===1280?"0":"1");
      // All hooks must have a fully transparent resting background. A prior
      // hover/focus can still be fading during a theme or viewport transition.
      await expect.poll(async()=>hooks.evaluateAll(elements=>elements
        .filter(el=>getComputedStyle(el).backgroundColor!=="rgba(0, 0, 0, 0)")
        .map(el=>({hook:el.getAttribute("data-feedback-hook"),background:getComputedStyle(el).backgroundColor}))),{timeout:2000}).toEqual([]);
      const metrics=await hooks.evaluateAll(elements=>elements.map(el=>{
        const r=el.getBoundingClientRect(),style=getComputedStyle(el),g=el.querySelector("[data-feedback-glyph]")!.getBoundingClientRect(),dot=el.querySelector("[data-feedback-dot]")!.getBoundingClientRect();
        return {w:r.width,h:r.height,glyph:g.width,dot:dot.width,border:style.borderTopWidth,bg:style.backgroundColor};
      }));
      for(const m of metrics){expect(m.w).toBeGreaterThanOrEqual(24);expect(m.h).toBeGreaterThanOrEqual(24);expect(m.w).toBeLessThanOrEqual(34);expect(m.glyph).toBeLessThanOrEqual(12);expect(m.dot).toBeLessThanOrEqual(5);expect(m.border).toBe("0px");expect(m.bg).toBe("rgba(0, 0, 0, 0)");}
      const contrasts=await hooks.evaluateAll(elements=>{
        const canvas=document.createElement("canvas");canvas.width=canvas.height=1;const ctx=canvas.getContext("2d")!;
        const pixel=(color:string)=>{ctx.clearRect(0,0,1,1);ctx.fillStyle=color;ctx.fillRect(0,0,1,1);return [...ctx.getImageData(0,0,1,1).data];};
        const lum=(rgb:number[])=>rgb.slice(0,3).map(v=>{const c=v/255;return c<=0.04045?c/12.92:Math.pow((c+0.055)/1.055,2.4);}).reduce((sum,v,i)=>sum+v*[0.2126,0.7152,0.0722][i],0);
        return elements.map(el=>{let bg:number[]=[255,255,255,255];for(let p:Element|null=el;p;p=p.parentElement){const sample=pixel(getComputedStyle(p).backgroundColor);if(sample[3]===255){bg=sample;break;}}
          const fg=pixel(getComputedStyle(el).color),a=lum(bg),b=lum(fg);return {hook:el.getAttribute("data-feedback-hook"),ratio:(Math.max(a,b)+0.05)/(Math.min(a,b)+0.05)};});
      });
      for(const c of contrasts)expect(c.ratio,c.hook||"hook").toBeGreaterThanOrEqual(3);
      const field=await editor.evaluate(el=>({field:el.getBoundingClientRect().width,wrapper:el.parentElement!.getBoundingClientRect().width}));
      expect(Math.abs(field.field-field.wrapper)).toBeLessThan(1.5);
      const collisions=await hooks.evaluateAll(elements=>{
        const controls=Array.from(document.querySelectorAll('[data-ui-id="ingreso.container"] input,[data-ui-id="ingreso.container"] textarea,[data-ui-id="ingreso.container"] button:not([data-feedback-hook])'));
        const visible=(r:DOMRect)=>r.width>0&&r.height>0;
        return elements.flatMap(el=>{const a=el.getBoundingClientRect();return controls.flatMap(control=>{const b=control.getBoundingClientRect();const overlap=Math.min(a.right,b.right)-Math.max(a.left,b.left)>1&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1;return visible(a)&&visible(b)&&overlap?[{hook:el.getAttribute("data-feedback-hook"),control:control.getAttribute("data-ui-id")||control.getAttribute("aria-label")||control.tagName}]:[];});});
      });
      expect(collisions).toEqual([]);
      await page.locator('[data-ui-id="ingreso.container"]').screenshot({path:testInfo.outputPath("feedback-visual",theme+"-"+width+"-reposo.png"),animations:"disabled"});
      await trigger.scrollIntoViewIfNeeded();
      if(width===1280){
        await trigger.hover();
        await expect(glyph).toHaveCSS("opacity","1");
        await expect(dot).toHaveCSS("opacity","0");
      }
      await trigger.focus();
      await trigger.press("Enter");
      await expect(panel).toBeVisible();
      await expect(trigger).toHaveAttribute("aria-expanded","true");
      await expect(panel).toHaveAttribute("aria-modal","false");
      await expect(panel).toHaveAttribute("popover","manual");
      await expect(panel).toHaveAttribute("data-detached","false");
      await expect(glyph).toHaveCSS("opacity","1");
      await comment.fill("Comentario sintético para revisar el diseño.");
      // The viewport can scroll on focus/fill. Observe the strict 12px edge
      // contract after its next layout frame, not a transient pre-frame box.
      const assertAnchor=async()=>{
        await expect.poll(async()=>{
          const [a,b]=await Promise.all([trigger.boundingBox(),panel.boundingBox()]);
          if(!a||!b)return Infinity;
          if(b.x<0||b.y<0||b.x+b.width>width+1||b.y+b.height>961)return Infinity;
          return Math.min(Math.abs(b.y-a.y-a.height),Math.abs(a.y-b.y-b.height));
        },{timeout:2000}).toBeLessThanOrEqual(12);
      };
      await assertAnchor();
      await panel.getByText("Privacidad y conservación",{exact:true}).click();
      await assertAnchor();
      await panel.getByText("Privacidad y conservación",{exact:true}).click();
      await assertAnchor();
      await page.screenshot({path:testInfo.outputPath("feedback-visual",theme+"-"+width+"-comentario.png"),animations:"disabled"});
      await comment.press("Escape");
      await expect(panel).toHaveCount(0);await expect(trigger).toBeFocused();
      await expect(editor).toHaveValue("Comienza mi turno en el centro vecinal. Me siento tranquilo y motivado.");
    }
  }
  expect(posts).toBe(0);
});

test.describe("Ganchos en pantalla táctil",()=>{
  test.use({hasTouch:true,isMobile:true,viewport:{width:375,height:812}});
  test("tap directo abre el comentario sin gesto hover ni enviar datos",async({page})=>{
    const trigger=page.getByRole("button",{name:"Retroalimentación: Título",exact:true});
    await expect(trigger).toBeEnabled();
    await expect(trigger.locator("[data-feedback-glyph]")).toHaveCSS("opacity","1");
    const box=await trigger.boundingBox();expect(box!.width).toBeGreaterThanOrEqual(32);expect(box!.height).toBeGreaterThanOrEqual(32);
    let posts=0;page.on("request",r=>{if(r.url().endsWith("/api/dictado-experience")&&r.method()==="POST")posts++;});
    await trigger.tap();
    const panel=page.getByRole("dialog",{name:"Título",exact:true});
    await expect(panel).toBeVisible();
    const input=panel.getByRole("textbox",{name:"Comentario de retroalimentación"});
    await input.fill("Borrador táctil sintético.");
    await panel.getByRole("button",{name:"Cancelar",exact:true}).tap();
    await expect(panel).toHaveCount(0);expect(posts).toBe(0);
  });
});
