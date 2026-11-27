import express from 'express'
import db, { nowIso, uid } from '../db.js'
import { requireAuth } from '../auth.js'
import { clampNumber } from '../util.js'
import { checkExportQuota, recordUsage } from '../usage.js'
import { BASE_STYLE, SUBTITLE_TEMPLATES, templateById } from '../clipTemplates.js'

const router = express.Router()
router.use(requireAuth)

export const clipRow = (c) => ({
  id: c.id,
  projectId: c.project_id,
  videoId: c.video_id,
  title: c.title,
  start: c.start_seconds,
  end: c.end_seconds,
  aspect: c.aspect,
  zoom: c.zoom,
  volume: c.volume,
  status: c.status,
  createdAt: c.created_at,
  updatedAt: c.updated_at,
})

router.get('/templates', (_req, res) => {
  res.json({ templates: SUBTITLE_TEMPLATES, baseStyle: BASE_STYLE })
})

router.get('/', (req, res) => {
  const params = [req.user.id]
  let sql = 'SELECT * FROM clips WHERE user_id = ?'
  if (req.query.projectId) {
    sql += ' AND project_id = ?'
    params.push(String(req.query.projectId))
  }
  sql += ' ORDER BY created_at DESC'
  res.json({ clips: db.prepare(sql).all(...params).map(clipRow) })
})

