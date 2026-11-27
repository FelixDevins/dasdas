import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import Icon from '../components/Icon'
import { Empty, Field, Modal, PageLoader, useToast } from '../components/ui'
import { api } from '../lib/api'
import { formatDate, formatDuration, timeAgo } from '../lib/format'

const STATUS = {
  ready: { label: 'Pronto', cls: 'green' },
  draft: { label: 'Rascunho', cls: 'amber' },
  processing: { label: 'Processando', cls: 'blue' },
  failed: { label: 'Falhou', cls: 'rose' },
}

export default function Library() {
  const toast = useToast()
  const navigate = useNavigate()
  const [projects, setProjects] = useState(null)
  const [q, setQ] = useState('')
  const [status, setStatus] = useState('all')
  const [source, setSource] = useState('all')
  const [toDelete, setToDelete] = useState(null)
  const [busy, setBusy] = useState(false)

  const load = () =>
    api
      .get('/projects')
      .then((d) => setProjects(d.projects))
      .catch((e) => toast.error(e.message))

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const filtered = useMemo(() => {
    if (!projects) return []
    const term = q.trim().toLowerCase()
    return projects.filter((p) => {
      if (term && !`${p.name} ${p.description}`.toLowerCase().includes(term)) return false
      if (status !== 'all' && p.status !== status) return false
      if (source !== 'all' && p.source !== source) return false
      return true
    })
  }, [projects, q, status, source])

  const remove = async () => {
    if (!toDelete) return
    setBusy(true)
    try {
      await api.del(`/projects/${toDelete.id}`)
      toast.ok('Projeto excluído.')
      setToDelete(null)
      await load()
    } catch (err) {
      toast.error(err.message)
    } finally {
      setBusy(false)
    }
  }

  const exportProject = async (project) => {
    try {
      const data = await api.get(`/clips?projectId=${project.id}`)
      if (!data.clips?.length) {
        toast.error('Este projeto ainda não tem cortes para exportar.')
        return
      }
      navigate(`/editor/${data.clips[0].id}`)
    } catch (err) {
      toast.error(err.message)
    }
  }

  if (!projects) return <PageLoader label="Carregando biblioteca…" />

  return (
    <>
      <div className="card fade-up">
        <div className="row wrap" style={{ gap: 10, alignItems: 'flex-end' }}>
          <div style={{ flex: 1, minWidth: 220 }}>
            <Field label="Buscar">
              <div style={{ position: 'relative' }}>
                <Icon name="search" size={15} style={{ position: 'absolute', left: 12, top: 12, color: 'var(--ink-3)' }} />
                <input
                  className="input"
                  style={{ paddingLeft: 34 }}
                  placeholder="Nome do projeto ou descrição"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                />
              </div>
            </Field>
          </div>
          <div style={{ minWidth: 150 }}>
            <Field label="Status">
              <select className="select" value={status} onChange={(e) => setStatus(e.target.value)}>
                <option value="all">Todos</option>
                <option value="ready">Pronto</option>
                <option value="draft">Rascunho</option>
              </select>
            </Field>
          </div>
          <div style={{ minWidth: 150 }}>
            <Field label="Origem">
              <select className="select" value={source} onChange={(e) => setSource(e.target.value)}>
                <option value="all">Todas</option>
                <option value="twitch">Twitch</option>
                <option value="upload">Enviado</option>
                <option value="manual">Manual</option>
              </select>
            </Field>
          </div>
          <Link to="/gerador" className="btn btn-primary">
            <Icon name="plus" size={15} /> Novo projeto
          </Link>
        </div>
        <div className="row wrap" style={{ gap: 8, marginTop: 12 }}>
          <span className="badge">{filtered.length} projeto(s)</span>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="card">
          <Empty
            icon="folder"
            title="Nenhum projeto encontrado"
            text="Ajuste os filtros ou crie um projeto importando um VOD ou enviando um vídeo."
            action={
              <Link to="/twitch" className="btn btn-primary btn-sm">
                Importar da Twitch
              </Link>
            }
          />
        </div>
      ) : (
        <div className="grid-auto">
          {filtered.map((p) => (
            <div className="card tight project-card" key={p.id}>
              <div className="thumb">
                {p.coverUrl ? (
                  <img src={p.coverUrl} alt="" loading="lazy" />
                ) : (
                  <div className="thumb-fallback">
                    <Icon name="film" size={20} />
                  </div>
                )}
                {p.durationSeconds > 0 && <span className="thumb-time">{formatDuration(p.durationSeconds)}</span>}
              </div>
              <span className="title">{p.name}</span>
              <div className="meta">
                <span className={`badge tiny ${STATUS[p.status]?.cls || ''}`}>{STATUS[p.status]?.label || p.status}</span>
                <span>{p.clipCount} cortes</span>
                <span>•</span>
                <span>{formatDate(p.createdAt)}</span>
              </div>
              <div className="row" style={{ gap: 6, marginTop: 2 }}>
                <Link to={`/gerador?project=${p.id}`} className="btn btn-subtle btn-sm" style={{ flex: 1 }} title="Editar">
                  <Icon name="edit" size={14} /> Editar
                </Link>
                <button className="btn btn-subtle btn-sm" onClick={() => exportProject(p)} title="Abrir corte para exportar">
                  <Icon name="download" size={14} />
                </button>
                <button className="btn btn-danger btn-sm" onClick={() => setToDelete(p)} title="Excluir">
                  <Icon name="trash" size={14} />
                </button>
              </div>
              <span className="tiny dim">Atualizado {timeAgo(p.updatedAt)}</span>
            </div>
          ))}
        </div>
      )}

      <Modal
        open={Boolean(toDelete)}
        title="Excluir projeto?"
        description="O projeto, o vídeo e todos os cortes e legendas serão removidos. Esta ação não pode ser desfeita."
        onClose={() => setToDelete(null)}
        footer={
          <>
            <button className="btn btn-subtle" onClick={() => setToDelete(null)} disabled={busy}>
              Cancelar
            </button>
            <button className="btn btn-danger" onClick={remove} disabled={busy}>
              {busy ? <span className="spinner" /> : <Icon name="trash" size={15} />} Excluir
            </button>
          </>
        }
      >
        <div className="card flat">
          <span className="small" style={{ fontWeight: 600 }}>
            {toDelete?.name}
          </span>
          <p className="tiny dim">{toDelete?.clipCount} cortes serão excluídos.</p>
        </div>
      </Modal>
    </>
  )
}
