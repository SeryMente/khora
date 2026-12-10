import base from "./playwright.config";
import { defineConfig } from "@playwright/test";
export default defineConfig({
  ...base,
  workers: 2,
  webServer: {
    command: "./node_modules/.bin/next start -H 127.0.0.1",
    url: "http://localhost:3000",
    reuseExistingServer: false,
    timeout: 120000,
  },
});
