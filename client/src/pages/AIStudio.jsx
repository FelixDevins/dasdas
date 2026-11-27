import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import Icon from '../components/Icon'
import { CostConfirm, Empty, Field, useToast } from '../components/ui'
import { api } from '../lib/api'
import { useAuth } from '../lib/auth'
import { formatUsd, timeAgo } from '../lib/format'

const TOOLS = [
  { id: 'titles', label: 'Títulos virais', icon: 'sparkles', field: 'context', hint: 'Descreva o corte ou cole a transcrição.' },
  { id: 'description', label: 'Descrição', icon: 'edit', field: 'context', hint: 'Contexto do vídeo para a legenda da publicação.' },
  { id: 'hashtags', label: 'Hashtags', icon: 'layers', field: 'context', hint: 'Tema do corte para gerar hashtags.' },
  { id: 'hooks', label: 'Ganchos (3s)', icon: 'zap', field: 'context', hint: 'O que acontece no vídeo?' },
  { id: 'improve_subtitles', label: 'Melhorar legendas', icon: 'type', field: 'text', hint: 'Cole o texto bruto da legenda.' },
  { id: 'rewrite', label: 'Reescrever texto', icon: 'refresh', field: 'text', hint: 'Cole o texto que quer reescrever.' },
]

export default function AIStudio() {
  const toast = useToast()
  const { settings } = useAuth()
  const [tool, setTool] = useState(TOOLS[0])
  const [input, setInput] = useState('')
  const [result, setResult] = useState(null)
  const [history, setHistory] = useState([])
  const [providers, setProviders] = useState([])
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [busy, setBusy] = useState(false)

  const loadHistory = () =>
    api
      .get('/ai/requests')
      .then((d) => setHistory(d.requests))
      .catch(() => {})

  useEffect(() => {
    loadHistory()
    api
      .get('/integrations')
      .then((d) => setProviders(d.providers))
      .catch(() => {})
  }, [])

  const ready = providers.filter((p) => p.status === 'connected')

  const copy = async (text) => {
    try {
      await navigator.clipboard.writeText(text)
      toast.ok('Copiado para a área de transferência.')
    } catch {
      toast.error('Não foi possível copiar automaticamente.')
    }
  }

  const run = async () => {
    setBusy(true)
    try {
      const payload = tool.field === 'text' ? { text: input } : { context: input }
      const data = await api.post('/ai/generate', { kind: tool.id, input: payload, confirm: true })
      setResult(data)
      setConfirmOpen(false)
      loadHistory()
    } catch (err) {
      toast.error(err.message)
    } finally {
      setBusy(false)
    }
  }

  const ask = () => {
    if (!input.trim()) return toast.error('Preencha o contexto antes de gerar.')
    if (ready.length === 0) return toast.error('Conecte e valide sua chave de OpenAI ou Claude em Integrações.')
    setConfirmOpen(true)
  }

  return (
    <>
      <div className="card fade-up">
        <div className="between wrap" style={{ gap: 14 }}>
          <div className="col" style={{ gap: 4 }}>
            <span style={{ fontWeight: 600 }}>Ferramentas de conteúdo</span>
            <span className="small muted">Cada geração é uma chamada paga no seu provedor — nada roda sozinho.</span>
          </div>
          <div className="row wrap" style={{ gap: 6 }}>
            {providers.map((p) => (
              <span key={p.provider} className={`badge ${p.status === 'connected' ? 'green' : p.status === 'saved' ? 'amber' : ''}`}>
                <span className="dot" /> {p.label}: {p.status === 'connected' ? 'validada' : p.status === 'saved' ? 'não testada' : 'desconectada'}
              </span>
            ))}
            <Link to="/integracoes" className="btn btn-subtle btn-sm">
              <Icon name="plug" size={14} /> Gerenciar
            </Link>
          </div>
        </div>
      </div>

      <div className="grid-main even">
        <div className="card">
          <div className="card-head">
            <span className="card-title">
              <Icon name="sparkles" size={16} /> Escolha a ferramenta
            </span>
          </div>
          <div className="grid-2" style={{ gap: 8 }}>
            {TOOLS.map((t) => (
              <button
                key={t.id}
                className={`btn ${tool.id === t.id ? 'btn-primary' : 'btn-ghost'} btn-sm`}
                style={{ justifyContent: 'flex-start' }}
                onClick={() => {
                  setTool(t)
                  setResult(null)
                  setInput('')
                }}
              >
                <Icon name={t.icon} size={14} /> {t.label}
              </button>
            ))}
          </div>

          <div className="col" style={{ gap: 12, marginTop: 16 }}>
            <Field label={tool.label} hint={tool.hint}>
              <textarea
                className="textarea"
                style={{ minHeight: 150 }}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Cole o material aqui. Quanto mais contexto, melhor o resultado."
              />
            </Field>
            <button className="btn btn-primary" onClick={ask} disabled={busy}>
              {busy ? <span className="spinner" /> : <Icon name="zap" size={15} />} Gerar com IA
            </button>
            <p className="hint">
              Provedor padrão: {settings?.defaultProvider === 'anthropic' ? 'Anthropic Claude' : 'OpenAI'} • 1 crédito
              por geração
            </p>
          </div>
        </div>

        <div className="col" style={{ gap: 14 }}>
          <div className="card" style={{ minHeight: 220 }}>
            <div className="card-head">
              <span className="card-title">
                <Icon name="layers" size={16} /> Resultado
              </span>
              {result && (
                <span className="badge">{result.model}</span>
              )}
            </div>
            {!result ? (
              <Empty icon="sparkles" title="Nada gerado ainda" text="Escolha uma ferramenta, cole o contexto e clique em gerar." />
            ) : (
              <Result result={result} onCopy={copy} />
            )}
          </div>

          <div className="card">
            <div className="card-head">
              <span className="card-title">
                <Icon name="clock" size={16} /> Últimas solicitações
              </span>
              <span className="badge">{history.length}</span>
            </div>
            {history.length === 0 ? (
              <p className="small muted">Nenhuma chamada de IA registrada.</p>
            ) : (
              <div className="list">
                {history.slice(0, 6).map((h) => (
                  <div className="list-item" key={h.id}>
                    <span className="list-ico">
                      <Icon name={h.status === 'success' ? 'check-circle' : 'x-circle'} size={14} />
                    </span>
                    <span className="col" style={{ gap: 0 }}>
                      <span style={{ fontSize: 13, fontWeight: 500 }}>{h.kind}</span>
                      <span className="tiny dim">
                        {h.provider} • {h.tokens_in + h.tokens_out} tokens • {formatUsd(h.cost_micros)}
                      </span>
                    </span>
                    <span className="tiny dim" style={{ marginLeft: 'auto' }}>
                      {timeAgo(h.created_at)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      <CostConfirm
        open={confirmOpen}
        title={`Gerar ${tool.label.toLowerCase()}?`}
        description="A solicitação será enviada ao seu provedor de IA."
        rows={[
          { label: 'Ferramenta', value: tool.label },
          { label: 'Provedor', value: settings?.defaultProvider === 'anthropic' ? 'Anthropic Claude' : 'OpenAI' },
          { label: 'Créditos', value: '1 crédito' },
        ]}
        busy={busy}
        confirmLabel="Gerar"
        onCancel={() => setConfirmOpen(false)}
        onConfirm={run}
      />
    </>
  )
}

function Result({ result, onCopy }) {
  const data = result.data || {}
  const items = data.items || []
  const hashtags = data.hashtags || []
  const hooks = data.hooks || []
  const clips = data.clips || []

  return (
    <div className="col" style={{ gap: 12 }}>
      {items.length > 0 && (
        <div className="col" style={{ gap: 8 }}>
          {items.map((it, i) => (
            <div className="suggestion" key={i}>
              <div className="col" style={{ gap: 3, minWidth: 0 }}>
                <span style={{ fontSize: 13.5, fontWeight: 600 }}>{it.title}</span>
                {it.why && <span className="tiny dim">{it.why}</span>}
              </div>
              <button className="btn btn-icon btn-subtle" style={{ marginLeft: 'auto' }} onClick={() => onCopy(it.title)} aria-label="Copiar">
                <Icon name="copy" size={14} />
              </button>
            </div>
          ))}
          <button className="btn btn-ghost btn-sm" onClick={() => onCopy(items.map((i) => i.title).join('\n'))}>
            <Icon name="copy" size={14} /> Copiar todos
          </button>
        </div>
      )}

      {data.description && (
        <div className="col" style={{ gap: 8 }}>
          <p className="small" style={{ whiteSpace: 'pre-wrap' }}>{data.description}</p>
          <button className="btn btn-ghost btn-sm" style={{ alignSelf: 'flex-start' }} onClick={() => onCopy(data.description)}>
            <Icon name="copy" size={14} /> Copiar
          </button>
        </div>
      )}

      {data.text && (
        <div className="col" style={{ gap: 8 }}>
          <p className="small" style={{ whiteSpace: 'pre-wrap' }}>{data.text}</p>
          <button className="btn btn-ghost btn-sm" style={{ alignSelf: 'flex-start' }} onClick={() => onCopy(data.text)}>
            <Icon name="copy" size={14} /> Copiar
          </button>
        </div>
      )}

      {hashtags.length > 0 && (
        <div className="col" style={{ gap: 8 }}>
          <div className="row wrap" style={{ gap: 6 }}>
            {hashtags.map((h) => (
              <span className="badge violet" key={h}>
                {h}
              </span>
            ))}
          </div>
          <button className="btn btn-ghost btn-sm" style={{ alignSelf: 'flex-start' }} onClick={() => onCopy(hashtags.join(' '))}>
            <Icon name="copy" size={14} /> Copiar hashtags
          </button>
        </div>
      )}

      {hooks.length > 0 && (
        <div className="col" style={{ gap: 8 }}>
          {hooks.map((h, i) => (
            <div className="suggestion" key={i}>
              <span className="score" style={{ fontSize: 13 }}>{i + 1}</span>
              <span style={{ fontSize: 13 }}>{h}</span>
              <button className="btn btn-icon btn-subtle" style={{ marginLeft: 'auto' }} onClick={() => onCopy(h)} aria-label="Copiar">
                <Icon name="copy" size={14} />
              </button>
            </div>
          ))}
        </div>
      )}

      {clips.length > 0 && (
        <div className="col" style={{ gap: 8 }}>
          {clips.map((c, i) => (
            <div className="suggestion" key={i}>
              <span className="score">{Math.round(Number(c.score) || 0)}</span>
              <div className="col" style={{ gap: 3 }}>
                <span style={{ fontSize: 13, fontWeight: 600 }}>{c.title}</span>
                <span className="tiny dim">
                  {Math.round(c.start)}s – {Math.round(c.end)}s • {c.reason}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}

      {!items.length && !data.description && !data.text && !hashtags.length && !hooks.length && !clips.length && (
        <div className="col" style={{ gap: 8 }}>
          <p className="small" style={{ whiteSpace: 'pre-wrap' }}>{result.text}</p>
          <button className="btn btn-ghost btn-sm" style={{ alignSelf: 'flex-start' }} onClick={() => onCopy(result.text)}>
            <Icon name="copy" size={14} /> Copiar
          </button>
        </div>
      )}

      <div className="row wrap" style={{ gap: 10 }}>
        <span className="tiny dim">Tokens: {result.usage?.tokensIn || 0} in / {result.usage?.tokensOut || 0} out</span>
        <span className="tiny dim">•</span>
        <span className="tiny dim">Custo: {formatUsd(result.usage?.costMicros || 0)}</span>
      </div>
    </div>
  )
}
