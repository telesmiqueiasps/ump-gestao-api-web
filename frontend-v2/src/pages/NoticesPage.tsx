import { useState, type FormEvent } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Bell, Plus, Trash2, Clock, Building2, Globe, X, Loader2 } from 'lucide-react'
import { api } from '../lib/api'
import { useAuth } from '../contexts/AuthContext'
import { formatDate } from '../lib/format'

interface Notice {
  id: string
  title: string
  content: string
  target_type: 'all' | 'specific'
  target_local_id?: string | null
  target_local_name?: string | null
  is_active: boolean
  creator_name?: string | null
  created_at?: string | null
  expires_at?: string | null
}

interface LocalUmpItem {
  id: string
  name: string
  is_active?: boolean
}

export function NoticesPage() {
  const { user, isFederation } = useAuth()
  const queryClient = useQueryClient()

  const [modalOpen, setModalOpen] = useState(false)
  const [title, setTitle] = useState('')
  const [content, setContent] = useState('')
  const [targetType, setTargetType] = useState<'all' | 'specific'>('all')
  const [targetLocalId, setTargetLocalId] = useState('')
  const [expiresAt, setExpiresAt] = useState('')
  const [error, setError] = useState<string | null>(null)

  const endpoint = isFederation ? '/api/notices/sent' : '/api/notices/received'

  const { data: notices = [], isLoading } = useQuery<Notice[]>({
    queryKey: ['notices', user?.organization_id, isFederation],
    queryFn: () => api.get<Notice[]>(endpoint),
  })

  const { data: locals = [] } = useQuery<LocalUmpItem[]>({
    queryKey: ['federation-locals', user?.organization_id],
    queryFn: () => api.get<LocalUmpItem[]>('/api/federations/me/local-umps'),
    enabled: isFederation,
  })

  const createMutation = useMutation({
    mutationFn: () =>
      api.post('/api/notices/', {
        title: title.trim(),
        content: content.trim(),
        target_type: targetType,
        target_local_id: targetType === 'specific' ? targetLocalId : null,
        expires_at: expiresAt ? new Date(expiresAt).toISOString() : null,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notices', user?.organization_id, isFederation] })
      setModalOpen(false)
      setTitle('')
      setContent('')
      setTargetType('all')
      setTargetLocalId('')
      setExpiresAt('')
    },
    onError: (err: Error) => setError(err.message),
  })

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/api/notices/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notices', user?.organization_id, isFederation] })
    },
  })

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (!title.trim() || !content.trim()) {
      setError('Preencha título e conteúdo do aviso.')
      return
    }
    if (targetType === 'specific' && !targetLocalId) {
      setError('Selecione a UMP Local de destino.')
      return
    }
    setError(null)
    createMutation.mutate()
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Avisos</h1>
          <p className="text-sm text-slate-500">
            {isFederation
              ? 'Envie comunicados oficiais para as sociedades locais'
              : 'Comunicados oficiais enviados pela Federação'}
          </p>
        </div>

        {isFederation && (
          <button
            type="button"
            onClick={() => {
              setError(null)
              setModalOpen(true)
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#1a2a6c] px-4 py-2 text-sm font-semibold text-white shadow-xs transition hover:opacity-95"
          >
            <Plus className="h-4 w-4" />
            <span>Novo Aviso</span>
          </button>
        )}
      </div>

      {isLoading ? (
        <div className="flex justify-center py-12">
          <Loader2 className="h-6 w-6 animate-spin text-blue-600" />
        </div>
      ) : notices.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white py-14 text-center">
          <Bell className="mb-2 h-8 w-8 text-slate-300" />
          <p className="text-sm text-slate-500">Nenhum aviso disponível no momento.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {notices.map((n) => (
            <div
              key={n.id}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition hover:border-slate-300"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base font-bold text-slate-900">{n.title}</h2>
                    {n.target_type === 'specific' ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-700">
                        <Building2 className="h-3 w-3" />
                        {n.target_local_name || 'Local específica'}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-700">
                        <Globe className="h-3 w-3" />
                        Todas as Locais
                      </span>
                    )}
                  </div>
                  <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-slate-600">
                    {n.content}
                  </p>
                  <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-slate-400">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5" />
                      Publicado em {formatDate(n.created_at)}
                    </span>
                    {n.creator_name && <span>por {n.creator_name}</span>}
                    {n.expires_at && <span>• Expira em {formatDate(n.expires_at)}</span>}
                  </div>
                </div>

                {isFederation && (
                  <button
                    type="button"
                    onClick={() => {
                      if (window.confirm(`Excluir o aviso "${n.title}"?`)) {
                        deleteMutation.mutate(n.id)
                      }
                    }}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                    title="Excluir aviso"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">Novo Aviso</h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {error && (
              <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Título</label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500"
                  placeholder="Ex: Reunião Plenária Extraordinária"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Mensagem</label>
                <textarea
                  rows={4}
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500"
                  placeholder="Escreva o comunicado..."
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Destino</label>
                  <select
                    value={targetType}
                    onChange={(e) => setTargetType(e.target.value as 'all' | 'specific')}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500"
                  >
                    <option value="all">Todas as UMPs Locais</option>
                    <option value="specific">UMP Local específica</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Expira em (opcional)
                  </label>
                  <input
                    type="date"
                    value={expiresAt}
                    onChange={(e) => setExpiresAt(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              {targetType === 'specific' && (
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">UMP Local</label>
                  <select
                    value={targetLocalId}
                    onChange={(e) => setTargetLocalId(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500"
                  >
                    <option value="">Selecione...</option>
                    {locals
                      .filter((l) => l.is_active !== false)
                      .map((l) => (
                        <option key={l.id} value={l.id}>
                          {l.name}
                        </option>
                      ))}
                  </select>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={createMutation.isPending}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#1a2a6c] px-4 py-2 text-sm font-semibold text-white hover:opacity-95 disabled:opacity-60"
                >
                  {createMutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                  <span>Publicar Aviso</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
