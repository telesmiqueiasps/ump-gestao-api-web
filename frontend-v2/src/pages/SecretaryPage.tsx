import { useState, useEffect, useMemo, type FormEvent } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  FileText,
  Plus,
  Trash2,
  X,
  Loader2,
  ArrowLeft,
  Download,
  Users,
  CheckCircle2,
  Lock,
  Unlock,
  Save,
  UserPlus,
  Calendar,
  MapPin,
  Pencil,
  Eye,
} from 'lucide-react'
import { api, API_BASE_URL, getAccessToken } from '../lib/api'
import { useAuth } from '../contexts/AuthContext'
import { TextSectionModal } from '../components/TextSectionModal'

const MEETING_TYPES = [
  'Plenária',
  'Reunião Ordinária',
  'Congresso',
  'Comissão Executiva',
  'Assembleia',
  'Reunião Extraordinária',
  'Outro',
]

interface AttendeeItem {
  id: string
  attendee_type: 'board' | 'presbyterial' | 'activity_secretary' | 'delegate' | 'member' | 'visitor'
  name: string
  local_name?: string | null
  observation?: string | null
  is_present: boolean
  source_id?: string | null
}

interface MeetingItem {
  id: string
  organization_type: string
  record_number: string
  meeting_type: string
  title?: string | null
  started_at?: string | null
  ended_at?: string | null
  location_name?: string | null
  city?: string | null
  state?: string | null
  address?: string | null
  meeting_president?: string | null
  meeting_president_role?: string | null
  meeting_secretary?: string | null
  meeting_secretary_role?: string | null
  status: 'draft' | 'published'
  section_devotional?: string | null
  section_agenda?: string | null
  section_resolutions?: string | null
  section_observations?: string | null
  section_closing?: string | null
  counts: {
    total_present: number
    board: number
    activity_secretaries: number
    delegates: number
    members: number
    visitors: number
    presbyterial: number
  }
  attendees: AttendeeItem[]
}

function toLocalInput(dt?: string | null): string {
  if (!dt) return ''
  return dt.slice(0, 16)
}

