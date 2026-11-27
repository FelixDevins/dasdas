import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import Icon from '../components/Icon'
import { Empty, Meter, PageLoader, Stat } from '../components/ui'
import { api } from '../lib/api'
import { useAuth } from '../lib/auth'
import { ACTIVITY_LABELS, formatDuration, timeAgo } from '../lib/format'

export default function Dashboard() {
  const { user, plan, settings } = useAuth()
  const navigate = useNavigate()
  const [data, setData] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    api
      .get('/account/summary')
      .then(setData)
      .catch((e) => setError(e.message))
  }, [])

  if (!data) return error ? <Empty icon="alert" title="Não foi possível carregar o painel" text={error} /> : <PageLoader />

  const { stats, quota, recentProjects, activity, integrations } = data
  const twitch = integrations.find((i) => i.provider === 'twitch')
  const firstName = String(user?.name || '').split(' ')[0]

  return (
    <>
      <div className="card fade-up" style={{ background: 'var(--grad-soft)', overflow: 'hidden' }}>
        <div className="between wrap" style={{ gap: 18 }}>
          <div className="col" style={{ gap: 6, maxWidth: 520 }}>
            <h2 style={{ fontSize: 'clamp(20px, 2.6vw, 26px)' }}>Olá, {firstName} 👋</h2>
            <p className="small muted">
              {stats.videos === 0
                ? 'Comece importando um VOD da Twitch ou enviando um arquivo para o seu primeiro projeto.'
                : `Você tem ${stats.clips} corte${stats.clips === 1 ? '' : 's'} e ${stats.minutes} min processados.`}
            </p>
          </div>
          <div className="row wrap" style={{ gap: 10 }}>
            <button className="btn btn-primary" onClick={() => navigate('/gerador')}>
              <Icon name="scissors" size={16} /> Criar novo corte
            </button>
            <Link to="/twitch" className="btn btn-ghost">
              <Icon name="tv" size={16} /> Importar live da Twitch
            </Link>
          </div>
        </div>
      </div>

      <div className="grid-4">
        <Stat label="Vídeos importados" value={stats.videos} icon="film" />
        <Stat label="Cortes criados" value={stats.clips} icon="scissors" />
        <Stat label="Minutos processados" value={stats.minutes} suffix=" min" icon="clock" />
        <Stat label="Projetos" value={stats.projects} suffix={`/${plan?.project_limit ?? '—'}`} icon="folder" />
      </div>

      <div className="grid-main">
        <div className="card">
          <div className="card-head">
            <span className="card-title">
              <Icon name="folder" size={16} /> Projetos recentes
            </span>
            <Link to="/biblioteca" className="btn btn-subtle btn-sm">
              Ver todos
            </Link>
          </div>
          {recentProjects.length === 0 ? (
            <Empty
              icon="upload"
              title="Nenhum projeto ainda"
              text="Importe um VOD da Twitch ou envie um vídeo para começar a cortar."
              action={
                <div className="row" style={{ gap: 8 }}>
                  <Link to="/twitch" className="btn btn-primary btn-sm">
                    Importar da Twitch
                  </Link>
                  <Link to="/gerador" className="btn btn-ghost btn-sm">
                    Enviar vídeo
                  </Link>
                </div>
              }
            />
          ) : (
            <div className="grid-2">
              {recentProjects.map((p) => (
                <Link to={`/gerador?project=${p.id}`} key={p.id} className="card flat tight project-card" style={{ background: 'rgba(255,255,255,.02)' }}>
                  <div className="thumb">
                    {p.thumbnail_url ? (
                      <img src={p.thumbnail_url} alt="" loading="lazy" />
                    ) : (
                      <div className="thumb-fallback">
                        <Icon name="film" size={20} />
                      </div>
                    )}
                    {p.duration_seconds > 0 && <span className="thumb-time">{formatDuration(p.duration_seconds)}</span>}
                  </div>
                  <span className="title">{p.name}</span>
                  <div className="meta">
                    <span className="badge tiny">{p.source === 'twitch' ? 'Twitch' : 'Enviado'}</span>
                    <span>{p.clip_count} cortes</span>
                    <span>•</span>
                    <span>{timeAgo(p.updated_at)}</span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>

        <div className="col" style={{ gap: 16 }}>
          <div className="card">
            <div className="card-head">
              <span className="card-title">
                <Icon name="zap" size={16} /> Utilização
              </span>
              <Link to="/assinatura" className="badge violet">
                {plan?.name}
              </Link>
            </div>
            <div className="col" style={{ gap: 14 }}>
              <Meter label="Projetos" used={quota.used.projectsUsed} total={quota.plan.project_limit} />
              <Meter label="Créditos de IA (mês)" used={quota.used.aiCreditsUsed} total={quota.plan.ai_credits} />
              <Meter label="Exportações (mês)" used={quota.used.exportsUsed} total={quota.plan.export_limit} />
            </div>
            <p className="hint" style={{ marginTop: 12 }}>
              {settings?.economyMode
                ? 'Modo econômico ativo: IA e renderizações só rodam com sua confirmação.'
                : 'Modo econômico desativado: você ainda confirma cada operação que gera custo.'}
            </p>
          </div>

          <div className="card">
            <div className="card-head">
              <span className="card-title">
                <Icon name="tv" size={16} /> Twitch
              </span>
              {twitch?.status === 'connected' ? <span className="badge green">Conectada</span> : <span className="badge">Não conectada</span>}
            </div>
            <p className="small muted">
              {twitch?.status === 'connected'
                ? `Conta ${twitch.account_label || ''} conectada. Busque VODs e importe quando quiser.`
                : 'Conecte sua conta para listar e importar VODs do seu canal.'}
            </p>
            <Link to="/twitch" className="btn btn-ghost btn-sm btn-block" style={{ marginTop: 12 }}>
              {twitch?.status === 'connected' ? 'Buscar VODs' : 'Conectar Twitch'}
            </Link>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-head">
          <span className="card-title">
            <Icon name="clock" size={16} /> Histórico de atividades
          </span>
        </div>
        {activity.length === 0 ? (
          <p className="small muted">Nada por aqui ainda. Suas ações aparecerão neste histórico.</p>
        ) : (
          <div className="list">
            {activity.map((a) => (
              <div className="list-item" key={a.id}>
                <span className="list-ico">
                  <Icon
                    name={
                      a.kind === 'ai'
                        ? 'sparkles'
                        : a.kind === 'export'
                          ? 'download'
                          : a.kind === 'minutes'
                            ? 'clock'
                            : a.kind.includes('integration')
                              ? 'plug'
                              : 'info'
                    }
                    size={15}
                  />
                </span>
                <span className="col" style={{ gap: 0, minWidth: 0 }}>
                  <span style={{ fontSize: 13.5, fontWeight: 500 }}>{ACTIVITY_LABELS[a.kind] || a.kind}</span>
                  <span className="tiny dim">
                    {a.meta?.kind ? `${a.meta.kind} • ` : ''}
                    {a.meta?.provider ? `${a.meta.provider} • ` : ''}
                    {a.meta?.plan ? `plano ${a.meta.plan}` : ''}
                  </span>
                </span>
                <span className="tiny dim mono" style={{ marginLeft: 'auto' }}>
                  {timeAgo(a.createdAt)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  )
}
