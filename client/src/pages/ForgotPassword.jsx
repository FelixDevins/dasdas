import { useState } from 'react'
import { Link } from 'react-router-dom'
import AuthLayout from '../components/AuthLayout'
import Icon from '../components/Icon'
import { Field } from '../components/ui'
import { api } from '../lib/api'

export default function ForgotPassword() {
  const [email, setEmail] = useState('')
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const submit = async (e) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      const data = await api.post('/auth/forgot-password', { email: email.trim() })
      setResult(data)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthLayout
      title="Recuperar senha"
      subtitle="Enviaremos um link para você criar uma nova senha."
      footer={
        <p className="small muted center">
          <Link to="/entrar" style={{ color: 'var(--violet-bright)', fontWeight: 600 }}>
            Voltar para o login
          </Link>
        </p>
      }
    >
      {result ? (
        <div className="col" style={{ gap: 14 }}>
          <div className="card flat" style={{ borderColor: 'rgba(52,211,153,.35)' }}>
            <div className="row" style={{ gap: 10 }}>
              <Icon name="check-circle" size={18} />
              <span className="small">{result.message}</span>
            </div>
          </div>
          {result.previewUrl && (
            <div className="col" style={{ gap: 8 }}>
              <p className="hint">
                O envio de e-mail não está configurado neste ambiente (SMTP). Use o link abaixo para concluir a
                redefinição:
              </p>
              <Link to={result.previewUrl.replace(/^https?:\/\/[^/]+/, '')} className="btn btn-ghost btn-block">
                <Icon name="key" size={16} /> Abrir link de redefinição
              </Link>
            </div>
          )}
          {!result.delivered && !result.previewUrl && (
            <p className="hint">Se o e-mail existir, o link chegará em instantes. Verifique também a caixa de spam.</p>
          )}
        </div>
      ) : (
        <form className="col" style={{ gap: 14 }} onSubmit={submit}>
          <Field label="E-mail da conta">
            <input
              className="input"
              type="email"
              placeholder="voce@email.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </Field>
          {error && <p className="error-text">{error}</p>}
          <button className="btn btn-primary btn-block btn-lg" disabled={loading}>
            {loading ? <span className="spinner" /> : <Icon name="mail" size={16} />} Enviar instruções
          </button>
        </form>
      )}
    </AuthLayout>
  )
}
