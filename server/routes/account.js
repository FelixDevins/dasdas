import express from 'express'
import bcrypt from 'bcryptjs'
import db, { getPlan, listPlans, nowIso } from '../db.js'
import { requireAuth, getUserSettings, publicUser } from '../auth.js'
import { asyncH, clampNumber } from '../util.js'
import { quotaSnapshot, recordUsage } from '../usage.js'
import { sessionPayload } from './auth.js'

const router = express.Router()
router.use(requireAuth)

router.get('/summary', (req, res) => {
  const userId = req.user.id
  const videos = db.prepare('SELECT COUNT(*) AS c, COALESCE(SUM(duration_seconds), 0) AS d FROM videos WHERE user_id = ?').get(userId)
  const clips = db.prepare('SELECT COUNT(*) AS c FROM clips WHERE user_id = ?').get(userId)
  const recentProjects = db
    .prepare(
      `SELECT p.*, v.duration_seconds, v.thumbnail_url,
        (SELECT COUNT(*) FROM clips c WHERE c.project_id = p.id) AS clip_count
       FROM projects p LEFT JOIN videos v ON v.project_id = p.id
       WHERE p.user_id = ? ORDER BY p.updated_at DESC LIMIT 4`,
    )
    .all(userId)
  const activity = db
    .prepare('SELECT * FROM usage_history WHERE user_id = ? ORDER BY created_at DESC LIMIT 8')
    .all(userId)
    .map((a) => ({ id: a.id, kind: a.kind, units: a.units, meta: JSON.parse(a.meta || '{}'), createdAt: a.created_at }))
  const integrations = db
    .prepare('SELECT provider, status, account_label, verified_at FROM integrations WHERE user_id = ?')
    .all(userId)

  res.json({
    stats: {
      videos: videos.c,
      clips: clips.c,
      minutes: Math.round((videos.d / 60) * 10) / 10,
      projects: db.prepare('SELECT COUNT(*) AS c FROM projects WHERE user_id = ?').get(userId).c,
    },
    quota: quotaSnapshot(req.user),
    recentProjects,
    activity,
    integrations,
  })
})

router.get('/settings', (req, res) => {
  res.json({ settings: getUserSettings(req.user.id) })
})

router.put(
  '/settings',
  asyncH(async (req, res) => {
    const current = getUserSettings(req.user.id)
    const economyMode = req.body.economyMode === undefined ? current.economyMode : Boolean(req.body.economyMode)
    const aspect = ['9:16', '16:9', '1:1'].includes(req.body.defaultAspect) ? req.body.defaultAspect : current.defaultAspect
    const provider = ['openai', 'anthropic'].includes(req.body.defaultProvider) ? req.body.defaultProvider : current.defaultProvider
    const template = String(req.body.subtitleTemplate || current.subtitleTemplate).slice(0, 40)
    db.prepare(
      `UPDATE user_settings SET economy_mode = ?, default_aspect = ?, default_provider = ?, subtitle_template = ?, updated_at = ?
       WHERE user_id = ?`,
    ).run(economyMode ? 1 : 0, aspect, provider, template, nowIso(), req.user.id)
    res.json({ settings: getUserSettings(req.user.id) })
  }),
)

router.patch(
  '/profile',
  asyncH(async (req, res) => {
    const name = String(req.body.name || '').trim()
    const avatarColor = String(req.body.avatarColor || req.user.avatar_color)
    if (name && name.length < 2) return res.status(400).json({ error: 'Informe um nome válido.' })
    if (!/^#[0-9a-fA-F]{6}$/.test(avatarColor)) return res.status(400).json({ error: 'Cor de avatar inválida.' })
    db.prepare('UPDATE users SET name = ?, avatar_color = ? WHERE id = ?').run(name || req.user.name, avatarColor, req.user.id)
    res.json({ user: publicUser(db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id)) })
  }),
)

router.post(
  '/password',
  asyncH(async (req, res) => {
    const current = String(req.body.currentPassword || '')
    const next = String(req.body.newPassword || '')
    if (next.length < 8) return res.status(400).json({ error: 'A nova senha precisa ter no mínimo 8 caracteres.' })
    if (req.user.password_hash) {
      const ok = await bcrypt.compare(current, req.user.password_hash)
      if (!ok) return res.status(400).json({ error: 'Senha atual incorreta.' })
    }
    const hash = await bcrypt.hash(next, 10)
    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hash, req.user.id)
    res.json({ ok: true })
  }),
)

router.get('/plans', (_req, res) => {
  res.json({ plans: listPlans() })
})

router.post('/plan-request', (req, res) => {
  const planId = String(req.body.planId || '')
  if (!getPlan(planId) || planId === 'free') return res.status(400).json({ error: 'Plano inválido.' })
  recordUsage(req.user.id, 'plan_request', 1, { plan: planId })
  res.json({
    ok: true,
    message:
      'Solicitação registrada. A cobrança não é feita automaticamente: o checkout será habilitado quando um gateway de pagamento for configurado.',
  })
})

router.get('/usage', (req, res) => {
  const snap = quotaSnapshot(req.user)
  const recent = db
    .prepare('SELECT kind, units, meta, created_at FROM usage_history WHERE user_id = ? ORDER BY created_at DESC LIMIT 20')
    .all(req.user.id)
  const ai = db
    .prepare(
      'SELECT kind, provider, model, status, tokens_in, tokens_out, cost_micros, duration_ms, created_at FROM ai_requests WHERE user_id = ? ORDER BY created_at DESC LIMIT 20',
    )
    .all(req.user.id)
  res.json({ ...snap, history: recent, aiRequests: ai })
})

router.get('/me', (req, res) => res.json(sessionPayload(req.user)))

export default router
