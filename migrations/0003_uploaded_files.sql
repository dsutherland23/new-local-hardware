-- Persistent binary storage for serverless deployments (Vercel + Neon/Supabase)
-- Stores company logos, product gallery images, and private bank transfer payment proofs safely in PostgreSQL.

CREATE TABLE IF NOT EXISTS uploaded_files (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  folder TEXT NOT NULL CHECK (folder IN ('branding', 'products', 'proofs')),
  filename TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL CHECK (size_bytes > 0),
  is_public BOOLEAN NOT NULL DEFAULT TRUE,
  data BYTEA NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_uploaded_files_folder ON uploaded_files(folder);
