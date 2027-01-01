-- OmniFuse AI Supabase PostgreSQL Schema

CREATE TABLE IF NOT EXISTS users (
  email TEXT PRIMARY KEY,
  name TEXT,
  plan TEXT NOT NULL DEFAULT 'Free',
  credits INTEGER NOT NULL DEFAULT 1000,
  remaining_msg INTEGER NOT NULL DEFAULT 5,
  quota_reset_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '24 hours'),
  selected_model_pref JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS chat_history (
  chat_id TEXT PRIMARY KEY,
  user_email TEXT NOT NULL REFERENCES users(email) ON DELETE CASCADE,
  messages JSONB NOT NULL DEFAULT '{}'::jsonb,
  last_updated BIGINT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_chat_history_user_email_last_updated
  ON chat_history (user_email, last_updated DESC);

-- Strictly user-isolated persistent memory for research context
CREATE TABLE IF NOT EXISTS user_memory (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_email TEXT NOT NULL REFERENCES users(email) ON DELETE CASCADE,
  content TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'general',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_user_memory_user_email
  ON user_memory (user_email, created_at DESC);

-- NotebookLM-style research sources scoped per user
CREATE TABLE IF NOT EXISTS research_sources (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_email TEXT NOT NULL REFERENCES users(email) ON DELETE CASCADE,
  title TEXT NOT NULL,
  file_type TEXT NOT NULL DEFAULT 'note',
  content TEXT NOT NULL DEFAULT '',
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_research_sources_user_email
  ON research_sources (user_email, created_at DESC);

-- RAG chunk index with Postgres full-text search (strictly isolated per user)
CREATE TABLE IF NOT EXISTS memory_chunks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_email TEXT NOT NULL REFERENCES users(email) ON DELETE CASCADE,
  source_type TEXT NOT NULL CHECK (source_type IN ('memory', 'source', 'chat')),
  source_id TEXT NOT NULL,
  source_title TEXT NOT NULL,
  chunk_text TEXT NOT NULL,
  search_vector TSVECTOR GENERATED ALWAYS AS (
    to_tsvector('english', coalesce(source_title, '') || ' ' || chunk_text)
  ) STORED,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_memory_chunks_user_email
  ON memory_chunks (user_email, source_type);

CREATE INDEX IF NOT EXISTS idx_memory_chunks_search_vector
  ON memory_chunks USING GIN (search_vector);

-- Lock down direct public PostgREST access; server routes connect via Postgres DATABASE_URL
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE chat_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_memory ENABLE ROW LEVEL SECURITY;
ALTER TABLE research_sources ENABLE ROW LEVEL SECURITY;
ALTER TABLE memory_chunks ENABLE ROW LEVEL SECURITY;
