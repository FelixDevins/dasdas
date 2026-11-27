import express from 'express'
import fs from 'node:fs'
import db, { nowIso, uid } from '../db.js'
import { requireAuth, getUserSettings } from '../auth.js'
import { config } from '../config.js'
import { decrypt } from '../crypto.js'
import { asyncH, rateLimit } from '../util.js'
import { checkAiQuota, recordUsage } from '../usage.js'
import { chatCompletion, transcribeFile, providerLabels, modelFor } from '../ai/providers.js'

const router = express.Router()
router.use(requireAuth)

const SYSTEM = `Você é um estrategista de conteúdo especializado em vídeos curtos virais (TikTok, YouTube Shorts, Instagram Reels) para criadores de lives de jogos e entretenimento.
Escreva sempre em português brasileiro, com linguagem natural, curta e chamativa.
Nunca invente fatos que não estejam no material fornecido.`

const KINDS = {
  titles: {
    instruction:
      'Gere 5 títulos virais (máx. 70 caracteres) para este corte. Responda JSON: {"items":[{"title":"...","why":"motivo curto"}]}',
    shape: 'json',
  },
  description: {
    instruction:
      'Escreva uma descrição pronta para publicar (2 a 3 frases, com chamada para seguir). Responda JSON: {"description":"..."}',
    shape: 'json',
  },
  hashtags: {
    instruction:
      'Sugira 15 hashtags relevantes, misturando amplas e de nicho. Responda JSON: {"hashtags":["#exemplo"]}',
    shape: 'json',
  },
  hooks: {
    instruction:
      'Crie 5 ganchos para os primeiros 3 segundos do vídeo, com no máximo 12 palavras cada. Responda JSON: {"hooks":["..."]}',
    shape: 'json',
  },
  improve_subtitles: {
    instruction:
      'Corrija pontuação, remova vícios de linguagem e mantenha o texto curto para legenda. Responda JSON: {"text":"..."}',
    shape: 'json',
  },
  rewrite: {
    instruction: 'Reescreva o texto mantendo o sentido, mais claro e envolvente. Responda JSON: {"text":"..."}',
    shape: 'json',
  },
  clip_suggestions: {
    instruction:
      'Analise a transcrição e sugira cortes virais. Cada corte deve ter início e fim em segundos dentro da duração informada, com 15 a 60 segundos. Responda JSON: {"clips":[{"title":"...","start":0,"end":30,"reason":"...","hook":"...","score":85}]}',
    shape: 'json',
  },
  edit_instruction: {
    instruction:
      'Traduza o pedido do usuário em alterações técnicas do editor. Campos permitidos: title (texto), aspect ("9:16"|"16:9"|"1:1"), zoom (1 a 2), volume (0 a 1), start (segundos), end (segundos), style (objeto com fontSize, color, highlightColor, outlineColor, outlineWidth, shadow, background, position ("top"|"middle"|"bottom"), uppercase, highlight, animation ("none"|"fade"|"pop"|"karaoke"|"punch"), template ("viral"|"neon"|"clean"|"podcast"|"gaming"|"reels")). Responda JSON: {"explanation":"o que será alterado, em português","patch":{...}}',
    shape: 'json',
  },
}

function extractJson(text) {
  const raw = String(text || '').trim().replace(/^```(?:json)?/i, '').replace(/```$/, '')
  try {
    return JSON.parse(raw)
  } catch {
    const start = raw.indexOf('{')
    const end = raw.lastIndexOf('}')
    if (start !== -1 && end > start) {
      try {
        return JSON.parse(raw.slice(start, end + 1))
      } catch {
        return null
      }
    }
    return null
  }
}

function userKey(userId, provider) {
  const row = db.prepare('SELECT * FROM integrations WHERE user_id = ? AND provider = ?').get(userId, provider)
  if (!row) return null
  const creds = JSON.parse(decrypt(row.credentials) || '{}')
  return creds.apiKey || null
}

