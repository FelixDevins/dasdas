import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import AuthLayout from '../components/AuthLayout'
import Icon from '../components/Icon'
import { Field } from '../components/ui'
import { useAuth } from '../lib/auth'

const ERRORS = {
  google_indisponivel: 'O login com Google não está configurado neste ambiente.',
  estado_invalido: 'A sessão de login expirou. Tente novamente.',
  autorizacao_negada: 'Autorização cancelada no Google.',
  google_token: 'Não foi possível validar o login com Google.',
  google_perfil: 'Não foi possível ler seu perfil do Google.',
  google_email: 'Sua conta Google não retornou um e-mail.',
}

export default function Login() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [params] = useSearchParams()
  const [form, setForm] = useState({ email: '', password: '' })
  const [error, setError] = useState(ERRORS[params.get('erro')] || '')
  const [loading, setLoading] = useState(false)
  const [google, setGoogle] = useState(false)

  useEffect(() => {
    fetch('/api/auth/providers')
      .then((r) => r.json())
      .then((d) => setGoogle(Boolean(d.google)))
      .catch(() => {})
  }, [])

  const submit = async (e) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      await login(form.email.trim(), form.password)
      navigate(location.state?.from || '/painel', { replace: true })
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthLayout
      title="Entrar na sua conta"
      subtitle="Continue de onde parou com seus cortes."
      footer={
        <p className="small muted center">
          Ainda não tem conta?{' '}
          <Link to="/cadastrar" style={{ color: 'var(--violet-bright)', fontWeight: 600 }}>
            Criar conta grátis
          </Link>
        </p>
      }
    >
      <form className="col" style={{ gap: 14 }} onSubmit={submit}>
        <Field label="E-mail">
          <input
            className="input"
            type="email"
            autoComplete="email"
            placeholder="voce@email.com"
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
            required
          />
        </Field>
        <Field label="Senha">
          <input
            className="input"
            type="password"
            autoComplete="current-password"
            placeholder="Sua senha"
            value={form.password}
            onChange={(e) => setForm({ ...form, password: e.target.value })}
            required
          />
        </Field>
        <div className="between">
          <span />
          <Link to="/recuperar-senha" className="small" style={{ color: 'var(--ink-2)' }}>
            Esqueci minha senha
          </Link>
        </div>
        {error && <p className="error-text">{error}</p>}
        <button className="btn btn-primary btn-block btn-lg" disabled={loading}>
          {loading ? <span className="spinner" /> : <Icon name="arrow-right" size={16} />} Entrar
        </button>
        {google && (
          <>
            <div className="divider">ou</div>
            <button type="button" className="btn btn-ghost btn-block" onClick={() => (window.location.href = '/api/auth/google/start')}>
              <Icon name="user" size={16} /> Continuar com Google
            </button>
          </>
        )}
      </form>
    </AuthLayout>
  )
}
