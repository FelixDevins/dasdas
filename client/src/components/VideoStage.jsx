import { useCallback, useEffect, useRef, useState } from 'react'
import Icon from './Icon'

function activeCue(cues, t) {
  for (let i = 0; i < cues.length; i += 1) {
    const c = cues[i]
    if (t >= c.start && t <= c.end) return { cue: c, index: i }
  }
  return { cue: null, index: -1 }
}

export default function VideoStage({ src, clip, subtitles, videoRef, onTime, disabled }) {
  const stageRef = useRef(null)
  const internalRef = useRef(null)
  const ref = videoRef || internalRef
  const [current, setCurrent] = useState(clip.start)
  const [playing, setPlaying] = useState(false)
  const [width, setWidth] = useState(0)

  useEffect(() => {
    if (!stageRef.current) return
    const ro = new ResizeObserver((entries) => setWidth(entries[0].contentRect.width))
    ro.observe(stageRef.current)
    return () => ro.disconnect()
  }, [])

  useEffect(() => {
    const v = ref.current
    if (v) v.volume = Math.min(1, Math.max(0, clip.volume))
  }, [clip.volume, ref])

  useEffect(() => {
    const v = ref.current
    if (!v || playing) return
    if (v.currentTime < clip.start || v.currentTime > clip.end) {
      v.currentTime = clip.start
      setCurrent(clip.start)
    }
  }, [clip.start, clip.end, playing, ref])

  const onTimeUpdate = useCallback(() => {
    const v = ref.current
    if (!v) return
    setCurrent(v.currentTime)
    onTime?.(v.currentTime)
    if (v.currentTime >= clip.end) {
      v.pause()
      setPlaying(false)
    }
  }, [clip.end, onTime, ref])

  const toggle = async () => {
    const v = ref.current
    if (!v) return
    if (v.paused) {
      if (v.currentTime < clip.start || v.currentTime >= clip.end) v.currentTime = clip.start
      try {
        await v.play()
        setPlaying(true)
      } catch {
        setPlaying(false)
      }
    } else {
      v.pause()
      setPlaying(false)
    }
  }

  const seek = (time) => {
    const v = ref.current
    if (!v) return
    v.currentTime = Math.min(clip.end, Math.max(clip.start, time))
    setCurrent(v.currentTime)
    onTime?.(v.currentTime)
  }

  const localTime = Math.max(0, current - clip.start)
  const { cue, index } = activeCue(subtitles?.cues || [], localTime)
  const style = subtitles?.style || {}
  const fontSize = Math.max(9, (Number(style.fontSize) || 44) * (width / 720))

  let words = []
  let activeWord = -1
  if (cue) {
    words = String(cue.text || '').split(/\s+/).filter(Boolean)
    if (style.highlight) {
      const span = Math.max(0.1, cue.end - cue.start)
      const progress = Math.min(0.999, Math.max(0, (localTime - cue.start) / span))
      activeWord = Math.min(words.length - 1, Math.floor(progress * words.length))
    }
  }

  return (
    <div className="stage-wrap">
      <div className="stage-box">
        <div className="stage" data-ar={clip.aspect} ref={stageRef}>
          <span className="stage-tag">
            {clip.aspect} • {playing ? 'reproduzindo' : 'prévia'}
          </span>
          <video
            ref={ref}
            src={src}
            playsInline
            preload="metadata"
            crossOrigin="anonymous"
            onTimeUpdate={onTimeUpdate}
            onPlay={() => setPlaying(true)}
            onPause={() => setPlaying(false)}
            onClick={toggle}
            style={{ transform: `scale(${clip.zoom || 1})`, cursor: 'pointer' }}
          />

          {cue && (
            <div className="subs" data-pos={style.position || 'bottom'}>
              <span
                className={`subs-line anim-${style.animation || 'none'}`}
                key={`${index}-${style.animation}`}
                style={{
                  fontSize: `${fontSize}px`,
                  fontFamily: `${style.fontFamily || 'Inter'}, Inter, sans-serif`,
                  color: style.color || '#fff',
                  textTransform: style.uppercase ? 'uppercase' : 'none',
                  WebkitTextStroke: style.outlineWidth > 0 ? `${Math.max(0.5, (style.outlineWidth * width) / 720)}px ${style.outlineColor || '#000'}` : undefined,
                  paintOrder: 'stroke fill',
                  textShadow: style.shadow ? `0 ${Math.max(1, fontSize * 0.05)}px ${Math.max(2, fontSize * 0.18)}px rgba(0,0,0,.75)` : 'none',
                  background: style.background ? `rgba(0,0,0,${style.backgroundOpacity ?? 0.55})` : 'transparent',
                }}
              >
                {words.map((w, i) => (
                  <span key={i} className={`subs-word ${i === activeWord ? 'on' : ''}`} style={i === activeWord ? { color: style.highlightColor || '#FDE047' } : undefined}>
                    {w}
                  </span>
                ))}
              </span>
            </div>
          )}

          {!src && (
            <div className="stage-empty">
              <div className="col" style={{ gap: 8, alignItems: 'center' }}>
                <Icon name="film" size={22} />
                <span>Prévia indisponível para este vídeo</span>
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="row" style={{ gap: 8 }}>
        <button className="btn btn-ghost btn-sm" onClick={toggle} disabled={!src || disabled}>
          <Icon name={playing ? 'pause' : 'play'} size={14} /> {playing ? 'Pausar' : 'Reproduzir trecho'}
        </button>
        <button className="btn btn-subtle btn-sm" onClick={() => seek(clip.start)} disabled={!src || disabled}>
          <Icon name="refresh" size={14} /> Início
        </button>
        <span className="spacer" />
        <span className="tiny dim mono">
          {formatLocal(localTime)} / {formatLocal(clip.end - clip.start)}
        </span>
      </div>
    </div>
  )
}

function formatLocal(seconds) {
  const total = Math.max(0, seconds)
  const m = Math.floor(total / 60)
  const s = Math.floor(total % 60)
  return `${m}:${String(s).padStart(2, '0')}`
}
