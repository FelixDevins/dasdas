import express from 'express'
import db, { nowIso, uid } from '../db.js'
import { requireAuth } from '../auth.js'
import { config, twitchEnabled } from '../config.js'
import { encrypt, decrypt, randomToken } from '../crypto.js'
import { asyncH, baseUrl } from '../util.js'
import { checkProjectQuota, recordUsage } from '../usage.js'

const router = express.Router()
const HELIX = 'https://api.twitch.tv/helix'

/* ------------------------------- helpers ------------------------------- */

let appToken = { value: null, expiresAt: 0 }

async function getAppToken() {
  if (appToken.value && appToken.expiresAt > Date.now() + 60_000) return appToken.value
  const res = await fetch('https://id.twitch.tv/oauth2/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: config.twitch.clientId,
      client_secret: config.twitch.clientSecret,
      grant_type: 'client_credentials',
    }),
  })
  if (!res.ok) throw new Error('Não foi possível autenticar com a Twitch. Verifique as credenciais do app.')
  const data = await res.json()
  appToken = { value: data.access_token, expiresAt: Date.now() + (data.expires_in || 3600) * 1000 }
  return appToken.value
}

function getIntegration(userId) {
  return db.prepare("SELECT * FROM integrations WHERE user_id = ? AND provider = 'twitch'").get(userId)
}

async function getUserToken(userId) {
  const row = getIntegration(userId)
  if (!row) return null
  const creds = JSON.parse(decrypt(row.credentials) || '{}')
  if (!creds.access_token) return null
  if (creds.expires_at && creds.expires_at < Date.now() + 60_000 && creds.refresh_token) {
    const res = await fetch('https://id.twitch.tv/oauth2/token', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'refresh_token',
        refresh_token: creds.refresh_token,
        client_id: config.twitch.clientId,
        client_secret: config.twitch.clientSecret,
      }),
    })
    if (res.ok) {
      const data = await res.json()
      const next = {
        ...creds,
        access_token: data.access_token,
        refresh_token: data.refresh_token || creds.refresh_token,
        expires_at: Date.now() + (data.expires_in || 3600) * 1000,
      }
      db.prepare('UPDATE integrations SET credentials = ? WHERE id = ?').run(encrypt(JSON.stringify(next)), row.id)
      return next
    }
  }
  return creds
}

async function helix(path, params = {}, userToken = null) {
  const token = userToken || (await getAppToken())
  const url = new URL(`${HELIX}${path}`)
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== '') url.searchParams.set(k, v)
  const res = await fetch(url, {
    headers: { 'Client-Id': config.twitch.clientId, Authorization: `Bearer ${token}` },
  })
  if (!res.ok) {
    const text = await res.text().catch(() => '')
    throw new Error(`Twitch respondeu ${res.status}: ${text.slice(0, 180)}`)
  }
  return res.json()
}

export function parseTwitchDuration(value) {
  const match = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/.exec(String(value || '').trim())
  if (!match) return 0
  const [, h, m, s] = match
  return Number(h || 0) * 3600 + Number(m || 0) * 60 + Number(s || 0)
}

function normalizeChannelInput(input) {
  const raw = String(input || '').trim()
  if (!raw) return ''
  const urlMatch = /twitch\.tv\/([A-Za-z0-9_]{3,25})/i.exec(raw)
  if (urlMatch) return urlMatch[1].toLowerCase()
  return raw.replace(/^@/, '').toLowerCase()
}

/* ------------------------------- cache -------------------------------- */
const vodCache = new Map() // login -> { at, items }
const CACHE_TTL = 5 * 60 * 1000

/* -------------------------------- routes ------------------------------- */

router.get('/status', requireAuth, (req, res) => {
  const row = getIntegration(req.user.id)
  const creds = row ? JSON.parse(decrypt(row.credentials) || '{}') : null
  res.json({
    enabled: twitchEnabled(),
    connected: Boolean(creds?.access_token),
    account: creds
      ? { login: creds.login, displayName: creds.display_name, avatar: creds.profile_image_url }
      : null,
    connectedAt: row?.connected_at || null,
  })
})

