import { test, expect } from "@playwright/test";

test("Chat stays same-origin and the OCP BOC/IPZ contract works against mocked APIs", async ({ page }) => {
  const apiOrigins: string[] = [];
  const externalRequests: string[] = [];
  let saved: Record<string, unknown> | null = null;
  let proxyCalls = 0;

  page.on("request", (request) => {
    const url = new URL(request.url());
    if (url.hostname !== "localhost" && url.hostname !== "127.0.0.1") {
      externalRequests.push(url.origin);
    }
  });

  await page.route("**/api/khora-chat/proxy**", async (route) => {
    const url = new URL(route.request().url());
    apiOrigins.push(url.origin);
    proxyCalls += 1;
    expect(url.searchParams.get("path")).toBe("/api/version");
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ version: "0.12.3", mocked: true }),
    });
  });

  await page.route("**/api/ocp/context**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    apiOrigins.push(url.origin);

    if (request.method() === "PUT") {
      const payload = request.postDataJSON() as Record<string, unknown>;
      const boc = payload.boc as Record<string, unknown>;
      expect(JSON.stringify(boc).length).toBeLessThanOrEqual(1500);
      expect(payload.ownerEmail).toBeUndefined();
      expect(payload.transcript).toBeUndefined();
      expect(payload.messages).toBeUndefined();
      saved = {
        ownerEmail: "test@example.com",
        frontId: payload.frontId,
        projectId: payload.projectId,
        boc,
        ipz: payload.ipz,
        sourceHashes: payload.sourceHashes,
        chatId: payload.chatId,
        version: 1,
        updatedAt: "2026-11-30T00:00:00.000Z",
      };
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ context: saved }),
      });
      return;
    }

    expect(request.method()).toBe("GET");
    expect(url.searchParams.get("frontId")).toBe("chat");
    expect(url.searchParams.get("projectId")).toBe("ocp20");
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ context: saved }),
    });
  });

  await page.goto("/chat");

  const iframe = page.locator('iframe[title="Chat Khora"]');
  await expect(iframe).toBeVisible();
  await expect(
    page.frameLocator('iframe[title="Chat Khora"]').getByRole("heading", {
      name: "El chat no está habilitado",
      exact: true,
    }),
  ).toBeVisible();

  const result = await page.evaluate(async () => {
    const proxy = await fetch("/api/khora-chat/proxy?path=%2Fapi%2Fversion");
    const proxyBody = await proxy.json();

    const write = await fetch("/api/ocp/context", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        frontId: "chat",
        projectId: "ocp20",
        boc: { phase: "1A", objective: "Bounded working context", noProductionWrites: true },
        ipz: "IPZ v0.7",
        sourceHashes: ["a".repeat(64)],
        chatId: "synthetic-chat-001",
        expectedVersion: 0,
      }),
    });
    const writeBody = await write.json();

    const read = await fetch("/api/ocp/context?frontId=chat&projectId=ocp20");
    const readBody = await read.json();
    return {
      proxyStatus: proxy.status,
      proxyBody,
      writeStatus: write.status,
      writeBody,
      readStatus: read.status,
      readBody,
    };
  });

  expect(result.proxyStatus).toBe(200);
  expect(result.proxyBody.mocked).toBe(true);
  expect(result.writeStatus).toBe(200);
  expect(result.writeBody.context.ownerEmail).toBe("test@example.com");
  expect(result.readStatus).toBe(200);
  expect(result.readBody.context.version).toBe(1);
  expect(result.readBody.context.ipz).toBe("IPZ v0.7");
  expect(proxyCalls).toBe(1);
  expect(apiOrigins.length).toBeGreaterThanOrEqual(3);
  expect(new Set(apiOrigins)).toEqual(new Set(["http://localhost:3000"]));
  expect(externalRequests).toEqual([]);
});
