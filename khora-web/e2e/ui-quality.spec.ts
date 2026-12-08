import { test, expect } from "@playwright/test";

const PRODUCT_ROUTES = [
  "/",
  "/sistema/custodia",
  "/sistema/ingreso",
  "/sistema/consulta",
  "/sistema/kpis",
  "/grafo",
  "/mapa",
  "/herramientas",
  "/herramientas/opi-vri",
  "/herramientas/bitacora",
  "/roadmap",
  "/adherence",
  "/sistema/seguridad",
  "/sistema/mcp",
  "/sistema/otros",
  "/sistema/registro",
  "/sistema/boveda",
  "/sistema/entorno-persistente",
];

const UI_REVIEW_SCREENS = [
  "ingreso",
  "archivo",
  "revision",
  "aprobacion",
  "ingesta",
  "registro",
  "grafo",
  "consulta",
  "kpi",
];

async function assertBasicAccessibility(page: import("@playwright/test").Page) {
  await expect(page.locator("html")).toHaveAttribute("lang", "es");

  const unnamedControls = await page.locator("button, a, input, select, textarea").evaluateAll((elements) =>
    elements
      .map((element) => {
        const el = element as HTMLElement & { labels?: NodeListOf<HTMLLabelElement> | null };
        const ariaLabel = el.getAttribute("aria-label");
        const title = el.getAttribute("title");
        const placeholder = el.getAttribute("placeholder");
        const text = (el.textContent || "").trim();
        const labelsText = el.labels ? Array.from(el.labels).map((label) => label.textContent || "").join(" ").trim() : "";
        return {
          tag: el.tagName,
          name: ariaLabel || labelsText || title || text || placeholder || "",
          html: el.outerHTML.slice(0, 240),
        };
      })
      .filter((item) => !item.name)
  );

  expect(unnamedControls, "Todo control interactivo debe tener nombre accesible").toEqual([]);

  const nonNativeRoleButtons = await page.locator('[role="button"]').evaluateAll((elements) =>
    elements
      .filter((element) => !["BUTTON", "INPUT"].includes(element.tagName))
      .map((element) => element.outerHTML.slice(0, 240))
  );
  expect(nonNativeRoleButtons, "No se aceptan controles simulados como div[role=button]").toEqual([]);

  const invalidImages = await page.locator("img").evaluateAll((images) =>
    images
      .filter((image) => !image.hasAttribute("alt") && image.getAttribute("role") !== "presentation")
      .map((image) => image.outerHTML.slice(0, 240))
  );
  expect(invalidImages, "Toda imagen debe declarar alt o role=presentation").toEqual([]);

  await expect(page.locator("h1").first(), "Cada superficie debe tener un h1").toBeVisible();

  const horizontalOverflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(horizontalOverflow, "No debe existir overflow horizontal relevante").toBeLessThanOrEqual(8);
}

