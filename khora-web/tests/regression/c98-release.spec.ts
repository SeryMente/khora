import { test, expect } from "@playwright/test";
test("native built runtime preserves release identity without Netlify build env", async ({ request }) => {
  const sha = process.env.EXPECTED_RELEASE_SHA;
  expect(sha).toMatch(/^[a-f0-9]{40}$/);
  const response = await request.get("/api/version");
  expect(response.ok()).toBeTruthy();
  const r = await response.json();
  expect(r.commit).toBe(sha);
  expect(r.rama).toBe("custodia/c98-portabilidad-ci-only");
  expect(r.fuente_commit).toBe("netlify-git");
  expect(r.desplegado_desde_git).toBe(true);
  expect(r.entorno).toBe("production");
});
