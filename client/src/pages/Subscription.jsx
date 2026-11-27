import { useEffect, useState } from 'react'
import Icon from '../components/Icon'
import { Meter, PageLoader, useToast } from '../components/ui'
import { api } from '../lib/api'
import { useAuth } from '../lib/auth'

function price(cents) {
  if (!cents) return 'Grátis'
  return `R$ ${(cents / 100).toFixed(2).replace('.', ',')}`
}

export default function Subscription() {
  const { plan, usage } = useAuth()
  const toast = useToast()
  const [plans, setPlans] = useState(null)
  const [busy, setBusy] = useState('')
  const [detail, setDetail] = useState(null)

  useEffect(() => {
    api
      .get('/account/plans')
      .then((d) => setPlans(d.plans))
      .catch((e) => toast.error(e.message))
    api
      .get('/account/usage')
      .then(setDetail)
      .catch(() => {})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const request = async (planId) => {
    setBusy(planId)
    try {
      const res = await api.post('/account/plan-request', { planId })
      toast.ok(res.message)
    } catch (err) {
      toast.error(err.message)
    } finally {
      setBusy('')
    }
  }

  if (!plans || !plan) return <PageLoader label="Carregando planos…" />

  return (
    <>
      <div className="card fade-up">
        <div className="between wrap" style={{ gap: 18 }}>
          <div className="col" style={{ gap: 4 }}>
            <span className="eyebrow">Plano atual</span>
            <h2 style={{ fontSize: 24 }}>
              {plan.name} <span className="dim" style={{ fontSize: 14, fontWeight: 400 }}>· {price(plan.price_cents)}{plan.price_cents ? '/mês' : ''}</span>
            </h2>
            <p className="small muted">Os limites abaixo são aplicados no servidor a cada operação.</p>
          </div>
          <div className="col" style={{ gap: 10, minWidth: 260 }}>
            <Meter label="Projetos" used={usage?.used.projectsUsed || 0} total={plan.project_limit} />
            <Meter label="Créditos de IA no mês" used={usage?.used.aiCreditsUsed || 0} total={plan.ai_credits} />
            <Meter label="Exportações no mês" used={usage?.used.exportsUsed || 0} total={plan.export_limit} />
          </div>
        </div>
      </div>

      <div className="grid-3">
        {plans.map((p) => {
          const current = p.id === plan.id
          return (
            <div className={`card plan-card ${p.id === 'pro' && !current ? 'highlight' : ''}`} key={p.id}>
              <div className="between">
                <h3 style={{ fontSize: 17 }}>{p.name}</h3>
                {current ? <span className="badge green">Atual</span> : p.id === 'pro' ? <span className="badge violet">Recomendado</span> : null}
              </div>
              <div className="plan-price">
                {price(p.price_cents)}
                {p.price_cents > 0 && <span> /mês</span>}
              </div>
              <div className="plan-features">
                {p.features.map((f) => (
                  <div key={f}>
                    <Icon name="check" size={15} />
                    <span>{f}</span>
                  </div>
                ))}
              </div>
              <div className="col" style={{ gap: 6, marginTop: 'auto' }}>
                {current ? (
                  <button className="btn btn-subtle btn-block" disabled>
                    Seu plano
                  </button>
                ) : (
                  <button className="btn btn-primary btn-block" onClick={() => request(p.id)} disabled={busy === p.id}>
                    {busy === p.id ? <span className="spinner" /> : <Icon name="arrow-right" size={15} />} Solicitar {p.name}
                  </button>
                )}
                <span className="tiny dim center">
                  {p.project_limit} projetos • {p.ai_credits} créditos • {p.export_limit} exports
                </span>
              </div>
            </div>
          )
        })}
      </div>

      <div className="card flat">
        <div className="row" style={{ gap: 8, alignItems: 'flex-start' }}>
          <Icon name="info" size={15} />
          <p className="tiny muted">
            Nenhuma cobrança é feita automaticamente. O botão "Solicitar" registra seu interesse no plano; o checkout só
            será habilitado quando um gateway de pagamento (ex.: Stripe) for configurado e autorizado.
          </p>
        </div>
      </div>

      {detail && (
        <div className="card">
          <div className="card-head">
            <span className="card-title">
              <Icon name="clock" size={16} /> Consumo recente
            </span>
            <span className="badge">{detail.history?.length || 0} registros</span>
          </div>
          {detail.history?.length ? (
            <div className="list">
              {detail.history.slice(0, 10).map((h, i) => (
                <div className="list-item" key={i}>
                  <span className="list-ico">
                    <Icon name="info" size={14} />
                  </span>
                  <span className="small">{h.kind}</span>
                  <span className="tiny dim" style={{ marginLeft: 'auto' }}>
                    {h.units} unidade(s) • {new Date(h.created_at).toLocaleDateString('pt-BR')}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="small muted">Nenhum consumo registrado neste mês.</p>
          )}
        </div>
      )}
    </>
  )
}
