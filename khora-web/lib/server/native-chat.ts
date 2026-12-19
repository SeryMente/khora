import { randomUUID } from 'node:crypto';
import type { Pool, PoolClient } from 'pg';

export interface NativeChatDeps {
  pool: Pool;
  apiKey: string | undefined;
  model: string;
  upstream?: typeof fetch;
}

type TurnStatus = 'pending' | 'complete' | 'failed';

interface ThreadSummary {
  id: string;
  title: string;
  updated_at: string;
}

interface TurnRecord {
  request_id: string;
  message: string;
  answer: string | null;
  status: TurnStatus;
  created_at: string;
}

interface ContextTurnRow {
  message: string;
  answer: string | null;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const GROQ_URL = 'https://api.groq.com/openai/v1/chat/completions';
const MAX_BODY_BYTES = 32 * 1024;
const MAX_MESSAGE_CHARS = 8000;
const MAX_ANSWER_CHARS = 16000;
const MAX_TITLE_CHARS = 80;
const MAX_CONTEXT_TURNS = 12;
const MAX_CONTEXT_CHARS = 24000;
const UPSTREAM_TIMEOUT_MS = 40_000;

function jsonResponse(body: unknown, status: number, extraHeaders?: Record<string, string>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      ...extraHeaders,
    },
  });
}

function toIso(value: unknown): string {
  if (value instanceof Date) return value.toISOString();
  return String(value ?? '');
}

function isPgErrorCode(err: unknown, code: string): boolean {
  return (
    typeof err === 'object' &&
    err !== null &&
    'code' in err &&
    (err as { code?: unknown }).code === code
  );
}

function isAbortOrTimeout(err: unknown): boolean {
  if (typeof err !== 'object' || err === null) return false;
  const name = 'name' in err ? (err as { name?: unknown }).name : undefined;
  return name === 'AbortError' || name === 'TimeoutError';
}

async function readBoundedJson(request: Request): Promise<{ ok: true; value: Record<string, unknown> } | { ok: false; status: number; error: string }> {
  const lenHeader = request.headers.get('content-length');
  if (lenHeader !== null) {
    const parsedLen = Number(lenHeader);
    if (Number.isFinite(parsedLen) && parsedLen > MAX_BODY_BYTES) {
      return { ok: false, status: 413, error: 'Solicitud demasiado grande.' };
    }
  }

  let text: string;
  if (request.body) {
    const reader = request.body.getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        total += value.byteLength;
        if (total > MAX_BODY_BYTES) {
          await reader.cancel().catch(() => undefined);
          return { ok: false, status: 413, error: 'Solicitud demasiado grande.' };
        }
        chunks.push(value);
      }
    } catch {
      return { ok: false, status: 400, error: 'Cuerpo de solicitud inválido.' };
    }
    const merged = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) {
      merged.set(chunk, offset);
      offset += chunk.byteLength;
    }
    text = new TextDecoder('utf-8', { fatal: false }).decode(merged);
  } else {
    try {
      text = await request.text();
    } catch {
      return { ok: false, status: 400, error: 'Cuerpo de solicitud inválido.' };
    }
    if (new TextEncoder().encode(text).byteLength > MAX_BODY_BYTES) {
      return { ok: false, status: 413, error: 'Solicitud demasiado grande.' };
    }
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, status: 400, error: 'JSON inválido.' };
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    return { ok: false, status: 400, error: 'JSON inválido.' };
  }
  return { ok: true, value: parsed as Record<string, unknown> };
}

async function safeRollback(client: PoolClient): Promise<void> {
  try {
    await client.query('ROLLBACK');
  } catch {
    // Ignore rollback errors on closed/aborted connections.
  }
}

async function markTurnFailed(pool: Pool, ownerId: string, threadId: string, requestId: string): Promise<void> {
  let client: PoolClient | undefined;
  try {
    client = await pool.connect();
    await client.query('BEGIN');
    await client.query("SET LOCAL statement_timeout = '5000ms'");
    await client.query("SET LOCAL lock_timeout = '3000ms'");
    await client.query(
      `UPDATE khora_chat_native.turns
       SET status = 'failed', updated_at = now()
       WHERE thread_id = $1 AND owner_id = $2 AND request_id = $3 AND status = 'pending'`,
      [threadId, ownerId, requestId],
    );
    await client.query('COMMIT');
  } catch {
    if (client) await safeRollback(client);
  } finally {
    client?.release();
  }
}

