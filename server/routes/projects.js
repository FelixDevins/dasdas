import express from 'express'
import db, { nowIso, uid } from '../db.js'
import { requireAuth } from '../auth.js'
import { checkProjectQuota } from '../usage.js'

const router = express.Router()
router.use(requireAuth)

const projectRow = (row) => ({
  id: row.id,
  name: row.name,
  description: row.description,
  status: row.status,
  source: row.source,
  coverUrl: row.cover_url,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
  durationSeconds: row.duration_seconds || 0,
  clipCount: row.clip_count || 0,
  videoId: row.video_id || null,
})

router.get('/', (req, res) => {
  const q = String(req.query.q || '').trim()
  const status = String(req.query.status || 'all')
  const source = String(req.query.source || 'all')
  const clauses = ['p.user_id = ?']
  const params = [req.user.id]
  if (q) {
    clauses.push('(p.name LIKE ? OR p.description LIKE ? OR v.title LIKE ?)')
    params.push(`%${q}%`, `%${q}%`, `%${q}%`)
  }
  if (status !== 'all') {
    clauses.push('p.status = ?')
    params.push(status)
  }
  if (source !== 'all') {
    clauses.push('p.source = ?')
    params.push(source)
  }
  const rows = db
    .prepare(
      `SELECT p.*, v.duration_seconds, v.id AS video_id,
        (SELECT COUNT(*) FROM clips c WHERE c.project_id = p.id) AS clip_count
       FROM projects p LEFT JOIN videos v ON v.project_id = p.id
       WHERE ${clauses.join(' AND ')}
       ORDER BY p.updated_at DESC`,
    )
    .all(...params)
  res.json({ projects: rows.map(projectRow) })
})

router.post('/', (req, res) => {
  const name = String(req.body.name || '').trim()
  if (name.length < 2) return res.status(400).json({ error: 'Dê um nome ao projeto.' })
  const blocked = checkProjectQuota(req.user)
  if (blocked) return res.status(402).json({ error: blocked })
  const id = uid()
  const ts = nowIso()
  db.prepare(
    'INSERT INTO projects (id, user_id, name, description, status, source, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
  ).run(id, req.user.id, name, String(req.body.description || ''), 'draft', 'manual', ts, ts)
  res.status(201).json({ project: projectRow(db.prepare('SELECT * FROM projects WHERE id = ?').get(id)) })
})

router.get('/:id', (req, res) => {
  const row = db
    .prepare(
      `SELECT p.*, v.duration_seconds, v.id AS video_id,
        (SELECT COUNT(*) FROM clips c WHERE c.project_id = p.id) AS clip_count
       FROM projects p LEFT JOIN videos v ON v.project_id = p.id
       WHERE p.id = ? AND p.user_id = ?`,
    )
    .get(req.params.id, req.user.id)
  if (!row) return res.status(404).json({ error: 'Projeto não encontrado.' })
  const video = db.prepare('SELECT * FROM videos WHERE project_id = ? AND user_id = ?').get(row.id, req.user.id)
  const clips = db.prepare('SELECT * FROM clips WHERE project_id = ? AND user_id = ? ORDER BY created_at ASC').all(row.id, req.user.id)
  res.json({ project: projectRow(row), video: video || null, clips })
})

router.patch('/:id', (req, res) => {
  const row = db.prepare('SELECT * FROM projects WHERE id = ? AND user_id = ?').get(req.params.id, req.user.id)
  if (!row) return res.status(404).json({ error: 'Projeto não encontrado.' })
  const name = String(req.body.name ?? row.name).trim() || row.name
  const description = String(req.body.description ?? row.description)
  db.prepare('UPDATE projects SET name = ?, description = ?, updated_at = ? WHERE id = ?').run(name, description, nowIso(), row.id)
  res.json({ ok: true })
})

router.delete('/:id', (req, res) => {
  const row = db.prepare('SELECT * FROM projects WHERE id = ? AND user_id = ?').get(req.params.id, req.user.id)
  if (!row) return res.status(404).json({ error: 'Projeto não encontrado.' })
  db.prepare('DELETE FROM projects WHERE id = ?').run(row.id)
  res.json({ ok: true })
})

export default router
