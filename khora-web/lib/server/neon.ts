import { Pool } from 'pg';
import { securePostgresOptions } from './postgres-tls';

let pool: Pool | undefined;

export function getDb(): Pool {
  if (!pool) {
    if (!process.env.DATABASE_URL) {
      throw new Error("DATABASE_URL no está configurada.");
    }

    pool = new Pool({
      ...securePostgresOptions(process.env.DATABASE_URL),
      connectionTimeoutMillis: 8000,
      query_timeout: 20000,
      statement_timeout: 20000,
    });
  }
  return pool;
}

export function setDbForTesting(mockPool: any) {
  pool = mockPool;
}

export function resetDbForTesting() {
  pool = undefined;
}
