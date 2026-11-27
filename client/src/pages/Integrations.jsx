import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import Icon from '../components/Icon'
import { Field, PageLoader, useToast } from '../components/ui'
import { api } from '../lib/api'
import { timeAgo } from '../lib/format'

const STATUS = {
  connected: { label: 'Validada', cls: 'green', text: 'Autenticação verificada no provedor.' },
  saved: { label: 'Salva — não testada', cls: 'amber', text: 'Chave armazenada. Teste a conexão para validar.' },
  error: { label: 'Erro de autenticação', cls: 'rose', text: 'O provedor recusou a chave. Salve uma nova chave.' },
  disconnected: { label: 'Desconectada', cls: '', text: 'Nenhuma chave salva.' },
}

function ProviderCard({ provider, label, description, docsUrl, model, data, onChanged }) {
  const toast = useToast()
  const [key, setKey] = useState('')
  const [show, setShow] = useState(false)
  const [busy, setBusy] = useState('')
  const status = STATUS[data?.status] || STATUS.disconnected

  const connect = async (e) => {
    e.preventDefault()
    if (!key.trim()) return toast.error('Informe a chave de API.')
    setBusy('connect')
    try {
      const res = await api.post(`/integrations/${provider}/connect`, { apiKey: key.trim() })
      setKey('')
      toast.ok(res.message || 'Chave salva.')
      onChanged()
    } catch (err) {
      toast.error(err.message)
    } finally {
      setBusy('')
    }
  }

  const test = async () => {
    setBusy('test')
    try {
      const res = await api.post(`/integrations/${provider}/test`)
      toast.ok(res.message || 'Conexão validada.')
      onChanged()
    } catch (err) {
      toast.error(err.message)
      onChanged()
    } finally {
      setBusy('')
    }
  }

  const disconnect = async () => {
    setBusy('disconnect')
    try {
      await api.del(`/integrations/${provider}`)
      toast.ok('Chave removida.')
      onChanged()
    } catch (err) {
      toast.error(err.message)
    } finally {
      setBusy('')
    }
  }

  return (
    <div className="card">
      <div className="card-head">
        <div className="row" style={{ gap: 12 }}>
          <span className="stat-ico" style={{ width: 38, height: 38 }}>
            <Icon name="bot" size={18} />
          </span>
          <div className="col" style={{ gap: 1 }}>
            <span style={{ fontWeight: 600, fontSize: 14.5 }}>{label}</span>
            <span className="tiny dim">{model}</span>
          </div>
        </div>
        <span className={`badge ${status.cls}`}>
          <span className="dot" /> {status.label}
        </span>
      </div>

      <p className="small muted" style={{ marginBottom: 12 }}>
        {description}
      </p>

      {data?.status !== 'disconnected' && data?.maskedKey && (
        <div className="col" style={{ gap: 6, marginBottom: 12 }}>
          <div className="kv">
            <span>Chave</span>
            <span className="mono">{data.maskedKey}</span>
          </div>
          <div className="kv">
            <span>Salva</span>
            <span>{timeAgo(data.connectedAt)}</span>
          </div>
          <div className="kv">
            <span>Última validação</span>
            <span>{data.verifiedAt ? timeAgo(data.verifiedAt) : 'nunca'}</span>
          </div>
          {data.lastError && <p className="error-text tiny">{data.lastError}</p>}
        </div>
      )}

      <form className="col" style={{ gap: 10 }} onSubmit={connect}>
        <Field label={data?.status === 'disconnected' ? 'API Key' : 'Substituir API Key'} hint="A chave nunca é exibida completa e fica criptografada no servidor.">
          <div className="row" style={{ gap: 8 }}>
            <input
              className="input"
              type={show ? 'text' : 'password'}
              placeholder="cole sua chave aqui"
              value={key}
              onChange={(e) => setKey(e.target.value)}
              autoComplete="off"
            />
            <button type="button" className="btn btn-icon btn-subtle" onClick={() => setShow((s) => !s)} aria-label="Mostrar chave">
              <Icon name={show ? 'eye-off' : 'eye'} size={15} />
            </button>
          </div>
        </Field>
        <div className="row wrap" style={{ gap: 8 }}>
          <button className="btn btn-primary btn-sm" disabled={busy === 'connect'}>
            {busy === 'connect' ? <span className="spinner" /> : <Icon name="key" size={14} />} Conectar
          </button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={test} disabled={!data || data.status === 'disconnected' || busy === 'test'}>
            {busy === 'test' ? <span className="spinner" /> : <Icon name="plug" size={14} />} Testar conexão
          </button>
          {data?.status !== 'disconnected' && (
            <button type="button" className="btn btn-danger btn-sm" onClick={disconnect} disabled={busy === 'disconnect'}>
              <Icon name="x-circle" size={14} /> Desconectar
            </button>
          )}
          <a className="btn btn-subtle btn-sm" href={docsUrl} target="_blank" rel="noreferrer">
            <Icon name="external" size={13} /> Obter chave
          </a>
        </div>
      </form>
      <p className="hint" style={{ marginTop: 10 }}>
        {status.text} A validação só acontece quando você clica em "Testar conexão".
      </p>
    </div>
  )
}

