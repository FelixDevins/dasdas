import express from 'express'
import bcrypt from 'bcryptjs'
import db, { getPlan, nowIso } from '../db.js'
import { config, googleEnabled, twitchEnabled } from '../config.js'
import {
  createSession,
  destroySession,
  setSessionCookie,
  clearSessionCookie,
  publicUser,
  createUserWithSettings,
  getUserSettings,
} from '../auth.js'
import { randomToken, sha256 } from '../crypto.js'
import { asyncH, isEmail, baseUrl } from '../util.js'
import { quotaSnapshot } from '../usage.js'
import { sendMail } from '../mailer.js'

const router = express.Router()

export function sessionPayload(user) {
  const snap = quotaSnapshot(user)
  return {
    user: publicUser(user),
    settings: getUserSettings(user.id),
    plan: snap.plan,
    usage: { used: snap.used, remaining: snap.remaining },
  }
}

router.get('/providers', (_req, res) => {
  res.json({
    google: googleEnabled(),
    twitch: twitchEnabled(),
    emailDelivery: Boolean(config.smtp.url),
  })
})

router.get('/me', (req, res) => {
  if (!req.user) return res.json({ user: null })
  res.json(sessionPayload(req.user))
})

router.post(
  '/register',
  asyncH(async (req, res) => {
    const name = String(req.body.name || '').trim()
    const email = String(req.body.email || '').trim().toLowerCase()
    const password = String(req.body.password || '')
    if (name.length < 2) return res.status(400).json({ error: 'Informe seu nome.' })
    if (!isEmail(email)) return res.status(400).json({ error: 'Informe um e-mail válido.' })
    if (password.length < 8) return res.status(400).json({ error: 'A senha precisa ter no mínimo 8 caracteres.' })
    if (db.prepare('SELECT id FROM users WHERE email = ?').get(email)) {
      return res.status(409).json({ error: 'Este e-mail já está cadastrado. Tente entrar.' })
    }
    const hash = await bcrypt.hash(password, 10)
    const user = createUserWithSettings({ name, email, passwordHash: hash })
    const { token, expires } = createSession(user.id)
    setSessionCookie(req, res, token, expires)
    res.status(201).json(sessionPayload(user))
  }),
)

router.post(
  '/login',
  asyncH(async (req, res) => {
    const email = String(req.body.email || '').trim().toLowerCase()
    const password = String(req.body.password || '')
    const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email)
    if (!user || !user.password_hash) {
      return res.status(401).json({ error: 'E-mail ou senha inválidos.' })
    }
    const ok = await bcrypt.compare(password, user.password_hash)
    if (!ok) return res.status(401).json({ error: 'E-mail ou senha inválidos.' })
    const { token, expires } = createSession(user.id)
    setSessionCookie(req, res, token, expires)
    res.json(sessionPayload(user))
  }),
)

router.post('/logout', (req, res) => {
  destroySession(req.sessionToken)
  clearSessionCookie(res)
  res.json({ ok: true })
})

router.post(
  '/forgot-password',
  asyncH(async (req, res) => {
    const email = String(req.body.email || '').trim().toLowerCase()
    const generic = {
      message: 'Se este e-mail estiver cadastrado, enviaremos as instruções de recuperação.',
      delivered: false,
    }
    if (!isEmail(email)) return res.status(400).json({ error: 'Informe um e-mail válido.' })
    const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email)
    if (!user) return res.json(generic)

    const token = randomToken()
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000).toISOString()
    db.prepare('INSERT INTO password_resets (token, user_id, expires_at) VALUES (?, ?, ?)').run(sha256(token), user.id, expiresAt)
    const resetUrl = `${baseUrl(req)}/redefinir-senha?token=${token}`
    const delivered = await sendMail({
      to: user.email,
      subject: 'Redefinir sua senha — ClipForge AI',
      text: `Olá, ${user.name}!\n\nPara redefinir sua senha acesse:\n${resetUrl}\n\nO link expira em 1 hora.`,
    })
    // Preview convenience: with no SMTP configured the link is returned so the
    // flow can be completed. Never exposed outside preview mode.
    const previewUrl = config.previewMode && !delivered ? resetUrl : undefined
    res.json({ ...generic, delivered, previewUrl })
  }),
)

router.post(
  '/reset-password',
  asyncH(async (req, res) => {
    const token = String(req.body.token || '')
    const password = String(req.body.password || '')
    if (password.length < 8) return res.status(400).json({ error: 'A senha precisa ter no mínimo 8 caracteres.' })
    const row = db.prepare('SELECT * FROM password_resets WHERE token = ?').get(sha256(token))
    if (!row || row.used || new Date(row.expires_at).getTime() < Date.now()) {
      return res.status(400).json({ error: 'Link inválido ou expirado. Solicite um novo.' })
    }
    const hash = await bcrypt.hash(password, 10)
    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hash, row.user_id)
    db.prepare('UPDATE password_resets SET used = 1 WHERE token = ?').run(row.token)
    db.prepare('DELETE FROM sessions WHERE user_id = ?').run(row.user_id)
    res.json({ ok: true, message: 'Senha atualizada. Faça login com a nova senha.' })
  }),
)

/* ------------------------------- Google OAuth ------------------------------ */

router.get('/google/start', (req, res) => {
  if (!googleEnabled()) return res.status(400).json({ error: 'Login com Google não está configurado.' })
  const state = randomToken(16)
  res.cookie('cf_oauth_state', state, { httpOnly: true, sameSite: 'lax', maxAge: 10 * 60 * 1000, path: '/' })
  const params = new URLSearchParams({
    client_id: config.google.clientId,
    redirect_uri: `${baseUrl(req)}/api/auth/google/callback`,
    response_type: 'code',
    scope: 'openid email profile',
    state,
    prompt: 'select_account',
  })
  res.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`)
})

router.get(
  '/google/callback',
  asyncH(async (req, res) => {
    const fail = (code) => res.redirect(`/entrar?erro=${code}`)
    if (!googleEnabled()) return fail('google_indisponivel')
    const stateCookie = (req.headers.cookie || '')
      .split(';')
      .map((p) => p.trim())
      .find((p) => p.startsWith('cf_oauth_state='))
    const state = stateCookie ? decodeURIComponent(stateCookie.split('=')[1]) : null
    if (!state || state !== req.query.state) return fail('estado_invalido')
    if (!req.query.code) return fail('autorizacao_negada')

    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code: String(req.query.code),
        client_id: config.google.clientId,
        client_secret: config.google.clientSecret,
        redirect_uri: `${baseUrl(req)}/api/auth/google/callback`,
        grant_type: 'authorization_code',
      }),
    })
    if (!tokenRes.ok) return fail('google_token')
    const tokens = await tokenRes.json()

    const infoRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: { authorization: `Bearer ${tokens.access_token}` },
    })
    if (!infoRes.ok) return fail('google_perfil')
    const info = await infoRes.json()
    const email = String(info.email || '').toLowerCase()
    if (!email) return fail('google_email')

    let user = db.prepare('SELECT * FROM users WHERE google_id = ? OR email = ?').get(info.sub, email)
    if (!user) {
      user = createUserWithSettings({
        name: info.name || email.split('@')[0],
        email,
        passwordHash: null,
        googleId: info.sub,
      })
    } else if (!user.google_id) {
      db.prepare('UPDATE users SET google_id = ? WHERE id = ?').run(info.sub, user.id)
    }
    const { token, expires } = createSession(user.id)
    setSessionCookie(req, res, token, expires)
    res.redirect('/painel')
  }),
)

export default router
