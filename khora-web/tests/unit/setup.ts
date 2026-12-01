// @l0 L0-002-R · @req CORA-02/REQ-1
import { builtinModules } from "module";

// Unit tests must not inherit any production credential or endpoint from a
// Vercel remote builder. In particular, a real Secret is just as unsafe here
// as Vercel's "[SENSITIVE]" sentinel: tests must use their own deterministic
// fixtures and never be able to authenticate to production services.
const UNIT_TEST_SECRET_ENV = /(?:SECRET|TOKEN|(?:^|_)KEY(?:_|$)|PASSWORD|CREDENTIAL|DATABASE_URL|PRIVATE_KEY|ACCESS_KEY)/i;
for (const name of Object.keys(process.env)) {
  if (UNIT_TEST_SECRET_ENV.test(name)) delete process.env[name];
}

Object.assign(process.env, {
  PLAYWRIGHT_TEST_RUN: "1",
  AUTH_SECRET: "test-secret-12345678901234567890123456789012",
  X_KHORA_KEY: "deadbeefdeadbeefdeadbeefdeadbeefdeadbeefdeadbeefdeadbeefdeadbeef",
  DATABASE_URL: "postgres://localhost:5432/khora_unit_test",
  NEO4J_URI: "bolt://127.0.0.1:7687",
  NEO4J_USER: "neo4j",
  NEO4J_PASSWORD: "unit-test-password",
  KHORA_B2_PREFLIGHT: "0",
});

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
