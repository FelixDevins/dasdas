import { Link } from 'react-router-dom'
import Icon from '../components/Icon'

export default function AuthLayout({ title, subtitle, children, footer }) {
  return (
    <div className="auth-shell">
      <aside className="auth-aside">
        <Link to="/" className="brand" style={{ padding: 0 }}>
          <span className="brand-mark">
            <Icon name="scissors" size={18} />
          </span>
          <span className="col" style={{ gap: 0 }}>
            <span className="brand-name">
              Clip<span>Forge</span> AI
            </span>
            <span className="brand-tag">studio</span>
          </span>
        </Link>

        <div className="col" style={{ gap: 22 }}>
          <h2>
            Da live ao corte viral <span className="grad-text">sem gastar créditos à toa.</span>
          </h2>
          <div className="aside-list">
            {[
              'Importe VODs da Twitch pelo OAuth oficial.',
              'Sugestões de cortes com IA apenas quando você pedir.',
              'Legendas virais com destaque de palavras e animação.',
              'Exporte em 9:16, 16:9 ou 1:1 direto do editor.',
            ].map((text) => (
              <div className="aside-item" key={text}>
                <Icon name="check" size={16} />
                <span>{text}</span>
              </div>
            ))}
          </div>
        </div>

        <p className="tiny dim">Modo econômico ativado por padrão. Nada roda sozinho.</p>
      </aside>

      <main className="auth-main">
        <div className="auth-card">
          <div className="auth-head">
            <h1>{title}</h1>
            {subtitle && <p className="muted small">{subtitle}</p>}
          </div>
          {children}
          {footer}
        </div>
      </main>
    </div>
  )
}