function formatDateTimePt(dt?: string | null): string {
  if (!dt) return '—'
  const d = new Date(dt)
  if (Number.isNaN(d.getTime())) return dt
  return d.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

const ATTENDEE_GROUPS: { key: AttendeeItem['attendee_type']; label: string }[] = [
  { key: 'board', label: 'Diretoria' },
  { key: 'presbyterial', label: 'Secretário Presbiterial / Conselheiro' },
  { key: 'activity_secretary', label: 'Secretários de Atividades' },
  { key: 'delegate', label: 'Delegados' },
  { key: 'member', label: 'Sócios' },
  { key: 'visitor', label: 'Visitantes' },
]

export function SecretaryPage() {
  const { user, isFederation } = useAuth()
  const queryClient = useQueryClient()

  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [editorTab, setEditorTab] = useState<'info' | 'attendees' | 'text'>('info')
  const [msg, setMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null)
  const [pdfLoading, setPdfLoading] = useState(false)

  // Modal nova reunião
  const [newOpen, setNewOpen] = useState(false)
  const [newRecNum, setNewRecNum] = useState('')
  const [newType, setNewType] = useState('Reunião Ordinária')
  const [newTitle, setNewTitle] = useState('')
  const [newStartedAt, setNewStartedAt] = useState('')
  const [newLocation, setNewLocation] = useState('')
  const [newCity, setNewCity] = useState('')
  const [newState, setNewState] = useState('PB')
  const [newPresident, setNewPresident] = useState('')
  const [newError, setNewError] = useState<string | null>(null)

  // Campos de edição da reunião selecionada
  const [recordNumber, setRecordNumber] = useState('')
  const [meetingType, setMeetingType] = useState('Reunião Ordinária')
  const [title, setTitle] = useState('')
  const [startedAt, setStartedAt] = useState('')
  const [endedAt, setEndedAt] = useState('')
  const [locationName, setLocationName] = useState('')
  const [city, setCity] = useState('')
  const [stateUf, setStateUf] = useState('PB')
  const [address, setAddress] = useState('')
  const [president, setPresident] = useState('')
  const [presidentRole, setPresidentRole] = useState('')
  const [secretary, setSecretary] = useState('')
  const [secretaryRole, setSecretaryRole] = useState('')
  const [devotional, setDevotional] = useState('')
  const [agenda, setAgenda] = useState('')
  const [resolutions, setResolutions] = useState('')
  const [observations, setObservations] = useState('')
  const [closing, setClosing] = useState('')
  const [editingSec, setEditingSec] = useState<
    null | 'devotional' | 'agenda' | 'resolutions' | 'observations' | 'closing'
  >(null)

  // Novo presente manual
  const [attType, setAttType] = useState<AttendeeItem['attendee_type']>('visitor')
  const [attName, setAttName] = useState('')
  const [attLocal, setAttLocal] = useState('')

  const { data: meetings = [], isLoading } = useQuery<MeetingItem[]>({
    queryKey: ['meetings', user?.organization_id],
    queryFn: () => api.get<MeetingItem[]>('/api/meetings/'),
  })

  const { data: selectedMeeting, isLoading: loadingDetail } = useQuery<MeetingItem>({
    queryKey: ['meeting-detail', selectedId],
    queryFn: () => api.get<MeetingItem>(`/api/meetings/${selectedId}`),
    enabled: !!selectedId,
  })

  useEffect(() => {
    if (!selectedMeeting) return
    setRecordNumber(selectedMeeting.record_number || '')
    setMeetingType(selectedMeeting.meeting_type || 'Reunião Ordinária')
    setTitle(selectedMeeting.title || '')
    setStartedAt(toLocalInput(selectedMeeting.started_at))
    setEndedAt(toLocalInput(selectedMeeting.ended_at))
    setLocationName(selectedMeeting.location_name || '')
    setCity(selectedMeeting.city || '')
    setStateUf(selectedMeeting.state || 'PB')
    setAddress(selectedMeeting.address || '')
    setPresident(selectedMeeting.meeting_president || '')
    setPresidentRole(selectedMeeting.meeting_president_role || '')
    setSecretary(selectedMeeting.meeting_secretary || '')
    setSecretaryRole(selectedMeeting.meeting_secretary_role || '')
    setDevotional(selectedMeeting.section_devotional || '')
    setAgenda(selectedMeeting.section_agenda || '')
    setResolutions(selectedMeeting.section_resolutions || '')
    setObservations(selectedMeeting.section_observations || '')
    setClosing(selectedMeeting.section_closing || '')
  }, [selectedMeeting])

  const createMutation = useMutation({
    mutationFn: () =>
      api.post<MeetingItem>('/api/meetings/', {
        record_number: newRecNum.trim(),
        meeting_type: newType,
        title: newTitle.trim() || null,
        started_at: newStartedAt,
        location_name: newLocation.trim() || null,
        city: newCity.trim() || null,
        state: newState.trim() || 'PB',
        meeting_president: newPresident.trim() || null,
      }),
    onSuccess: (created) => {
      queryClient.invalidateQueries({ queryKey: ['meetings', user?.organization_id] })
      setNewOpen(false)
      setSelectedId(created.id)
      setEditorTab('attendees')
    },
    onError: (err: Error) => setNewError(err.message),
  })

  const saveMutation = useMutation({
    mutationFn: (override?: Record<string, string>) =>
      api.put<MeetingItem>(`/api/meetings/${selectedId}`, {
        record_number: recordNumber.trim(),
        meeting_type: meetingType,
        title: title.trim() || null,
        started_at: startedAt || undefined,
        ended_at: endedAt || undefined,
        location_name: locationName.trim() || null,
        city: city.trim() || null,
        state: stateUf.trim() || 'PB',
        address: address.trim() || null,
        meeting_president: president.trim() || null,
        meeting_president_role: presidentRole.trim() || null,
        meeting_secretary: secretary.trim() || null,
        meeting_secretary_role: secretaryRole.trim() || null,
        section_devotional: devotional,
        section_agenda: agenda,
        section_resolutions: resolutions,
        section_observations: observations,
        section_closing: closing,
        ...(override || {}),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['meeting-detail', selectedId] })
      queryClient.invalidateQueries({ queryKey: ['meetings', user?.organization_id] })
      setEditingSec(null)
      setMsg({ type: 'success', text: 'Ata salva com sucesso!' })
    },
    onError: (err: Error) => setMsg({ type: 'error', text: err.message }),
  })

  const toggleStatusMutation = useMutation({
    mutationFn: (nextStatus: 'draft' | 'published') =>
      api.put<MeetingItem>(`/api/meetings/${selectedId}`, { status: nextStatus }),
    onSuccess: (_, nextStatus) => {
      queryClient.invalidateQueries({ queryKey: ['meeting-detail', selectedId] })
      queryClient.invalidateQueries({ queryKey: ['meetings', user?.organization_id] })
      setMsg({
        type: 'success',
        text: nextStatus === 'published' ? 'Ata publicada!' : 'Ata reaberta para edição.',
      })
    },
    onError: (err: Error) => setMsg({ type: 'error', text: err.message }),
  })

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/api/meetings/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['meetings', user?.organization_id] })
      setSelectedId(null)
    },
  })

  const loadAttendeesMutation = useMutation({
    mutationFn: () => api.post(`/api/meetings/${selectedId}/load-attendees`, {}),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['meeting-detail', selectedId] })
      queryClient.invalidateQueries({ queryKey: ['meetings', user?.organization_id] })
      setMsg({ type: 'success', text: 'Lista de presentes carregada com sucesso!' })
    },
    onError: (err: Error) => setMsg({ type: 'error', text: err.message }),
  })

  const toggleAttendeeMutation = useMutation({
    mutationFn: ({ attendeeId, isPresent }: { attendeeId: string; isPresent: boolean }) =>
      api.put(`/api/meetings/${selectedId}/attendees/${attendeeId}`, { is_present: isPresent }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['meeting-detail', selectedId] })
      queryClient.invalidateQueries({ queryKey: ['meetings', user?.organization_id] })
    },
  })

  const addAttendeeMutation = useMutation({
    mutationFn: () =>
      api.post(`/api/meetings/${selectedId}/attendees`, {
        attendee_type: attType,
        name: attName.trim(),
        local_name: attLocal.trim() || null,
        is_present: true,
      }),
    onSuccess: () => {
      setAttName('')
      setAttLocal('')
      queryClient.invalidateQueries({ queryKey: ['meeting-detail', selectedId] })
      queryClient.invalidateQueries({ queryKey: ['meetings', user?.organization_id] })
    },
    onError: (err: Error) => setMsg({ type: 'error', text: err.message }),
  })

  const removeAttendeeMutation = useMutation({
    mutationFn: (attendeeId: string) =>
      api.delete(`/api/meetings/${selectedId}/attendees/${attendeeId}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['meeting-detail', selectedId] })
      queryClient.invalidateQueries({ queryKey: ['meetings', user?.organization_id] })
    },
  })

  const openNewMeetingModal = async () => {
    setNewRecNum(`01/${new Date().getFullYear()}`)
    setNewType('Reunião Ordinária')
    setNewTitle('')
    const now = new Date()
    const pad = (n: number) => String(n).padStart(2, '0')
    setNewStartedAt(
      `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T${pad(now.getHours())}:00`,
    )
    setNewLocation('')
    setNewCity('')
    setNewState('PB')
    setNewPresident('')
    setNewError(null)
    setNewOpen(true)

    try {
      const prefill = await api.get<{
        location_name?: string
        city?: string
        state?: string
        meeting_president?: string
      }>('/api/meetings/prefill')
      if (prefill.location_name) setNewLocation(prefill.location_name)
      if (prefill.city) setNewCity(prefill.city)
      if (prefill.state) setNewState(prefill.state)
      if (prefill.meeting_president) setNewPresident(prefill.meeting_president)
    } catch {
      // ignore prefill failure
    }
  }

  const handleDownloadPdf = async (meeting: MeetingItem) => {
    setPdfLoading(true)
    setMsg(null)
    try {
      const token = getAccessToken()
      const res = await fetch(`${API_BASE_URL}/api/meetings/${meeting.id}/pdf`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      })
      if (!res.ok) throw new Error('Erro ao gerar PDF da ata.')
      const blob = await res.blob()
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `Ata_${(meeting.record_number || 'sem-numero').replace(/\//g, '-')}.pdf`
      a.click()
      URL.revokeObjectURL(url)
    } catch (err) {
      setMsg({ type: 'error', text: (err as Error).message })
    } finally {
      setPdfLoading(false)
    }
  }

  const isPublished = selectedMeeting?.status === 'published'

  // Agrupamento de delegados por Local para Federação
  const delegatesByLocal = useMemo(() => {
    if (!selectedMeeting) return []
    const delegates = selectedMeeting.attendees.filter((a) => a.attendee_type === 'delegate')
    const map = new Map<string, AttendeeItem[]>()
    for (const d of delegates) {
      const key = d.local_name || 'Sem UMP Local informada'
      if (!map.has(key)) map.set(key, [])
      map.get(key)!.push(d)
    }
    return Array.from(map.entries())
  }, [selectedMeeting])

  // ── Visualização do Editor de Ata ──
  if (selectedId) {
    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                setSelectedId(null)
                setMsg(null)
              }}
              className="rounded-xl border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-50"
              title="Voltar"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl font-bold text-slate-900">
                  Ata {selectedMeeting?.record_number || ''}
                </h1>
                {selectedMeeting && (
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                      isPublished
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-amber-50 text-amber-700'
                    }`}
                  >
                    {isPublished ? 'Publicada' : 'Rascunho'}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500">
                {selectedMeeting?.meeting_type}
                {selectedMeeting?.title ? ` — ${selectedMeeting.title}` : ''}
              </p>
            </div>
          </div>

          {selectedMeeting && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => handleDownloadPdf(selectedMeeting)}
                disabled={pdfLoading}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
              >
                {pdfLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin text-blue-600" />
                ) : (
                  <Download className="h-4 w-4 text-blue-600" />
                )}
                <span>Baixar PDF</span>
              </button>

              <button
                type="button"
                onClick={() => toggleStatusMutation.mutate(isPublished ? 'draft' : 'published')}
                disabled={toggleStatusMutation.isPending}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-semibold text-white transition disabled:opacity-60 ${
                  isPublished
                    ? 'bg-amber-600 hover:bg-amber-700'
                    : 'bg-emerald-600 hover:bg-emerald-700'
                }`}
              >
                {isPublished ? <Unlock className="h-4 w-4" /> : <Lock className="h-4 w-4" />}
                <span>{isPublished ? 'Despublicar' : 'Publicar Ata'}</span>
              </button>

              {!isPublished && (
                <button
                  type="button"
                  onClick={() => saveMutation.mutate(undefined)}
                  disabled={saveMutation.isPending}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#1a2a6c] px-4 py-2 text-sm font-semibold text-white hover:opacity-95 disabled:opacity-60"
                >
                  {saveMutation.isPending ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Save className="h-4 w-4" />
                  )}
                  <span>Salvar</span>
                </button>
              )}
            </div>
          )}
        </div>

        {msg && (
          <div
            className={`flex items-center justify-between rounded-xl border px-4 py-3 text-sm ${
              msg.type === 'success'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : 'border-red-200 bg-red-50 text-red-700'
            }`}
          >
            <span>{msg.text}</span>
            <button type="button" onClick={() => setMsg(null)}>
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 text-sm font-semibold">
          {(
            [
              { id: 'info', label: 'Dados Gerais' },
              {
                id: 'attendees',
                label: `Presentes (${selectedMeeting?.counts?.total_present ?? 0})`,
              },
              { id: 'text', label: 'Texto da Ata' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setEditorTab(t.id)}
              className={`rounded-lg px-4 py-1.5 transition ${
                editorTab === t.id
                  ? 'bg-[#1a2a6c] text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {loadingDetail || !selectedMeeting ? (
          <div className="flex justify-center py-12">
            <Loader2 className="h-6 w-6 animate-spin text-blue-600" />
          </div>
        ) : editorTab === 'info' ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <div className="grid gap-4 md:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Nº do Registro
                </label>
                <input
                  type="text"
                  value={recordNumber}
                  onChange={(e) => setRecordNumber(e.target.value)}
                  disabled={isPublished}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500 disabled:bg-slate-50"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Tipo de Reunião
                </label>
                <select
                  value={meetingType}
                  onChange={(e) => setMeetingType(e.target.value)}
                  disabled={isPublished}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500 disabled:bg-slate-50"
                >
                  {MEETING_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Título / Assunto
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  disabled={isPublished}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500 disabled:bg-slate-50"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Início
                </label>
                <input
                  type="datetime-local"
                  value={startedAt}
                  onChange={(e) => setStartedAt(e.target.value)}
                  disabled={isPublished}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500 disabled:bg-slate-50"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Término
                </label>
                <input
                  type="datetime-local"
                  value={endedAt}
                  onChange={(e) => setEndedAt(e.target.value)}
                  disabled={isPublished}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500 disabled:bg-slate-50"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Local (Igreja / Salão)
                </label>
                <input
                  type="text"
                  value={locationName}
                  onChange={(e) => setLocationName(e.target.value)}
                  disabled={isPublished}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500 disabled:bg-slate-50"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Cidade</label>
                <input
                  type="text"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  disabled={isPublished}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500 disabled:bg-slate-50"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">UF</label>
                <input
                  type="text"
                  value={stateUf}
                  onChange={(e) => setStateUf(e.target.value.toUpperCase().slice(0, 2))}
                  disabled={isPublished}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm uppercase outline-none focus:border-blue-500 disabled:bg-slate-50"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Endereço</label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  disabled={isPublished}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500 disabled:bg-slate-50"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Presidente da Reunião
                </label>
                <input
                  type="text"
                  value={president}
                  onChange={(e) => setPresident(e.target.value)}
                  disabled={isPublished}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500 disabled:bg-slate-50"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Cargo do Presidente
                </label>
                <input
                  type="text"
                  value={presidentRole}
                  onChange={(e) => setPresidentRole(e.target.value)}
                  disabled={isPublished}
                  placeholder="Ex: Presidente"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500 disabled:bg-slate-50"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Secretário(a) da Ata
                </label>
                <input
                  type="text"
                  value={secretary}
                  onChange={(e) => setSecretary(e.target.value)}
                  disabled={isPublished}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500 disabled:bg-slate-50"
                />
              </div>
            </div>
          </div>
        ) : editorTab === 'attendees' ? (
          <div className="space-y-4">
            {!isPublished && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                <button
                  type="button"
                  onClick={() => loadAttendeesMutation.mutate()}
                  disabled={loadAttendeesMutation.isPending}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-blue-50 px-3.5 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-100 disabled:opacity-60"
                >
                  {loadAttendeesMutation.isPending ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Users className="h-3.5 w-3.5" />
                  )}
                  <span>
                    Carregar Diretoria e {isFederation ? 'Delegados' : 'Sócios'} Automaticamente
                  </span>
                </button>

                <form
                  onSubmit={(e) => {
                    e.preventDefault()
                    if (!attName.trim()) return
                    addAttendeeMutation.mutate()
                  }}
                  className="flex flex-wrap items-center gap-2"
                >
                  <select
                    value={attType}
                    onChange={(e) => setAttType(e.target.value as AttendeeItem['attendee_type'])}
                    className="rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs outline-none focus:border-blue-500"
                  >
                    <option value="visitor">Visitante</option>
                    {isFederation ? (
                      <option value="delegate">Delegado</option>
                    ) : (
                      <option value="member">Sócio</option>
                    )}
                    <option value="board">Diretoria</option>
                    <option value="presbyterial">Conselheiro / Sec. Presb.</option>
                  </select>
                  <input
                    type="text"
                    value={attName}
                    onChange={(e) => setAttName(e.target.value)}
                    placeholder="Nome do presente..."
                    className="w-44 rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs outline-none focus:border-blue-500"
                  />
                  {(attType === 'delegate' || attType === 'visitor') && (
                    <input
                      type="text"
                      value={attLocal}
                      onChange={(e) => setAttLocal(e.target.value)}
                      placeholder="Igreja / UMP Local"
                      className="w-36 rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs outline-none focus:border-blue-500"
                    />
                  )}
                  <button
                    type="submit"
                    disabled={addAttendeeMutation.isPending}
                    className="inline-flex items-center gap-1 rounded-xl bg-[#1a2a6c] px-3 py-1.5 text-xs font-semibold text-white hover:opacity-95"
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    <span>Adicionar</span>
                  </button>
                </form>
              </div>
            )}

            <div className="space-y-4">
              {ATTENDEE_GROUPS.map((group) => {
                const list = selectedMeeting.attendees.filter((a) => a.attendee_type === group.key)
                if (list.length === 0) return null

                return (
                  <div
                    key={group.key}
                    className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs"
                  >
                    <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50 px-4 py-2.5">
                      <span className="text-xs font-bold uppercase tracking-wide text-slate-600">
                        {group.label}
                      </span>
                      <span className="text-xs font-semibold text-slate-500">
                        {list.filter((a) => a.is_present).length} / {list.length} presentes
                      </span>
                    </div>

                    {group.key === 'delegate' && delegatesByLocal.length > 0 ? (
                      <div className="divide-y divide-slate-100">
                        {delegatesByLocal.map(([localName, localDelegates]) => (
                          <div key={localName} className="p-3">
                            <div className="mb-2 text-xs font-bold text-[#1a2a6c]">{localName}</div>
                            <div className="grid gap-1.5 sm:grid-cols-2">
                              {localDelegates.map((a) => (
                                <div
                                  key={a.id}
                                  className="flex items-center justify-between rounded-xl border border-slate-100 px-3 py-2 text-sm"
                                >
                                  <label className="flex flex-1 cursor-pointer items-center gap-2.5">
                                    <input
                                      type="checkbox"
                                      checked={a.is_present}
                                      disabled={isPublished}
                                      onChange={(e) =>
                                        toggleAttendeeMutation.mutate({
                                          attendeeId: a.id,
                                          isPresent: e.target.checked,
                                        })
                                      }
                                      className="h-4 w-4 rounded border-slate-300 text-blue-600"
                                    />
                                    <span
                                      className={
                                        a.is_present
                                          ? 'font-medium text-slate-800'
                                          : 'text-slate-400 line-through'
                                      }
                                    >
                                      {a.name}
                                    </span>
                                  </label>
                                  {!isPublished && (
                                    <button
                                      type="button"
                                      onClick={() => removeAttendeeMutation.mutate(a.id)}
                                      className="rounded-lg p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </button>
                                  )}
                                </div>
                              ))}
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="grid gap-1.5 p-3 sm:grid-cols-2">
                        {list.map((a) => (
                          <div
                            key={a.id}
                            className="flex items-center justify-between rounded-xl border border-slate-100 px-3 py-2 text-sm"
                          >
                            <label className="flex flex-1 cursor-pointer items-center gap-2.5">
                              <input
                                type="checkbox"
                                checked={a.is_present}
                                disabled={isPublished}
                                onChange={(e) =>
                                  toggleAttendeeMutation.mutate({
                                    attendeeId: a.id,
                                    isPresent: e.target.checked,
                                  })
                                }
                                className="h-4 w-4 rounded border-slate-300 text-blue-600"
                              />
                              <div className="min-w-0">
                                <span
                                  className={
                                    a.is_present
                                      ? 'font-medium text-slate-800'
                                      : 'text-slate-400 line-through'
                                  }
                                >
                                  {a.name}
                                </span>
                                {a.local_name && (
                                  <span className="ml-1.5 text-xs text-slate-400">
                                    ({a.local_name})
                                  </span>
                                )}
                              </div>
                            </label>
                            {!isPublished && (
                              <button
                                type="button"
                                onClick={() => removeAttendeeMutation.mutate(a.id)}
                                className="rounded-lg p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )
              })}

              {selectedMeeting.attendees.length === 0 && (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-white py-12 text-center text-sm text-slate-500">
                  Nenhum presente registrado ainda. Clique em &ldquo;Carregar Diretoria e{' '}
                  {isFederation ? 'Delegados' : 'Sócios'} Automaticamente&rdquo;.
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
              {(
                [
                  {
                    id: 'devotional' as const,
                    title: '1. Ato Devocional / Abertura',
                    subtitle: 'Leitura bíblica, oração, cânticos e abertura',
                    value: devotional,
                  },
                  {
                    id: 'agenda' as const,
                    title: '2. Pauta / Expediente',
                    subtitle: 'Itens e assuntos apresentados na reunião',
                    value: agenda,
                  },
                  {
                    id: 'resolutions' as const,
                    title: '3. Resoluções e Deliberações',
                    subtitle: 'Decisões votadas e encaminhamentos',
                    value: resolutions,
                  },
                  {
                    id: 'observations' as const,
                    title: '4. Observações Gerais',
                    subtitle: 'Avisos, registros adicionais e notas',
                    value: observations,
                  },
                  {
                    id: 'closing' as const,
                    title: '5. Encerramento',
                    subtitle: 'Oração final, horário de término e fecho da ata',
                    value: closing,
                  },
                ] as const
              ).map((sec) => {
                const filled = sec.value.trim().length > 0
                return (
                  <div
                    key={sec.id}
                    onClick={() => setEditingSec(sec.id)}
                    className={`flex cursor-pointer flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition hover:border-blue-300 hover:bg-blue-50/20 ${
                      sec.id === 'resolutions' ? 'md:col-span-2' : ''
                    }`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="font-bold text-slate-900">{sec.title}</h3>
                          <p className="mt-0.5 text-xs text-slate-500">{sec.subtitle}</p>
                        </div>
                        <span
                          className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                            filled
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-slate-100 text-slate-500'
                          }`}
                        >
                          {filled ? 'Preenchido' : 'Vazio'}
                        </span>
                      </div>
                      <p className="mt-3 line-clamp-4 whitespace-pre-line text-sm text-slate-600">
                        {filled
                          ? sec.value
                          : 'Clique para abrir o editor amplo com recursos de parágrafo, tópico, sub-tópico e lista numerada.'}
                      </p>
                    </div>
                    <div className="mt-4 flex justify-end border-t border-slate-100 pt-3">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          setEditingSec(sec.id)
                        }}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#1a2a6c] px-3.5 py-1.5 text-xs font-semibold text-white hover:opacity-95"
                      >
                        {isPublished ? (
                          <>
                            <Eye className="h-3.5 w-3.5" />
                            <span>Visualizar</span>
                          </>
                        ) : (
                          <>
                            <Pencil className="h-3.5 w-3.5" />
                            <span>Editar Seção</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>

            {editingSec === 'devotional' && (
              <TextSectionModal
                title="1. Ato Devocional / Abertura"
                subtitle={`Ata ${selectedMeeting.record_number}`}
                placeholder="Digite os tópicos do ato devocional..."
                initialValue={devotional}
                readOnly={isPublished}
                saving={saveMutation.isPending}
                onClose={() => setEditingSec(null)}
                onSave={(val) => {
                  setDevotional(val)
                  saveMutation.mutate({ section_devotional: val })
                }}
              />
            )}

            {editingSec === 'agenda' && (
              <TextSectionModal
                title="2. Pauta / Expediente"
                subtitle={`Ata ${selectedMeeting.record_number}`}
                placeholder="Digite os itens da pauta..."
                initialValue={agenda}
                readOnly={isPublished}
                saving={saveMutation.isPending}
                onClose={() => setEditingSec(null)}
                onSave={(val) => {
                  setAgenda(val)
                  saveMutation.mutate({ section_agenda: val })
                }}
              />
            )}

            {editingSec === 'resolutions' && (
              <TextSectionModal
                title="3. Resoluções e Deliberações"
                subtitle={`Ata ${selectedMeeting.record_number}`}
                placeholder="Digite as resoluções tomadas..."
                initialValue={resolutions}
                readOnly={isPublished}
                saving={saveMutation.isPending}
                onClose={() => setEditingSec(null)}
                onSave={(val) => {
                  setResolutions(val)
                  saveMutation.mutate({ section_resolutions: val })
                }}
              />
            )}

            {editingSec === 'observations' && (
              <TextSectionModal
                title="4. Observações Gerais"
                subtitle={`Ata ${selectedMeeting.record_number}`}
                placeholder="Observações gerais da reunião..."
                initialValue={observations}
                readOnly={isPublished}
                saving={saveMutation.isPending}
                onClose={() => setEditingSec(null)}
                onSave={(val) => {
                  setObservations(val)
                  saveMutation.mutate({ section_observations: val })
                }}
              />
            )}

            {editingSec === 'closing' && (
              <TextSectionModal
                title="5. Encerramento"
                subtitle={`Ata ${selectedMeeting.record_number}`}
                placeholder="Registro do encerramento..."
                initialValue={closing}
                readOnly={isPublished}
                saving={saveMutation.isPending}
                onClose={() => setEditingSec(null)}
                onSave={(val) => {
                  setClosing(val)
                  saveMutation.mutate({ section_closing: val })
                }}
              />
            )}
          </div>
        )}
      </div>
    )
  }

  // ── Listagem de Atas ──
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Secretaria — Atas e Reuniões
          </h1>
          <p className="text-sm text-slate-500">
            Registre atas, controle a lista de presentes e gere os documentos oficiais em PDF.
          </p>
        </div>

        <button
          type="button"
          onClick={openNewMeetingModal}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#1a2a6c] px-4 py-2 text-sm font-semibold text-white shadow-xs hover:opacity-95"
        >
          <Plus className="h-4 w-4" />
          <span>Nova Ata / Reunião</span>
        </button>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-12">
          <Loader2 className="h-6 w-6 animate-spin text-blue-600" />
        </div>
      ) : meetings.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white py-14 text-center">
          <FileText className="mb-2 h-8 w-8 text-slate-300" />
          <p className="text-sm text-slate-500">Nenhuma ata registrada ainda.</p>
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {meetings.map((m) => (
            <div
              key={m.id}
              onClick={() => {
                setSelectedId(m.id)
                setEditorTab('info')
                setMsg(null)
              }}
              className="cursor-pointer rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition hover:border-blue-300 hover:bg-blue-50/20"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-slate-900">Ata {m.record_number}</span>
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600">
                      {m.meeting_type}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        m.status === 'published'
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-amber-50 text-amber-700'
                      }`}
                    >
                      {m.status === 'published' && <CheckCircle2 className="h-3 w-3" />}
                      {m.status === 'published' ? 'Publicada' : 'Rascunho'}
                    </span>
                  </div>
                  {m.title && <p className="mt-1 text-sm font-medium text-slate-700">{m.title}</p>}
                </div>

                {m.status !== 'published' && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation()
                      if (window.confirm(`Excluir Ata ${m.record_number}?`)) {
                        deleteMutation.mutate(m.id)
                      }
                    }}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                    title="Excluir"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-slate-500">
                <span className="inline-flex items-center gap-1">
                  <Calendar className="h-3.5 w-3.5 text-slate-400" />
                  {formatDateTimePt(m.started_at)}
                </span>
                {m.location_name && (
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5 text-slate-400" />
                    {m.location_name}
                  </span>
                )}
                <span className="inline-flex items-center gap-1">
                  <Users className="h-3.5 w-3.5 text-slate-400" />
                  {m.counts?.total_present ?? 0} presentes
                </span>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Modal Nova Ata */}
      {newOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]"
          onClick={() => setNewOpen(false)}
        >
          <div
            className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">Nova Reunião / Ata</h2>
              <button
                type="button"
                onClick={() => setNewOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {newError && (
              <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                {newError}
              </div>
            )}

            <form
              onSubmit={(e: FormEvent) => {
                e.preventDefault()
                if (!newRecNum.trim() || !newStartedAt) {
                  setNewError('Informe o número do registro e a data/hora de início.')
                  return
                }
                setNewError(null)
                createMutation.mutate()
              }}
              className="space-y-4"
            >
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Nº do Registro
                  </label>
                  <input
                    type="text"
                    value={newRecNum}
                    onChange={(e) => setNewRecNum(e.target.value)}
                    placeholder="Ex: 01/2026"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Tipo</label>
                  <select
                    value={newType}
                    onChange={(e) => setNewType(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500"
                  >
                    {MEETING_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Título / Assunto <span className="font-normal text-slate-400">(opcional)</span>
                </label>
                <input
                  type="text"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Data e Hora de Início
                  </label>
                  <input
                    type="datetime-local"
                    value={newStartedAt}
                    onChange={(e) => setNewStartedAt(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Presidente da Reunião
                  </label>
                  <input
                    type="text"
                    value={newPresident}
                    onChange={(e) => setNewPresident(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Local</label>
                  <input
                    type="text"
                    value={newLocation}
                    onChange={(e) => setNewLocation(e.target.value)}
                    placeholder="Igreja / Salão"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Cidade / UF
                  </label>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={newCity}
                      onChange={(e) => setNewCity(e.target.value)}
                      placeholder="Cidade"
                      className="min-w-0 flex-1 rounded-xl border border-slate-200 px-2.5 py-2 text-sm outline-none focus:border-blue-500"
                    />
                    <input
                      type="text"
                      value={newState}
                      onChange={(e) => setNewState(e.target.value.toUpperCase().slice(0, 2))}
                      className="w-12 rounded-xl border border-slate-200 px-2 py-2 text-center text-sm uppercase outline-none focus:border-blue-500"
                    />
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setNewOpen(false)}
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
                  <span>Criar Ata</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
