import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import Icon from '../components/Icon'
import { CostConfirm, Empty, Field, PageLoader, Seg, useToast } from '../components/ui'
import { api } from '../lib/api'
import { useAuth } from '../lib/auth'
import { ASPECTS, formatDuration, timeAgo } from '../lib/format'

const PRESETS = [15, 30, 45, 60]

function readVideoDuration(file) {
  return new Promise((resolve) => {
    const el = document.createElement('video')
    el.preload = 'metadata'
    el.onloadedmetadata = () => {
      resolve(Math.round(el.duration || 0))
      URL.revokeObjectURL(el.src)
    }
    el.onerror = () => resolve(0)
    el.src = URL.createObjectURL(file)
  })
}

function Stage({ video }) {
  const host = typeof window !== 'undefined' ? window.location.hostname : ''
  if (!video) {
    return (
      <div className="stage-box">
        <div className="stage" data-ar="16:9" style={{ width: '100%' }}>
          <div className="stage-empty">
            <div className="col" style={{ gap: 8, alignItems: 'center' }}>
              <Icon name="film" size={22} />
              <span>Selecione ou envie um vídeo para começar</span>
            </div>
          </div>
        </div>
      </div>
    )
  }
  return (
    <div className="stage-box">
      <div className="stage" data-ar="16:9" style={{ width: '100%' }}>
        <span className="stage-tag">{video.source === 'twitch' ? 'Twitch' : 'Enviado'}</span>
        {video.source === 'twitch' && video.twitchVideoId ? (
          <iframe
            title="Player da Twitch"
            src={`https://player.twitch.tv/?video=${video.twitchVideoId}&parent=${host}&autoplay=false`}
            allowFullScreen
          />
        ) : (
          <video src={`/api/media/${video.id}`} controls preload="metadata" playsInline />
        )}
      </div>
    </div>
  )
}

