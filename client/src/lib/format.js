export function formatDuration(seconds) {
  const total = Math.max(0, Math.round(Number(seconds) || 0))
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  return h > 0
    ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
    : `${m}:${String(s).padStart(2, '0')}`
}

export function formatDate(iso) {
  if (!iso) return '—'
  const d = new Date(iso)
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' })
}

export function timeAgo(iso) {
  if (!iso) return '—'
  const diff = Date.now() - new Date(iso).getTime()
  const min = Math.floor(diff / 60000)
  if (min < 1) return 'agora'
  if (min < 60) return `${min} min atrás`
  const hours = Math.floor(min / 60)
  if (hours < 24) return `${hours} h atrás`
  const days = Math.floor(hours / 24)
  if (days < 30) return `${days} d atrás`
  return formatDate(iso)
}

export function initials(name) {
  return String(name || '?')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('')
}

export function formatUsd(micros) {
  const usd = (Number(micros) || 0) / 1_000_000
  if (usd === 0) return 'US$ 0,00'
  if (usd < 0.01) return `US$ ${usd.toFixed(4)}`
  return `US$ ${usd.toFixed(2)}`
}

export const ASPECTS = [
  { id: '9:16', label: '9:16', hint: 'Vertical' },
  { id: '16:9', label: '16:9', hint: 'Horizontal' },
  { id: '1:1', label: '1:1', hint: 'Quadrado' },
]

export const ACTIVITY_LABELS = {
  account_created: 'Conta criada',
  ai: 'Uso de IA',
  export: 'Exportação',
  minutes: 'Minutos processados',
  integration_connected: 'Integração conectada',
  integration_saved: 'Chave de API salva',
  integration_verified: 'Integração validada',
  plan_request: 'Solicitação de plano',
}
