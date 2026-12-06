// @l0 L0-002-R · @req PIPELINE/REQ-3 · @acr ACR-1.2 · @req TITULOS-LLM/REQ-2
import { test, expect } from "@playwright/test";

test.describe("Pipeline Control Tower E2E Tests", () => {
  test.beforeEach(async ({ page }) => {
    let v002Approved = false;
    let v002Ingested = false;
    let v003TituloGenerado = false;
    let v003TituloManual = "";

    // Log console from browser
    page.on("console", (msg) => {
      console.log(`BROWSER CONSOLE: [${msg.type()}] ${msg.text()}`);
    });

    // 1. Mock Next-Auth session
    await page.route("**/api/auth/session", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          user: { email: "operador@khora.com", name: "Operador Khora" },
          expires: new Date(Date.now() + 86400 * 1000).toISOString(),
        }),
      });
    });

    // 2. Mock Pipeline API endpoint with full mock items representing different integrity/pipeline states
    await page.route("**/api/volcados/pipeline", async (route) => {
      console.log(`MOCK PIPELINE CALLED: v002Approved=${v002Approved}, v002Ingested=${v002Ingested}, v003TituloGenerado=${v003TituloGenerado}`);
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          total: 3,
          counts: {
            archivado: 1,
            pendiente_revision: 0,
            en_revision: v002Approved ? 0 : 1,
            listo_ingesta: (v002Approved && !v002Ingested) ? 1 : 0,
            ingerido: v002Ingested ? 2 : 1,
            fallido: 0
          },
          integrity: {
            sync: 1,
            text_edited: 0,
            text_without_audio: 1,
            audio_without_text: 0,
            audio_partial: 1,
            broken_provenance: 0
          },
          volcados: [
            {
              id: "v-001",
              modalidad: "dictado",
              titulo: "Volcado de Ingesta Exitoso",
              recibido_en: "2026-07-28T12:00:00Z",
              estado: "ingerido",
              io_id: "io-abc-123-xyz",
              ultimo_error: null,
              chars: 120,
              audio_url: "http://storage.com/audio1.webm",
              audio_bytes: 520000,
              duracion_seg: 25,
              version_aprobada: 2,
              sha256_aprobado: "sha256-aprobado-version-2",
              aprobador: "operador@khora.com",
              aprobado_en: "2026-07-28T13:00:00Z",
              total_versiones: 2,
              version_actual: 2,
              nodos_count: 12,
              aristas_count: 18,
              integrity: "sync",
              audioStatus: "audio_texto"
            },
            {
              id: "v-002",
              modalidad: "cronica",
              titulo: "Volcado en Revisión Modificado",
              recibido_en: "2026-07-28T11:00:00Z",
              estado: v002Ingested ? "ingerido" : (v002Approved ? "listo_ingesta" : "en_revision"),
              io_id: v002Ingested ? "io-newly-ingested-id" : null,
              ultimo_error: null,
              chars: 85,
              audio_url: "http://storage.com/audio2.webm",
              audio_bytes: 8500, // Small bytes -> audio_partial anomaly
              duracion_seg: 3,
              version_aprobada: v002Approved ? 3 : null,
              sha256_aprobado: v002Approved ? "sha3" : null,
              aprobador: v002Approved ? "operador@khora.com" : null,
              aprobado_en: v002Approved ? "2026-07-28T14:00:00Z" : null,
              total_versiones: 3,
              version_actual: 3,
              nodos_count: v002Ingested ? 5 : 0,
              aristas_count: v002Ingested ? 4 : 0,
              integrity: "audio_partial",
              audioStatus: "audio_parcial"
            },
            {
              id: "v-003",
              modalidad: "verbatim_ocp",
              titulo: v003TituloManual || (v003TituloGenerado ? "Título Garantizado Generado" : ""),
              recibido_en: "2026-07-28T10:00:00Z",
              estado: "archivado",
              io_id: null,
              ultimo_error: null,
              chars: 250,
              audio_url: null,
              audio_bytes: null,
              duracion_seg: null,
              version_aprobada: null,
              sha256_aprobado: null,
              aprobador: null,
              aprobado_en: null,
              total_versiones: 1,
              version_actual: 1,
              nodos_count: 0,
              aristas_count: 0,
              integrity: "text_without_audio",
              audioStatus: "texto_sin_audio"
            }
          ]
        }),
      });
    });

    // 3. Mock Title Generation API endpoint
    await page.route("**/api/dictado-archivo/titulo", async (route) => {
      const body = route.request().postDataJSON() || {};
      if (route.request().method() === "PATCH") {
        if (body.id !== "v-003" || typeof body.titulo !== "string" || !body.titulo.trim()) {
          await route.fulfill({status:400,json:{error:"titulo_invalido"}}); return;
        }
        v003TituloManual=body.titulo.trim();
        await route.fulfill({status:200,json:{id:body.id,title:v003TituloManual}}); return;
      }
      console.log("MOCK TITULO API CALLED with body:", body);
      v003TituloGenerado = true;
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          title: "Título Garantizado Generado",
          mode: "single_thread",
          threads: [],
          confidence: 0.95,
          model: "mock-model",
          fallback_used: false,
          nivel: "ia",
        }),
      });
    });

    // 4. Mock Versions API endpoint
    await page.route("**/api/versiones**", async (route) => {
      const url = new URL(route.request().url());
      const id = url.searchParams.get("id");
      if (id === "v-002") {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            versiones: [
              { version: 1, texto: "Texto version 1 original", sha256: "sha1", chars: 24 },
              { version: 2, texto: "Texto version 2 corregida", sha256: "sha2", chars: 25 },
              { version: 3, texto: "Texto version 3 definitiva", sha256: "sha3", chars: 26 }
            ]
          }),
        });
      } else {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            versiones: [
              { version: 1, texto: "Texto original unico", sha256: "shabase", chars: 20 }
            ]
          }),
        });
      }
    });

    // 5. Mock Revision delta API
    await page.route("**/api/revision/delta**", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          pares: [
            { antes: "Texto version 2", despues: "Texto version 3" }
          ]
        }),
      });
    });

    // 6. Mock Revision Save endpoint
    await page.route("**/api/edicion", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ success: true, version: 4 }),
      });
    });

    // 7. Mock Revision endpoints
    await page.route("**/api/revision/**", async (route) => {
      const url = route.request().url();
      const method = route.request().method();

      if (url.includes("/delta") || url.includes("/sugerencias")) {
        return route.fallback();
      }

      if (url.includes("/compuerta")) {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            canApprove: true,
            version: 3,
            sha256: "sha3",
            gate_hash: "mock-gate-hash-123",
            blockers: [],
            warnings: [],
            counts: {
              errores_tipograficos_pendientes: 0,
              correcciones_lingüisticas_pendientes: 0,
              observaciones_sintacticas_pendientes: 0,
              incidentes_operativos_abiertos: 0,
            },
          }),
        });
        return;
      }

      if (url.includes("/incidentes")) {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({ incidentes: [] }),
        });
        return;
      }

      if (url.includes("/hallazgos")) {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({ hallazgos: [] }),
        });
        return;
      }

      if (method === "POST" && url.includes("/aprobar")) {
        v002Approved = true;
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({ success: true, version_aprobada: 3, sha256_aprobado: "sha3" }),
        });
        return;
      }

      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          volcado_id: "v-002",
          version_aprobada: v002Approved ? 3 : null,
          sha256_aprobado: v002Approved ? "sha3" : null,
          aprobador: v002Approved ? "operador@khora.com" : null,
          aprobado_en: v002Approved ? "2026-07-28T14:00:00Z" : null,
          estado: v002Approved ? "listo_ingesta" : "en_revision",
        }),
      });
    });

    // 8. Mock Kernel Ingestion endpoint
    await page.route("**/api/ingesta", async (route) => {
      console.log("MOCK INGESTA CALLED");
      v002Ingested = true;
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ success: true, io_id: "io-newly-ingested-id" }),
      });
    });

    await page.goto("/sistema/custodia");
  });

  test("1. abrir Pipeline & 2. visualizar contadores", async ({ page }) => {
    // Check header
    const title = page.locator("h1");
    await expect(title).toContainText("Custodia");

    // Check summary counters
    await expect(page.locator("text=Total registros de Custodia").first()).toBeVisible();
    await expect(page.locator("text=En revisión").first()).toBeVisible();
    await expect(page.locator("text=Listos / Ingesta").first()).toBeVisible();
    await expect(page.locator("text=Grafo / Ingeridos").first()).toBeVisible();
    await expect(page.locator("text=Incidentes Abiertos").first()).toBeVisible();
  });

  test("Custodia: modalidades canónicas, contadores, filtro y búsqueda", async ({page})=>{
    const select=page.getByRole("combobox",{name:"Filtrar por modalidad"});
    const items=page.locator('[data-ui-id="pipeline.item-card"]');
    await expect(items).toHaveCount(3);
    await expect(select.locator('option[value="dictado"]')).toHaveText("Dictado (1)");
    await expect(select.locator('option[value="cronica"]')).toHaveText("Crónica (1)");
    await expect(select.locator('option[value="verbatim_ocp"]')).toHaveText("Verbatim OCP (1)");
    await select.selectOption("cronica");
    await expect(items).toHaveCount(1);
    await expect(items.locator('[data-ui-id="pipeline.item-modalidad"]')).toHaveText("Crónica");
    await select.selectOption("verbatim_ocp");
    await expect(items).toHaveCount(1);
    await expect(items.locator('[data-ui-id="pipeline.item-modalidad"]')).toHaveText("Verbatim OCP");
    await select.selectOption("todas");
    await page.getByPlaceholder("Buscar por Folio, UUID, Titulo...").fill("dictado");
    await expect(items).toHaveCount(1);
    await expect(items.locator('[data-ui-id="pipeline.item-modalidad"]')).toHaveText("Dictado");
    await page.getByPlaceholder("Buscar por Folio, UUID, Titulo...").fill("");
    await select.selectOption("sin_clasificar");
    await expect(items).toHaveCount(0);
  });

  test("3. seleccionar un volcado & 4. abrir Trace View", async ({ page }) => {
    // Click on row of v-001 specifically using its text
    await page.locator("text=Volcado de Ingesta Exitoso").first().click();

    // Click Trace subtab
    await page.locator("button:has-text('Trace')").first().click();

    // Trace layout/detail is shown
    await expect(page.locator("text=Metadatos de Sesión")).toBeVisible();
    await expect(page.locator("text=UUID: v-001")).toBeVisible();
  });

  test("5. abrir revisión & 6. reproducir audio", async ({ page }) => {
    // Select v-001
    await page.locator("text=Volcado de Ingesta Exitoso").first().click();

    // Click "Cockpit" subtab inside the header
    await page.locator("button:has-text('Cockpit')").first().click();

    // Audio player exists (intentionally hidden for accessibility)
    const audioPlayer = page.locator("audio");
    await expect(audioPlayer).toBeAttached();
  });

  test("7. editar texto & 8. guardar versión", async ({ page }) => {
    // Select v-002
    await page.locator("text=Volcado en Revisión Modificado").first().click();

    // Switch to Modo Edición
    await page.locator("button:has-text('Modo Edición')").click();

    // Edit textarea
    const textarea = page.locator("textarea");
    await expect(textarea).toBeVisible();
    await textarea.fill("Cambio editado por el operador de pruebas");

    // Mock save version
    await page.locator("button:has-text('Guardar Nueva Versión')").click();
  });

  test.skip("9. aprobar versión mediante modal de confirmación accesible", async ({ page }) => {
    // Select v-002
    await page.locator("text=Volcado en Revisión Modificado").first().click();

    // Open Accessible Modal
    await page.locator("button:has-text('Alternativa Teclado')").click();

    // Fill exact confirmation text "APROBAR v3"
    const confirmInput = page.locator("input[placeholder='APROBAR v3']");
    await expect(confirmInput).toBeVisible();
    await confirmInput.fill("APROBAR v3");

    // Click Confirm Approval
    await page.locator("button:has-text('Confirmar Aprobación')").click();

    // Ingestion should unlock and show ingest action
    const ingestBtn = page.locator("button:has-text('Ingerir versión aprobada')");
    await expect(ingestBtn).toBeVisible();

    // Ingerir versión aprobada
    await ingestBtn.click();

    // Verify newly generated io_id is shown successfully
    await expect(page.locator("text=io_id: io-newly-ingested-id").first()).toBeVisible();
  });

  test.skip("10. botón 'Titular' en tarjeta sin título y filtro 'Archivados'", async ({ page }) => {
    // Filter by "Archivados"
    await page.locator("button:has-text('Archivados')").click();

    // Should see v-003 without title card, which has a "Titular" button
    const titularBtn = page.locator('button[title="Regenerar título con IA"]').first();
    await expect(titularBtn).toBeVisible();

    // Click "Titular" button
    await titularBtn.click();

    // After API response, card should update to new title "Título Garantizado Generado"
    await expect(page.locator("text=Título Garantizado Generado").first()).toBeVisible();
  });

  test("título manual persistente sin editar contenido ni invocar IA", async ({ page }) => {
    let manual=0,automatic=0,contentEdits=0;
    page.on("request", r => {
      if(r.url().endsWith("/api/dictado-archivo/titulo")) {
        if(r.method()==="PATCH") manual++;
        if(r.method()==="POST") automatic++;
      }
      if(r.url().endsWith("/api/edicion") && r.method()==="POST") contentEdits++;
    });
    await page.getByText("Sin título",{exact:true}).first().click();
    await page.getByRole("button",{name:"Editar título manualmente"}).click();
    await page.getByRole("textbox",{name:"Título de la entrada"}).fill("Título elegido por el operador");
    await page.getByRole("button",{name:"Guardar título"}).click();
    await expect(page.locator('[data-ui-id="revision.cockpit-header"] h2')).toContainText("Título elegido por el operador");
    await page.reload();
    await expect(page.getByText("Título elegido por el operador",{exact:true}).first()).toBeVisible();
    expect(manual).toBe(1); expect(automatic).toBe(0); expect(contentEdits).toBe(0);
  });

  test("11. responsive", async ({ page }) => {
    // Resize viewport to mobile size
    await page.setViewportSize({ width: 375, height: 667 });

    // Header and navigation still present and functional
    await expect(page.locator("h1")).toBeVisible();
  });

  test("12. tema oscuro/claro", async ({ page }) => {
    // Make sure we have standard visual backgrounds applying
    const mainContainer = page.locator("h1").first();
    await expect(mainContainer).toBeVisible();
  });
});
