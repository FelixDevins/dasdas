import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { config } from './config.js'

let cachedKey = null

/**
 * Key used to encrypt third-party credentials at rest.
 * Prefers APP_ENCRYPTION_KEY (provided as an app secret). When absent, a random
 * key is generated once and kept in the data dir so values stay decryptable.
 */
function getKey() {
  if (cachedKey) return cachedKey
  const raw = process.env.APP_ENCRYPTION_KEY
  if (raw && raw.length >= 16) {
    cachedKey = crypto.createHash('sha256').update(raw).digest()
    return cachedKey
  }
  const file = path.join(config.dataDir, 'encryption.key')
  if (fs.existsSync(file)) {
    cachedKey = Buffer.from(fs.readFileSync(file, 'utf8').trim(), 'hex')
  } else {
    fs.mkdirSync(config.dataDir, { recursive: true })
    cachedKey = crypto.randomBytes(32)
    fs.writeFileSync(file, cachedKey.toString('hex'), { mode: 0o600 })
  }
  return cachedKey
}

export function encrypt(plain) {
  const iv = crypto.randomBytes(12)
  const cipher = crypto.createCipheriv('aes-256-gcm', getKey(), iv)
  const data = Buffer.concat([cipher.update(String(plain), 'utf8'), cipher.final()])
  const tag = cipher.getAuthTag()
  return ['v1', iv.toString('base64url'), tag.toString('base64url'), data.toString('base64url')].join('.')
}

export function decrypt(payload) {
  if (!payload) return null
  const [version, iv, tag, data] = String(payload).split('.')
  if (version !== 'v1' || !iv || !tag || !data) return null
  try {
    const decipher = crypto.createDecipheriv('aes-256-gcm', getKey(), Buffer.from(iv, 'base64url'))
    decipher.setAuthTag(Buffer.from(tag, 'base64url'))
    return Buffer.concat([decipher.update(Buffer.from(data, 'base64url')), decipher.final()]).toString('utf8')
  } catch {
    return null
  }
}

export function randomToken(bytes = 32) {
  return crypto.randomBytes(bytes).toString('base64url')
}

export function sha256(value) {
  return crypto.createHash('sha256').update(String(value)).digest('hex')
}

export function maskSecret(value) {
  if (!value) return ''
  const tail = String(value).slice(-4)
  return `••••••••${tail}`
}
