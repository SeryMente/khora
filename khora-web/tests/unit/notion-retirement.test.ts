import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

test("retired integration has no executable web transport or dependency", () => {
  const root = process.cwd();
  const removed = ["lib/notion.ts", "lib/notion-adapter.ts", "lib/server/espejoNotion.ts", "app/api/board/view/route.ts", "app/api/board/orchestrate/tick/route.ts"];
  for (const name of removed) assert.equal(existsSync(join(root, name)), false, name);
  for (const name of ["package.json", "package-lock.json"]) assert.doesNotMatch(readFileSync(join(root, name), "utf8"), /@notionhq\/client/);
  const walk = (folder: string) => {
    for (const file of readdirSync(folder, { withFileTypes: true })) {
      const path = join(folder, file.name);
      if (file.isDirectory()) walk(path);
      else if (/\.(ts|tsx|js|mjs)$/.test(file.name) && !file.name.endsWith(".test.ts")) {
        assert.doesNotMatch(readFileSync(path, "utf8"), /api\.notion\.com|@notionhq\/client|process\.env\.NOTION_[A-Z_]+/, path);
      }
    }
  };
  for (const folder of ["app", "lib", "scripts"]) walk(join(root, folder));
  assert.doesNotMatch(readFileSync(join(root, ".env.example"), "utf8"), /^NOTION_/m);
});
