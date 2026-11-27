import fs from 'node:fs'
import { config } from '../config.js'

/**
 * Real calls to the providers, always made on behalf of the user's own API key.
 * Nothing here runs automatically: every function is invoked from a click.
 */

const PRICES = {
  'gpt-4o-mini': { in: 0.15, out: 0.6 },
  'gpt-4o': { in: 2.5, out: 10 },
  'claude-3-5-haiku-latest': { in: 0.8, out: 4 },
  'claude-3-5-sonnet-latest': { in: 3, out: 15 },
  'whisper-1': { minute: 0.006 },
}

export const providerLabels = {
  openai: 'OpenAI',
  anthropic: 'Anthropic Claude',
}

export function modelFor(provider) {
  return provider === 'anthropic' ? config.ai.anthropicModel : config.ai.openaiModel
}

function costMicros(model, tokensIn, tokensOut) {
  const price = PRICES[model] || { in: 1, out: 3 }
  return Math.round(tokensIn * price.in + tokensOut * price.out)
}

async function readError(res) {
  const text = await res.text().catch(() => '')
  try {
    const json = JSON.parse(text)
    return json?.error?.message || json?.error?.type || text.slice(0, 240) || `HTTP ${res.status}`
  } catch {
    return text.slice(0, 240) || `HTTP ${res.status}`
  }
}

export async function chatCompletion({ provider, apiKey, system, messages, json = false, maxTokens = 900 }) {
  const model = modelFor(provider)
  if (provider === 'anthropic') {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model,
        max_tokens: maxTokens,
        system,
        messages: messages.map((m) => ({ role: m.role, content: m.content })),
      }),
    })
    if (!res.ok) throw new Error(await readError(res))
    const data = await res.json()
    const text = (data.content || []).filter((c) => c.type === 'text').map((c) => c.text).join('\n').trim()
    const tokensIn = data.usage?.input_tokens || 0
    const tokensOut = data.usage?.output_tokens || 0
    return { text, model, tokensIn, tokensOut, costMicros: costMicros(model, tokensIn, tokensOut) }
  }

  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({
      model,
      messages: [...(system ? [{ role: 'system', content: system }] : []), ...messages],
      max_tokens: maxTokens,
      temperature: 0.7,
      ...(json ? { response_format: { type: 'json_object' } } : {}),
    }),
  })
  if (!res.ok) throw new Error(await readError(res))
  const data = await res.json()
  const text = (data.choices?.[0]?.message?.content || '').trim()
  const tokensIn = data.usage?.prompt_tokens || 0
  const tokensOut = data.usage?.completion_tokens || 0
  return { text, model, tokensIn, tokensOut, costMicros: costMicros(model, tokensIn, tokensOut) }
}

/** Cheap authentication check — lists models, consumes no generation tokens. */
export async function testProvider(provider, apiKey) {
  const url = provider === 'anthropic' ? 'https://api.anthropic.com/v1/models' : 'https://api.openai.com/v1/models'
  const headers =
    provider === 'anthropic'
      ? { 'x-api-key': apiKey, 'anthropic-version': '2023-06-01' }
      : { authorization: `Bearer ${apiKey}` }
  const res = await fetch(url, { headers })
  if (!res.ok) {
    const message = await readError(res)
    throw new Error(message)
  }
  const data = await res.json().catch(() => ({}))
  const count = Array.isArray(data.data) ? data.data.length : null
  return { ok: true, models: count }
}

/** Speech-to-text with OpenAI Whisper using the user's own key. */
export async function transcribeFile({ apiKey, filePath, mimeType, language = 'pt' }) {
  const buffer = fs.readFileSync(filePath)
  const form = new FormData()
  form.append('file', new Blob([buffer], { type: mimeType || 'video/mp4' }), 'video.mp4')
  form.append('model', config.ai.whisperModel)
  form.append('response_format', 'verbose_json')
  if (language) form.append('language', language)

  const res = await fetch('https://api.openai.com/v1/audio/transcriptions', {
    method: 'POST',
    headers: { authorization: `Bearer ${apiKey}` },
    body: form,
  })
  if (!res.ok) throw new Error(await readError(res))

  const data = await res.json()
  const cues = (data.segments || []).map((s) => ({
    start: Math.round(s.start * 100) / 100,
    end: Math.round(s.end * 100) / 100,
    text: String(s.text || '').trim(),
  }))
  const duration = Math.round(data.duration || 0)
  const cost = Math.round(((duration / 60) * PRICES['whisper-1'].minute) * 1e6)
  return { text: data.text || '', cues, duration, costMicros: cost, model: config.ai.whisperModel }
}

export function estimateCostLabel(provider) {
  const model = modelFor(provider)
  const price = PRICES[model]
  return price ? `~US$ ${((price.in + price.out) / 2 / 1000).toFixed(4)} por requisição típica` : ''
}
