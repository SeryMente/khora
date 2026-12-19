'use client';

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';

type TurnStatus = 'pending' | 'complete' | 'failed';

interface ThreadSummary {
  id: string;
  title: string;
  updated_at: string;
}

interface TurnItem {
  request_id: string;
  message: string;
  answer: string | null;
  status: TurnStatus;
  created_at: string;
}

const API_BASE = '/api/khora-chat/native';

export default function NativeChat() {
  const [threads, setThreads] = useState<ThreadSummary[]>([]);
  const [activeThreadId, setActiveThreadId] = useState<string | null>(null);
  const [activeTitle, setActiveTitle] = useState<string>('Nueva conversación');
  const [turns, setTurns] = useState<TurnItem[]>([]);
  const [draft, setDraft] = useState<string>('');
  const [loadingList, setLoadingList] = useState<boolean>(false);
  const [loadingThread, setLoadingThread] = useState<boolean>(false);
  const [sending, setSending] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const listSeqRef = useRef<number>(0);
  const threadSeqRef = useRef<number>(0);
  const threadAbortRef = useRef<AbortController | null>(null);

  const loadThreads = useCallback(async () => {
    const seq = ++listSeqRef.current;
    setLoadingList(true);
    try {
      const res = await fetch(API_BASE, {
        method: 'GET',
        cache: 'no-store',
        credentials: 'same-origin',
      });
      if (!res.ok) {
        if (seq === listSeqRef.current) {
          setError('No se pudo cargar la lista de conversaciones.');
        }
        return;
      }
      const data = (await res.json()) as { threads?: ThreadSummary[] };
      if (seq === listSeqRef.current && Array.isArray(data.threads)) {
        setThreads(data.threads);
      }
    } catch {
      if (seq === listSeqRef.current) {
        setError('Error de conexión al cargar conversaciones.');
      }
    } finally {
      if (seq === listSeqRef.current) {
        setLoadingList(false);
      }
    }
  }, []);

  const loadThread = useCallback(async (threadId: string) => {
    threadAbortRef.current?.abort();
    const controller = new AbortController();
    threadAbortRef.current = controller;
    const seq = ++threadSeqRef.current;

    setActiveThreadId(threadId);
    setTurns([]);
    setActiveTitle('Conversación');
    setLoadingThread(true);
    setError(null);
    try {
      const res = await fetch(`${API_BASE}?thread=${encodeURIComponent(threadId)}`, {
        method: 'GET',
        cache: 'no-store',
        credentials: 'same-origin',
        signal: controller.signal,
      });
      if (!res.ok) {
        if (seq === threadSeqRef.current) {
          setError('No se pudo cargar la conversación.');
        }
        return;
      }
      const data = (await res.json()) as {
        thread?: { id: string; title: string };
        turns?: TurnItem[];
      };
      if (seq === threadSeqRef.current && data.thread && Array.isArray(data.turns)) {
        setActiveThreadId(data.thread.id);
        setActiveTitle(data.thread.title);
        setTurns(data.turns);
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      if (seq === threadSeqRef.current) {
        setError('Error de conexión al cargar la conversación.');
      }
    } finally {
      if (seq === threadSeqRef.current) {
        setLoadingThread(false);
      }
    }
  }, []);

  useEffect(() => {
    void loadThreads();
    return () => {
      threadAbortRef.current?.abort();
    };
  }, [loadThreads]);

  const handleNewChat = () => {
    if (sending) return;
    threadAbortRef.current?.abort();
    threadSeqRef.current += 1;
    setActiveThreadId(null);
    setActiveTitle('Nueva conversación');
    setTurns([]);
    setDraft('');
    setError(null);
    setLoadingThread(false);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (sending || loadingThread) return;
    const trimmed = draft.trim();
    if (trimmed.length < 1 || trimmed.length > 8000) {
      setError('Escribe un mensaje entre 1 y 8000 caracteres.');
      return;
    }

    const requestId = crypto.randomUUID();
    const pendingTurn: TurnItem = {
      request_id: requestId,
      message: trimmed,
      answer: null,
      status: 'pending',
      created_at: new Date().toISOString(),
    };

    setSending(true);
    setError(null);
    setTurns((prev) => [...prev, pendingTurn]);

    try {
      const payload: { threadId?: string; requestId: string; message: string } = {
        requestId,
        message: trimmed,
      };
      if (activeThreadId) {
        payload.threadId = activeThreadId;
      }

      const res = await fetch(API_BASE, {
        method: 'POST',
        credentials: 'same-origin',
        cache: 'no-store',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = (await res.json().catch(() => null)) as
        | { threadId?: string; requestId?: string; answer?: string; status?: TurnStatus; error?: string }
        | null;

      if (!res.ok || !data?.threadId || data.status !== 'complete') {
        setTurns((prev) =>
          prev.map((item) => (item.request_id === requestId ? { ...item, status: 'failed' } : item)),
        );
        setError(data?.error ?? 'No se pudo enviar el mensaje.');
        return;
      }

      setDraft('');
      setTurns((prev) =>
        prev.map((item) =>
          item.request_id === requestId
            ? { ...item, answer: data.answer ?? '', status: 'complete' }
            : item,
        ),
      );
      await loadThread(data.threadId);
      await loadThreads();
    } catch {
      setTurns((prev) =>
        prev.map((item) => (item.request_id === requestId ? { ...item, status: 'failed' } : item)),
      );
      setError('Error de red al enviar el mensaje.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div
      className="flex h-full min-h-0 w-full flex-col overflow-hidden rounded-xl border md:flex-row"
      style={{
        backgroundColor: 'var(--chat-bg, #ffffff)',
        borderColor: 'var(--chat-border, #e5e7eb)',
        color: 'var(--chat-fg, #111827)',
      }}
    >
      <aside
        aria-label="Conversaciones"
        className="flex w-full shrink-0 flex-col border-b p-3 md:w-72 md:border-r md:border-b-0"
        style={{
          backgroundColor: 'var(--chat-sidebar-bg, #f9fafb)',
          borderColor: 'var(--chat-border, #e5e7eb)',
        }}
      >
        <button
          type="button"
          onClick={handleNewChat}
          disabled={sending}
          className="mb-3 w-full rounded-lg border px-3 py-2 text-sm font-medium transition disabled:cursor-not-allowed disabled:opacity-50"
          style={{
            backgroundColor: 'var(--chat-accent, #111827)',
            borderColor: 'var(--chat-accent, #111827)',
            color: 'var(--chat-accent-fg, #ffffff)',
          }}
        >
          Nueva conversación
        </button>

        <div className="mb-2 flex items-center justify-between text-xs font-semibold uppercase tracking-wide opacity-70">
          <span>Conversaciones</span>
          {loadingList ? <span role="status">Cargando...</span> : null}
        </div>

        <nav aria-label="Lista de conversaciones" className="flex max-h-40 flex-col gap-1 overflow-y-auto md:max-h-none md:flex-1">
          {threads.length === 0 && !loadingList ? (
            <p className="px-2 py-1 text-xs opacity-60">Sin conversaciones guardadas.</p>
          ) : null}
          {threads.map((thread) => {
            const isActive = thread.id === activeThreadId;
            return (
              <button
                key={thread.id}
                type="button"
                disabled={sending}
                aria-current={isActive ? 'true' : undefined}
                onClick={() => void loadThread(thread.id)}
                className="w-full truncate rounded-md border px-2.5 py-2 text-left text-sm transition disabled:cursor-not-allowed disabled:opacity-50"
                style={{
                  backgroundColor: isActive ? 'var(--chat-active-bg, #e5e7eb)' : 'transparent',
                  borderColor: isActive ? 'var(--chat-border, #d1d5db)' : 'transparent',
                }}
              >
                {thread.title}
              </button>
            );
          })}
        </nav>
      </aside>

      <section aria-label="Chat" className="flex min-h-0 flex-1 flex-col">
        <header
          className="flex items-center justify-between border-b px-4 py-3"
          style={{ borderColor: 'var(--chat-border, #e5e7eb)' }}
        >
          <h1 className="truncate text-base font-semibold">{activeTitle}</h1>
          {loadingThread ? (
            <span role="status" className="text-xs opacity-70">
              Cargando...
            </span>
          ) : null}
        </header>

        <div
          aria-live="polite"
          className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4"
        >
          {turns.length === 0 && !loadingThread ? (
            <p className="text-sm opacity-60">Escribe un mensaje para comenzar una conversación.</p>
          ) : null}

          {turns.map((turn) => (
            <article key={turn.request_id} className="flex flex-col gap-2">
              <div
                className="ml-auto max-w-[85%] rounded-lg px-3.5 py-2.5 text-sm whitespace-pre-wrap break-words"
                style={{
                  backgroundColor: 'var(--chat-user-bg, #111827)',
                  color: 'var(--chat-user-fg, #ffffff)',
                }}
              >
                {turn.message}
              </div>

              {turn.status === 'complete' && turn.answer !== null ? (
                <div
                  className="mr-auto max-w-[85%] rounded-lg border px-3.5 py-2.5 text-sm whitespace-pre-wrap break-words"
                  style={{
                    backgroundColor: 'var(--chat-assistant-bg, #f3f4f6)',
                    borderColor: 'var(--chat-border, #e5e7eb)',
                    color: 'var(--chat-fg, #111827)',
                  }}
                >
                  {turn.answer}
                </div>
              ) : null}

              {turn.status === 'pending' ? (
                <p role="status" className="mr-auto text-xs opacity-70">
                  Estado: pendiente...
                </p>
              ) : null}

              {turn.status === 'failed' ? (
                <p
                  role="alert"
                  className="mr-auto text-xs font-medium"
                  style={{ color: 'var(--chat-error, #b91c1c)' }}
                >
                  Estado: fallido.
                </p>
              ) : null}
            </article>
          ))}
        </div>

        <form
          onSubmit={handleSubmit}
          className="border-t p-3"
          style={{ borderColor: 'var(--chat-border, #e5e7eb)' }}
        >
          {error ? (
            <p
              role="alert"
              className="mb-2 text-xs font-medium"
              style={{ color: 'var(--chat-error, #b91c1c)' }}
            >
              {error}
            </p>
          ) : null}

          <label htmlFor="native-chat-input" className="sr-only">
            Mensaje
          </label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <textarea
              id="native-chat-input"
              rows={2}
              maxLength={8000}
              value={draft}
              disabled={sending}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Escribe tu mensaje..."
              className="min-h-[2.75rem] flex-1 resize-y rounded-lg border px-3 py-2 text-sm disabled:cursor-not-allowed disabled:opacity-60"
              style={{
                backgroundColor: 'var(--chat-input-bg, #ffffff)',
                borderColor: 'var(--chat-border, #d1d5db)',
                color: 'var(--chat-fg, #111827)',
              }}
            />
            <button
              type="submit"
              disabled={sending || loadingThread || draft.trim().length === 0}
              className="shrink-0 rounded-lg border px-4 py-2 text-sm font-medium transition disabled:cursor-not-allowed disabled:opacity-50"
              style={{
                backgroundColor: 'var(--chat-accent, #111827)',
                borderColor: 'var(--chat-accent, #111827)',
                color: 'var(--chat-accent-fg, #ffffff)',
              }}
            >
              {sending ? 'Enviando...' : 'Enviar'}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
