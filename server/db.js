import fs from 'node:fs'
import path from 'node:path'
import Database from 'better-sqlite3'
import { config } from './config.js'

fs.mkdirSync(path.join(config.dataDir, 'uploads'), { recursive: true })

const db = new Database(path.join(config.dataDir, 'clipforge.sqlite'))
db.pragma('journal_mode = WAL')
db.pragma('foreign_keys = ON')

db.exec(`
CREATE TABLE IF NOT EXISTS plans (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  price_cents INTEGER NOT NULL DEFAULT 0,
  project_limit INTEGER NOT NULL,
  ai_credits INTEGER NOT NULL,
  export_limit INTEGER NOT NULL,
  features TEXT NOT NULL DEFAULT '[]',
  sort INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT,
  avatar_color TEXT NOT NULL DEFAULT '#8B5CF6',
  google_id TEXT,
  plan_id TEXT NOT NULL DEFAULT 'free',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS user_settings (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  economy_mode INTEGER NOT NULL DEFAULT 1,
  default_aspect TEXT NOT NULL DEFAULT '9:16',
  default_provider TEXT NOT NULL DEFAULT 'openai',
  subtitle_template TEXT NOT NULL DEFAULT 'viral',
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS password_resets (
  token TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL,
  used INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS projects (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'ready',
  source TEXT NOT NULL DEFAULT 'upload',
  cover_url TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS videos (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  project_id TEXT REFERENCES projects(id) ON DELETE CASCADE,
  source TEXT NOT NULL DEFAULT 'upload',
  title TEXT NOT NULL,
  channel TEXT,
  twitch_video_id TEXT,
  duration_seconds INTEGER NOT NULL DEFAULT 0,
  thumbnail_url TEXT,
  playback_url TEXT,
  file_path TEXT,
  mime_type TEXT,
  size_bytes INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS clips (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  video_id TEXT NOT NULL REFERENCES videos(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  start_seconds REAL NOT NULL DEFAULT 0,
  end_seconds REAL NOT NULL DEFAULT 0,
  aspect TEXT NOT NULL DEFAULT '9:16',
  zoom REAL NOT NULL DEFAULT 1,
  volume REAL NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'draft',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS subtitles (
  id TEXT PRIMARY KEY,
  clip_id TEXT NOT NULL UNIQUE REFERENCES clips(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  cues TEXT NOT NULL DEFAULT '[]',
  style TEXT NOT NULL DEFAULT '{}',
  template TEXT NOT NULL DEFAULT 'viral',
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS integrations (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  provider TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'saved',
  account_label TEXT,
  credentials TEXT NOT NULL,
  connected_at TEXT NOT NULL,
  verified_at TEXT,
  last_error TEXT,
  UNIQUE (user_id, provider)
);

CREATE TABLE IF NOT EXISTS ai_requests (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  provider TEXT NOT NULL,
  model TEXT NOT NULL,
  kind TEXT NOT NULL,
  status TEXT NOT NULL,
  input_summary TEXT,
  output TEXT,
  error TEXT,
  tokens_in INTEGER NOT NULL DEFAULT 0,
  tokens_out INTEGER NOT NULL DEFAULT 0,
  cost_micros INTEGER NOT NULL DEFAULT 0,
  duration_ms INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS usage_history (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  units REAL NOT NULL DEFAULT 1,
  meta TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_projects_user ON projects(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_videos_user ON videos(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_clips_user ON clips(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_usage_user ON usage_history(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_ai_user ON ai_requests(user_id, created_at DESC);
`)

const seedPlans = [
  {
    id: 'free',
    name: 'Free',
    price_cents: 0,
    project_limit: 3,
    ai_credits: 20,
    export_limit: 5,
    sort: 0,
    features: [
      '3 projetos ativos',
      '20 créditos de IA por mês',
      '5 exportações por mês',
      'Legendas com estilos essenciais',
      'Importação de VODs da Twitch',
    ],
  },
  {
    id: 'pro',
    name: 'Pro',
    price_cents: 4900,
    project_limit: 25,
    ai_credits: 300,
    export_limit: 100,
    sort: 1,
    features: [
      '25 projetos ativos',
      '300 créditos de IA por mês',
      '100 exportações por mês',
      'Todos os estilos de legenda',
      'Assistente de edição em linguagem natural',
      'Formatos 9:16, 16:9 e 1:1',
    ],
  },
  {
    id: 'premium',
    name: 'Premium',
    price_cents: 9900,
    project_limit: 100,
    ai_credits: 1200,
    export_limit: 500,
    sort: 2,
    features: [
      '100 projetos ativos',
      '1.200 créditos de IA por mês',
      '500 exportações por mês',
      'Templates virais avançados',
      'Múltiplos provedores de IA',
      'Fila de renderização dedicada',
    ],
  },
]

const upsertPlan = db.prepare(`
  INSERT INTO plans (id, name, price_cents, project_limit, ai_credits, export_limit, features, sort)
  VALUES (@id, @name, @price_cents, @project_limit, @ai_credits, @export_limit, @features, @sort)
  ON CONFLICT(id) DO UPDATE SET
    name = excluded.name,
    price_cents = excluded.price_cents,
    project_limit = excluded.project_limit,
    ai_credits = excluded.ai_credits,
    export_limit = excluded.export_limit,
    features = excluded.features,
    sort = excluded.sort
`)
for (const plan of seedPlans) {
  upsertPlan.run({ ...plan, features: JSON.stringify(plan.features) })
}

export function getPlan(planId) {
  const row = db.prepare('SELECT * FROM plans WHERE id = ?').get(planId || 'free') || db.prepare("SELECT * FROM plans WHERE id = 'free'").get()
  return row ? { ...row, features: JSON.parse(row.features) } : null
}

export function listPlans() {
  return db.prepare('SELECT * FROM plans ORDER BY sort ASC').all().map((p) => ({ ...p, features: JSON.parse(p.features) }))
}

export const nowIso = () => new Date().toISOString()
export const uid = () => crypto.randomUUID()

export default db
