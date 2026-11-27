import express from 'express'
import db, { nowIso, uid } from '../db.js'
import { requireAuth } from '../auth.js'
import { encrypt, decrypt, maskSecret } from '../crypto.js'
import { asyncH } from '../util.js'
import { testProvider, providerLabels, modelFor } from '../ai/providers.js'
import { recordUsage } from '../usage.js'

const router = express.Router()
router.use(requireAuth)

const PROVIDERS = ['openai', 'anthropic']

function rowToDto(row) {
  if (!row) return null
  const creds = JSON.parse(decrypt(row.credentials) || '{}')
  return {
    provider: row.provider,
    label: providerLabels[row.provider] || row.provider,
    status: row.status,
    maskedKey: maskSecret(creds.apiKey),
    model: modelFor(row.provider),
    connectedAt: row.connected_at,
    verifiedAt: row.verified_at,
    lastError: row.last_error,
  }
}

router.get('/', (req, res) => {
  const rows = db.prepare('SELECT * FROM integrations WHERE user_id = ?').all(req.user.id)
  const byProvider = Object.fromEntries(rows.map((r) => [r.provider, r]))
  res.json({
    providers: PROVIDERS.map((provider) => rowToDto(byProvider[provider]) || { provider, label: providerLabels[provider], status: 'disconnected' }),
  })
})

router.post(
  '/:provider/connect',
  asyncH(async (req, res) => {
    const provider = String(req.params.provider)
    if (!PROVIDERS.includes(provider)) return res.status(404).json({ error: 'Provedor não suportado.' })
    const apiKey = String(req.body.apiKey || '').trim()
    if (apiKey.length < 20) return res.status(400).json({ error: 'Informe uma chave de API válida.' })
    if (provider === 'openai' && !apiKey.startsWith('sk-')) {
      return res.status(400).json({ error: 'Chaves da OpenAI começam com "sk-".' })
    }
    if (provider === 'anthropic' && !apiKey.startsWith('sk-ant')) {
      return res.status(400).json({ error: 'Chaves da Anthropic começam com "sk-ant-".' })
    }

    const existing = db.prepare('SELECT * FROM integrations WHERE user_id = ? AND provider = ?').get(req.user.id, provider)
    const ts = nowIso()
    const payload = encrypt(JSON.stringify({ apiKey }))
    if (existing) {
      // Replacing a key invalidates the previous verification.
      db.prepare(
        "UPDATE integrations SET credentials = ?, status = 'saved', connected_at = ?, verified_at = NULL, last_error = NULL, account_label = ? WHERE id = ?",
      ).run(payload, ts, providerLabels[provider], existing.id)
    } else {
      db.prepare(
        `INSERT INTO integrations (id, user_id, provider, status, account_label, credentials, connected_at)
         VALUES (?, ?, ?, 'saved', ?, ?, ?)`,
      ).run(uid(), req.user.id, provider, providerLabels[provider], payload, ts)
    }
    recordUsage(req.user.id, 'integration_saved', 1, { provider })
    res.json({
      ok: true,
      message: 'Chave salva com segurança. Use "Testar conexão" para validar a autenticação.',
      integration: rowToDto(db.prepare('SELECT * FROM integrations WHERE user_id = ? AND provider = ?').get(req.user.id, provider)),
    })
  }),
)

router.post(
  '/:provider/test',
  asyncH(async (req, res) => {
    const provider = String(req.params.provider)
    if (!PROVIDERS.includes(provider)) return res.status(404).json({ error: 'Provedor não suportado.' })
    const row = db.prepare('SELECT * FROM integrations WHERE user_id = ? AND provider = ?').get(req.user.id, provider)
    if (!row) return res.status(400).json({ error: 'Nenhuma chave salva para este provedor.' })
    const creds = JSON.parse(decrypt(row.credentials) || '{}')
    if (!creds.apiKey) return res.status(400).json({ error: 'Não foi possível ler a chave salva. Salve novamente.' })

    try {
      const result = await testProvider(provider, creds.apiKey)
      db.prepare("UPDATE integrations SET status = 'connected', verified_at = ?, last_error = NULL WHERE id = ?").run(
        nowIso(),
        row.id,
      )
      recordUsage(req.user.id, 'integration_verified', 1, { provider })
      res.json({ ok: true, message: `Autenticação validada com ${providerLabels[provider]}.`, models: result.models })
    } catch (err) {
      db.prepare("UPDATE integrations SET status = 'error', last_error = ? WHERE id = ?").run(String(err.message).slice(0, 300), row.id)
      res.status(400).json({ error: `A autenticação falhou: ${err.message}` })
    }
  }),
)

router.delete('/:provider', (req, res) => {
  const provider = String(req.params.provider)
  if (!PROVIDERS.includes(provider)) return res.status(404).json({ error: 'Provedor não suportado.' })
  db.prepare('DELETE FROM integrations WHERE user_id = ? AND provider = ?').run(req.user.id, provider)
  res.json({ ok: true })
})

export default router