for (const viewport of [
  { name: "desktop", width: 1440, height: 900 },
  { name: "mobile", width: 390, height: 844 },
]) {
  test.describe("UI Quality · " + viewport.name, () => {
    test.use({ viewport });

    test("todas las superficies de producto renderizan y mantienen accesibilidad básica", async ({ page }) => {
      const pageErrors: string[] = [];
      page.on("pageerror", (error) => pageErrors.push(error.message));

      for (const route of PRODUCT_ROUTES) {
        const response = await page.goto(route, { waitUntil: "domcontentloaded" });
        expect(response?.status() ?? 0, "La ruta " + route + " no debe responder 4xx/5xx").toBeLessThan(400);
        await expect(page.locator('[data-testid="khora-splash"]')).toHaveCount(0, { timeout: 3000 });
        await expect(page.locator("body")).toBeVisible();
        await assertBasicAccessibility(page);
      }

      expect(pageErrors, "No se permiten errores JavaScript no controlados").toEqual([]);
    });

    test("la navegación mantiene ingreso como una sola superficie y conserva submenús externos", async ({ page }) => {
      await page.goto("/sistema/custodia", { waitUntil: "domcontentloaded" });
      await expect(page.locator('[data-testid="khora-splash"]')).toHaveCount(0, { timeout: 3000 });

      await expect(page.locator("[data-navigation-entry]")).toHaveCount(6);
      const primaryIds = await page.locator("[data-navigation-entry]").evaluateAll((nodes) => nodes.map((node) => node.getAttribute("data-navigation-entry")));
      expect(primaryIds).toEqual(["ingreso", "custodia", "grafo", "consulta", "seguridad", "sistema"]);
      await expect(page.getByRole("link", { name: "Ingreso", exact: true })).toBeVisible();
      await expect(page.getByRole("link", { name: "Custodia", exact: true })).toBeVisible();
      await expect(page.getByRole("link", { name: "Capturar", exact: true })).toHaveCount(0);
      await expect(page.getByRole("link", { name: "Dictado", exact: true })).toHaveCount(0);
      await expect(page.getByRole("link", { name: "Edición", exact: true })).toHaveCount(0);
      await expect(page.getByRole("link", { name: "Ingesta", exact: true })).toHaveCount(0);

      await page.goto("/sistema/ingreso", { waitUntil: "domcontentloaded" });
      await expect(page.getByRole("navigation", { name: "Modos de Ingreso" })).toHaveCount(0);

      await page.getByRole("button", { name: "Seguridad", exact: true }).click();
      const securityMenu = page.getByRole("navigation", { name: "Menú Seguridad" });
      await expect(securityMenu).toBeVisible();
      for (const name of ["Seguridad", "Entorno Persistente", "Bóveda", "Control MCP"]) {
        await expect(securityMenu.getByRole("link", { name, exact: true })).toBeVisible();
      }

      await page.getByRole("button", { name: "Seguridad", exact: true }).click();
      await expect(securityMenu).toHaveCount(0);

      await page.getByRole("button", { name: "Sistema", exact: true }).click();
      const systemMenu = page.getByRole("navigation", { name: "Menú Sistema" });
      await expect(systemMenu).toBeVisible();
      for (const name of ["Herramientas", "OPI / VRI", "KPIs", "Roadmap", "Adherencia", "Evidencia normativa", "Registro"]) {
        await expect(systemMenu.getByRole("link", { name, exact: true })).toBeVisible();
      }
      await expect(systemMenu.getByRole("link", { name: "Seguridad", exact: true })).toHaveCount(0);
      await expect(systemMenu.getByRole("link", { name: "Capturar", exact: true })).toHaveCount(0);
      await expect(systemMenu.getByRole("link", { name: "Dictado", exact: true })).toHaveCount(0);

      await page.getByRole("button", { name: "Sistema", exact: true }).click();
      await expect(systemMenu).toHaveCount(0);
    });

    test("los aliases históricos resuelven a superficies canónicas", async ({ page }) => {
      const aliases: Array<[string, RegExp]> = [
        ["/sistema/boveda", /\/sistema\/seguridad\?tab=boveda$/],
        ["/sistema/entorno-persistente", /\/sistema\/seguridad\?tab=entorno-persistente$/],
        ["/herramientas/bitacora", /\/sistema\/custodia$/],
        ["/capturar", /\/sistema\/ingreso$/],
        ["/sistema/dictado", /\/sistema\/ingreso$/],
        ["/sistema/editar", /\/sistema\/editar$/],
        ["/sistema/ingesta", /\/sistema\/custodia$/],
      ];

      for (const [alias, canonical] of aliases) {
        await page.goto(alias, { waitUntil: "domcontentloaded" });
        await expect(page).toHaveURL(canonical);
        await expect(page.locator("h1").first()).toBeVisible();
        if (alias === "/sistema/editar") {
          await expect(page.getByRole("heading", { name: /^Custodia$/ }).first()).toBeVisible();
        }
      }
    });

    test("ING-DIRECT-01 contract: editor alias retains direct route and only the opened approved tuple is sent", async ({ page }) => {
  const digest = "a".repeat(64);
  const sentTuples: { volcado_id: string; version: string; sha256: string }[] = [];
  await page.route("**/api/auth/session", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ user: { email: "operator@example.invalid" }, expires: new Date(Date.now()+3600000).toISOString() }) });
  });
  await page.route("**/api/volcados/pipeline", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({
      total: 1,
      counts: { archivado: 0, pendiente_revision: 0, en_revision: 0, listo_ingesta: 1, ingerido: 0, fallido: 0 },
      integrity: { sync: 1, text_without_audio: 0 },
      volcados: [{ id: "tuple-volcado-01", folio: 1, titulo: "Tuple test", estado: "listo_ingesta", version_aprobada: 2, sha256_aprobada: digest, version_actual: 2, session_id: "tuple-session", partes_count: 0 }]
    }) });
  });
  await page.route("**/api/versiones?id=tuple-volcado-01", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ versiones: [
      { version: 1, texto: "older version", sha256: "b".repeat(64) },
      { version: 2, texto: "approved version", sha256: digest }
    ]}) });
  });
  await page.route("**/api/audio/tuple-volcado-01/manifiesto", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ partes: [] }) });
  });
  await page.route("**/api/revision/tuple-volcado-01/compuerta", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ canApprove: false, version: 2, sha256: digest, blockers: [], warnings: [], counts: {} }) });
  });
  await page.route("**/api/revision/tuple-volcado-01/incidentes", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ incidentes: [] }) });
  });
  await page.route("**/api/revision/tuple-volcado-01/hallazgos?version=2", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ hallazgos: [] }) });
  });
  await page.route("**/api/ingesta", async (route) => {
    const body = route.request().postData() || "";
    const pick = (name: string) => body.match(new RegExp(`name="${name}"\\r\\n\\r\\n([^\\r\\n]+)`))?.[1] || "";
    sentTuples.push({ volcado_id: pick("volcado_id"), version: pick("version"), sha256: pick("sha256") });
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ io_id: "io-tuple-test", idempotent: sentTuples.length > 1 }),
    });
  });

  await page.goto("/sistema/editar?volcado_id=tuple-volcado-01&version=2");
  await expect(page).toHaveURL(/\/sistema\/editar\?volcado_id=tuple-volcado-01&version=2$/);
  await expect(page.getByRole("button", { name: "Ingerir esta version", exact: true })).toBeVisible();
  const exactTuple = { volcado_id: "tuple-volcado-01", version: "2", sha256: digest };
  await page.getByRole("button", { name: "Ingerir esta version", exact: true }).click();
  await expect.poll(() => sentTuples.length).toBe(1);
  expect(sentTuples[0]).toEqual(exactTuple);

  await page.goto("/sistema/editar?volcado_id=tuple-volcado-01&version=1");
  await expect(page).toHaveURL(/\/sistema\/editar\?volcado_id=tuple-volcado-01&version=1$/);
  await expect(page.getByRole("button", { name: "Ingerir esta version", exact: true })).toHaveCount(0);
  expect(sentTuples).toHaveLength(1);

  // Repetir la misma ratificada debe volver a enviar exactamente la misma terna.
  await page.goto("/sistema/editar?volcado_id=tuple-volcado-01&version=2");
  await expect(page).toHaveURL(/\/sistema\/editar\?volcado_id=tuple-volcado-01&version=2$/);
  await expect(page.getByRole("button", { name: "Ingerir esta version", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Ingerir esta version", exact: true }).click();
  await expect.poll(() => sentTuples.length).toBe(2);
  expect(sentTuples).toEqual([exactTuple, exactTuple]);
});

    test("las pestañas de Seguridad exponen semántica ARIA coherente", async ({ page }) => {
      await page.goto("/sistema/seguridad", { waitUntil: "domcontentloaded" });
      await expect(page.locator('[data-testid="khora-splash"]')).toHaveCount(0, { timeout: 3000 });
      const tabs = page.getByRole("tab");
      await expect(tabs).toHaveCount(4);
      expect(await tabs.evaluateAll((nodes) => nodes.filter((node) => node.getAttribute("tabindex") === "0").length)).toBe(1);
      for (const tab of await tabs.all()) {
        const controls = await tab.getAttribute("aria-controls");
        expect(controls).toBeTruthy();
        await expect(page.locator("#" + controls)).toHaveAttribute("aria-labelledby", await tab.getAttribute("id") || "");
      }

      const firstTab = tabs.filter({ hasText: "Seguridad" }).first();
      await firstTab.focus();
      await page.keyboard.press("End");
      await expect(page.getByRole("tab", { name: "Control MCP", exact: true })).toHaveAttribute("aria-selected", "true");
      await expect(page.getByRole("tab", { name: "Control MCP", exact: true })).toBeFocused();
      await page.keyboard.press("Home");
      await expect(page.getByRole("tab", { name: "Seguridad", exact: true })).toHaveAttribute("aria-selected", "true");
      await expect(page.getByRole("tab", { name: "Seguridad", exact: true })).toBeFocused();
      await page.keyboard.press("ArrowRight");
      await expect(page.getByRole("tab", { name: "Entorno Persistente", exact: true })).toHaveAttribute("aria-selected", "true");
      await expect(page.getByRole("tab", { name: "Entorno Persistente", exact: true })).toBeFocused();
    });

    test("Control MCP: elección explícita, permisos, vigencia y emisión sin ampliar el perfil", async ({ page }) => {
      const scopes = ["custodia:metadata:read", "custodia:content:read", "custodia:integrity:verify", "runtime:read", "volcados:read", "norm:turn", "jules:read", "jules:write"];
      const synthetic = "synthetic-mcp-ui-fixture";
      const issued: Array<{ scopes: string[]; expires_in_seconds: number; etiqueta: string }> = [];
      let active: Array<Record<string, unknown>> = [];
      await page.route("**/api/mcp/revocacion", async route => {
        expect(route.request().method()).toBe("GET");
        await route.fulfill({ json: { generacion: 9, ultimoTokenAt: null } });
      });
      await page.route("**/api/mcp/manual-token", async route => {
        if (route.request().method() === "POST") {
          const body = route.request().postDataJSON();
          issued.push(body);
          const now = new Date(), expires = new Date(now.getTime() + body.expires_in_seconds * 1000).toISOString();
          active = [{ id: "fixture-id", etiqueta: body.etiqueta, scope: body.scopes.join(" "), token_prefix: "synthetic", emitido_en: now.toISOString(), expira_en: expires, ultimo_uso_en: null }];
          await route.fulfill({ json: { id: "fixture-id", token: synthetic, bearer: "Bearer " + synthetic, expires_at: expires, server_now: now.toISOString() } });
        } else {
          expect(route.request().method()).toBe("GET");
          await route.fulfill({ json: { tokens: active, server_now: new Date().toISOString() } });
        }
      });
      await page.goto("/sistema/mcp", { waitUntil: "domcontentloaded" });
      await expect(page.locator('[data-testid="khora-splash"]')).toHaveCount(0, { timeout: 3000 });
      await expect(page.getByRole("heading", { name: "Control MCP & Revocación" })).toBeVisible();
      const summary = page.getByRole("status", { name: "Resumen de permisos" });
      const generate = page.getByRole("button", { name: "Generar Bearer Token Manual" });
      const full = page.getByRole("button", { name: /^Acceso completo/ });
      const custom = page.getByRole("button", { name: /^Personalizar permisos/ });
      const voice = page.getByRole("checkbox", { name: /Solo registros de voz/ });
      const expiry = page.getByLabel("Vigencia del token");
      await expect(generate).toBeEnabled();
      await expect(summary).toContainText("3 de 8");
      await expect(full).toHaveAttribute("aria-pressed", "false");
      await expect(custom).toHaveAttribute("aria-expanded", "false");
      await custom.click();
      await expect(page.getByRole("checkbox")).toHaveCount(9);
      await expect(page.getByRole("checkbox", { name: "Metadatos e inventarios", exact: true })).toBeChecked();
      await expect(page.getByRole("checkbox", { name: "Agentes externos: operación", exact: true })).not.toBeChecked();
      await expect(expiry).toHaveValue("7776000");
      await expect(expiry.locator("option")).toHaveText(["5 minutos","30 minutos","1 hora","4 horas","8 horas","1 día","1 semana","30 días","90 días","365 días","Personalizada"]);
      await expiry.selectOption("604800");
      await voice.check();
      await expect(summary).toContainText("1 permiso exclusivo");
      await expect(expiry).toHaveValue("86400");
      await expect(expiry.locator("option")).toHaveText(["5 minutos","30 minutos","1 hora","4 horas","8 horas","24 horas","Personalizada"]);
      await expiry.selectOption("14400");
      await voice.uncheck();
      await expect(expiry).toHaveValue("14400");
      await expiry.selectOption("28800");
      await voice.check();
      await expect(expiry).toHaveValue("28800");
      await expect(page.getByRole("checkbox", { name: "Metadatos e inventarios", exact: true })).not.toBeChecked();
      await expiry.selectOption("custom");
      await page.getByLabel("Duración personalizada").fill("2");
      await page.getByLabel("Unidad de duración").selectOption("60");
      await full.click();
      await expect(full).toHaveAttribute("aria-pressed", "true");
      await expect(summary).toContainText("8 de 8");
      await expect(custom).toHaveAttribute("aria-expanded", "false");
      await expect(expiry).toHaveValue("custom");
      await expect(page.getByLabel("Duración personalizada")).toHaveValue("2");
      await expect(page.getByLabel("Unidad de duración")).toHaveValue("60");
      await expect(summary).toContainText("aprobación de planes");
      expect(issued).toHaveLength(0);
      await assertBasicAccessibility(page);
      await test.info().attach("control-mcp-" + viewport.name, { body: await page.screenshot({ fullPage: true }), contentType: "image/png" });
      await generate.click();
      await expect.poll(() => issued.length).toBe(1);
      expect(issued[0].scopes).toEqual(scopes);
      expect(issued[0].expires_in_seconds).toBe(120);
      await expect(page.getByText("Secreto recién generado", { exact: true })).toBeVisible();
      await expect(page.getByRole("button", { name: "Copiar token", exact: true })).toBeVisible();
      await expect(page.getByRole("button", { name: "Revocar token ChatGPT", exact: true })).toBeVisible();
      page.once("dialog", async dialog => { expect(dialog.message()).toContain("Todos los tokens MCP"); await dialog.dismiss(); });
      await page.getByRole("button", { name: "Revocar todo el acceso MCP", exact: true }).click();
      expect(issued).toHaveLength(1);
      await assertBasicAccessibility(page);
      await expiry.selectOption("604800");
      await generate.click();
      await expect.poll(() => issued.length).toBe(2);
      expect(issued[1].scopes).toEqual(scopes);
      expect(issued[1].expires_in_seconds).toBe(604800);
    });

    test("Control MCP: estado no confirmado no se presenta como generación válida", async ({ page }) => {
      await page.route("**/api/mcp/revocacion", route => route.fulfill({ status: 503, json: { error: "fixture" } }));
      await page.route("**/api/mcp/manual-token", route => route.fulfill({ status: 503, json: { error: "fixture" } }));
      await page.goto("/sistema/mcp", { waitUntil: "domcontentloaded" });
      await expect(page.locator('[data-testid="khora-splash"]')).toHaveCount(0, { timeout: 3000 });
      const status = page.getByRole("region", { name: "Estado de acceso" });
      await expect(status.getByText("Sin confirmar", { exact: true })).toHaveCount(3);
      await expect(page.getByText("Error al cargar el estado MCP.", { exact: true })).toBeVisible();
      await expect(page.getByText("No se pudo confirmar qué tokens siguen activos.", { exact: true })).toBeVisible();
      await assertBasicAccessibility(page);
    });

    test("el grafo mantiene interacción accesible por teclado", async ({ page }) => {
      const nodeFixture={id:"node-ui-001",summary:"Nodo sintético accesible",community:1,communityId:"synthetic-community",communityRevision:"synthetic-revision",level:2,centrality:3,origen:"fixture-ui",timestamp:"2026-10-06T00:00:00Z",verificacion:"VERIFIED"};
      let served=0;
      // Fixture uses the current paired graph endpoint and preserves the keyboard interaction assertions.
      await page.route(/\/api\/grafos(?:\?.*)?$/, async (route) => {
        served++;
        await route.fulfill({json:{source_count:1,pending:0,revision:"synthetic-revision",automatic:{nodes:[nodeFixture],edges:[],communities:1},curated:{nodes:[],edges:[],communities:0},proposals:[],judgments:[]}});
      });

      await page.goto("/grafo", { waitUntil: "domcontentloaded" });
      await expect(page.locator('[data-testid="khora-splash"]')).toHaveCount(0, { timeout: 3000 });

      const node = page.getByRole("button", { name: "Inspeccionar nodo: Nodo sintético accesible" });
      await expect(node).toBeVisible();
      expect(served).toBeGreaterThan(0);
      await node.focus();
      await page.keyboard.press("Enter");

      await expect(page.getByRole("heading", { name: "Inspección de entidad", exact: true })).toBeVisible();

      await page.getByRole("button", { name: "Cerrar inspección" }).click();
      await expect(page.getByRole("heading", { name: "Inspección de entidad", exact: true })).toHaveCount(0);
    });

    test("el tema cambia mediante control nativo y conserva accesibilidad", async ({ page }) => {
      await page.goto("/", { waitUntil: "domcontentloaded" });
      await expect(page.locator('[data-testid="khora-splash"]')).toHaveCount(0, { timeout: 3000 });
      const toggle = page.getByRole("button", { name: /Cambiar a tema/ });
      await expect(toggle).toBeVisible();
      await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
      await toggle.click();
      await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
      await expect(page.getByRole("button", { name: "Cambiar a tema oscuro" })).toBeVisible();
    });
  });
}