async function handleGet(request: Request, ownerId: string, pool: Pool): Promise<Response> {
  let url: URL;
  try {
    url = new URL(request.url);
  } catch {
    return jsonResponse({ error: 'URL inválida.' }, 400);
  }

  const threadParam = url.searchParams.get('thread');
  if (threadParam !== null && !UUID_RE.test(threadParam)) {
    return jsonResponse({ error: 'Identificador de conversación inválido.' }, 400);
  }

  let client: PoolClient | undefined;
  try {
    client = await pool.connect();
    await client.query('BEGIN READ ONLY');
    await client.query("SET LOCAL statement_timeout = '5000ms'");

    if (threadParam === null) {
      const res = await client.query(
        `SELECT id, title, updated_at
         FROM khora_chat_native.threads
         WHERE owner_id = $1
         ORDER BY updated_at DESC
         LIMIT 100`,
        [ownerId],
      );
      await client.query('COMMIT');
      const threads: ThreadSummary[] = res.rows.map((row) => ({
        id: String(row.id),
        title: String(row.title),
        updated_at: toIso(row.updated_at),
      }));
      return jsonResponse({ threads }, 200);
    }

    const threadRes = await client.query(
      `SELECT id, title
       FROM khora_chat_native.threads
       WHERE id = $1 AND owner_id = $2`,
      [threadParam, ownerId],
    );
    if (threadRes.rowCount === 0 || !threadRes.rows[0]) {
      await client.query('COMMIT');
      return jsonResponse({ error: 'Conversación no encontrada.' }, 404);
    }

    const turnsRes = await client.query(
      `SELECT request_id, message, answer, status, created_at
       FROM khora_chat_native.turns
       WHERE thread_id = $1 AND owner_id = $2
       ORDER BY created_at ASC, request_id ASC`,
      [threadParam, ownerId],
    );
    await client.query('COMMIT');

    const threadRow = threadRes.rows[0];
    const turns: TurnRecord[] = turnsRes.rows.map((row) => ({
      request_id: String(row.request_id),
      message: String(row.message),
      answer: row.answer === null || row.answer === undefined ? null : String(row.answer),
      status: row.status as TurnStatus,
      created_at: toIso(row.created_at),
    }));

    return jsonResponse(
      {
        thread: {
          id: String(threadRow.id),
          title: String(threadRow.title),
        },
        turns,
      },
      200,
    );
  } catch {
    if (client) await safeRollback(client);
    return jsonResponse({ error: 'Servicio no disponible.' }, 503);
  } finally {
    client?.release();
  }
}

