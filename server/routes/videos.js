import express from 'express'
import fs from 'node:fs'
import path from 'node:path'
import multer from 'multer'
import db, { nowIso, uid } from '../db.js'
import { requireAuth } from '../auth.js'
import { config } from '../config.js'
import { checkProjectQuota, recordUsage } from '../usage.js'

const router = express.Router()
const uploadsDir = path.join(config.dataDir, 'uploads')
fs.mkdirSync(uploadsDir, { recursive: true })

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadsDir),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').slice(0, 10).replace(/[^.\w]/g, '') || '.mp4'
    cb(null, `${uid()}${ext}`)
  },
})
const upload = multer({
  storage,
  limits: { fileSize: config.limits.uploadBytes },
  fileFilter: (_req, file, cb) => {
    const ok = /^(video|audio)\//.test(file.mimetype)
    cb(ok ? null : new Error('Envie um arquivo de vídeo ou áudio.'), ok)
  },
})

router.use(requireAuth)

const videoRow = (v) => ({
  id: v.id,
  projectId: v.project_id,
  source: v.source,
  title: v.title,
  channel: v.channel,
  twitchVideoId: v.twitch_video_id,
  durationSeconds: v.duration_seconds,
  thumbnailUrl: v.thumbnail_url,
  playbackUrl: v.playback_url,
  mimeType: v.mime_type,
  sizeBytes: v.size_bytes,
  createdAt: v.created_at,
  local: Boolean(v.file_path),
})

router.get('/', (req, res) => {
  const rows = db.prepare('SELECT * FROM videos WHERE user_id = ? ORDER BY created_at DESC').all(req.user.id)
  res.json({ videos: rows.map(videoRow) })
})

router.post('/upload', upload.single('file'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'Selecione um arquivo de vídeo.' })
  const blocked = checkProjectQuota(req.user)
  if (blocked) {
    fs.unlink(req.file.path, () => {})
    return res.status(402).json({ error: blocked })
  }

  const duration = Math.max(0, Math.round(Number(req.body.duration) || 0))
  const title = String(req.body.title || req.file.originalname || 'Vídeo enviado').slice(0, 160)
  const projectId = req.body.projectId ? String(req.body.projectId) : null
  let project = projectId ? db.prepare('SELECT * FROM projects WHERE id = ? AND user_id = ?').get(projectId, req.user.id) : null
  const ts = nowIso()
  if (!project) {
    project = {
      id: uid(),
      name: String(req.body.projectName || title).slice(0, 120),
    }
    db.prepare(
      'INSERT INTO projects (id, user_id, name, description, status, source, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    ).run(project.id, req.user.id, project.name, '', 'ready', 'upload', ts, ts)
  }

  const videoId = uid()
  db.prepare(
    `INSERT INTO videos (id, user_id, project_id, source, title, channel, duration_seconds, thumbnail_url, playback_url, file_path, mime_type, size_bytes, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    videoId,
    req.user.id,
    project.id,
    'upload',
    title,
    null,
    duration,
    null,
    `/api/media/${videoId}`,
    req.file.path,
    req.file.mimetype,
    req.file.size,
    ts,
  )
  db.prepare('UPDATE projects SET status = ?, updated_at = ? WHERE id = ?').run('ready', ts, project.id)
  if (duration > 0) recordUsage(req.user.id, 'minutes', Math.round((duration / 60) * 10) / 10, { videoId })

  res.status(201).json({
    projectId: project.id,
    video: videoRow(db.prepare('SELECT * FROM videos WHERE id = ?').get(videoId)),
  })
})

router.delete('/:id', (req, res) => {
  const video = db.prepare('SELECT * FROM videos WHERE id = ? AND user_id = ?').get(req.params.id, req.user.id)
  if (!video) return res.status(404).json({ error: 'Vídeo não encontrado.' })
  if (video.file_path) fs.unlink(video.file_path, () => {})
  db.prepare('DELETE FROM videos WHERE id = ?').run(video.id)
  res.json({ ok: true })
})

export default router

/* ------------------------------ media stream ------------------------------ */

export const mediaRouter = express.Router()

mediaRouter.get('/:videoId', requireAuth, (req, res) => {
  const video = db.prepare('SELECT * FROM videos WHERE id = ? AND user_id = ?').get(req.params.videoId, req.user.id)
  if (!video || !video.file_path || !fs.existsSync(video.file_path)) {
    return res.status(404).json({ error: 'Arquivo indisponível.' })
  }
  res.setHeader('Cache-Control', 'private, max-age=3600')
  res.sendFile(path.resolve(video.file_path), { headers: { 'Content-Type': video.mime_type || 'video/mp4' } }, (err) => {
    if (err && !res.headersSent) res.status(404).end()
  })
})