router.get('/connect', requireAuth, (req, res) => {
  if (!twitchEnabled()) {
    return res.status(400).json({ error: 'A integração com a Twitch ainda não foi configurada neste ambiente.' })
  }
  const state = randomToken(16)
  res.cookie('cf_twitch_state', state, { httpOnly: true, sameSite: 'lax', maxAge: 10 * 60 * 1000, path: '/' })
  const params = new URLSearchParams({
    client_id: config.twitch.clientId,
    redirect_uri: `${baseUrl(req)}/api/twitch/callback`,
    response_type: 'code',
    scope: 'user:read:email',
    state,
  })
  res.redirect(`https://id.twitch.tv/oauth2/authorize?${params.toString()}`)
})

router.get(
  '/callback',
  requireAuth,
  asyncH(async (req, res) => {
    const fail = (code) => res.redirect(`/integracoes?twitch=${code}`)
    if (!twitchEnabled()) return fail('indisponivel')
    const cookieState = (req.headers.cookie || '')
      .split(';')
      .map((p) => p.trim())
      .find((p) => p.startsWith('cf_twitch_state='))
    const state = cookieState ? decodeURIComponent(cookieState.split('=')[1]) : null
    if (!state || state !== req.query.state) return fail('estado_invalido')
    if (!req.query.code) return fail('autorizacao_negada')

    const tokenRes = await fetch('https://id.twitch.tv/oauth2/token', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: config.twitch.clientId,
        client_secret: config.twitch.clientSecret,
        code: String(req.query.code),
        grant_type: 'authorization_code',
        redirect_uri: `${baseUrl(req)}/api/twitch/callback`,
      }),
    })
    if (!tokenRes.ok) return fail('token')
    const tokens = await tokenRes.json()

    const me = await helix('/users', {}, tokens.access_token)
    const profile = me.data?.[0]
    if (!profile) return fail('perfil')

    const creds = {
      access_token: tokens.access_token,
      refresh_token: tokens.refresh_token,
      expires_at: Date.now() + (tokens.expires_in || 3600) * 1000,
      login: profile.login,
      display_name: profile.display_name,
      profile_image_url: profile.profile_image_url,
      twitch_user_id: profile.id,
    }
    const existing = getIntegration(req.user.id)
    const ts = nowIso()
    if (existing) {
      db.prepare(
        "UPDATE integrations SET credentials = ?, status = 'connected', account_label = ?, connected_at = ?, verified_at = ?, last_error = NULL WHERE id = ?",
      ).run(encrypt(JSON.stringify(creds)), profile.display_name, ts, ts, existing.id)
    } else {
      db.prepare(
        `INSERT INTO integrations (id, user_id, provider, status, account_label, credentials, connected_at, verified_at)
         VALUES (?, ?, 'twitch', 'connected', ?, ?, ?, ?)`,
      ).run(uid(), req.user.id, profile.display_name, encrypt(JSON.stringify(creds)), ts, ts)
    }
    recordUsage(req.user.id, 'integration_connected', 1, { provider: 'twitch' })
    res.redirect('/integracoes?twitch=conectado')
  }),
)

router.post('/disconnect', requireAuth, (req, res) => {
  db.prepare("DELETE FROM integrations WHERE user_id = ? AND provider = 'twitch'").run(req.user.id)
  res.json({ ok: true })
})

router.get(
  '/channels',
  requireAuth,
  asyncH(async (req, res) => {
    if (!twitchEnabled()) return res.status(400).json({ error: 'Integração da Twitch não configurada.' })
    const login = normalizeChannelInput(req.query.login)
    if (!/^[a-z0-9_]{3,25}$/.test(login)) return res.status(400).json({ error: 'Informe um canal válido (nome ou URL).' })
    const data = await helix('/users', { login })
    const channel = data.data?.[0]
    if (!channel) return res.status(404).json({ error: 'Canal não encontrado na Twitch.' })
    res.json({
      channel: {
        id: channel.id,
        login: channel.login,
        displayName: channel.display_name,
        avatar: channel.profile_image_url,
        description: channel.description,
        createdAt: channel.created_at,
        url: `https://twitch.tv/${channel.login}`,
      },
    })
  }),
)

