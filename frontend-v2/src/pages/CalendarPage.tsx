import { useState, useMemo, type FormEvent } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  Calendar as CalendarIcon,
  Plus,
  MapPin,
  Clock,
  Pencil,
  Trash2,
  X,
  Loader2,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react'
import { api } from '../lib/api'
import { useAuth } from '../contexts/AuthContext'

interface CalendarEvent {
  id: string
  federation_id: string
  local_ump_id?: string | null
  title: string
  description?: string | null
  start_date: string
  end_date?: string | null
  location?: string | null
  organizer_name: string
  organizer_type: 'federation' | 'local_ump'
  theme_color: string
}

const MONTH_NAMES = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
]

const EDIT_ROLES = [
  'presidente',
  'vice_presidente',
  '1_secretario',
  '2_secretario',
  'secretario_executivo',
]

export function CalendarPage() {
  const { user, isFederation, hasRole } = useAuth()
  const queryClient = useQueryClient()

  const now = new Date()
  const [viewYear, setViewYear] = useState(now.getFullYear())
  const [viewMonth, setViewMonth] = useState(now.getMonth())

  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<CalendarEvent | null>(null)
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [location, setLocation] = useState('')
  const [error, setError] = useState<string | null>(null)

  const canCreate = hasRole(...EDIT_ROLES)

  const { data: events = [], isLoading } = useQuery<CalendarEvent[]>({
    queryKey: ['calendar-events', user?.organization_id],
    queryFn: () => api.get<CalendarEvent[]>('/api/calendar/'),
  })

  const filteredEvents = useMemo(() => {
    return events.filter((ev) => {
      const d = new Date(ev.start_date)
      return d.getFullYear() === viewYear && d.getMonth() === viewMonth
    })
  }, [events, viewYear, viewMonth])

  const canManageEvent = (ev: CalendarEvent) => {
    if (!canCreate || !user) return false
    if (isFederation) return !ev.local_ump_id && ev.federation_id === user.organization_id
    return ev.local_ump_id === user.organization_id
  }

  const saveMutation = useMutation({
    mutationFn: () => {
      const payload = {
        title: title.trim(),
        description: description.trim() || null,
        start_date: startDate,
        end_date: endDate || null,
        location: location.trim() || null,
      }
      if (editing) return api.put(`/api/calendar/${editing.id}`, payload)
      return api.post('/api/calendar/', payload)
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['calendar-events', user?.organization_id] })
      setModalOpen(false)
    },
    onError: (err: Error) => setError(err.message),
  })

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/api/calendar/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['calendar-events', user?.organization_id] })
    },
  })

  const openNew = () => {
    setEditing(null)
    setTitle('')
    setDescription('')
    const mStr = String(viewMonth + 1).padStart(2, '0')
    setStartDate(`${viewYear}-${mStr}-01T19:00`)
    setEndDate('')
    setLocation('')
    setError(null)
    setModalOpen(true)
  }

  const openEdit = (ev: CalendarEvent) => {
    setEditing(ev)
    setTitle(ev.title)
    setDescription(ev.description || '')
    setStartDate(ev.start_date ? ev.start_date.slice(0, 16) : '')
    setEndDate(ev.end_date ? ev.end_date.slice(0, 16) : '')
    setLocation(ev.location || '')
    setError(null)
    setModalOpen(true)
  }

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (!title.trim() || !startDate) {
      setError('Preencha o título e a data de início.')
      return
    }
    setError(null)
    saveMutation.mutate()
  }

  const changeMonth = (delta: number) => {
    const next = new Date(viewYear, viewMonth + delta, 1)
    setViewYear(next.getFullYear())
    setViewMonth(next.getMonth())
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Calendário</h1>
          <p className="text-sm text-slate-500">Programações da Federação e das UMPs Locais</p>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex items-center rounded-xl border border-slate-200 bg-white p-1">
            <button
              type="button"
              onClick={() => changeMonth(-1)}
              className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100"
              aria-label="Mês anterior"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="min-w-[135px] text-center text-sm font-bold text-slate-800">
              {MONTH_NAMES[viewMonth]} {viewYear}
            </span>
            <button
              type="button"
              onClick={() => changeMonth(1)}
              className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100"
              aria-label="Próximo mês"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          {canCreate && (
            <button
              type="button"
              onClick={openNew}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#1a2a6c] px-4 py-2 text-sm font-semibold text-white shadow-xs transition hover:opacity-95"
            >
              <Plus className="h-4 w-4" />
              <span>Nova Programação</span>
            </button>
          )}
        </div>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-12">
          <Loader2 className="h-6 w-6 animate-spin text-blue-600" />
        </div>
      ) : filteredEvents.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white py-14 text-center">
          <CalendarIcon className="mb-2 h-8 w-8 text-slate-300" />
          <p className="text-sm text-slate-500">
            Nenhuma programação registrada em {MONTH_NAMES[viewMonth]} de {viewYear}.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredEvents.map((ev) => {
            const d = new Date(ev.start_date)
            const day = String(d.getDate()).padStart(2, '0')
            const time = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
            return (
              <div
                key={ev.id}
                className="flex items-start gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs transition hover:border-slate-300"
              >
                <div
                  className="flex h-14 w-14 shrink-0 flex-col items-center justify-center rounded-xl text-white"
                  style={{ backgroundColor: ev.theme_color || '#1a2a6c' }}
                >
                  <span className="text-lg leading-none font-extrabold">{day}</span>
                  <span className="mt-0.5 text-[10px] font-semibold uppercase">
                    {MONTH_NAMES[d.getMonth()].slice(0, 3)}
                  </span>
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-bold text-slate-900">{ev.title}</h2>
                    <span
                      className="rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
                      style={{
                        backgroundColor: `${ev.theme_color || '#1a2a6c'}18`,
                        color: ev.theme_color || '#1a2a6c',
                      }}
                    >
                      {ev.organizer_name}
                    </span>
                  </div>

                  {ev.description && (
                    <p className="mt-1 text-sm text-slate-600">{ev.description}</p>
                  )}

                  <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-slate-500">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5" />
                      {time}
                    </span>
                    {ev.location && (
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5" />
                        {ev.location}
                      </span>
                    )}
                  </div>
                </div>

                {canManageEvent(ev) && (
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEdit(ev)}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                      title="Editar"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (window.confirm(`Excluir a programação "${ev.title}"?`)) {
                          deleteMutation.mutate(ev.id)
                        }
                      }}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                      title="Excluir"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">
                {editing ? 'Editar Programação' : 'Nova Programação'}
              </h2>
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
                  placeholder="Ex: Culto de Mocidade"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Início</label>
                  <input
                    type="datetime-local"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Término (opcional)
                  </label>
                  <input
                    type="datetime-local"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Local (opcional)
                </label>
                <input
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500"
                  placeholder="Ex: Igreja Presbiteriana Central"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Descrição (opcional)
                </label>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500"
                />
              </div>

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
                  disabled={saveMutation.isPending}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#1a2a6c] px-4 py-2 text-sm font-semibold text-white hover:opacity-95 disabled:opacity-60"
                >
                  {saveMutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                  <span>Salvar</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
