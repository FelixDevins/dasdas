import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import Icon from '../components/Icon'
import Timeline from '../components/Timeline'
import VideoStage from '../components/VideoStage'
import { CostConfirm, Empty, Field, Modal, PageLoader, Seg, Switch, useToast } from '../components/ui'
import { api } from '../lib/api'
import { useAuth } from '../lib/auth'
import { downloadBlob, exportClip, pickMimeType } from '../lib/exporter'
import { ASPECTS, formatDuration } from '../lib/format'

const FONTS = ['Inter', 'Space Grotesk', 'Arial', 'Georgia', 'Verdana']
const ANIMATIONS = [
  { id: 'none', label: 'Nenhuma' },
  { id: 'fade', label: 'Fade' },
  { id: 'pop', label: 'Pop' },
  { id: 'karaoke', label: 'Karaokê' },
  { id: 'punch', label: 'Impacto' },
]

const clamp = (v, min, max) => Math.min(max, Math.max(min, Number(v)))

function sanitizeStyle(patch) {
  const out = {}
  const num = (key, min, max) => {
    if (patch[key] !== undefined && Number.isFinite(Number(patch[key]))) out[key] = clamp(patch[key], min, max)
  }
  num('fontSize', 16, 110)
  num('outlineWidth', 0, 12)
  num('backgroundOpacity', 0, 1)
  if (typeof patch.fontFamily === 'string') out.fontFamily = patch.fontFamily.slice(0, 40)
  for (const key of ['color', 'highlightColor', 'outlineColor']) {
    if (typeof patch[key] === 'string' && /^#[0-9a-fA-F]{6}$/.test(patch[key])) out[key] = patch[key]
  }
  if (['top', 'middle', 'bottom'].includes(patch.position)) out.position = patch.position
  if (['none', 'fade', 'pop', 'karaoke', 'punch'].includes(patch.animation)) out.animation = patch.animation
  for (const key of ['shadow', 'background', 'uppercase', 'highlight']) {
    if (typeof patch[key] === 'boolean') out[key] = patch[key]
  }
  return out
}

export default function Editor() {
  const { clipId } = useParams()
  const toast = useToast()
  const { settings } = useAuth()
  const videoRef = useRef(null)

  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [form, setForm] = useState(null)
  const [cues, setCues] = useState([])
  const [style, setStyle] = useState(null)
  const [template, setTemplate] = useState('viral')
  const [templates, setTemplates] = useState([])
  const [tab, setTab] = useState('corte')
  const [dirty, setDirty] = useState(false)
  const [saving, setSaving] = useState(false)
  const [currentTime, setCurrentTime] = useState(0)

  const [exportOpen, setExportOpen] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [progress, setProgress] = useState(0)

  const [instruction, setInstruction] = useState('')
  const [aiPending, setAiPending] = useState(false)
  const [aiBusy, setAiBusy] = useState(false)
  const [proposal, setProposal] = useState(null)

  const [transcribePending, setTranscribePending] = useState(false)
  const [transcribeBusy, setTranscribeBusy] = useState(false)

  const load = () =>
    api
      .get(`/clips/${clipId}`)
      .then((d) => {
        setData(d)
        setForm({
          title: d.clip.title,
          start: d.clip.start,
          end: d.clip.end,
          aspect: d.clip.aspect,
          zoom: d.clip.zoom,
          volume: d.clip.volume,
        })
        setCues(d.subtitles.cues)
        setStyle(d.subtitles.style)
        setTemplate(d.subtitles.template)
        setDirty(false)
      })
      .catch((e) => setError(e.message))

  useEffect(() => {
    load()
    api
      .get('/clips/templates')
      .then((d) => setTemplates(d.templates))
      .catch(() => {})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clipId])

  const duration = data?.video?.duration_seconds || 0
  const local = Boolean(data?.video?.file_path)
  const isTwitch = data?.video?.source === 'twitch'

  const update = (patch) => {
    setForm((f) => ({ ...f, ...patch }))
    setDirty(true)
  }
  const updateStyle = (patch) => {
    setStyle((s) => ({ ...s, ...patch }))
    setDirty(true)
  }

  const applyTemplate = (id) => {
    const found = templates.find((t) => t.id === id)
    setTemplate(id)
    if (found) setStyle((s) => ({ ...s, ...found.style }))
    setDirty(true)
  }

  const save = async () => {
    setSaving(true)
    try {
      await api.patch(`/clips/${clipId}`, form)
      await api.put(`/clips/${clipId}/subtitles`, { cues, style, template })
      setDirty(false)
      toast.ok('Alterações salvas.')
    } catch (err) {
      toast.error(err.message)
    } finally {
      setSaving(false)
    }
  }

  const runExport = async () => {
    if (!videoRef.current) return toast.error('Vídeo não carregado.')
    setExporting(true)
    setProgress(0)
    try {
      const { blob, extension } = await exportClip({
        video: videoRef.current,
        clip: form,
        cues,
        style,
        onProgress: setProgress,
      })
      const safeName = (form.title || 'clip').replace(/[^\w\-À-ÿ ]+/g, '').trim().replace(/\s+/g, '-').toLowerCase()
      downloadBlob(blob, `${safeName || 'clip'}-${form.aspect.replace(':', 'x')}.${extension}`)
      await api.post(`/clips/${clipId}/export`, { format: extension })
      toast.ok(`Exportação concluída (${extension.toUpperCase()}). Arquivo baixado.`)
      setExportOpen(false)
    } catch (err) {
      toast.error(`Falha na exportação: ${err.message}`)
    } finally {
      setExporting(false)
      setProgress(0)
    }
  }

  const askAi = () => {
    if (instruction.trim().length < 3) return toast.error('Descreva o que você quer alterar.')
    setAiPending(true)
  }

  const runAi = async () => {
    setAiBusy(true)
    try {
      const res = await api.post('/ai/edit-assistant', { clipId, instruction, confirm: true })
      setProposal(res)
      setAiPending(false)
    } catch (err) {
      toast.error(err.message)
    } finally {
      setAiBusy(false)
    }
  }

  const applyProposal = () => {
    const p = proposal?.patch || {}
    setForm((f) => ({
      ...f,
      title: typeof p.title === 'string' && p.title.trim() ? p.title.slice(0, 160) : f.title,
      aspect: ASPECTS.some((a) => a.id === p.aspect) ? p.aspect : f.aspect,
      zoom: p.zoom !== undefined ? clamp(p.zoom, 1, 2) : f.zoom,
      volume: p.volume !== undefined ? clamp(p.volume, 0, 1) : f.volume,
      start: p.start !== undefined ? clamp(p.start, 0, f.end - 1) : f.start,
      end: p.end !== undefined ? clamp(p.end, f.start + 1, duration || f.end) : f.end,
    }))
    if (p.style && typeof p.style === 'object') {
      setStyle((s) => ({ ...s, ...sanitizeStyle(p.style) }))
      if (['viral', 'neon', 'clean', 'podcast', 'gaming', 'reels'].includes(p.style.template)) setTemplate(p.style.template)
    }
    setDirty(true)
    setProposal(null)
    setInstruction('')
    toast.ok('Alterações aplicadas. Revise e clique em Salvar.')
  }

  const runTranscribe = async () => {
    setTranscribeBusy(true)
    try {
      const res = await api.post('/ai/transcribe', { videoId: data.video.id, clipId, confirm: true })
      setTranscribePending(false)
      await load()
      toast.ok(`Transcrição concluída: ${res.cues?.length || 0} trechos.`)
    } catch (err) {
      toast.error(err.message)
    } finally {
      setTranscribeBusy(false)
    }
  }

  const addCue = () => {
    const localTime = Math.max(0, currentTime - form.start)
    setCues((list) => [...list, { start: Math.round(localTime * 10) / 10, end: Math.round((localTime + 2.5) * 10) / 10, text: 'Nova legenda' }])
    setDirty(true)
  }

  const patchCue = (index, patch) => {
    setCues((list) => list.map((c, i) => (i === index ? { ...c, ...patch } : c)))
    setDirty(true)
  }
  const removeCue = (index) => {
    setCues((list) => list.filter((_, i) => i !== index))
    setDirty(true)
  }

  const activeCueIndex = useMemo(() => {
    const localTime = Math.max(0, currentTime - (form?.start || 0))
    return cues.findIndex((c) => localTime >= c.start && localTime <= c.end)
  }, [cues, currentTime, form?.start])

  if (error) return <Empty icon="alert" title="Corte não encontrado" text={error} action={<Link to="/biblioteca" className="btn btn-ghost btn-sm">Voltar à biblioteca</Link>} />
  if (!data || !form || !style) return <PageLoader label="Abrindo o editor…" />

  return (
    <>
      <div className="between wrap" style={{ gap: 12 }}>
        <div className="row wrap" style={{ gap: 10 }}>
          <Link to={`/gerador?project=${data.clip.projectId}`} className="btn btn-subtle btn-sm">
            <Icon name="chevron-right" size={14} style={{ transform: 'rotate(180deg)' }} /> Projeto
          </Link>
          <span className="badge violet">{data.project?.name}</span>
          <span className="badge">{formatDuration(form.end - form.start)}</span>
          {dirty && <span className="badge amber">Alterações não salvas</span>}
        </div>
        <div className="row" style={{ gap: 8 }}>
          <button className="btn btn-ghost btn-sm" onClick={save} disabled={saving || !dirty}>
            {saving ? <span className="spinner" /> : <Icon name="check" size={15} />} Salvar
          </button>
          <button className="btn btn-primary btn-sm" onClick={() => setExportOpen(true)} disabled={!local}>
            <Icon name="download" size={15} /> Exportar
          </button>
        </div>
      </div>

      <div className="editor-grid">
        <div className="col" style={{ gap: 14 }}>
          {local ? (
            <VideoStage
              src={`/api/media/${data.video.id}`}
              clip={form}
              subtitles={{ cues, style }}
              videoRef={videoRef}
              onTime={setCurrentTime}
            />
          ) : (
            <div className="card">
              <div className="between" style={{ marginBottom: 10 }}>
                <span className="card-title">
                  <Icon name="tv" size={16} /> Player oficial da Twitch
                </span>
                {data.video?.playback_url && (
                  <a className="btn btn-subtle btn-sm" href={data.video.playback_url} target="_blank" rel="noreferrer">
                    <Icon name="external" size={14} /> Abrir VOD
                  </a>
                )}
              </div>
              <div className="stage" data-ar="16:9" style={{ width: '100%' }}>
                <iframe
                  title="VOD da Twitch"
                  src={`https://player.twitch.tv/?video=${data.video?.twitchVideoId}&parent=${window.location.hostname}&autoplay=false`}
                  allowFullScreen
                />
              </div>
              <p className="hint" style={{ marginTop: 10 }}>
                A prévia com legendas e a exportação de arquivo exigem um vídeo enviado por você. VODs da Twitch ficam
                no player oficial e não podem ser baixados pela API.
              </p>
            </div>
          )}

          <div className="card">
            <Timeline
              duration={duration}
              start={form.start}
              end={form.end}
              current={currentTime}
              onChange={(patch) => update(patch)}
              onSeek={(t) => {
                if (videoRef.current) {
                  videoRef.current.currentTime = t
                  setCurrentTime(t)
                }
              }}
            />
          </div>
        </div>

        <div className="col" style={{ gap: 14 }}>
          <div className="card">
            <div className="tabs" style={{ marginBottom: 14 }}>
              <button className={`tab ${tab === 'corte' ? 'on' : ''}`} onClick={() => setTab('corte')}>
                Corte
              </button>
              <button className={`tab ${tab === 'legendas' ? 'on' : ''}`} onClick={() => setTab('legendas')}>
                Legendas
              </button>
              <button className={`tab ${tab === 'assistente' ? 'on' : ''}`} onClick={() => setTab('assistente')}>
                Assistente
              </button>
            </div>

            {tab === 'corte' && (
              <div className="col" style={{ gap: 14 }}>
                <Field label="Título">
                  <input className="input" value={form.title} onChange={(e) => update({ title: e.target.value })} />
                </Field>
                <Field label="Formato">
                  <Seg options={ASPECTS.map((a) => ({ id: a.id, label: a.label }))} value={form.aspect} onChange={(aspect) => update({ aspect })} />
                </Field>
                <div className="grid-2">
                  <Field label="Início (s)">
                    <input
                      className="input mono"
                      type="number"
                      step="0.5"
                      min="0"
                      max={Math.max(0, form.end - 1)}
                      value={Number(form.start.toFixed(1))}
                      onChange={(e) => update({ start: clamp(e.target.value, 0, form.end - 1) })}
                    />
                  </Field>
                  <Field label="Fim (s)">
                    <input
                      className="input mono"
                      type="number"
                      step="0.5"
                      min={form.start + 1}
                      max={duration || 600}
                      value={Number(form.end.toFixed(1))}
                      onChange={(e) => update({ end: clamp(e.target.value, form.start + 1, duration || 600) })}
                    />
                  </Field>
                </div>
                <Field label={`Zoom — ${form.zoom.toFixed(2)}x`}>
                  <input className="range" type="range" min="1" max="2" step="0.01" value={form.zoom} onChange={(e) => update({ zoom: Number(e.target.value) })} />
                </Field>
                <Field label={`Áudio — ${Math.round(form.volume * 100)}%`}>
                  <input className="range" type="range" min="0" max="1" step="0.01" value={form.volume} onChange={(e) => update({ volume: Number(e.target.value) })} />
                </Field>
              </div>
            )}

            {tab === 'legendas' && (
              <div className="col" style={{ gap: 14 }}>
                <Field label="Estilo viral" hint="Aplica um conjunto completo de tipografia e cores.">
                  <select className="select" value={template} onChange={(e) => applyTemplate(e.target.value)}>
                    {templates.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                </Field>

                <div className="grid-2" style={{ gap: 10 }}>
                  <Field label="Fonte">
                    <select className="select" value={style.fontFamily} onChange={(e) => updateStyle({ fontFamily: e.target.value })}>
                      {FONTS.map((f) => (
                        <option key={f} value={f}>
                          {f}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Animação">
                    <select className="select" value={style.animation} onChange={(e) => updateStyle({ animation: e.target.value })}>
                      {ANIMATIONS.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.label}
                        </option>
                      ))}
                    </select>
                  </Field>
                </div>

                <Field label={`Tamanho — ${Math.round(style.fontSize)}`}>
                  <input className="range" type="range" min="20" max="90" step="1" value={style.fontSize} onChange={(e) => updateStyle({ fontSize: Number(e.target.value) })} />
                </Field>

                <div className="grid-3" style={{ gap: 10 }}>
                  <Field label="Texto">
                    <input type="color" className="swatch" value={style.color} onChange={(e) => updateStyle({ color: e.target.value })} />
                  </Field>
                  <Field label="Destaque">
                    <input type="color" className="swatch" value={style.highlightColor} onChange={(e) => updateStyle({ highlightColor: e.target.value })} />
                  </Field>
                  <Field label="Contorno">
                    <input type="color" className="swatch" value={style.outlineColor} onChange={(e) => updateStyle({ outlineColor: e.target.value })} />
                  </Field>
                </div>

                <Field label={`Contorno — ${Math.round(style.outlineWidth)}`}>
                  <input className="range" type="range" min="0" max="10" step="0.5" value={style.outlineWidth} onChange={(e) => updateStyle({ outlineWidth: Number(e.target.value) })} />
                </Field>

                <Field label="Posição">
                  <Seg
                    options={[
                      { id: 'top', label: 'Topo' },
                      { id: 'middle', label: 'Meio' },
                      { id: 'bottom', label: 'Base' },
                    ]}
                    value={style.position}
                    onChange={(position) => updateStyle({ position })}
                  />
                </Field>

                <div className="col" style={{ gap: 10 }}>
                  <Switch checked={style.shadow} onChange={(shadow) => updateStyle({ shadow })} label="Sombra" />
                  <Switch checked={style.background} onChange={(background) => updateStyle({ background })} label="Fundo atrás do texto" />
                  <Switch checked={style.uppercase} onChange={(uppercase) => updateStyle({ uppercase })} label="CAIXA ALTA" />
                  <Switch checked={style.highlight} onChange={(highlight) => updateStyle({ highlight })} label="Destacar palavra falada" />
                </div>

                <div className="between" style={{ marginTop: 4 }}>
                  <span className="small" style={{ fontWeight: 600 }}>
                    Legendas ({cues.length})
                  </span>
                  <div className="row" style={{ gap: 6 }}>
                    {local && (
                      <button className="btn btn-subtle btn-sm" onClick={() => setTranscribePending(true)}>
                        <Icon name="mic" size={14} /> Transcrever
                      </button>
                    )}
                    <button className="btn btn-ghost btn-sm" onClick={addCue}>
                      <Icon name="plus" size={14} /> Adicionar
                    </button>
                  </div>
                </div>

                <div className="cue-list">
                  {cues.length === 0 && <p className="hint">Nenhuma legenda. Transcreva o áudio ou adicione manualmente.</p>}
                  {cues.map((cue, index) => (
                    <div className="cue" key={index} style={index === activeCueIndex ? { outline: '1px solid rgba(139,92,246,.5)', borderRadius: 8 } : undefined}>
                      <div className="cue-time">
                        <input
                          className="input mono"
                          type="number"
                          step="0.1"
                          value={cue.start}
                          onChange={(e) => patchCue(index, { start: Number(e.target.value) })}
                        />
                        <input
                          className="input mono"
                          type="number"
                          step="0.1"
                          value={cue.end}
                          onChange={(e) => patchCue(index, { end: Number(e.target.value) })}
                        />
                      </div>
                      <textarea
                        className="input"
                        rows={2}
                        value={cue.text}
                        onChange={(e) => patchCue(index, { text: e.target.value })}
                        style={{ resize: 'vertical', fontSize: 12.5 }}
                      />
                      <button className="btn btn-icon btn-subtle" onClick={() => removeCue(index)} aria-label="Remover legenda">
                        <Icon name="trash" size={13} />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {tab === 'assistente' && (
              <div className="col" style={{ gap: 14 }}>
                <Field
                  label="Pedido em linguagem natural"
                  hint="A IA apenas sugere. Nada muda até você aplicar e salvar."
                >
                  <textarea
                    className="textarea"
                    placeholder={'Ex.: "coloque legenda amarela", "transforme em vertical", "aumente a legenda"'}
                    value={instruction}
                    onChange={(e) => setInstruction(e.target.value)}
                  />
                </Field>
                <div className="row wrap" style={{ gap: 6 }}>
                  {['Coloque legenda amarela', 'Transforme em vídeo vertical', 'Aumente o tamanho da legenda', 'Destaque as palavras importantes'].map((s) => (
                    <button key={s} className="btn btn-subtle btn-sm" onClick={() => setInstruction(s)}>
                      {s}
                    </button>
                  ))}
                </div>
                <button className="btn btn-ghost" onClick={askAi}>
                  <Icon name="wand" size={15} /> Sugerir alterações
                </button>

                {proposal && (
                  <div className="card flat" style={{ background: 'rgba(139,92,246,.08)', borderColor: 'rgba(139,92,246,.35)' }}>
                    <div className="col" style={{ gap: 8 }}>
                      <span className="small" style={{ fontWeight: 600 }}>
                        Proposta do assistente
                      </span>
                      <p className="small muted">{proposal.explanation}</p>
                      <pre
                        className="mono tiny"
                        style={{ background: 'rgba(0,0,0,.4)', padding: 10, borderRadius: 8, overflow: 'auto', maxHeight: 160 }}
                      >
                        {JSON.stringify(proposal.patch, null, 2)}
                      </pre>
                      <div className="row" style={{ gap: 8 }}>
                        <button className="btn btn-primary btn-sm" onClick={applyProposal}>
                          <Icon name="check" size={14} /> Aplicar
                        </button>
                        <button className="btn btn-subtle btn-sm" onClick={() => setProposal(null)}>
                          Descartar
                        </button>
                      </div>
                    </div>
                  </div>
                )}
                <p className="hint">
                  O assistente usa a sua chave ({settings?.defaultProvider === 'anthropic' ? 'Anthropic' : 'OpenAI'}) e
                  consome 1 crédito por pedido.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>

      <Modal
        open={exportOpen}
        title="Exportar corte"
        description={`${form.aspect} • ${formatDuration(form.end - form.start)} • ${pickMimeType().includes('mp4') ? 'MP4' : 'WebM'}`}
        onClose={exporting ? undefined : () => setExportOpen(false)}
        footer={
          <>
            <button className="btn btn-subtle" onClick={() => setExportOpen(false)} disabled={exporting}>
              Cancelar
            </button>
            <button className="btn btn-primary" onClick={runExport} disabled={exporting}>
              {exporting ? <span className="spinner" /> : <Icon name="download" size={15} />} Exportar agora
            </button>
          </>
        }
      >
        <p className="small muted">
          A renderização acontece no seu navegador, em tempo real: o vídeo é desenhado no enquadramento escolhido com
          as legendas queimadas e o áudio original. Mantenha esta aba aberta durante o processo.
        </p>
        {exporting && (
          <div className="col" style={{ gap: 8 }}>
            <div className="progress">
              <i style={{ width: `${Math.round(progress * 100)}%` }} />
            </div>
            <span className="tiny dim center">{Math.round(progress * 100)}% — gravando…</span>
          </div>
        )}
        <p className="hint">
          Formato suportado por este navegador: {pickMimeType() || 'padrão'}. Para MP4 garantido, use um navegador com
          suporte a gravação MP4.
        </p>
      </Modal>

      <CostConfirm
        open={aiPending}
        title="Pedir sugestão ao assistente?"
        description="O pedido será enviado ao seu provedor de IA."
        rows={[
          { label: 'Provedor', value: settings?.defaultProvider === 'anthropic' ? 'Anthropic Claude' : 'OpenAI' },
          { label: 'Créditos', value: '1 crédito' },
        ]}
        busy={aiBusy}
        confirmLabel="Enviar pedido"
        onCancel={() => setAiPending(false)}
        onConfirm={runAi}
      />

      <CostConfirm
        open={transcribePending}
        title="Transcrever o áudio?"
        description="A transcrição usa a API de áudio da OpenAI com a sua chave."
        rows={[
          { label: 'Serviço', value: 'OpenAI Whisper' },
          { label: 'Créditos', value: '3 créditos' },
          { label: 'Custo estimado', value: 'US$ 0,006 por minuto de áudio' },
        ]}
        busy={transcribeBusy}
        confirmLabel="Transcrever"
        onCancel={() => setTranscribePending(false)}
        onConfirm={runTranscribe}
      />
    </>
  )
}
