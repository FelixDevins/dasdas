import { useRef } from 'react'
import { formatDuration } from '../lib/format'

export default function Timeline({ duration, start, end, current = 0, onChange, onSeek }) {
  const trackRef = useRef(null)

  const ratio = (e) => {
    const rect = trackRef.current.getBoundingClientRect()
    return Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width))
  }

  const beginDrag = (which) => (e) => {
    e.preventDefault()
    e.stopPropagation()
    const fixedStart = start
    const fixedEnd = end
    const move = (ev) => {
      const value = ratio(ev) * duration
      if (which === 'start') onChange({ start: Math.max(0, Math.min(value, fixedEnd - 1)) })
      else onChange({ end: Math.min(duration, Math.max(value, fixedStart + 1)) })
    }
    const up = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }

  if (!duration) return <p className="hint">Timeline indisponível para este vídeo.</p>

  const left = (start / duration) * 100
  const width = (Math.max(0.2, end - start) / duration) * 100
  const playhead = (Math.min(current, duration) / duration) * 100
  const ticks = Array.from({ length: 9 }, (_, i) => ((i + 1) / 10) * 100)

  return (
    <div className="timeline">
      <div
        className="timeline-track"
        ref={trackRef}
        onPointerDown={(e) => onSeek?.(ratio(e) * duration)}
        role="slider"
        aria-label="Timeline do corte"
        aria-valuemin={0}
        aria-valuemax={Math.round(duration)}
        aria-valuenow={Math.round(start)}
        tabIndex={0}
      >
        {ticks.map((t) => (
          <span className="timeline-tick" key={t} style={{ left: `${t}%` }} />
        ))}
        <div className="timeline-fill" style={{ left: `${left}%`, width: `${width}%` }} />
        <div className="timeline-play" style={{ left: `${playhead}%` }} />
        <div className="timeline-handle" style={{ left: `${left}%` }} onPointerDown={beginDrag('start')} title="Início do corte" />
        <div className="timeline-handle" style={{ left: `${left + width}%` }} onPointerDown={beginDrag('end')} title="Fim do corte" />
      </div>
      <div className="timeline-scale">
        <span>0:00</span>
        <span>
          {formatDuration(start)} → {formatDuration(end)} ({formatDuration(end - start)})
        </span>
        <span>{formatDuration(duration)}</span>
      </div>
    </div>
  )
}
