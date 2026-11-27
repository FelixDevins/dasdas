import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import Icon from '../components/Icon'
import { Field, PageLoader, Seg, Switch, useToast } from '../components/ui'
import { api } from '../lib/api'
import { useAuth } from '../lib/auth'
import { initials } from '../lib/format'

const COLORS = ['#8B5CF6', '#6366F1', '#3B82F6', '#22D3EE', '#34D399', '#FBBF24', '#FB7185', '#A78BFA']

export default function Settings() {
  const { user, settings, plan, updateSettings, refresh, logout } = useAuth()
  const toast = useToast()
  const navigate = useNavigate()

  const [profile, setProfile] = useState({ name: user?.name || '', avatarColor: user?.avatarColor || '#8B5CF6' })
  const [passwords, setPasswords] = useState({ currentPassword: '', newPassword: '' })
  const [busy, setBusy] = useState('')
  const [prefs, setPrefs] = useState(settings)
  const [templates, setTemplates] = useState([])

  useEffect(() => {
    setPrefs(settings)
  }, [settings])

  useEffect(() => {
    api
      .get('/clips/templates')
      .then((d) => setTemplates(d.templates))
      .catch(() => {})
  }, [])

  if (!settings) return <PageLoader />

  const saveProfile = async (e) => {
    e.preventDefault()
    setBusy('profile')
    try {
      await api.patch('/account/profile', profile)
      await refresh()
      toast.ok('Perfil atualizado.')
    } catch (err) {
      toast.error(err.message)
    } finally {
      setBusy('')
    }
  }

  const savePassword = async (e) => {
    e.preventDefault()
    setBusy('password')
    try {
      await api.post('/account/password', passwords)
      setPasswords({ currentPassword: '', newPassword: '' })
      toast.ok('Senha atualizada.')
    } catch (err) {
      toast.error(err.message)
    } finally {
      setBusy('')
    }
  }

  const savePrefs = async (patch) => {
    const next = { ...prefs, ...patch }
    setPrefs(next)
    try {
      await updateSettings(next)
      toast.ok('Preferências salvas.')
    } catch (err) {
      toast.error(err.message)
    }
  }

  const onLogout = async () => {
    await logout()
    navigate('/entrar')
  }

  return (
    <>
      <div className="grid-2">
        <form className="card" onSubmit={saveProfile}>
          <div className="card-head">
            <span className="card-title">
              <Icon name="user" size={16} /> Perfil
            </span>
            <span className="badge violet">{plan?.name}</span>
          </div>
          <div className="row" style={{ gap: 14, marginBottom: 16 }}>
            <span className="avatar lg" style={{ background: profile.avatarColor }}>
              {initials(profile.name || user?.name)}
            </span>
            <div className="col" style={{ gap: 6, flex: 1 }}>
              <Field label="Nome">
                <input className="input" value={profile.name} onChange={(e) => setProfile({ ...profile, name: e.target.value })} />
              </Field>
            </div>
          </div>
          <Field label="Cor do avatar">
            <div className="row wrap" style={{ gap: 8 }}>
              {COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setProfile({ ...profile, avatarColor: c })}
                  aria-label={`Cor ${c}`}
                  style={{
                    width: 28,
                    height: 28,
                    borderRadius: 8,
                    background: c,
                    border: profile.avatarColor === c ? '2px solid #fff' : '1px solid var(--line-strong)',
                    cursor: 'pointer',
                  }}
                />
              ))}
            </div>
          </Field>
          <div className="kv" style={{ marginTop: 14 }}>
            <span>E-mail</span>
            <span>{user?.email}</span>
          </div>
          <div className="kv">
            <span>Plano</span>
            <span>{plan?.name}</span>
          </div>
          <button className="btn btn-primary btn-sm" style={{ marginTop: 14 }} disabled={busy === 'profile'}>
            {busy === 'profile' ? <span className="spinner" /> : <Icon name="check" size={14} />} Salvar perfil
          </button>
        </form>

        <div className="col" style={{ gap: 16 }}>
          <div className="card">
            <div className="card-head">
              <span className="card-title">
                <Icon name="shield" size={16} /> Modo econômico
              </span>
              <Switch checked={prefs.economyMode} onChange={(economyMode) => savePrefs({ economyMode })} />
            </div>
            <p className="small muted">
              Quando ativo, o servidor exige confirmação explícita antes de qualquer chamada de IA. Nenhuma
              renderização, transcrição ou consulta externa acontece automaticamente.
            </p>
            <div className="col" style={{ gap: 6, marginTop: 12 }}>
              {[
                'Sem IA automática ao abrir páginas',
                'Sem chamadas em loop ou repetidas',
                'Cache de 5 min nas consultas à Twitch',
                'Confirmação de custo antes de cada operação',
              ].map((t) => (
                <div className="row" key={t} style={{ gap: 8 }}>
                  <Icon name="check" size={14} />
                  <span className="tiny muted">{t}</span>
                </div>
              ))}
            </div>
          </div>

          <form className="card" onSubmit={savePassword}>
            <div className="card-head">
              <span className="card-title">
                <Icon name="lock" size={16} /> Senha
              </span>
            </div>
            <div className="col" style={{ gap: 12 }}>
              <Field label="Senha atual">
                <input
                  className="input"
                  type="password"
                  value={passwords.currentPassword}
                  onChange={(e) => setPasswords({ ...passwords, currentPassword: e.target.value })}
                  autoComplete="current-password"
                />
              </Field>
              <Field label="Nova senha" hint="Mínimo 8 caracteres">
                <input
                  className="input"
                  type="password"
                  value={passwords.newPassword}
                  onChange={(e) => setPasswords({ ...passwords, newPassword: e.target.value })}
                  autoComplete="new-password"
                />
              </Field>
              <button className="btn btn-ghost btn-sm" style={{ alignSelf: 'flex-start' }} disabled={busy === 'password'}>
                {busy === 'password' ? <span className="spinner" /> : <Icon name="lock" size={14} />} Atualizar senha
              </button>
            </div>
          </form>
        </div>
      </div>

      <div className="card">
        <div className="card-head">
          <span className="card-title">
            <Icon name="film" size={16} /> Padrões de edição
          </span>
        </div>
        <div className="grid-3">
          <Field label="Formato padrão">
            <Seg
              options={[
                { id: '9:16', label: '9:16' },
                { id: '16:9', label: '16:9' },
                { id: '1:1', label: '1:1' },
              ]}
              value={prefs.defaultAspect}
              onChange={(defaultAspect) => savePrefs({ defaultAspect })}
            />
          </Field>
          <Field label="Provedor de IA padrão">
            <select className="select" value={prefs.defaultProvider} onChange={(e) => savePrefs({ defaultProvider: e.target.value })}>
              <option value="openai">OpenAI</option>
              <option value="anthropic">Anthropic Claude</option>
            </select>
          </Field>
          <Field label="Estilo de legenda padrão">
            <select className="select" value={prefs.subtitleTemplate} onChange={(e) => savePrefs({ subtitleTemplate: e.target.value })}>
              {templates.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </Field>
        </div>
      </div>

      <div className="card">
        <div className="between wrap" style={{ gap: 12 }}>
          <div className="col" style={{ gap: 2 }}>
            <span style={{ fontWeight: 600 }}>Encerrar sessão</span>
            <span className="small muted">Você precisará entrar novamente com seu e-mail e senha.</span>
          </div>
          <button className="btn btn-danger btn-sm" onClick={onLogout}>
            <Icon name="logout" size={14} /> Sair da conta
          </button>
        </div>
      </div>
    </>
  )
}
