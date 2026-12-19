import assert from 'node:assert/strict';
import test from 'node:test';
import type { Pool } from 'pg';
import { handleNativeChat } from '../../lib/server/native-chat';

const ORIGIN = 'https://app.example.test';
const ENDPOINT = `${ORIGIN}/api/khora-chat/native`;
const OWNER_A = 'owner-a-pseudonym';
const THREAD_ID = '11111111-1111-4111-8111-111111111111';
const REQ_ID = '22222222-2222-4222-8222-222222222222';

interface MockResult {
  rows: Array<Record<string, unknown>>;
  rowCount: number;
}

type QueryHandler = (sql: string, params?: readonly unknown[]) => MockResult | Promise<MockResult>;

function makePool(handler: QueryHandler) {
  let connectCount = 0;
  let releasedCount = 0;
  const queries: Array<{ sql: string; params?: readonly unknown[] }> = [];

  const pool = {
    connect: async () => {
      connectCount += 1;
      return {
        query: async (sql: string, params?: readonly unknown[]) => {
          queries.push({ sql, params });
          return handler(sql, params);
        },
        release: () => {
          releasedCount += 1;
        },
      };
    },
  } as unknown as Pool;

  return {
    pool,
    queries,
    getConnectCount: () => connectCount,
    getReleasedCount: () => releasedCount,
  };
}

