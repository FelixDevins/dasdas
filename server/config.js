import path from 'node:path'

const bool = (v) => String(v || '').toLowerCase() === 'true'

export const config = {
  port: Number(process.env.PORT || 4000),
  dataDir: path.resolve(process.env.DATA_DIR || '.data'),
  // Public origin of the app (used for OAuth redirect URIs). Falls back to the
  // origin of the incoming request so the sandbox preview works out of the box.
  publicBaseUrl: (process.env.PUBLIC_BASE_URL || '').replace(/\/$/, ''),
  previewMode: process.env.BASE44_PREVIEW_MODE === '1',
  sessionDays: 30,
  twitch: {
    clientId: process.env.TWITCH_CLIENT_ID || '',
    clientSecret: process.env.TWITCH_CLIENT_SECRET || '',
  },
  google: {
    clientId: process.env.GOOGLE_CLIENT_ID || '',
    clientSecret: process.env.GOOGLE_CLIENT_SECRET || '',
  },
  smtp: {
    url: process.env.SMTP_URL || '',
    from: process.env.SMTP_FROM || 'ClipForge AI <no-reply@clipforge.ai>',
  },
  ai: {
    openaiModel: process.env.OPENAI_MODEL || 'gpt-4o-mini',
    anthropicModel: process.env.ANTHROPIC_MODEL || 'claude-3-5-haiku-latest',
    whisperModel: process.env.OPENAI_TRANSCRIBE_MODEL || 'whisper-1',
  },
  limits: {
    uploadBytes: Number(process.env.MAX_UPLOAD_BYTES || 512 * 1024 * 1024),
    transcribeBytes: 25 * 1024 * 1024,
    aiPerMinute: 10,
  },
  features: {
    requireEmailVerification: bool(process.env.REQUIRE_EMAIL_VERIFICATION),
  },
}

export const twitchEnabled = () => Boolean(config.twitch.clientId && config.twitch.clientSecret)
export const googleEnabled = () => Boolean(config.google.clientId && config.google.clientSecret)
