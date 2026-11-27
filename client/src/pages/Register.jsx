import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import AuthLayout from '../components/AuthLayout'
import Icon from '../components/Icon'
import { Field } from '../components/ui'
import { useAuth } from '../lib/auth'

export default function Register() {
  const { register } = useAuth()
  const navigate = useNavigate()
  const [form, setForm] = useState({ name: '', email: '', password: '', confirm: '' })
  const [error, setError] = useState('')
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
    if (form.password !== form.confirm) return setError('As senhas não coincidem.')
    if (form.password.length < 8) return setError('A senha precisa ter no mínimo 8 caracteres.')
    setLoading(true)
    try {
      await register(form.name.trim(), form.email.trim(), form.password)
      navigate('/painel', { replace: true })
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthLayout
      title="Criar sua conta"
      subtitle="Comece no plano Free, sem cartão de crédito."
      footer={
        <p className="small muted center">
          Já tem conta?{' '}
          <Link to="/entrar" style={{ color: 'var(--violet-bright)', fontWeight: 600 }}>
            Entrar
          </Link>
        </p>
      }
    >
      <form className="col" style={{ gap: 14 }} onSubmit={submit}>
        <Field label="Nome">
          <input
            className="input"
            placeholder="Como quer ser chamado"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            autoComplete="name"
            required
          />
        </Field>
        <Field label="E-mail">
          <input
            className="input"
            type="email"
            placeholder="voce@email.com"
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
            autoComplete="email"
            required
          />
        </Field>
        <div className="grid-2" style={{ gap: 12 }}>
          <Field label="Senha" hint="Mínimo 8 caracteres">
            <input
              className="input"
              type="password"
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              autoComplete="new-password"
              required
            />
          </Field>
          <Field label="Confirmar">
            <input
              className="input"
              type="password"
              value={form.confirm}
              onChange={(e) => setForm({ ...form, confirm: e.target.value })}
              autoComplete="new-password"
              required
            />
          </Field>
        </div>
        {error && <p className="error-text">{error}</p>}
        <button className="btn btn-primary btn-block btn-lg" disabled={loading}>
          {loading ? <span className="spinner" /> : <Icon name="check" size={16} />} Criar conta
        </button>
        {google && (
          <>
            <div className="divider">ou</div>
            <button type="button" className="btn btn-ghost btn-block" onClick={() => (window.location.href = '/api/auth/google/start')}>
              <Icon name="user" size={16} /> Continuar com Google
            </button>
          </>
        )}
        <p className="tiny dim center">
          Ao criar a conta você concorda com o uso responsável das integrações e das suas próprias chaves de API.
        </p>
      </form>
    </AuthLayout>
  )
}
