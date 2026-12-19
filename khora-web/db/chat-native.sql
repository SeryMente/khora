BEGIN;

CREATE SCHEMA IF NOT EXISTS khora_chat_native;

CREATE TABLE IF NOT EXISTS khora_chat_native.threads (
  id UUID PRIMARY KEY,
  owner_id TEXT NOT NULL CHECK (char_length(owner_id) BETWEEN 1 AND 256),
  title TEXT NOT NULL CHECK (char_length(title) BETWEEN 1 AND 200),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT threads_id_owner_unique UNIQUE (id, owner_id)
);

CREATE TABLE IF NOT EXISTS khora_chat_native.turns (
  thread_id UUID NOT NULL,
  owner_id TEXT NOT NULL CHECK (char_length(owner_id) BETWEEN 1 AND 256),
  request_id UUID NOT NULL,
  message TEXT NOT NULL CHECK (char_length(message) BETWEEN 1 AND 8000),
  answer TEXT NULL CHECK (answer IS NULL OR char_length(answer) <= 16000),
  status TEXT NOT NULL CHECK (status IN ('pending', 'complete', 'failed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT turns_owner_request_unique UNIQUE (owner_id, request_id),
  CONSTRAINT turns_thread_owner_fk FOREIGN KEY (thread_id, owner_id)
    REFERENCES khora_chat_native.threads (id, owner_id)
);

CREATE INDEX IF NOT EXISTS threads_owner_updated_idx
  ON khora_chat_native.threads (owner_id, updated_at DESC);

CREATE INDEX IF NOT EXISTS turns_thread_owner_created_idx
  ON khora_chat_native.turns (thread_id, owner_id, created_at ASC, request_id ASC);

CREATE UNIQUE INDEX IF NOT EXISTS turns_one_pending_per_thread_idx
  ON khora_chat_native.turns (thread_id)
  WHERE status = 'pending';

COMMIT;
