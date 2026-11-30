// @l0 L0-002 §4 · @req MCP-DB-01/REQ-1
import { Pool } from "pg";

let mcpPool: Pool | undefined;

export function isProductionEnv(): boolean {
  return process.env.VERCEL_ENV === "production" || process.env.NODE_ENV === "production";
}

export function getMcpReadOnlyDb(): Pool {
  if (!mcpPool) {
    const readonlyUrl = process.env.KHORA_READONLY_DATABASE_URL;

    if (!readonlyUrl) {
      if (isProductionEnv()) {
        throw new Error("KHORA_READONLY_DATABASE_URL mandatory in production for MCP");
      }
      console.warn(
        "ADVERTENCIA: KHORA_READONLY_DATABASE_URL no configurada fuera de producción. Usando fallback DATABASE_URL para lectura."
      );
    }

    const connectionString = readonlyUrl || process.env.DATABASE_URL;
    if (!connectionString) {
      throw new Error("No hay URL de base de datos disponible para MCP.");
    }

    const isLocalhost = connectionString.includes("localhost");
    mcpPool = new Pool({
      connectionString,
      ssl: isLocalhost ? false : { rejectUnauthorized: false },
    });
  }

  return mcpPool;
}


let custodiaMcpPool: Pool | undefined;

/** Dedicated least-privilege connection. Never falls back to application or general MCP credentials. */
export function getCustodiaMcpReadOnlyDb(): Pool {
  if (!custodiaMcpPool) {
    const configured = process.env.KHORA_CUSTODIA_READONLY_DATABASE_URL;
    const testMode = process.env.NODE_ENV === "test" || process.env.PLAYWRIGHT_TEST_RUN === "1";
    const connectionString = configured || (testMode ? process.env.DATABASE_URL : undefined);
    if (!connectionString) throw new Error("KHORA_CUSTODIA_READONLY_DATABASE_URL mandatory for Custodia MCP");
    const local = connectionString.includes("localhost") || connectionString.includes("127.0.0.1");
    custodiaMcpPool = new Pool({
      connectionString,
      ssl: local ? false : { rejectUnauthorized: false },
      max: 3,
      application_name: "khora-custodia-mcp-readonly",
    });
  }
  return custodiaMcpPool;
}
