import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import Icon from './Icon'

/* --------------------------------- toasts -------------------------------- */

const ToastContext = createContext(null)

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([])

  const push = useCallback((message, type = 'info', ttl = 4200) => {
    const id = Math.random().toString(36).slice(2)
    setToasts((t) => [...t, { id, message, type }])
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), ttl)
  }, [])

  const value = {
    push,
    ok: (m) => push(m, 'ok'),
    error: (m) => push(m, 'error'),
  }

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="toast-wrap">
        {toasts.map((t) => (
          <div key={t.id} className={`toast ${t.type}`}>
            {t.message}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}

export function useToast() {
  const ctx = useContext(ToastContext)
  if (!ctx) throw new Error('useToast precisa estar dentro de ToastProvider')
  return ctx
}

/* --------------------------------- modal --------------------------------- */

export function Modal({ open, title, description, children, footer, onClose, width }) {
  useEffect(() => {
    if (!open) return
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null
  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose?.()}>
      <div className="modal" style={width ? { width: `min(${width}px, 100%)` } : undefined} role="dialog" aria-modal="true" aria-label={title}>
        <div className="between">
          <div className="col" style={{ gap: 4 }}>
            <h3>{title}</h3>
            {description && <p className="small muted">{description}</p>}
          </div>
          <button className="btn btn-icon btn-subtle" onClick={onClose} aria-label="Fechar">
            <Icon name="x" size={16} />
          </button>
        </div>
        {children}
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>
  )
}

/* --------------------------------- fields -------------------------------- */

export function Field({ label, hint, error, children }) {
  return (
    <div className="field">
      {label && <label>{label}</label>}
      {children}
      {hint && !error && <span className="hint">{hint}</span>}
      {error && <span className="error-text">{error}</span>}
    </div>
  )
}

export function Switch({ checked, onChange, label, hint }) {
  return (
    <label className="switch">
      <input type="checkbox" checked={Boolean(checked)} onChange={(e) => onChange?.(e.target.checked)} />
      <span className="switch-track" />
      {(label || hint) && (
        <span className="col" style={{ gap: 1 }}>
          {label && <span style={{ fontWeight: 600, fontSize: 13.5 }}>{label}</span>}
          {hint && <span className="hint">{hint}</span>}
        </span>
      )}
    </label>
  )
}

export function Seg({ options, value, onChange }) {
  return (
    <div className="seg" role="group">
      {options.map((o) => (
        <button key={o.id} type="button" className={value === o.id ? 'on' : ''} onClick={() => onChange(o.id)}>
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function Empty({ icon = 'sparkles', title, text, action }) {
  return (
    <div className="empty">
      <span className="empty-ico">
        <Icon name={icon} size={20} />
      </span>
      <strong style={{ color: 'var(--ink)' }}>{title}</strong>
      {text && <span className="small" style={{ maxWidth: 420 }}>{text}</span>}
      {action}
    </div>
  )
}

export function Stat({ label, value, suffix, icon }) {
  return (
    <div className="card fade-up" style={{ display: 'flex', gap: 14, alignItems: 'flex-start' }}>
      {icon && (
        <span className="stat-ico">
          <Icon name={icon} size={17} />
        </span>
      )}
      <div className="stat">
        <span className="stat-label">{label}</span>
        <span className="stat-value">
          {value}
          {suffix && <small>{suffix}</small>}
        </span>
      </div>
    </div>
  )
}

export function PageLoader({ label = 'Carregando…' }) {
  return (
    <div className="loading-page">
      <div className="row" style={{ gap: 10 }}>
        <span className="spinner" />
        <span className="muted small">{label}</span>
      </div>
    </div>
  )
}

export function CostConfirm({ open, title = 'Confirmar operação', description, rows, confirmLabel = 'Executar', onCancel, onConfirm, busy }) {
  return (
    <Modal
      open={open}
      title={title}
      description={description}
      onClose={busy ? undefined : onCancel}
      footer={
        <>
          <button className="btn btn-subtle" onClick={onCancel} disabled={busy}>
            Cancelar
          </button>
          <button className="btn btn-primary" onClick={onConfirm} disabled={busy}>
            {busy ? <span className="spinner" /> : <Icon name="zap" size={15} />} {confirmLabel}
          </button>
        </>
      }
    >
      <div className="card flat" style={{ background: 'rgba(251,191,36,.06)', borderColor: 'rgba(251,191,36,.28)' }}>
        <p className="small">
          Esta operação usa a sua própria chave de API e pode gerar custo no provedor. Nada é executado sem este
          clique.
        </p>
      </div>
      {rows && (
        <div>
          {rows.map((r) => (
            <div className="kv" key={r.label}>
              <span>{r.label}</span>
              <span>{r.value}</span>
            </div>
          ))}
        </div>
      )}
    </Modal>
  )
}

export function Meter({ label, used, total, suffix }) {
  const pct = total > 0 ? Math.min(100, Math.round((used / total) * 100)) : 0
  return (
    <div className="meter-row">
      <div className="between">
        <span className="muted">{label}</span>
        <span className="dim mono">
          {used}
          {suffix || ''} / {total}
          {suffix || ''}
        </span>
      </div>
      <div className="progress">
        <i style={{ width: `${pct}%` }} />
      </div>
    </div>
  )
}
