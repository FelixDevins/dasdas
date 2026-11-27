import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import Icon from '../components/Icon'
import { useAuth } from '../lib/auth'

const FEATURES = [
  {
    icon: 'tv',
    title: 'Twitch oficial',
    text: 'Conecte sua conta pelo OAuth da Twitch, busque o canal e importe VODs autorizados com um clique.',
  },
  {
    icon: 'scissors',
    title: 'Cortes com sugestões opcionais',
    text: 'A IA analisa a transcrição e propõe momentos só quando você clica. Nada roda em segundo plano.',
  },
  {
    icon: 'type',
    title: 'Legendas virais',
    text: 'Seis estilos prontos, destaque automático de palavras, contorno, sombra, fonte, cor e posição.',
  },
  {
    icon: 'film',
    title: 'Editor vertical',
    text: 'Timeline com início e fim, zoom, áudio e preview em 9:16, 16:9 ou 1:1 — com exportação do arquivo.',
  },
  {
    icon: 'sparkles',
    title: 'AI Studio',
    text: 'Títulos, ganchos, descrições, hashtags e reescrita usando a sua própria chave de OpenAI ou Claude.',
  },
  {
    icon: 'shield',
    title: 'Modo econômico',
    text: 'Confirmação antes de qualquer operação que gere custo, cache de resultados e zero automação escondida.',
  },
]

const STEPS = [
  { n: '01', title: 'Importe ou envie', text: 'Traga um VOD da Twitch ou envie um arquivo de vídeo para o seu projeto.' },
  { n: '02', title: 'Escolha o momento', text: 'Use a timeline ou as sugestões de IA para marcar os 15–60 segundos mais fortes.' },
  { n: '03', title: 'Legende e exporte', text: 'Aplique um estilo viral, ajuste o enquadramento e baixe o corte pronto.' },
]

function price(cents) {
  if (!cents) return 'Grátis'
  return `R$ ${(cents / 100).toFixed(2).replace('.', ',')}`
}