export default function Integrations() {
  const toast = useToast()
  const [providers, setProviders] = useState(null)
  const [twitch, setTwitch] = useState(null)

  const load = () =>
    Promise.all([api.get('/integrations'), api.get('/twitch/status')])
      .then(([p, t]) => {
        setProviders(p.providers)
        setTwitch(t)
      })
      .catch((e) => toast.error(e.message))

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  if (!providers || !twitch) return <PageLoader label="Carregando integrações…" />

  const byProvider = Object.fromEntries(providers.map((p) => [p.provider, p]))

  const disconnectTwitch = async () => {
    try {
      await api.post('/twitch/disconnect')
      toast.ok('Twitch desconectada.')
      load()
    } catch (err) {
      toast.error(err.message)
    }
  }

  return (
    <>
      <div className="card fade-up">
        <div className="between wrap" style={{ gap: 14 }}>
          <div className="row" style={{ gap: 14 }}>
            <span className="stat-ico" style={{ width: 44, height: 44, background: 'rgba(145,70,255,.18)', color: '#c4b5fd' }}>
              <Icon name="tv" size={20} />
            </span>
            <div className="col" style={{ gap: 2 }}>
              <span style={{ fontWeight: 600 }}>Twitch</span>
              <span className="small muted">
                {!twitch.enabled
                  ? 'Não configurada neste ambiente (faltam TWITCH_CLIENT_ID e TWITCH_CLIENT_SECRET).'
                  : twitch.connected
                    ? `Conectada como ${twitch.account?.displayName}`
                    : 'Conecte para importar VODs do seu canal.'}
              </span>
            </div>
          </div>
          <div className="row" style={{ gap: 8 }}>
            {twitch.connected ? (
              <>
                <span className="badge green">
                  <span className="dot" /> Conectada
                </span>
                <button className="btn btn-subtle btn-sm" onClick={disconnectTwitch}>
                  Desconectar
                </button>
              </>
            ) : (
              <button className="btn btn-primary btn-sm" disabled={!twitch.enabled} onClick={() => (window.location.href = '/api/twitch/connect')}>
                <Icon name="plug" size={14} /> Conectar Twitch
              </button>
            )}
            <Link to="/twitch" className="btn btn-ghost btn-sm">
              Importar VODs
            </Link>
          </div>
        </div>
      </div>

      <div className="col" style={{ gap: 6 }}>
        <h2 style={{ fontSize: 17 }}>Assistentes de desenvolvimento</h2>
        <p className="small muted" style={{ maxWidth: 720 }}>
          Conecte as suas próprias chaves para usar IA no AI Studio, no gerador de cortes e no assistente de edição. As
          chaves ficam criptografadas no servidor e nunca voltam para o navegador.
        </p>
      </div>

      <div className="grid-2">
        <ProviderCard
          provider="anthropic"
          label="Claude — Anthropic"
          description="Modelo padrão econômico para títulos, ganchos, descrições e instruções de edição."
          docsUrl="https://console.anthropic.com/settings/keys"
          model={byProvider.anthropic?.model}
          data={byProvider.anthropic}
          onChanged={load}
        />
        <ProviderCard
          provider="openai"
          label="OpenAI ChatGPT"
          description="Também habilita a transcrição automática de áudio (Whisper) para arquivos enviados."
          docsUrl="https://platform.openai.com/api-keys"
          model={byProvider.openai?.model}
          data={byProvider.openai}
          onChanged={load}
        />
      </div>

      <div className="card">
        <div className="card-head">
          <div className="row" style={{ gap: 12 }}>
            <span className="stat-ico" style={{ width: 38, height: 38 }}>
              <Icon name="bot" size={18} />
            </span>
            <div className="col" style={{ gap: 1 }}>
              <span style={{ fontWeight: 600, fontSize: 14.5 }}>OpenAI Codex</span>
              <span className="tiny dim">Assistente de código</span>
            </div>
          </div>
          <span className="badge">Indisponível</span>
        </div>
        <p className="small muted">
          O Codex não possui uma API pública de conexão para este tipo de integração. Para não simular um serviço
          inexistente, deixamos o card desativado. Quando a OpenAI disponibilizar acesso, ele usará a mesma chave da
          OpenAI já configurada acima.
        </p>
      </div>

      <div className="card flat">
        <div className="row" style={{ gap: 8, alignItems: 'flex-start' }}>
          <Icon name="shield" size={15} />
          <p className="tiny muted">
            Segurança: as chaves são cifradas com AES-256-GCM no backend e nunca são devolvidas ao frontend — apenas os
            últimos 4 caracteres são exibidos. Desconectar apaga a chave do servidor.
          </p>
        </div>
      </div>
    </>
  )
}
