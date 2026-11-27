import { config } from './config.js'

export const isEmail = (v) => /^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(String(v || ''))

export function asyncH(fn) {
  return (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next)
}

export function baseUrl(req) {
  if (config.publicBaseUrl) return config.publicBaseUrl
  const proto = req.headers['x-forwarded-proto'] || req.protocol || 'http'
  return `${proto}://${req.get('host')}`
}

/** Very small in-memory limiter — protects paid AI endpoints from loops. */
const buckets = new Map()
export function rateLimit(key, max = config.limits.aiPerMinute, windowMs = 60_000) {
  const now = Date.now()
  const list = (buckets.get(key) || []).filter((t) => now - t < windowMs)
  if (list.length >= max) {
    buckets.set(key, list)
    return { ok: false, retryAfter: Math.ceil((windowMs - (now - list[0])) / 1000) }
  }
  list.push(now)
  buckets.set(key, list)
  return { ok: true }
}

export function clampNumber(value, min, max, fallback) {
  const n = Number(value)
  if (!Number.isFinite(n)) return fallback
  return Math.min(max, Math.max(min, n))
}

export function secondsToLabel(seconds) {
  const total = Math.max(0, Math.round(Number(seconds) || 0))
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`
}