export default function Landing() {
  const { user } = useAuth()
  const [plans, setPlans] = useState([])

  useEffect(() => {
    fetch('/api/plans')
      .then((r) => r.json())
      .then((d) => setPlans(d.plans || []))
      .catch(() => {})
  }, [])

  return (
    <div className="landing">
      <header className="landing-nav">
        <Link to="/" className="brand" style={{ padding: 0 }}>
          <span className="brand-mark">
            <Icon name="scissors" size={18} />
          </span>
          <span className="brand-name">
            Clip<span>Forge</span> AI
          </span>
        </Link>
        <nav className="links">
          <a href="#recursos">Recursos</a>
          <a href="#como-funciona">Como funciona</a>
          <a href="#planos">Planos</a>
        </nav>
        <div className="spacer" />
        {user ? (
          <Link to="/painel" className="btn btn-primary btn-sm">
            Abrir painel <Icon name="arrow-right" size={15} />
          </Link>
        ) : (
          <div className="row" style={{ gap: 8 }}>
            <Link to="/entrar" className="btn btn-subtle btn-sm">
              Entrar
            </Link>
            <Link to="/cadastrar" className="btn btn-primary btn-sm">
              Criar conta
            </Link>
          </div>
        )}
      </header>

      <section className="hero">
        <div className="col" style={{ gap: 22 }}>
          <span className="eyebrow">
            <Icon name="zap" size={13} /> Cortes virais com controle total dos custos
          </span>
          <h1>
            Transforme suas lives da Twitch em <span className="grad-text">cortes que viralizam</span>
          </h1>
          <p className="lead">
            Importe VODs, encontre os melhores momentos, legende no estilo dos vídeos curtos e exporte em 9:16, 16:9 ou
            1:1. A IA é opcional e só executa quando você manda.
          </p>
          <div className="hero-actions">
            <Link to={user ? '/painel' : '/cadastrar'} className="btn btn-primary btn-lg">
              {user ? 'Ir para o painel' : 'Começar grátis'} <Icon name="arrow-right" size={16} />
            </Link>
            <a href="#como-funciona" className="btn btn-ghost btn-lg">
              Ver como funciona
            </a>
          </div>
          <div className="hero-metrics">
            <div>
              <strong>15–60s</strong>
              <span>duração dos cortes</span>
            </div>
            <div>
              <strong>3 formatos</strong>
              <span>vertical, horizontal, quadrado</span>
            </div>
            <div>
              <strong>0 automático</strong>
              <span>nenhuma IA sem clique</span>
            </div>
          </div>
        </div>

        <div className="mockup fade-up">
          <div className="mockup-bar">
            <i />
            <i />
            <i />
          </div>
          <div className="mockup-body">
            <div className="mockup-side">
              <i />
              <i />
              <i />
              <i />
              <i />
              <i />
            </div>
            <div className="mockup-main">
              <div className="mockup-tiles">
                <i />
                <i />
                <i />
              </div>
              <div className="mockup-strip">
                {[38, 62, 28, 74, 46, 88, 34, 58, 42, 70, 30, 52].map((h, idx) => (
                  <i key={idx} style={{ height: `${h}%` }} />
                ))}
              </div>
              <div className="mockup-strip" style={{ height: 30 }}>
                <i style={{ flex: 1, background: 'rgba(139,92,246,.45)' }} />
                <i style={{ flex: 2, background: 'rgba(59,130,246,.35)' }} />
                <i style={{ flex: 1.4, background: 'rgba(34,211,238,.3)' }} />
              </div>
            </div>
          </div>
          <div className="mockup-caption">ESSE MOMENTO VIROU CORTE 🔥</div>
        </div>
      </section>

      <section className="section" id="recursos">
        <div className="section-head">
          <span className="eyebrow">Feito para criadores</span>
          <h2>Tudo que você precisa para cortar, legendar e publicar</h2>
          <p>Uma plataforma só, sem planilhas e sem surpresas na fatura da IA.</p>
        </div>
        <div className="grid-3">
          {FEATURES.map((f) => (
            <div className="card feature" key={f.title}>
              <span className="feature-ico">
                <Icon name={f.icon} size={19} />
              </span>
              <h3>{f.title}</h3>
              <p>{f.text}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="section" id="como-funciona" style={{ background: 'linear-gradient(180deg, rgba(255,255,255,.02), transparent)' }}>
        <div className="section-head">
          <span className="eyebrow">Fluxo simples</span>
          <h2>Da VOD ao corte em três passos</h2>
        </div>
        <div className="grid-3">
          {STEPS.map((s) => (
            <div className="card" key={s.n}>
              <span className="mono" style={{ fontSize: 12, color: 'var(--violet-bright)', fontWeight: 700 }}>
                {s.n}
              </span>
              <h3 style={{ fontSize: 17, margin: '8px 0 6px' }}>{s.title}</h3>
              <p className="small muted">{s.text}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="section" id="planos">
        <div className="section-head">
          <span className="eyebrow">Planos</span>
          <h2>Comece grátis, cresça quando fizer sentido</h2>
          <p>Os limites são aplicados de verdade no servidor. Cobrança automática só com gateway configurado.</p>
        </div>
        <div className="grid-3">
          {plans.map((p) => (
            <div className={`card plan-card ${p.id === 'pro' ? 'highlight' : ''}`} key={p.id}>
              <div className="between">
                <h3 style={{ fontSize: 17 }}>{p.name}</h3>
                {p.id === 'pro' && <span className="badge violet">Mais popular</span>}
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
              <Link to={user ? '/assinatura' : '/cadastrar'} className={`btn ${p.id === 'pro' ? 'btn-primary' : 'btn-ghost'} btn-block`}>
                {p.id === 'free' ? 'Começar grátis' : 'Escolher plano'}
              </Link>
            </div>
          ))}
        </div>
      </section>

      <section className="section" style={{ paddingTop: 0 }}>
        <div className="card" style={{ padding: 'clamp(24px, 4vw, 44px)', textAlign: 'center', background: 'var(--grad-soft)' }}>
          <div className="col" style={{ alignItems: 'center', gap: 14 }}>
            <h2 style={{ fontSize: 'clamp(24px, 3.4vw, 36px)' }}>Sua próxima live já pode virar 10 cortes</h2>
            <p className="muted" style={{ maxWidth: 520 }}>
              Crie sua conta grátis, importe um VOD e veja a timeline funcionando em minutos.
            </p>
            <Link to={user ? '/painel' : '/cadastrar'} className="btn btn-primary btn-lg">
              {user ? 'Abrir o painel' : 'Criar conta grátis'} <Icon name="arrow-right" size={16} />
            </Link>
          </div>
        </div>
      </section>

      <footer className="landing-foot">
        <span>© {new Date().getFullYear()} ClipForge AI — estúdio de cortes para criadores.</span>
        <span className="row" style={{ gap: 16 }}>
          <Link to="/entrar">Entrar</Link>
          <Link to="/cadastrar">Criar conta</Link>
        </span>
      </footer>
    </div>
  )
}
