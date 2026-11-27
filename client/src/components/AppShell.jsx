import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import Icon from './Icon'
import { useAuth } from '../lib/auth'
import { initials } from '../lib/format'

const NAV = [
  { to: '/painel', label: 'Painel', icon: 'grid' },
  { to: '/twitch', label: 'Importar Twitch', icon: 'tv' },
  { to: '/gerador', label: 'Gerador de cortes', icon: 'scissors' },
  { to: '/biblioteca', label: 'Biblioteca', icon: 'folder' },
  { to: '/ai-studio', label: 'AI Studio', icon: 'sparkles' },
  { to: '/integracoes', label: 'Integrações', icon: 'plug' },
  { to: '/configuracoes', label: 'Configurações', icon: 'settings' },
  { to: '/assinatura', label: 'Assinatura', icon: 'card' },
]

const TITLES = {
  '/painel': ['Painel', 'Visão geral da sua produção'],
  '/twitch': ['Importar da Twitch', 'Busque VODs e traga para o ClipForge'],
  '/gerador': ['Gerador de cortes', 'Momentos virais, sob seu controle'],
  '/biblioteca': ['Biblioteca', 'Todos os seus projetos'],
  '/ai-studio': ['AI Studio', 'Ferramentas de conteúdo sob demanda'],
  '/integracoes': ['Integrações', 'Twitch, Claude e OpenAI'],
  '/configuracoes': ['Configurações', 'Conta, perfil e economia de créditos'],
  '/assinatura': ['Assinatura', 'Planos e limites de uso'],
}

export default function AppShell() {
  const { user, plan, usage, logout, settings } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)

  useEffect(() => setOpen(false), [location.pathname])

  const [title, sub] = TITLES[location.pathname] || ['ClipForge', 'Estúdio de cortes']

  const onLogout = async () => {
    await logout()
    navigate('/entrar')
  }

  return (
    <div className="shell">
      <div className={`sidebar-backdrop ${open ? 'open' : ''}`} onClick={() => setOpen(false)} />
      <aside className={`sidebar ${open ? 'open' : ''}`}>
        <Link to="/painel" className="brand">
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

        <nav className="nav">
          <span className="nav-label">Estúdio</span>
          {NAV.slice(0, 5).map((item) => (
            <NavLink key={item.to} to={item.to} className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
              <Icon name={item.icon} />
              {item.label}
              {item.to === '/ai-studio' && <span className="nav-badge">IA</span>}
            </NavLink>
          ))}
          <span className="nav-label">Conta</span>
          {NAV.slice(5).map((item) => (
            <NavLink key={item.to} to={item.to} className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
              <Icon name={item.icon} />
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div className="sidebar-foot">
          {usage && plan && (
            <Link to="/assinatura" className="usage-card">
              <div className="row" style={{ justifyContent: 'space-between' }}>
                <strong>Plano {plan.name}</strong>
                {settings?.economyMode && <span className="badge green tiny">Econômico</span>}
              </div>
              <div className="row">
                <span>Projetos</span>
                <span className="mono">
                  {usage.used.projectsUsed}/{plan.project_limit}
                </span>
              </div>
              <div className="progress">
                <i style={{ width: `${Math.min(100, (usage.used.projectsUsed / plan.project_limit) * 100)}%` }} />
              </div>
              <div className="row">
                <span>Créditos IA</span>
                <span className="mono">
                  {usage.remaining.aiCredits}/{plan.ai_credits}
                </span>
              </div>
            </Link>
          )}

          <div className="row" style={{ padding: '6px 4px' }}>
            <span className="avatar" style={{ background: user?.avatarColor || '#8B5CF6' }}>
              {initials(user?.name)}
            </span>
            <span className="col" style={{ gap: 0, minWidth: 0 }}>
              <span style={{ fontSize: 13, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {user?.name}
              </span>
              <span className="tiny dim">{user?.email}</span>
            </span>
            <button className="btn btn-icon btn-subtle" style={{ marginLeft: 'auto' }} onClick={onLogout} title="Sair" aria-label="Sair">
              <Icon name="logout" size={15} />
            </button>
          </div>
        </div>
      </aside>

      <div className="main">
        <header className="topbar">
          <button className="btn btn-icon btn-ghost mobile-only" onClick={() => setOpen(true)} aria-label="Abrir menu">
            <Icon name="menu" size={18} />
          </button>
          <div className="col" style={{ gap: 0 }}>
            <h1>{title}</h1>
            <span className="topbar-sub">{sub}</span>
          </div>
          <div className="spacer" />
          {settings?.economyMode && (
            <span className="badge green nowrap" title="Nenhuma IA ou renderização roda sem sua confirmação">
              <span className="dot" /> Modo econômico
            </span>
          )}
          <Link to="/gerador" className="btn btn-primary btn-sm">
            <Icon name="plus" size={15} /> Novo corte
          </Link>
        </header>
        <main className="page">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