export async function handleNativeChat(
  request: Request,
  owner: string | null,
  deps: NativeChatDeps,
): Promise<Response> {
  if (typeof owner !== 'string' || owner.trim().length === 0) {
    return jsonResponse({ error: 'No autorizado.' }, 401);
  }
  const ownerId = owner.trim();

  if (request.method === 'GET') {
    return handleGet(request, ownerId, deps.pool);
  }

  if (request.method !== 'POST') {
    return jsonResponse({ error: 'Método no permitido.' }, 405, { Allow: 'GET, POST' });
  }

  let reqOrigin: string;
  try {
    reqOrigin = new URL(request.url).origin;
  } catch {
    return jsonResponse({ error: 'URL inválida.' }, 400);
  }
  const origin = request.headers.get('origin');
  if (!origin || origin !== reqOrigin) {
    return jsonResponse({ error: 'Origen no permitido.' }, 403);
  }

  const apiKey = typeof deps.apiKey === 'string' ? deps.apiKey.trim() : '';
  if (!apiKey) {
    return jsonResponse({ error: 'Servicio de chat no configurado.' }, 503);
  }

  const parsedBody = await readBoundedJson(request);
  if (!parsedBody.ok) {
    return jsonResponse({ error: parsedBody.error }, parsedBody.status);
  }

  const { threadId: rawThreadId, requestId: rawRequestId, message: rawMessage } = parsedBody.value;

  if (typeof rawRequestId !== 'string' || !UUID_RE.test(rawRequestId)) {
    return jsonResponse({ error: 'Identificador de solicitud inválido.' }, 400);
  }
  if (rawThreadId !== undefined && (typeof rawThreadId !== 'string' || !UUID_RE.test(rawThreadId))) {
    return jsonResponse({ error: 'Identificador de conversación inválido.' }, 400);
  }
  if (typeof rawMessage !== 'string') {
    return jsonResponse({ error: 'Mensaje inválido.' }, 400);
  }
  const message = rawMessage.trim();
  if (message.length < 1 || message.length > MAX_MESSAGE_CHARS) {
    return jsonResponse({ error: 'El mensaje debe tener entre 1 y 8000 caracteres.' }, 400);
  }

  const requestId = rawRequestId.toLowerCase();
  let threadId = rawThreadId ? rawThreadId.toLowerCase() : '';
  let contextRows: ContextTurnRow[] = [];

  let client: PoolClient | undefined;
  try {
    client = await deps.pool.connect();
    await client.query('BEGIN');
    await client.query("SET LOCAL statement_timeout = '5000ms'");
    await client.query("SET LOCAL lock_timeout = '3000ms'");

    const existingRes = await client.query(
      `SELECT thread_id, answer, status
       FROM khora_chat_native.turns
       WHERE owner_id = $1 AND request_id = $2`,
      [ownerId, requestId],
    );
    if ((existingRes.rowCount ?? 0) > 0 && existingRes.rows[0]) {
      const existing = existingRes.rows[0];
      if (existing.status === 'complete') {
        await client.query('COMMIT');
        return jsonResponse(
          {
            threadId: String(existing.thread_id),
            requestId,
            answer: existing.answer === null || existing.answer === undefined ? '' : String(existing.answer),
            status: 'complete',
          },
          200,
        );
      }
      await safeRollback(client);
      return jsonResponse({ error: 'La solicitud ya fue registrada.' }, 409);
    }

    if (threadId) {
      const threadRes = await client.query(
        `SELECT id
         FROM khora_chat_native.threads
         WHERE id = $1 AND owner_id = $2
         FOR UPDATE`,
        [threadId, ownerId],
      );
      if ((threadRes.rowCount ?? 0) === 0) {
        await safeRollback(client);
        return jsonResponse({ error: 'Conversación no encontrada.' }, 404);
      }
    } else {
      threadId = randomUUID();
      const title = message.slice(0, MAX_TITLE_CHARS);
      await client.query(
        `INSERT INTO khora_chat_native.threads (id, owner_id, title)
         VALUES ($1, $2, $3)`,
        [threadId, ownerId, title],
      );
    }

    await client.query(
      `UPDATE khora_chat_native.turns
       SET status = 'failed', updated_at = now()
       WHERE thread_id = $1
         AND owner_id = $2
         AND status = 'pending'
         AND created_at < now() - interval '5 minutes'`,
      [threadId, ownerId],
    );

    await client.query(
      `INSERT INTO khora_chat_native.turns (thread_id, owner_id, request_id, message, status)
       VALUES ($1, $2, $3, $4, 'pending')`,
      [threadId, ownerId, requestId, message],
    );

    const ctxRes = await client.query(
      `SELECT message, answer
       FROM khora_chat_native.turns
       WHERE thread_id = $1
         AND owner_id = $2
         AND status = 'complete'
         AND answer IS NOT NULL
       ORDER BY created_at DESC, request_id DESC
       LIMIT $3`,
      [threadId, ownerId, MAX_CONTEXT_TURNS],
    );
    contextRows = ctxRes.rows.map((row) => ({
      message: String(row.message),
      answer: row.answer === null || row.answer === undefined ? null : String(row.answer),
    }));

    await client.query(
      `UPDATE khora_chat_native.threads
       SET updated_at = now()
       WHERE id = $1 AND owner_id = $2`,
      [threadId, ownerId],
    );

    await client.query('COMMIT');
  } catch (err) {
    if (client) await safeRollback(client);
    if (isPgErrorCode(err, '23505')) {
      return jsonResponse({ error: 'Conflicto: hay una solicitud en curso o duplicada.' }, 409);
    }
    return jsonResponse({ error: 'Servicio no disponible.' }, 503);
  } finally {
    client?.release();
  }

  const chatMessages: Array<{ role: 'user' | 'assistant'; content: string }> = [];
  let usedChars = message.length;
  const selectedPairs: Array<{ message: string; answer: string }> = [];
  for (const row of contextRows) {
    if (!row.answer) continue;
    const pairLen = row.message.length + row.answer.length;
    if (usedChars + pairLen > MAX_CONTEXT_CHARS) break;
    usedChars += pairLen;
    selectedPairs.push({ message: row.message, answer: row.answer });
  }
  selectedPairs.reverse();
  for (const pair of selectedPairs) {
    chatMessages.push({ role: 'user', content: pair.message });
    chatMessages.push({ role: 'assistant', content: pair.answer });
  }
  chatMessages.push({ role: 'user', content: message });

  const upstream = deps.upstream ?? fetch;
  const signal = AbortSignal.any([request.signal, AbortSignal.timeout(UPSTREAM_TIMEOUT_MS)]);

  let upstreamRes: Response;
  try {
    upstreamRes = await upstream(GROQ_URL, {
      method: 'POST',
      redirect: 'error',
      signal,
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: deps.model,
        messages: chatMessages,
        max_completion_tokens: 1024,
      }),
    });
  } catch (err) {
    await markTurnFailed(deps.pool, ownerId, threadId, requestId);
    if (isAbortOrTimeout(err)) {
      return jsonResponse({ error: 'Tiempo de espera agotado.' }, 504);
    }
    return jsonResponse({ error: 'Error al contactar al proveedor.' }, 502);
  }

  if (!upstreamRes.ok) {
    await markTurnFailed(deps.pool, ownerId, threadId, requestId);
    if (upstreamRes.status === 429) {
      return jsonResponse({ error: 'Límite de solicitudes alcanzado.' }, 429);
    }
    return jsonResponse({ error: 'Error del proveedor de respuestas.' }, 502);
  }

  let answer = '';
  try {
    const data = (await upstreamRes.json()) as {
      choices?: Array<{ message?: { content?: unknown } }>;
    };
    const rawContent = data?.choices?.[0]?.message?.content;
    if (typeof rawContent !== 'string' || rawContent.trim().length === 0) {
      await markTurnFailed(deps.pool, ownerId, threadId, requestId);
      return jsonResponse({ error: 'Respuesta vacía del proveedor.' }, 502);
    }
    answer = rawContent.slice(0, MAX_ANSWER_CHARS);
  } catch {
    await markTurnFailed(deps.pool, ownerId, threadId, requestId);
    return jsonResponse({ error: 'Respuesta inválida del proveedor.' }, 502);
  }

  let writeClient: PoolClient | undefined;
  try {
    writeClient = await deps.pool.connect();
    await writeClient.query('BEGIN');
    await writeClient.query("SET LOCAL statement_timeout = '5000ms'");
    await writeClient.query("SET LOCAL lock_timeout = '3000ms'");

    const updateRes = await writeClient.query(
      `UPDATE khora_chat_native.turns
       SET answer = $4, status = 'complete', updated_at = now()
       WHERE thread_id = $1 AND owner_id = $2 AND request_id = $3 AND status = 'pending'`,
      [threadId, ownerId, requestId, answer],
    );
    if ((updateRes.rowCount ?? 0) !== 1) {
      await safeRollback(writeClient);
      return jsonResponse({ error: 'No se pudo persistir la respuesta.' }, 503);
    }

    await writeClient.query(
      `UPDATE khora_chat_native.threads
       SET updated_at = now()
       WHERE id = $1 AND owner_id = $2`,
      [threadId, ownerId],
    );
    await writeClient.query('COMMIT');
  } catch {
    if (writeClient) await safeRollback(writeClient);
    return jsonResponse({ error: 'No se pudo persistir la respuesta.' }, 503);
  } finally {
    writeClient?.release();
  }

  return jsonResponse({ threadId, requestId, answer, status: 'complete' }, 200);
}