test("UI Review · las 9 pantallas tienen prerender semántico", async ({ page }) => {
  for (const screen of UI_REVIEW_SCREENS) {
    const response = await page.goto("/ui-review/" + screen + "/estatico", { waitUntil: "domcontentloaded" });
    expect(response?.status() ?? 0, "El prerender " + screen + " no debe fallar").toBeLessThan(400);
    await expect(page.locator('[data-ui-review-static-screen="' + screen + '"]')).toBeVisible();
    const scenarios = await page.locator("[data-ui-review-scenario]").count();
    expect(scenarios, "Cada pantalla debe exponer escenarios sintéticos").toBeGreaterThan(0);
  }
});

test("UI Review · el prerender de las 9 pantallas funciona sin JavaScript", async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();

  try {
    const indexResponse = await page.goto("/ui-review/estatico", { waitUntil: "domcontentloaded" });
    expect(indexResponse?.status() ?? 0, "El índice estático no debe fallar").toBeLessThan(400);
    const indexLinks = await page.locator('a[href^="/ui-review/"][href$="/estatico"]').count();
    expect(indexLinks, "El índice debe enlazar todas las pantallas registradas").toBe(9);

    for (const screen of UI_REVIEW_SCREENS) {
      const response = await page.goto("/ui-review/" + screen + "/estatico", { waitUntil: "domcontentloaded" });
      expect(response?.status() ?? 0, "El prerender " + screen + " no debe fallar").toBeLessThan(400);
      await expect(page.locator('[data-ui-review-static-screen="' + screen + '"]')).toBeVisible();
      const scenarios = await page.locator("[data-ui-review-scenario]").count();
      expect(scenarios, "Cada pantalla debe exponer escenarios sintéticos").toBeGreaterThan(0);
      expect(await page.locator("[data-ui-review-scenario] > header h2").count()).toBe(scenarios);
    }
  } finally {
    await context.close();
  }
});