router.post('/', (req, res) => {
  const video = db.prepare('SELECT * FROM videos WHERE id = ? AND user_id = ?').get(String(req.body.videoId || ''), req.user.id)
  if (!video) return res.status(404).json({ error: 'Vídeo não encontrado.' })
  const project = db.prepare('SELECT * FROM projects WHERE id = ? AND user_id = ?').get(video.project_id, req.user.id)
  if (!project) return res.status(404).json({ error: 'Projeto não encontrado.' })

  const duration = video.duration_seconds || 0
  const start = clampNumber(req.body.start, 0, Math.max(0, duration - 1), 0)
  const end = clampNumber(req.body.end, start + 1, duration || start + 30, start + 30)
  const aspect = ['9:16', '16:9', '1:1'].includes(req.body.aspect) ? req.body.aspect : '9:16'
  const id = uid()
  const ts = nowIso()
  db.prepare(
    `INSERT INTO clips (id, user_id, project_id, video_id, title, start_seconds, end_seconds, aspect, zoom, volume, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    id,
    req.user.id,
    project.id,
    video.id,
    String(req.body.title || 'Novo corte').slice(0, 160),
    start,
    end,
    aspect,
    clampNumber(req.body.zoom, 1, 2, 1),
    clampNumber(req.body.volume, 0, 1, 1),
    'draft',
    ts,
    ts,
  )
  db.prepare('INSERT INTO subtitles (id, clip_id, user_id, cues, style, template, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)').run(
    uid(),
    id,
    req.user.id,
    '[]',
    JSON.stringify(BASE_STYLE),
    'viral',
    ts,
  )
  db.prepare('UPDATE projects SET updated_at = ? WHERE id = ?').run(ts, project.id)
  res.status(201).json({ clip: clipRow(db.prepare('SELECT * FROM clips WHERE id = ?').get(id)) })
})

router.get('/:id', (req, res) => {
  const clip = db.prepare('SELECT * FROM clips WHERE id = ? AND user_id = ?').get(req.params.id, req.user.id)
  if (!clip) return res.status(404).json({ error: 'Corte não encontrado.' })
  const video = db.prepare('SELECT * FROM videos WHERE id = ? AND user_id = ?').get(clip.video_id, req.user.id)
  const project = db.prepare('SELECT * FROM projects WHERE id = ? AND user_id = ?').get(clip.project_id, req.user.id)
  let subtitle = db.prepare('SELECT * FROM subtitles WHERE clip_id = ? AND user_id = ?').get(clip.id, req.user.id)
  if (!subtitle) {
    db.prepare('INSERT INTO subtitles (id, clip_id, user_id, cues, style, template, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)').run(
      uid(),
      clip.id,
      req.user.id,
      '[]',
      JSON.stringify(BASE_STYLE),
      'viral',
      nowIso(),
    )
    subtitle = db.prepare('SELECT * FROM subtitles WHERE clip_id = ?').get(clip.id)
  }
  res.json({
    clip: clipRow(clip),
    video: video || null,
    project: project ? { id: project.id, name: project.name } : null,
    subtitles: {
      cues: JSON.parse(subtitle.cues || '[]'),
      style: { ...BASE_STYLE, ...JSON.parse(subtitle.style || '{}') },
      template: subtitle.template,
    },
  })
})

router.patch('/:id', (req, res) => {
  const clip = db.prepare('SELECT * FROM clips WHERE id = ? AND user_id = ?').get(req.params.id, req.user.id)
  if (!clip) return res.status(404).json({ error: 'Corte não encontrado.' })
  const video = db.prepare('SELECT * FROM videos WHERE id = ?').get(clip.video_id)
  const duration = video?.duration_seconds || clip.end_seconds

  const start = clampNumber(req.body.start, 0, Math.max(0, duration - 1), clip.start_seconds)
  const end = clampNumber(req.body.end, start + 0.5, duration || start + 30, clip.end_seconds)
  const aspect = ['9:16', '16:9', '1:1'].includes(req.body.aspect) ? req.body.aspect : clip.aspect
  const title = String(req.body.title ?? clip.title).slice(0, 160) || clip.title
  const zoom = clampNumber(req.body.zoom, 1, 2, clip.zoom)
  const volume = clampNumber(req.body.volume, 0, 1, clip.volume)

  db.prepare(
    'UPDATE clips SET title = ?, start_seconds = ?, end_seconds = ?, aspect = ?, zoom = ?, volume = ?, updated_at = ? WHERE id = ?',
  ).run(title, start, end, aspect, zoom, volume, nowIso(), clip.id)
  db.prepare('UPDATE projects SET updated_at = ? WHERE id = ?').run(nowIso(), clip.project_id)
  res.json({ clip: clipRow(db.prepare('SELECT * FROM clips WHERE id = ?').get(clip.id)) })
})

router.delete('/:id', (req, res) => {
  const clip = db.prepare('SELECT * FROM clips WHERE id = ? AND user_id = ?').get(req.params.id, req.user.id)
  if (!clip) return res.status(404).json({ error: 'Corte não encontrado.' })
  db.prepare('DELETE FROM clips WHERE id = ?').run(clip.id)
  res.json({ ok: true })
})

router.put('/:id/subtitles', (req, res) => {
  const clip = db.prepare('SELECT * FROM clips WHERE id = ? AND user_id = ?').get(req.params.id, req.user.id)
  if (!clip) return res.status(404).json({ error: 'Corte não encontrado.' })
  const cues = Array.isArray(req.body.cues)
    ? req.body.cues
        .map((c) => ({
          start: clampNumber(c.start, 0, 86_400, 0),
          end: clampNumber(c.end, 0, 86_400, 0),
          text: String(c.text || '').slice(0, 500),
        }))
        .filter((c) => c.text.trim())
        .sort((a, b) => a.start - b.start)
    : []
  const template = String(req.body.template || 'viral')
  const style = { ...BASE_STYLE, ...templateById(template).style, ...(req.body.style || {}) }
  const ts = nowIso()
  db.prepare('UPDATE subtitles SET cues = ?, style = ?, template = ?, updated_at = ? WHERE clip_id = ?').run(
    JSON.stringify(cues),
    JSON.stringify(style),
    template,
    ts,
    clip.id,
  )
  res.json({ ok: true, cues, style, template })
})

router.post('/:id/export', (req, res) => {
  const clip = db.prepare('SELECT * FROM clips WHERE id = ? AND user_id = ?').get(req.params.id, req.user.id)
  if (!clip) return res.status(404).json({ error: 'Corte não encontrado.' })
  const blocked = checkExportQuota(req.user)
  if (blocked) return res.status(402).json({ error: blocked })
  recordUsage(req.user.id, 'export', 1, { clipId: clip.id, format: String(req.body.format || 'webm'), aspect: clip.aspect })
  db.prepare('UPDATE clips SET status = ?, updated_at = ? WHERE id = ?').run('exported', nowIso(), clip.id)
  res.json({ ok: true })
})

export default router