function makePost(body: unknown, origin: string | null = ORIGIN): Request {
  const headers: Record<string, string> = { 'content-type': 'application/json' };
  if (origin !== null) headers.origin = origin;
  return new Request(ENDPOINT, {
    method: 'POST',
    headers,
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

test('rejects missing owner with 401 before touching DB or fetch', async () => {
  const mock = makePool(() => {
    throw new Error('DB should not be called');
  });
  let fetched = false;
  const res = await handleNativeChat(new Request(ENDPOINT), null, {
    pool: mock.pool,
    apiKey: 'key',
    model: 'llama-test',
    upstream: async () => {
      fetched = true;
      return new Response('{}');
    },
  });
  assert.equal(res.status, 401);
  assert.equal(res.headers.get('cache-control'), 'no-store');
  assert.equal(mock.getConnectCount(), 0);
  assert.equal(fetched, false);
});

test('rejects unsupported HTTP method with 405', async () => {
  const mock = makePool(() => {
    throw new Error('DB should not be called');
  });
  const res = await handleNativeChat(new Request(ENDPOINT, { method: 'DELETE' }), OWNER_A, {
    pool: mock.pool,
    apiKey: 'key',
    model: 'llama-test',
  });
  assert.equal(res.status, 405);
  assert.equal(res.headers.get('allow'), 'GET, POST');
  assert.equal(mock.getConnectCount(), 0);
});

test('rejects missing or mismatched Origin with 403 before DB or fetch', async () => {
  const mock = makePool(() => {
    throw new Error('DB should not be called');
  });
  let fetched = false;
  const res = await handleNativeChat(
    makePost({ requestId: REQ_ID, message: 'hola' }, 'https://evil.example'),
    OWNER_A,
    {
      pool: mock.pool,
      apiKey: 'key',
      model: 'llama-test',
      upstream: async () => {
        fetched = true;
        return new Response('{}');
      },
    },
  );
  assert.equal(res.status, 403);
  assert.equal(mock.getConnectCount(), 0);
  assert.equal(fetched, false);
});

test('returns 503 when API key is missing before DB or fetch', async () => {
  const mock = makePool(() => {
    throw new Error('DB should not be called');
  });
  const res = await handleNativeChat(makePost({ requestId: REQ_ID, message: 'hola' }), OWNER_A, {
    pool: mock.pool,
    apiKey: undefined,
    model: 'llama-test',
  });
  assert.equal(res.status, 503);
  assert.equal(mock.getConnectCount(), 0);
});

test('rejects invalid JSON, invalid UUID, empty message, and >32KB body', async () => {
  const mock = makePool(() => {
    throw new Error('DB should not be called');
  });
  const deps = { pool: mock.pool, apiKey: 'key', model: 'llama-test' };

  const badJson = await handleNativeChat(makePost('{broken'), OWNER_A, deps);
  assert.equal(badJson.status, 400);

  const badUuid = await handleNativeChat(makePost({ requestId: 'not-a-uuid', message: 'hola' }), OWNER_A, deps);
  assert.equal(badUuid.status, 400);

  const emptyMsg = await handleNativeChat(makePost({ requestId: REQ_ID, message: '   ' }), OWNER_A, deps);
  assert.equal(emptyMsg.status, 400);

  const huge = await handleNativeChat(
    makePost(JSON.stringify({ requestId: REQ_ID, message: 'x'.repeat(33 * 1024) })),
    OWNER_A,
    deps,
  );
  assert.equal(huge.status, 413);
  assert.equal(mock.getConnectCount(), 0);
});

test('GET returns 404 for wrong owner or nonexistent thread', async () => {
  const mock = makePool((sql) => {
    if (sql.includes('FROM khora_chat_native.threads')) {
      return { rows: [], rowCount: 0 };
    }
    return { rows: [], rowCount: 0 };
  });
  const res = await handleNativeChat(new Request(`${ENDPOINT}?thread=${THREAD_ID}`), OWNER_A, {
    pool: mock.pool,
    apiKey: 'key',
    model: 'llama-test',
  });
  assert.equal(res.status, 404);
  assert.equal(mock.getReleasedCount(), 1);
});

test('duplicate complete requestId returns stored answer without calling provider', async () => {
  let fetchCalls = 0;
  const mock = makePool((sql) => {
    if (sql.includes('SELECT thread_id, answer, status')) {
      return {
        rows: [{ thread_id: THREAD_ID, answer: 'respuesta guardada', status: 'complete' }],
        rowCount: 1,
      };
    }
    return { rows: [], rowCount: 0 };
  });

  const res = await handleNativeChat(
    makePost({ threadId: THREAD_ID, requestId: REQ_ID, message: 'hola' }),
    OWNER_A,
    {
      pool: mock.pool,
      apiKey: 'key',
      model: 'llama-test',
      upstream: async () => {
        fetchCalls += 1;
        return new Response('{}');
      },
    },
  );

  assert.equal(res.status, 200);
  const body = (await res.json()) as Record<string, unknown>;
  assert.deepEqual(body, {
    threadId: THREAD_ID,
    requestId: REQ_ID,
    answer: 'respuesta guardada',
    status: 'complete',
  });
  assert.equal(fetchCalls, 0);
  assert.equal(mock.getReleasedCount(), 1);
});

test('duplicate pending requestId returns 409 without calling provider', async () => {
  let fetchCalls = 0;
  const mock = makePool((sql) => {
    if (sql.includes('SELECT thread_id, answer, status')) {
      return {
        rows: [{ thread_id: THREAD_ID, answer: null, status: 'pending' }],
        rowCount: 1,
      };
    }
    return { rows: [], rowCount: 0 };
  });

  const res = await handleNativeChat(
    makePost({ threadId: THREAD_ID, requestId: REQ_ID, message: 'hola' }),
    OWNER_A,
    {
      pool: mock.pool,
      apiKey: 'key',
      model: 'llama-test',
      upstream: async () => {
        fetchCalls += 1;
        return new Response('{}');
      },
    },
  );

  assert.equal(res.status, 409);
  assert.equal(fetchCalls, 0);
  assert.equal(mock.getReleasedCount(), 1);
});

test('successful POST commits pending before fetch, calls Groq, and persists completion', async () => {
  let releasedBeforeFetch = false;
  let capturedUrl = '';
  let capturedPayload: Record<string, unknown> | undefined;

  const mock = makePool((sql) => {
    if (sql.includes('SELECT thread_id, answer, status')) return { rows: [], rowCount: 0 };
    if (sql.includes('FOR UPDATE')) return { rows: [{ id: THREAD_ID }], rowCount: 1 };
    if (sql.includes("AND status = 'complete'")) return { rows: [], rowCount: 0 };
    if (sql.includes("SET answer = $4, status = 'complete'")) return { rows: [], rowCount: 1 };
    return { rows: [], rowCount: 1 };
  });

  const res = await handleNativeChat(
    makePost({ threadId: THREAD_ID, requestId: REQ_ID, message: 'hola mundo' }),
    OWNER_A,
    {
      pool: mock.pool,
      apiKey: 'secret-test-key',
      model: 'llama-test',
      upstream: async (input, init) => {
        releasedBeforeFetch = mock.getReleasedCount() === 1;
        capturedUrl = String(input);
        capturedPayload = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
        assert.equal(init?.redirect, 'error');
        return new Response(
          JSON.stringify({ choices: [{ message: { content: 'hola desde groq' } }] }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      },
    },
  );

  assert.equal(res.status, 200);
  assert.equal(releasedBeforeFetch, true);
  assert.equal(capturedUrl, 'https://api.groq.com/openai/v1/chat/completions');
  assert.equal(capturedPayload?.model, 'llama-test');
  assert.equal(capturedPayload?.max_completion_tokens, 1024);
  assert.equal(mock.getReleasedCount(), 2);

  const body = (await res.json()) as Record<string, unknown>;
  assert.deepEqual(body, {
    threadId: THREAD_ID,
    requestId: REQ_ID,
    answer: 'hola desde groq',
    status: 'complete',
  });
});

test('provider error marks turn failed and returns generic bounded error', async () => {
  let markedFailed = false;
  const mock = makePool((sql) => {
    if (sql.includes('SELECT thread_id, answer, status')) return { rows: [], rowCount: 0 };
    if (sql.includes('FOR UPDATE')) return { rows: [{ id: THREAD_ID }], rowCount: 1 };
    if (sql.includes("AND status = 'complete'")) return { rows: [], rowCount: 0 };
    if (sql.includes("SET status = 'failed'") && sql.includes('request_id = $3')) {
      markedFailed = true;
      return { rows: [], rowCount: 1 };
    }
    return { rows: [], rowCount: 1 };
  });

  const res = await handleNativeChat(
    makePost({ threadId: THREAD_ID, requestId: REQ_ID, message: 'hola' }),
    OWNER_A,
    {
      pool: mock.pool,
      apiKey: 'secret-test-key',
      model: 'llama-test',
      upstream: async () => new Response('sensitive upstream trace', { status: 500 }),
    },
  );

  assert.equal(res.status, 502);
  assert.equal(markedFailed, true);
  const text = await res.text();
  assert.equal(text.includes('sensitive upstream trace'), false);
  assert.equal(mock.getReleasedCount(), 2);
});
