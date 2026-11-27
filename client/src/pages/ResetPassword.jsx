import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import AuthLayout from '../components/AuthLayout'
import Icon from '../components/Icon'
import { Field } from '../components/ui'
import { api } from '../lib/api'

export default function ResetPassword() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const token = params.get('token') || ''
  const [form, setForm] = useState({ password: '', confirm: '' })
  const [error, setError] = useState('')
  const [done, setDone] = useState(false)
  const [loading, setLoading] = useState(false)

  const submit = async (e) => {
    e.preventDefault()
    setError('')
    if (form.password !== form.confirm) return setError('As senhas não coincidem.')
    setLoading(true)
    try {
      await api.post('/auth/reset-password', { token, password: form.password })
      setDone(true)
      setTimeout(() => navigate('/entrar'), 1600)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthLayout
      title="Criar nova senha"
      subtitle="Escolha uma senha forte com pelo menos 8 caracteres."
      footer={
        <p className="small muted center">
          <Link to="/entrar" style={{ color: 'var(--violet-bright)', fontWeight: 600 }}>
            Voltar para o login
          </Link>
        </p>
      }
    >
      {!token ? (
        <div className="card flat">
          <p className="small muted">Link inválido. Solicite uma nova recuperação de senha.</p>
        </div>
      ) : done ? (
        <div className="card flat" style={{ borderColor: 'rgba(52,211,153,.35)' }}>
          <div className="row" style={{ gap: 10 }}>
            <Icon name="check-circle" size={18} />
            <span className="small">Senha atualizada! Redirecionando para o login…</span>
          </div>
        </div>
      ) : (
        <form className="col" style={{ gap: 14 }} onSubmit={submit}>
          <Field label="Nova senha">
            <input
              className="input"
              type="password"
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              autoComplete="new-password"
              required
            />
          </Field>
          <Field label="Confirmar nova senha">
            <input
              className="input"
              type="password"
              value={form.confirm}
              onChange={(e) => setForm({ ...form, confirm: e.target.value })}
              autoComplete="new-password"
              required
            />
          </Field>
          {error && <p className="error-text">{error}</p>}
          <button className="btn btn-primary btn-block btn-lg" disabled={loading}>
            {loading ? <span className="spinner" /> : <Icon name="lock" size={16} />} Salvar nova senha
          </button>
        </form>
      )}
    </AuthLayout>
  )
}
