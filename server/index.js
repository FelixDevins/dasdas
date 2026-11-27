import express from 'express'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { config } from './config.js'
import { listPlans } from './db.js'
import { attachUser } from './auth.js'
import authRoutes from './routes/auth.js'
import accountRoutes from './routes/account.js'
import projectRoutes from './routes/projects.js'
import videoRoutes, { mediaRouter } from './routes/videos.js'
import clipRoutes from './routes/clips.js'
import twitchRoutes from './routes/twitch.js'
import integrationRoutes from './routes/integrations.js'
import aiRoutes from './routes/ai.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const app = express()

app.set('trust proxy', true)
app.disable('x-powered-by')
app.use(express.json({ limit: '4mb' }))
app.use(attachUser)

app.use('/api/auth', authRoutes)
app.use('/api/account', accountRoutes)
app.use('/api/projects', projectRoutes)
app.use('/api/videos', videoRoutes)
app.use('/api/media', mediaRouter)
app.use('/api/clips', clipRoutes)
app.use('/api/twitch', twitchRoutes)
app.use('/api/integrations', integrationRoutes)
app.use('/api/ai', aiRoutes)

// Public: pricing table for the landing page (no user data involved).
app.get('/api/plans', (_req, res) => res.json({ plans: listPlans() }))

app.use('/api', (_req, res) => res.status(404).json({ error: 'Rota não encontrada.' }))

const distDir = path.resolve(__dirname, '..', 'dist')
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir, { index: false, maxAge: '1h' }))
  app.get('*', (_req, res) => res.sendFile(path.join(distDir, 'index.html')))
}

// eslint-disable-next-line no-unused-vars
app.use((err, _req, res, _next) => {
  if (err?.code === 'LIMIT_FILE_SIZE') {
    return res.status(413).json({ error: 'Arquivo maior que o limite permitido.' })
  }
  console.error('[api] erro:', err?.message || err)
  if (res.headersSent) return
  res.status(err?.status || 500).json({ error: err?.message || 'Erro interno no servidor.' })
})

app.listen(config.port, '0.0.0.0', () => {
  console.log(`[api] ClipForge AI API em http://0.0.0.0:${config.port}`)
})
