import db, { nowIso, uid } from './db.js'
import { randomToken, sha256 } from './crypto.js'
import { config } from './config.js'

export const SESSION_COOKIE = 'cf_session'

export function createSession(userId) {
  const token = randomToken()
  const created = new Date()
  const expires = new Date(created.getTime() + config.sessionDays * 86400_000)
  db.prepare('INSERT INTO sessions (token, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)').run(
    sha256(token),
    userId,
    created.toISOString(),
    expires.toISOString(),
  )
  return { token, expires }
}

export function destroySession(token) {
  if (!token) return
  db.prepare('DELETE FROM sessions WHERE token = ?').run(sha256(token))
}

function readCookie(req, name) {
  const header = req.headers.cookie
  if (!header) return null
  for (const part of header.split(';')) {
    const idx = part.indexOf('=')
    if (idx === -1) continue
    if (part.slice(0, idx).trim() === name) return decodeURIComponent(part.slice(idx + 1).trim())
  }
  return null
}

export function publicUser(user) {
  if (!user) return null
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    avatarColor: user.avatar_color,
    planId: user.plan_id,
    createdAt: user.created_at,
  }
}

export function attachUser(req, _res, next) {
  req.sessionToken = readCookie(req, SESSION_COOKIE)
  req.user = null
  if (req.sessionToken) {
    const row = db
      .prepare(
        `SELECT u.*, s.expires_at FROM sessions s
         JOIN users u ON u.id = s.user_id
         WHERE s.token = ?`,
      )
      .get(sha256(req.sessionToken))
    if (row) {
      if (new Date(row.expires_at).getTime() < Date.now()) {
        db.prepare('DELETE FROM sessions WHERE token = ?').run(sha256(req.sessionToken))
      } else {
        req.user = row
      }
    }
  }
  next()
}

export function requireAuth(req, res, next) {
  if (!req.user) return res.status(401).json({ error: 'Você precisa entrar na sua conta.' })
  next()
}

export function setSessionCookie(req, res, token, expires) {
  const secure = req.headers['x-forwarded-proto'] === 'https' || req.protocol === 'https'
  res.cookie(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure,
    expires,
    path: '/',
  })
}

export function clearSessionCookie(res) {
  res.clearCookie(SESSION_COOKIE, { path: '/' })
}

export function createUserWithSettings({ name, email, passwordHash, googleId = null, avatarColor = '#8B5CF6' }) {
  const id = uid()
  const createdAt = nowIso()
  db.prepare(
    'INSERT INTO users (id, name, email, password_hash, google_id, avatar_color, plan_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
  ).run(id, name, email, passwordHash, googleId, avatarColor, 'free', createdAt)
  db.prepare('INSERT INTO user_settings (user_id, updated_at) VALUES (?, ?)').run(id, createdAt)
  db.prepare('INSERT INTO usage_history (id, user_id, kind, units, meta, created_at) VALUES (?, ?, ?, ?, ?, ?)').run(
    uid(),
    id,
    'account_created',
    1,
    JSON.stringify({ plan: 'free' }),
    createdAt,
  )
  return db.prepare('SELECT * FROM users WHERE id = ?').get(id)
}

export function getUserSettings(userId) {
  let row = db.prepare('SELECT * FROM user_settings WHERE user_id = ?').get(userId)
  if (!row) {
    db.prepare('INSERT INTO user_settings (user_id, updated_at) VALUES (?, ?)').run(userId, nowIso())
    row = db.prepare('SELECT * FROM user_settings WHERE user_id = ?').get(userId)
  }
  return {
    economyMode: Boolean(row.economy_mode),
    defaultAspect: row.default_aspect,
    defaultProvider: row.default_provider,
    subtitleTemplate: row.subtitle_template,
  }
}