function requireConfirmation(req, res) {
  const settings = getUserSettings(req.user.id)
  if (settings.economyMode && req.body.confirm !== true) {
    res.status(409).json({
      requiresConfirmation: true,
      error: 'Modo Econômico ativo: confirme a execução para gerar custo no seu provedor de IA.',
    })
    return false
  }
  return true
}

function logRequest({ userId, provider, model, kind, status, inputSummary, output, error, tokensIn = 0, tokensOut = 0, costMicros = 0, durationMs = 0 }) {
  const id = uid()
  db.prepare(
    `INSERT INTO ai_requests (id, user_id, provider, model, kind, status, input_summary, output, error, tokens_in, tokens_out, cost_micros, duration_ms, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    id,
    userId,
    provider,
    model,
    kind,
    status,
    String(inputSummary || '').slice(0, 300),
    String(output || '').slice(0, 4000),
    error ? String(error).slice(0, 400) : null,
    tokensIn,
    tokensOut,
    costMicros,
    durationMs,
    nowIso(),
  )
  return id
}

router.get('/requests', (req, res) => {
  const rows = db
    .prepare(
      'SELECT id, provider, model, kind, status, tokens_in, tokens_out, cost_micros, duration_ms, created_at, error FROM ai_requests WHERE user_id = ? ORDER BY created_at DESC LIMIT 25',
    )
    .all(req.user.id)
  res.json({ requests: rows })
})

router.post(
  '/generate',
  asyncH(async (req, res) => {
    const kind = String(req.body.kind || '')
    const spec = KINDS[kind]
    if (!spec || kind === 'edit_instruction') return res.status(400).json({ error: 'Tipo de geração inválido.' })
    if (!requireConfirmation(req, res)) return

    const provider = ['openai', 'anthropic'].includes(req.body.provider) ? req.body.provider : getUserSettings(req.user.id).defaultProvider
    const apiKey = userKey(req.user.id, provider)
    if (!apiKey) {
      return res.status(400).json({ error: `Conecte sua chave da ${providerLabels[provider]} em Integrações para usar a IA.` })
    }
    const limited = rateLimit(`ai:${req.user.id}`)
    if (!limited.ok) return res.status(429).json({ error: `Muitas solicitações. Aguarde ${limited.retryAfter}s.` })
    const blocked = checkAiQuota(req.user, 1)
    if (blocked) return res.status(402).json({ error: blocked })

    const input = req.body.input || {}
    const contextParts = []
    if (input.context) contextParts.push(`Contexto: ${String(input.context).slice(0, 6000)}`)
    if (input.transcript) contextParts.push(`Transcrição:\n${String(input.transcript).slice(0, 12000)}`)
    if (input.text) contextParts.push(`Texto:\n${String(input.text).slice(0, 6000)}`)
    if (input.duration) contextParts.push(`Duração do vídeo: ${input.duration} segundos`)
    if (input.tone) contextParts.push(`Tom desejado: ${String(input.tone).slice(0, 80)}`)
    if (input.count) contextParts.push(`Quantidade desejada: ${Number(input.count) || 5}`)
    if (kind === 'clip_suggestions' && !input.transcript && !input.context) {
      return res.status(400).json({
        error: 'Para sugerir cortes, envie a transcrição ou descreva os momentos. A IA não adivinha o conteúdo do vídeo.',
      })
    }

    const started = Date.now()
    try {
      const result = await chatCompletion({
        provider,
        apiKey,
        system: SYSTEM,
        messages: [{ role: 'user', content: `${spec.instruction}\n\n${contextParts.join('\n\n') || 'Sem material adicional.'}` }],
        json: true,
        maxTokens: kind === 'clip_suggestions' ? 1400 : 800,
      })
      const data = extractJson(result.text)
      const durationMs = Date.now() - started
      logRequest({
        userId: req.user.id,
        provider,
        model: result.model,
        kind,
        status: 'success',
        inputSummary: contextParts.join(' | '),
        output: result.text,
        tokensIn: result.tokensIn,
        tokensOut: result.tokensOut,
        costMicros: result.costMicros,
        durationMs,
      })
      recordUsage(req.user.id, 'ai', 1, { kind, provider })
      const snap = checkAiQuota({ ...req.user }, 0)
      res.json({
        kind,
        provider,
        model: result.model,
        text: result.text,
        data,
        usage: { tokensIn: result.tokensIn, tokensOut: result.tokensOut, costMicros: result.costMicros, durationMs },
        quotaError: snap,
      })
    } catch (err) {
      logRequest({
        userId: req.user.id,
        provider,
        model: modelFor(provider),
        kind,
        status: 'error',
        inputSummary: contextParts.join(' | '),
        error: err.message,
        durationMs: Date.now() - started,
      })
      res.status(502).json({ error: `Falha na chamada de IA: ${err.message}` })
    }
  }),
)

router.post(
  '/edit-assistant',
  asyncH(async (req, res) => {
    if (!requireConfirmation(req, res)) return
    const clip = db.prepare('SELECT * FROM clips WHERE id = ? AND user_id = ?').get(String(req.body.clipId || ''), req.user.id)
    if (!clip) return res.status(404).json({ error: 'Corte não encontrado.' })
    const instruction = String(req.body.instruction || '').trim()
    if (instruction.length < 3) return res.status(400).json({ error: 'Descreva o que você quer alterar.' })

    const provider = ['openai', 'anthropic'].includes(req.body.provider) ? req.body.provider : getUserSettings(req.user.id).defaultProvider
    const apiKey = userKey(req.user.id, provider)
    if (!apiKey) return res.status(400).json({ error: `Conecte sua chave da ${providerLabels[provider]} em Integrações.` })
    const limited = rateLimit(`ai:${req.user.id}`)
    if (!limited.ok) return res.status(429).json({ error: `Muitas solicitações. Aguarde ${limited.retryAfter}s.` })
    const blocked = checkAiQuota(req.user, 1)
    if (blocked) return res.status(402).json({ error: blocked })

    const subtitle = db.prepare('SELECT * FROM subtitles WHERE clip_id = ?').get(clip.id)
    const state = {
      title: clip.title,
      aspect: clip.aspect,
      zoom: clip.zoom,
      volume: clip.volume,
      start: clip.start_seconds,
      end: clip.end_seconds,
      template: subtitle?.template,
      style: JSON.parse(subtitle?.style || '{}'),
    }
    const started = Date.now()
    try {
      const result = await chatCompletion({
        provider,
        apiKey,
        system: SYSTEM,
        messages: [
          {
            role: 'user',
            content: `${KINDS.edit_instruction.instruction}\n\nEstado atual do corte (JSON): ${JSON.stringify(state)}\n\nPedido do usuário: "${instruction}"`,
          },
        ],
        json: true,
        maxTokens: 700,
      })
      const data = extractJson(result.text) || {}
      logRequest({
        userId: req.user.id,
        provider,
        model: result.model,
        kind: 'edit_instruction',
        status: 'success',
        inputSummary: instruction,
        output: result.text,
        tokensIn: result.tokensIn,
        tokensOut: result.tokensOut,
        costMicros: result.costMicros,
        durationMs: Date.now() - started,
      })
      recordUsage(req.user.id, 'ai', 1, { kind: 'edit_instruction', provider })
      res.json({
        explanation: String(data.explanation || 'Alterações sugeridas.'),
        patch: data.patch && typeof data.patch === 'object' ? data.patch : {},
        provider,
        model: result.model,
        usage: { tokensIn: result.tokensIn, tokensOut: result.tokensOut, costMicros: result.costMicros },
      })
    } catch (err) {
      logRequest({
        userId: req.user.id,
        provider,
        model: modelFor(provider),
        kind: 'edit_instruction',
        status: 'error',
        inputSummary: instruction,
        error: err.message,
        durationMs: Date.now() - started,
      })
      res.status(502).json({ error: `Falha na chamada de IA: ${err.message}` })
    }
  }),
)

router.post(
  '/transcribe',
  asyncH(async (req, res) => {
    if (!requireConfirmation(req, res)) return
    const video = db.prepare('SELECT * FROM videos WHERE id = ? AND user_id = ?').get(String(req.body.videoId || ''), req.user.id)
    if (!video) return res.status(404).json({ error: 'Vídeo não encontrado.' })
    if (!video.file_path || !fs.existsSync(video.file_path)) {
      return res.status(400).json({
        error:
          'A transcrição automática funciona apenas para arquivos enviados ao ClipForge. VODs da Twitch não podem ser baixados pela API oficial — cole a transcrição manualmente.',
      })
    }
    const size = fs.statSync(video.file_path).size
    if (size > config.limits.transcribeBytes) {
      return res.status(400).json({ error: 'O arquivo excede 25 MB, limite da transcrição automática. Corte o trecho antes de transcrever.' })
    }
    const apiKey = userKey(req.user.id, 'openai')
    if (!apiKey) return res.status(400).json({ error: 'A transcrição usa a API da OpenAI. Conecte sua chave em Integrações.' })
    const limited = rateLimit(`ai:${req.user.id}`)
    if (!limited.ok) return res.status(429).json({ error: `Muitas solicitações. Aguarde ${limited.retryAfter}s.` })
    const blocked = checkAiQuota(req.user, 3)
    if (blocked) return res.status(402).json({ error: blocked })

    const started = Date.now()
    try {
      const result = await transcribeFile({
        apiKey,
        filePath: video.file_path,
        mimeType: video.mime_type,
        language: 'pt',
      })
      const clipId = req.body.clipId ? String(req.body.clipId) : null
      if (clipId) {
        const clip = db.prepare('SELECT * FROM clips WHERE id = ? AND user_id = ?').get(clipId, req.user.id)
        if (clip) {
          const offset = clip.start_seconds
          const cues = result.cues
            .filter((c) => c.end >= offset && c.start <= clip.end_seconds)
            .map((c) => ({
              start: Math.max(0, Math.round((c.start - offset) * 100) / 100),
              end: Math.max(0.4, Math.round((Math.min(c.end, clip.end_seconds) - offset) * 100) / 100),
              text: c.text,
            }))
          const existing = db.prepare('SELECT * FROM subtitles WHERE clip_id = ?').get(clip.id)
          db.prepare('UPDATE subtitles SET cues = ?, updated_at = ? WHERE clip_id = ?').run(JSON.stringify(cues), nowIso(), clip.id)
          if (!existing) {
            db.prepare('INSERT INTO subtitles (id, clip_id, user_id, cues, style, template, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)').run(
              uid(),
              clip.id,
              req.user.id,
              JSON.stringify(cues),
              '{}',
              'viral',
              nowIso(),
            )
          }
        }
      }
      logRequest({
        userId: req.user.id,
        provider: 'openai',
        model: result.model,
        kind: 'transcribe',
        status: 'success',
        inputSummary: `video:${video.id}`,
        output: result.text.slice(0, 2000),
        costMicros: result.costMicros,
        durationMs: Date.now() - started,
      })
      recordUsage(req.user.id, 'ai', 3, { kind: 'transcribe' })
      res.json({ cues: result.cues, text: result.text, duration: result.duration, costMicros: result.costMicros })
    } catch (err) {
      logRequest({
        userId: req.user.id,
        provider: 'openai',
        model: config.ai.whisperModel,
        kind: 'transcribe',
        status: 'error',
        inputSummary: `video:${video.id}`,
        error: err.message,
        durationMs: Date.now() - started,
      })
      res.status(502).json({ error: `Falha na transcrição: ${err.message}` })
    }
  }),
)

export default router
