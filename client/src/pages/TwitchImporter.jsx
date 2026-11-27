import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import Icon from '../components/Icon'
import { Empty, Field, PageLoader, useToast } from '../components/ui'
import { api } from '../lib/api'
import { formatDate, formatDuration } from '../lib/format'

export default function TwitchImporter() {
  const toast = useToast()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const [status, setStatus] = useState(null)
  const [channel, setChannel] = useState('')
  const [result, setResult] = useState(null)
  const [loading, setLoading] = useState(false)
  const [importing, setImporting] = useState('')
  const [error, setError] = useState('')

  const loadStatus = () =>
    api
      .get('/twitch/status')
      .then(setStatus)
      .catch((e) => setError(e.message))

  useEffect(() => {
    loadStatus()
  }, [])

  useEffect(() => {
    const flag = params.get('twitch')
    if (flag === 'conectado') toast.ok('Conta da Twitch conectada com sucesso.')
    if (flag && flag !== 'conectado') toast.error('Não foi possível concluir a conexão com a Twitch.')
  }, [params, toast])

  const connect = () => {
    window.location.href = '/api/twitch/connect'
  }

  const disconnect = async () => {
    try {
      await api.post('/twitch/disconnect')
      setResult(null)
      await loadStatus()
      toast.ok('Conta da Twitch desconectada.')
    } catch (e) {
      toast.error(e.message)
    }
  }

  const search = async (e) => {
    e.preventDefault()
    setError('')
    setResult(null)
    if (!channel.trim()) return setError('Informe o nome ou a URL do canal.')
    setLoading(true)
    try {
      const ch = await api.get(`/twitch/channels?login=${encodeURIComponent(channel.trim())}`)
      const vods = await api.get(`/twitch/vods?login=${encodeURIComponent(channel.trim())}`)
      setResult({ channel: ch.channel, vods: vods.vods, cached: vods.cached })
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  const importVod = async (vod) => {
    setImporting(vod.id)
    try {
      const data = await api.post('/twitch/import', { twitchVideoId: vod.id })
      toast.ok('VOD importado! Agora escolha os trechos.')
      navigate(`/gerador?project=${data.projectId}`)
    } catch (err) {
      toast.error(err.message)
    } finally {
      setImporting('')
    }
  }

  if (!status) return error ? <Empty icon="alert" title="Erro ao consultar a Twitch" text={error} /> : <PageLoader />

  return (
    <>
      <div className="card fade-up">
        <div className="between wrap" style={{ gap: 16 }}>
          <div className="row" style={{ gap: 14 }}>
            <span className="stat-ico" style={{ width: 44, height: 44, background: 'rgba(145,70,255,.18)', color: '#c4b5fd' }}>
              <Icon name="tv" size={20} />
            </span>
            <div className="col" style={{ gap: 3 }}>
              <span style={{ fontWeight: 600 }}>Conexão com a Twitch</span>
              <span className="small muted">
                {!status.enabled
                  ? 'Integração não configurada neste ambiente (faltam as credenciais do app Twitch).'
                  : status.connected
                    ? `Conectada como ${status.account?.displayName || status.account?.login}`
                    : 'Nenhuma conta conectada.'}
              </span>
            </div>
          </div>
          <div className="row" style={{ gap: 8 }}>
            {status.connected ? (
              <>
                <span className="badge green">
                  <span className="dot" /> Conectada
                </span>
                <button className="btn btn-subtle btn-sm" onClick={disconnect}>
                  Desconectar
                </button>
              </>
            ) : (
              <button className="btn btn-primary btn-sm" onClick={connect} disabled={!status.enabled}>
                <Icon name="plug" size={15} /> Conectar conta Twitch
              </button>
            )}
          </div>
        </div>
        {!status.enabled && (
          <div className="card flat" style={{ marginTop: 14, borderColor: 'rgba(251,191,36,.3)', background: 'rgba(251,191,36,.06)' }}>
            <p className="small">
              <strong>Dependência externa:</strong> para a integração oficial funcionar, o ambiente precisa das
              variáveis <code>TWITCH_CLIENT_ID</code> e <code>TWITCH_CLIENT_SECRET</code>, e a URL de callback{' '}
              <code>/api/twitch/callback</code> registrada no console de desenvolvedores da Twitch.
            </p>
          </div>
        )}
      </div>

      <div className="card">
        <div className="card-head">
          <span className="card-title">
            <Icon name="search" size={16} /> Buscar canal
          </span>
          <span className="badge">Sob demanda</span>
        </div>
        <form className="row wrap" style={{ gap: 10, alignItems: 'flex-end' }} onSubmit={search}>
          <div style={{ flex: 1, minWidth: 220 }}>
            <Field label="Nome ou URL do canal" hint="Ex.: cellbit ou https://twitch.tv/cellbit">
              <input
                className="input"
                placeholder="canal da twitch"
                value={channel}
                onChange={(e) => setChannel(e.target.value)}
              />
            </Field>
          </div>
          <button className="btn btn-primary" disabled={loading || !status.enabled}>
            {loading ? <span className="spinner" /> : <Icon name="search" size={16} />} Buscar VODs
          </button>
        </form>
        {error && <p className="error-text" style={{ marginTop: 10 }}>{error}</p>}
        <p className="hint" style={{ marginTop: 10 }}>
          A busca consulta a API oficial da Twitch apenas quando você clica. Resultados ficam em cache por 5 minutos.
        </p>
      </div>

      {result && (
        <div className="card">
          <div className="card-head">
            <div className="row" style={{ gap: 12 }}>
              {result.channel.avatar && (
                <img src={result.channel.avatar} alt="" width={38} height={38} style={{ borderRadius: '50%' }} />
              )}
              <div className="col" style={{ gap: 0 }}>
                <span style={{ fontWeight: 600 }}>{result.channel.displayName}</span>
                <span className="tiny dim">twitch.tv/{result.channel.login}</span>
              </div>
            </div>
            <span className="badge blue">
              {result.vods.length} VOD{result.vods.length === 1 ? '' : 's'} {result.cached ? '• cache' : ''}
            </span>
          </div>

          {result.vods.length === 0 ? (
            <Empty
              icon="tv"
              title="Nenhum VOD disponível"
              text="A Twitch mantém VODs por tempo limitado. Lives antigas podem já ter expirado."
            />
          ) : (
            <div className="vod-grid">
              {result.vods.map((vod) => (
                <div className="vod-card" key={vod.id}>
                  <div className="thumb">
                    {vod.thumbnailUrl ? <img src={vod.thumbnailUrl} alt="" loading="lazy" /> : <div className="thumb-fallback"><Icon name="film" /></div>}
                    <span className="thumb-time">{formatDuration(vod.durationSeconds)}</span>
                  </div>
                  <span className="title">{vod.title}</span>
                  <div className="meta" style={{ display: 'flex', gap: 8, fontSize: 11.5, color: 'var(--ink-3)', flexWrap: 'wrap' }}>
                    <span>{formatDate(vod.createdAt)}</span>
                    <span>•</span>
                    <span>{Number(vod.views || 0).toLocaleString('pt-BR')} views</span>
                  </div>
                  <div className="row" style={{ gap: 6 }}>
                    <button className="btn btn-primary btn-sm" style={{ flex: 1 }} onClick={() => importVod(vod)} disabled={importing === vod.id}>
                      {importing === vod.id ? <span className="spinner" /> : <Icon name="download" size={14} />} Importar
                    </button>
                    <a href={vod.url} target="_blank" rel="noreferrer" className="btn btn-subtle btn-sm" title="Abrir na Twitch">
                      <Icon name="external" size={14} />
                    </a>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="card flat">
        <p className="small muted">
          <strong>Sobre a importação:</strong> o ClipForge salva os metadados do VOD (título, duração, miniatura e link
          oficial) no seu projeto. O vídeo continua hospedado na Twitch e é reproduzido pelo player oficial. Para
          exportar um arquivo final com o vídeo, envie um arquivo próprio no gerador — assim você mantém os direitos e a
          qualidade.
        </p>
      </div>
    </>
  )
}
