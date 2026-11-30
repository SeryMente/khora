// @l0 L0-002-R · @req CORA-02/REQ-1
import { builtinModules } from "module";

function setUnitTestDefault(name: string, fallback: string): void {
  const current = process.env[name];
  // Vercel CLI writes this sentinel for Secret values it cannot retrieve.
  // It is not a credential and must never shadow the isolated unit-test fixtures.
  if (!current || current === "[SENSITIVE]") process.env[name] = fallback;
}

setUnitTestDefault("PLAYWRIGHT_TEST_RUN", "1");
setUnitTestDefault("AUTH_SECRET", "test-secret-12345678901234567890123456789012");
setUnitTestDefault("X_KHORA_KEY", "deadbeefdeadbeefdeadbeefdeadbeefdeadbeefdeadbeefdeadbeefdeadbeef");

// Mock next-auth before anyone imports it
const mockNextAuth = function () {
  const authFn = function (handler?: any) {
    if (typeof handler === "function") {
      return async (req: any, ctx: any) => handler(req, ctx);
    }
    return Promise.resolve({ user: { email: "test@example.com", name: "Test Operator" } });
  };

  return {
    auth: authFn,
    handlers: {},
    signIn: async () => {},
    signOut: async () => {}
  };
};

mockNextAuth.default = mockNextAuth;

const nextAuthPath = require.resolve("next-auth");
require.cache[nextAuthPath] = {
  id: nextAuthPath,
  filename: nextAuthPath,
  loaded: true,
  exports: mockNextAuth
} as any;