export default function ClipGenerator() {
  const { settings } = useAuth()
  const toast = useToast()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const projectId = params.get('project')

  const [projects, setProjects] = useState(null)
  const [detail, setDetail] = useState(null)
  const [error, setError] = useState('')

  const [upload, setUpload] = useState({ file: null, title: '', busy: false, progress: '' })
  const fileRef = useRef(null)

  const [form, setForm] = useState({ title: '', start: 0, end: 30, aspect: settings?.defaultAspect || '9:16' })
  const [creating, setCreating] = useState(false)

  const [transcript, setTranscript] = useState('')
  const [suggestions, setSuggestions] = useState(null)
  const [aiPending, setAiPending] = useState(false)
  const [aiBusy, setAiBusy] = useState(false)

  useEffect(() => {
    api
      .get('/projects')
      .then((d) => setProjects(d.projects))
      .catch((e) => setError(e.message))
  }, [])

  useEffect(() => {
    if (!projectId) {
      setDetail(null)
      return
    }
    api
      .get(`/projects/${projectId}`)
      .then((d) => {
        setDetail(d)
        setForm((f) => ({
          ...f,
          title: f.title || `Corte — ${d.project.name}`.slice(0, 80),
          start: 0,
          end: Math.min(30, d.video?.duration_seconds || 30),
        }))
      })
      .catch((e) => setError(e.message))
  }, [projectId])

  const duration = detail?.video?.duration_seconds || 0
  const clips = detail?.clips || []

  const setPreset = (secs) => {
    const start = Math.min(form.start, Math.max(0, duration - 1))
    const end = Math.min(duration || start + secs, start + secs)
    setForm((f) => ({ ...f, start, end }))
  }

  const onUpload = async (e) => {
    e.preventDefault()
    if (!upload.file) return toast.error('Selecione um arquivo de vídeo.')
    setUpload((u) => ({ ...u, busy: true, progress: 'Lendo o vídeo…' }))
    try {
      const dur = await readVideoDuration(upload.file)
      const fd = new FormData()
      fd.append('file', upload.file)
      fd.append('title', upload.title || upload.file.name)
      fd.append('projectName', upload.title || upload.file.name)
      fd.append('duration', String(dur))
      setUpload((u) => ({ ...u, progress: 'Enviando…' }))
      const data = await api.upload('/videos/upload', fd)
      toast.ok('Vídeo enviado! Agora escolha os trechos.')
      setUpload({ file: null, title: '', busy: false, progress: '' })
      if (fileRef.current) fileRef.current.value = ''
      setParams({ project: data.projectId })
    } catch (err) {
      toast.error(err.message)
      setUpload((u) => ({ ...u, busy: false, progress: '' }))
    }
  }

  const createClip = async () => {
    if (!detail?.video) return
    if (form.end <= form.start) return toast.error('O fim precisa ser depois do início.')
    setCreating(true)
    try {
      const data = await api.post('/clips', {
        videoId: detail.video.id,
        title: form.title || 'Novo corte',
        start: form.start,
        end: form.end,
        aspect: form.aspect,
      })
      toast.ok('Corte criado. Abrindo o editor…')
      navigate(`/editor/${data.clip.id}`)
    } catch (err) {
      toast.error(err.message)
    } finally {
      setCreating(false)
    }
  }

  const askAi = () => {
    if (!transcript.trim()) {
      return toast.error('Cole a transcrição ou descreva os momentos para a IA analisar.')
    }
    setAiPending(true)
  }

  const runAi = async () => {
    setAiBusy(true)
    try {
      const data = await api.post('/ai/generate', {
        kind: 'clip_suggestions',
        input: { transcript, duration, count: 5 },
        confirm: true,
      })
      setSuggestions(data.data?.clips || [])
      setAiPending(false)
      if (!data.data?.clips?.length) toast.error('A IA não retornou cortes válidos. Tente com mais contexto.')
    } catch (err) {
      toast.error(err.message)
    } finally {
      setAiBusy(false)
    }
  }

  const useSuggestion = (s) => {
    const start = Math.max(0, Math.min(Number(s.start) || 0, duration - 1))
    const end = Math.min(duration || start + 30, Math.max(start + 5, Number(s.end) || start + 30))
    setForm((f) => ({ ...f, title: s.title || f.title, start, end }))
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const orderedProjects = useMemo(() => projects || [], [projects])

  if (!projects) return error ? <Empty icon="alert" title="Erro ao carregar projetos" text={error} /> : <PageLoader />

  return (
    <>
      <div className="grid-main wide">
        <div className="col" style={{ gap: 16 }}>
          {detail ? (
            <>
              <Stage video={detail.video} />
              <div className="card">
                <div className="between wrap" style={{ gap: 10 }}>
                  <div className="col" style={{ gap: 2, minWidth: 0 }}>
                    <span style={{ fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {detail.project.name}
                    </span>
                    <span className="tiny dim">
                      {detail.video ? `${formatDuration(duration)} • ${detail.video.source === 'twitch' ? 'VOD da Twitch' : 'arquivo enviado'}` : 'Sem vídeo'}
                    </span>
                  </div>
                  <button className="btn btn-subtle btn-sm" onClick={() => setParams({})}>
                    <Icon name="folder" size={14} /> Trocar projeto
                  </button>
                </div>
              </div>

              {detail.video && (
                <div className="card">
                  <div className="card-head">
                    <span className="card-title">
                      <Icon name="scissors" size={16} /> Marcar novo corte
                    </span>
                    <span className="badge violet">{formatDuration(Math.max(0, form.end - form.start))}</span>
                  </div>

                  <div className="col" style={{ gap: 14 }}>
                    <Field label="Título do corte">
                      <input className="input" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
                    </Field>

                    <div className="row wrap" style={{ gap: 8 }}>
                      <span className="small dim" style={{ marginRight: 4 }}>
                        Duração rápida:
                      </span>
                      {PRESETS.map((p) => (
                        <button key={p} className="btn btn-subtle btn-sm" onClick={() => setPreset(p)} disabled={duration < p}>
                          {p}s
                        </button>
                      ))}
                    </div>

                    <div className="grid-2">
                      <Field label={`Início — ${formatDuration(form.start)}`}>
                        <input
                          className="range"
                          type="range"
                          min={0}
                          max={Math.max(1, duration - 1)}
                          step={0.5}
                          value={form.start}
                          onChange={(e) => {
                            const start = Number(e.target.value)
                            setForm((f) => ({ ...f, start, end: Math.max(start + 3, Math.min(f.end, duration)) }))
                          }}
                        />
                      </Field>
                      <Field label={`Fim — ${formatDuration(form.end)}`}>
                        <input
                          className="range"
                          type="range"
                          min={1}
                          max={duration || 60}
                          step={0.5}
                          value={form.end}
                          onChange={(e) => setForm((f) => ({ ...f, end: Math.max(Number(e.target.value), f.start + 1) }))}
                        />
                      </Field>
                    </div>

                    <div className="between wrap" style={{ gap: 10 }}>
                      <Seg options={ASPECTS.map((a) => ({ id: a.id, label: a.label }))} value={form.aspect} onChange={(aspect) => setForm({ ...form, aspect })} />
                      <button className="btn btn-primary" onClick={createClip} disabled={creating}>
                        {creating ? <span className="spinner" /> : <Icon name="plus" size={16} />} Criar corte
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {clips.length > 0 && (
                <div className="card">
                  <div className="card-head">
                    <span className="card-title">
                      <Icon name="layers" size={16} /> Cortes deste projeto
                    </span>
                    <span className="badge">{clips.length}</span>
                  </div>
                  <div className="list">
                    {clips.map((c) => (
                      <div className="list-item" key={c.id}>
                        <span className="list-ico">
                          <Icon name="scissors" size={14} />
                        </span>
                        <span className="col" style={{ gap: 0, minWidth: 0 }}>
                          <span style={{ fontSize: 13.5, fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {c.title}
                          </span>
                          <span className="tiny dim">
                            {formatDuration(c.start)} – {formatDuration(c.end)} • {c.aspect}
                          </span>
                        </span>
                        <Link to={`/editor/${c.id}`} className="btn btn-subtle btn-sm" style={{ marginLeft: 'auto' }}>
                          <Icon name="edit" size={14} /> Editar
                        </Link>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="card">
              <div className="card-head">
                <span className="card-title">
                  <Icon name="upload" size={16} /> Enviar vídeo
                </span>
                <span className="badge">Próprio ou autorizado</span>
              </div>
              <form className="col" style={{ gap: 14 }} onSubmit={onUpload}>
                <Field label="Arquivo de vídeo" hint="MP4, MOV ou WebM. O arquivo fica privado na sua conta.">
                  <input
                    ref={fileRef}
                    className="input"
                    type="file"
                    accept="video/*"
                    onChange={(e) => setUpload((u) => ({ ...u, file: e.target.files?.[0] || null }))}
                  />
                </Field>
                <Field label="Nome do projeto" hint="Se vazio, usamos o nome do arquivo.">
                  <input
                    className="input"
                    placeholder="Ex.: Live de sexta — melhores momentos"
                    value={upload.title}
                    onChange={(e) => setUpload((u) => ({ ...u, title: e.target.value }))}
                  />
                </Field>
                <button className="btn btn-primary" disabled={upload.busy}>
                  {upload.busy ? <span className="spinner" /> : <Icon name="upload" size={16} />}
                  {upload.busy ? upload.progress || 'Enviando…' : 'Enviar vídeo'}
                </button>
                <p className="hint">
                  O vídeo é armazenado no servidor do app e servido apenas para você (rota autenticada).
                </p>
              </form>
            </div>
          )}
        </div>

        <div className="col" style={{ gap: 16 }}>
          {!projectId && (
            <div className="card">
              <div className="card-head">
                <span className="card-title">
                  <Icon name="folder" size={16} /> Escolher projeto
                </span>
              </div>
              {orderedProjects.length === 0 ? (
                <Empty icon="upload" title="Nenhum projeto" text="Envie um vídeo ao lado ou importe um VOD da Twitch." />
              ) : (
                <div className="col" style={{ gap: 8 }}>
                  {orderedProjects.map((p) => (
                    <button
                      key={p.id}
                      className="list-item"
                      style={{ background: 'none', border: 0, borderBottom: '1px solid var(--line)', textAlign: 'left', cursor: 'pointer', width: '100%' }}
                      onClick={() => setParams({ project: p.id })}
                    >
                      <span className="list-ico">
                        <Icon name={p.source === 'twitch' ? 'tv' : 'film'} size={14} />
                      </span>
                      <span className="col" style={{ gap: 0, minWidth: 0 }}>
                        <span style={{ fontSize: 13.5, fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {p.name}
                        </span>
                        <span className="tiny dim">
                          {formatDuration(p.durationSeconds)} • {p.clipCount} cortes • {timeAgo(p.updatedAt)}
                        </span>
                      </span>
                      <Icon name="chevron-right" size={15} />
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="card">
            <div className="card-head">
              <span className="card-title">
                <Icon name="sparkles" size={16} /> Sugestões com IA
              </span>
              <span className="badge amber">Opcional</span>
            </div>
            <div className="col" style={{ gap: 12 }}>
              <Field
                label="Transcrição ou descrição dos momentos"
                hint="A IA não adivinha o conteúdo: cole a transcrição (ou o resumo) do vídeo."
              >
                <textarea
                  className="textarea"
                  style={{ minHeight: 120 }}
                  placeholder="Ex.: aos 12:30 o streamer reage a um clutch, aos 24:10 começa uma discussão engraçada…"
                  value={transcript}
                  onChange={(e) => setTranscript(e.target.value)}
                />
              </Field>
              <button className="btn btn-ghost" onClick={askAi} disabled={!detail?.video}>
                <Icon name="sparkles" size={16} /> Sugerir cortes
              </button>
              {!detail?.video && <p className="hint">Escolha um projeto primeiro.</p>}

              {suggestions && (
                <div className="col" style={{ gap: 10 }}>
                  {suggestions.length === 0 && <p className="small muted">Nenhuma sugestão retornada.</p>}
                  {suggestions.map((s, i) => (
                    <div className="suggestion" key={i}>
                      <span className="score">{Math.round(Number(s.score) || 0)}</span>
                      <div className="col" style={{ gap: 4, minWidth: 0 }}>
                        <span style={{ fontSize: 13, fontWeight: 600 }}>{s.title}</span>
                        <span className="tiny dim">
                          {formatDuration(s.start)} – {formatDuration(s.end)} • {s.reason}
                        </span>
                        {s.hook && <span className="tiny" style={{ color: 'var(--violet-bright)' }}>Gancho: {s.hook}</span>}
                        <button className="btn btn-subtle btn-sm" style={{ alignSelf: 'flex-start', marginTop: 4 }} onClick={() => useSuggestion(s)}>
                          Usar este trecho
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="card flat">
            <div className="row" style={{ gap: 8, alignItems: 'flex-start' }}>
              <Icon name="info" size={15} />
              <p className="tiny muted">
                Nenhuma IA roda automaticamente. Cada sugestão é uma chamada paga no seu provedor e consome 1 crédito.
              </p>
            </div>
          </div>
        </div>
      </div>

      <CostConfirm
        open={aiPending}
        title="Sugerir cortes com IA?"
        description="Vamos enviar a transcrição para o seu provedor de IA."
        rows={[
          { label: 'Provedor', value: settings?.defaultProvider === 'anthropic' ? 'Anthropic Claude' : 'OpenAI' },
          { label: 'Créditos', value: '1 crédito de IA' },
          { label: 'Modo econômico', value: settings?.economyMode ? 'Ativo' : 'Desativado' },
        ]}
        busy={aiBusy}
        confirmLabel="Executar análise"
        onCancel={() => setAiPending(false)}
        onConfirm={runAi}
      />
    </>
  )
}