router.get(
  '/vods',
  requireAuth,
  asyncH(async (req, res) => {
    if (!twitchEnabled()) return res.status(400).json({ error: 'Integração da Twitch não configurada.' })
    const login = normalizeChannelInput(req.query.login)
    if (!/^[a-z0-9_]{3,25}$/.test(login)) return res.status(400).json({ error: 'Informe um canal válido (nome ou URL).' })

    const cached = vodCache.get(login)
    if (cached && Date.now() - cached.at < CACHE_TTL) {
      return res.json({ vods: cached.items, cached: true })
    }

    const userData = await helix('/users', { login })
    const channel = userData.data?.[0]
    if (!channel) return res.status(404).json({ error: 'Canal não encontrado na Twitch.' })

    const vodsData = await helix('/videos', { user_id: channel.id, type: 'archive', first: 20 })
    const items = (vodsData.data || []).map((v) => ({
      id: v.id,
      title: v.title,
      url: v.url,
      durationSeconds: parseTwitchDuration(v.duration),
      durationLabel: v.duration,
      createdAt: v.created_at,
      views: v.view_count,
      thumbnailUrl: (v.thumbnail_url || '').replace('%{width}', '640').replace('%{height}', '360'),
      channel: channel.display_name,
      login: channel.login,
    }))
    vodCache.set(login, { at: Date.now(), items })
    res.json({ vods: items, cached: false, channel: { login: channel.login, displayName: channel.display_name } })
  }),
)

router.post(
  '/import',
  requireAuth,
  asyncH(async (req, res) => {
    if (!twitchEnabled()) return res.status(400).json({ error: 'Integração da Twitch não configurada.' })
    const videoId = String(req.body.twitchVideoId || '').trim()
    if (!/^\d+$/.test(videoId)) return res.status(400).json({ error: 'VOD inválido.' })

    const blocked = checkProjectQuota(req.user)
    if (blocked) return res.status(402).json({ error: blocked })

    // Re-fetch from the official API instead of trusting client-supplied metadata.
    const data = await helix('/videos', { id: videoId })
    const vod = data.data?.[0]
    if (!vod) return res.status(404).json({ error: 'VOD não encontrado ou já expirado na Twitch.' })

    const userData = await helix('/users', { id: vod.user_id })
    const channel = userData.data?.[0]
    const duration = parseTwitchDuration(vod.duration)
    const ts = nowIso()
    const projectId = uid()
    const videoIdLocal = uid()

    db.prepare(
      'INSERT INTO projects (id, user_id, name, description, status, source, cover_url, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    ).run(
      projectId,
      req.user.id,
      vod.title.slice(0, 120),
      `VOD importado da Twitch • ${channel?.display_name || vod.user_name}`,
      'ready',
      'twitch',
      (vod.thumbnail_url || '').replace('%{width}', '640').replace('%{height}', '360'),
      ts,
      ts,
    )
    db.prepare(
      `INSERT INTO videos (id, user_id, project_id, source, title, channel, twitch_video_id, duration_seconds, thumbnail_url, playback_url, size_bytes, created_at)
       VALUES (?, ?, ?, 'twitch', ?, ?, ?, ?, ?, ?, 0, ?)`,
    ).run(
      videoIdLocal,
      req.user.id,
      projectId,
      vod.title,
      channel?.display_name || vod.user_name || '',
      vod.id,
      duration,
      (vod.thumbnail_url || '').replace('%{width}', '640').replace('%{height}', '360'),
      vod.url,
      ts,
    )
    if (duration > 0) recordUsage(req.user.id, 'minutes', Math.round((duration / 60) * 10) / 10, { videoId: videoIdLocal })

    res.status(201).json({ projectId, videoId: videoIdLocal })
  }),
)

export default router
