import db, { getPlan, nowIso, uid } from './db.js'

export function monthStartIso() {
  const d = new Date()
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1)).toISOString()
}

export function recordUsage(userId, kind, units = 1, meta = {}) {
  db.prepare(
    'INSERT INTO usage_history (id, user_id, kind, units, meta, created_at) VALUES (?, ?, ?, ?, ?, ?)',
  ).run(uid(), userId, kind, units, JSON.stringify(meta), nowIso())
}

export function monthUsage(userId) {
  const start = monthStartIso()
  const sum = (kind) =>
    db
      .prepare('SELECT COALESCE(SUM(units), 0) AS v FROM usage_history WHERE user_id = ? AND kind = ? AND created_at >= ?')
      .get(userId, kind, start).v
  return {
    aiCreditsUsed: Math.round(sum('ai')),
    exportsUsed: Math.round(sum('export')),
    minutesProcessed: Math.round(sum('minutes') * 10) / 10,
    projectsUsed: db.prepare('SELECT COUNT(*) AS c FROM projects WHERE user_id = ?').get(userId).c,
  }
}

export function quotaSnapshot(user) {
  const plan = getPlan(user.plan_id)
  const used = monthUsage(user.id)
  return {
    plan,
    used,
    remaining: {
      projects: Math.max(0, plan.project_limit - used.projectsUsed),
      aiCredits: Math.max(0, plan.ai_credits - used.aiCreditsUsed),
      exports: Math.max(0, plan.export_limit - used.exportsUsed),
    },
  }
}

export function checkProjectQuota(user) {
  const snap = quotaSnapshot(user)
  if (snap.remaining.projects <= 0) {
    return `Seu plano ${snap.plan.name} permite ${snap.plan.project_limit} projetos. Exclua um projeto ou faça upgrade para continuar.`
  }
  return null
}

export function checkAiQuota(user, cost = 1) {
  const snap = quotaSnapshot(user)
  if (snap.remaining.aiCredits < cost) {
    return `Créditos de IA insuficientes no plano ${snap.plan.name} (${snap.remaining.aiCredits} restantes). Faça upgrade ou aguarde o próximo ciclo.`
  }
  return null
}

export function checkExportQuota(user) {
  const snap = quotaSnapshot(user)
  if (snap.remaining.exports <= 0) {
    return `Limite de ${snap.plan.export_limit} exportações do plano ${snap.plan.name} atingido neste mês.`
  }
  return null
}
