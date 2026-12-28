import { useState, useEffect, type FormEvent } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  Landmark,
  Plus,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Copy,
  Check,
  Download,
  Send,
  Lock,
  Unlock,
  Trash2,
  X,
  Loader2,
  Users,
  FileText,
  Pencil,
  ShieldCheck,
  RotateCcw,
  Save,
} from 'lucide-react'
import { api, API_BASE_URL, getAccessToken } from '../lib/api'
import { useAuth } from '../contexts/AuthContext'
import { TextSectionModal } from '../components/TextSectionModal'

interface CommissionItem {
  id: string
  name: string
  description?: string | null
  relator_name?: string | null
  access_token: string
  opinion_report: string
  status: string
  is_locked: boolean
  has_opinion: boolean
  final_report_url?: string | null
  members: { id: string; delegate_name: string; is_relator: boolean }[]
  documents: { id: string; title: string; document_url?: string | null }[]
}

interface CongressItem {
  id: string
  title: string
  fiscal_year: number
  description?: string | null
  status: string
  min_delegates?: number
  max_delegates?: number
  convocation_status?: string
  convocation_text?: string | null
  convocation_date?: string | null
  convocation_city?: string | null
  commissions?: CommissionItem[]
}

interface CredentialRow {
  id: string | null
  local_ump_id: string
  local_ump_name: string
  church_name?: string | null
  status: string
  city?: string | null
  pastor_name?: string | null
  pastor_token?: string | null
  pastor_selfie_url?: string | null
  pastor_approved_at?: string | null
  president_name?: string | null
  delegates_count: number
  delegates: { id?: string; member_id?: string | null; delegate_name: string; is_optional?: boolean }[]
  notes?: string | null
}

interface CredentialsResponse {
  congress_id: string
  congress_title: string
  fiscal_year: number
  min_delegates: number
  max_delegates: number
  summary: {
    total_local_umps: number
    total_submitted: number
    total_pending: number
    total_delegates: number
  }
  credentials: CredentialRow[]
}

interface ActiveForLocalResponse {
  has_active_congress: boolean
  active_congresses?: { id: string; title: string; fiscal_year: number }[]
  congress?: CongressItem
  credential?: CredentialRow
  members?: { id: string; full_name: string }[]
}

const CRED_STATUS_LABELS: Record<string, { label: string; cls: string }> = {
  nao_iniciada: { label: 'Não iniciada', cls: 'bg-slate-100 text-slate-600' },
  rascunho: { label: 'Rascunho', cls: 'bg-slate-100 text-slate-700' },
  aguardando_pastor: { label: 'Aguardando Pastor', cls: 'bg-amber-50 text-amber-700' },
  aprovado_pastor: { label: 'Aprovada pelo Pastor', cls: 'bg-blue-50 text-blue-700' },
  em_correcao: { label: 'Em Correção', cls: 'bg-orange-50 text-orange-700' },
  enviada: { label: 'Enviada', cls: 'bg-indigo-50 text-indigo-700' },
  homologada: { label: 'Homologada', cls: 'bg-emerald-50 text-emerald-700' },
}

async function openAuthPdf(path: string, filename?: string) {
  const token = getAccessToken()
  const res = await fetch(`${API_BASE_URL}${path}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  })
  if (!res.ok) throw new Error('Erro ao abrir PDF.')
  const blob = await res.blob()
  const url = URL.createObjectURL(blob)
  if (filename) {
    const a = document.createElement('a')
    a.href = url
    a.download = filename
    a.click()
    URL.revokeObjectURL(url)
  } else {
    window.open(url, '_blank', 'noopener,noreferrer')
  }
}

export function CongressesPage() {
  const { isFederation } = useAuth()
  return isFederation ? <FederationCongressesView /> : <LocalCredentialView />
}

// ── VISÃO UMP LOCAL (CREDENCIAL DOS DELEGADOS) ────────────────
function LocalCredentialView() {
  const { user } = useAuth()
  const queryClient = useQueryClient()
  const [selectedCongressId, setSelectedCongressId] = useState('')
  const [selectedMemberIds, setSelectedMemberIds] = useState<string[]>([])
  const [pastorName, setPastorName] = useState('')
  const [city, setCity] = useState('')
  const [notes, setNotes] = useState('')
  const [copied, setCopied] = useState(false)
  const [msg, setMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

  const { data, isLoading } = useQuery<ActiveForLocalResponse>({
    queryKey: ['congress-active-local', user?.organization_id, selectedCongressId],
    queryFn: () =>
      api.get<ActiveForLocalResponse>(
        selectedCongressId
          ? `/api/congresses/active-for-local?congress_id=${selectedCongressId}`
          : '/api/congresses/active-for-local',
      ),
  })

  useEffect(() => {
    if (!data?.credential) return
    setPastorName(data.credential.pastor_name || '')
    setCity(data.credential.city || '')
    setNotes(data.credential.notes || '')
    setSelectedMemberIds(
      (data.credential.delegates || [])
        .map((d) => d.member_id)
        .filter((id): id is string => !!id),
    )
  }, [data?.credential?.id])

  const saveMutation = useMutation({
    mutationFn: () => {
      const members = data?.members || []
      const delegates = selectedMemberIds
        .map((id) => members.find((m) => m.id === id))
        .filter((m): m is { id: string; full_name: string } => !!m)
        .map((m) => ({ member_id: m.id, delegate_name: m.full_name, is_optional: false }))
      return api.post(`/api/congresses/${data!.congress!.id}/my-credential`, {
        delegates,
        pastor_name: pastorName.trim() || null,
        city: city.trim() || null,
        notes: notes.trim() || null,
      })
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['congress-active-local'] })
      setMsg({ type: 'success', text: 'Credencial salva com sucesso!' })
    },
    onError: (err: Error) => setMsg({ type: 'error', text: err.message }),
  })

  const submitMutation = useMutation({
    mutationFn: () => api.post(`/api/congresses/credentials/${data!.credential!.id}/submit`, {}),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['congress-active-local'] })
      setMsg({ type: 'success', text: 'Credencial enviada oficialmente à Federação!' })
    },
    onError: (err: Error) => setMsg({ type: 'error', text: err.message }),
  })

  if (isLoading) {
    return (
      <div className="flex justify-center py-14">
        <Loader2 className="h-6 w-6 animate-spin text-blue-600" />
      </div>
    )
  }

  if (!data?.has_active_congress || !data.congress || !data.credential) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Credencial de Delegados</h1>
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white py-16 text-center">
          <Landmark className="mb-2 h-9 w-9 text-slate-300" />
          <p className="text-sm text-slate-500">
            Nenhum congresso ativo no momento para envio de credenciais.
          </p>
        </div>
      </div>
    )
  }

  const congress = data.congress
  const cred = data.credential
  const members = data.members || []
  const maxDel = congress.max_delegates || 5
  const minDel = congress.min_delegates || 1
  const isLocked = cred.status === 'enviada' || cred.status === 'homologada'
  const pastorApproved = Boolean(cred.pastor_approved_at || cred.pastor_selfie_url)
  const stInfo = CRED_STATUS_LABELS[cred.status] || {
    label: cred.status,
    cls: 'bg-slate-100 text-slate-700',
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">{congress.title}</h1>
            <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${stInfo.cls}`}>
              {stInfo.label}
            </span>
          </div>
          <p className="text-sm text-slate-500">
            Selecione entre {minDel} e {maxDel} delegados e obtenha a aprovação do pastor para envio.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(data.active_congresses?.length || 0) > 1 && (
            <select
              value={selectedCongressId || congress.id}
              onChange={(e) => setSelectedCongressId(e.target.value)}
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700"
            >
              {data.active_congresses!.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title} ({c.fiscal_year})
                </option>
              ))}
            </select>
          )}
          {cred.id && (
            <button
              type="button"
              onClick={() => openAuthPdf(`/api/congresses/credentials/${cred.id}/pdf`)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Download className="h-4 w-4 text-blue-600" />
              <span>PDF da Credencial</span>
            </button>
          )}
        </div>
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

      {/* Aprovação do Pastor */}
      <div
        className={`rounded-2xl border p-5 ${
          pastorApproved
            ? 'border-emerald-200 bg-emerald-50/70'
            : 'border-amber-200 bg-amber-50/60'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            {cred.pastor_selfie_url ? (
              <img
                src={cred.pastor_selfie_url}
                alt="Aprovação pastoral"
                className="h-12 w-12 rounded-full border-2 border-emerald-500 object-cover"
              />
            ) : (
              <div
                className={`flex h-11 w-11 items-center justify-center rounded-full ${
                  pastorApproved ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'
                }`}
              >
                {pastorApproved ? (
                  <CheckCircle2 className="h-5 w-5" />
                ) : (
                  <Clock className="h-5 w-5" />
                )}
              </div>
            )}
            <div>
              <div className="text-sm font-bold text-slate-900">
                {pastorApproved
                  ? 'Credencial aprovada pelo Pastor!'
                  : 'Aguardando aprovação do Pastor'}
              </div>
              <p className="text-xs text-slate-600">
                {pastorApproved
                  ? 'A selfie e confirmação pastoral já estão registradas. Você já pode enviar à Federação.'
                  : 'Envie o link abaixo para o pastor aprovar a credencial dos delegados.'}
              </p>
            </div>
          </div>

          {cred.pastor_token && !isLocked && (
            <button
              type="button"
              onClick={() => {
                const link = `${window.location.origin}/pages/credencial-pastor.html?token=${cred.pastor_token}`
                navigator.clipboard.writeText(link)
                setCopied(true)
                setTimeout(() => setCopied(false), 2000)
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 ring-1 ring-slate-200 hover:bg-slate-50"
            >
              {copied ? (
                <Check className="h-3.5 w-3.5 text-emerald-600" />
              ) : (
                <Copy className="h-3.5 w-3.5 text-blue-600" />
              )}
              <span>{copied ? 'Link Copiado!' : 'Copiar Link do Pastor'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Formulário da Credencial */}
      <div className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Nome do Pastor
            </label>
            <input
              type="text"
              value={pastorName}
              onChange={(e) => setPastorName(e.target.value)}
              disabled={isLocked}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500 disabled:bg-slate-50"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">Cidade</label>
            <input
              type="text"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              disabled={isLocked}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500 disabled:bg-slate-50"
            />
          </div>
        </div>

        <div>
          <div className="mb-2 flex items-center justify-between">
            <label className="text-xs font-semibold text-slate-600">
              Delegados Selecionados ({selectedMemberIds.length}/{maxDel})
            </label>
          </div>
          <div className="grid max-h-64 gap-2 overflow-y-auto rounded-xl border border-slate-200 p-3 sm:grid-cols-2">
            {members.map((m) => {
              const checked = selectedMemberIds.includes(m.id)
              const disabledCheck = isLocked || (!checked && selectedMemberIds.length >= maxDel)
              return (
                <label
                  key={m.id}
                  className={`flex cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2 text-sm transition ${
                    checked
                      ? 'border-blue-300 bg-blue-50/70 font-semibold text-[#1a2a6c]'
                      : 'border-slate-100 text-slate-700 hover:bg-slate-50'
                  } ${disabledCheck ? 'opacity-60' : ''}`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={disabledCheck}
                    onChange={(e) =>
                      setSelectedMemberIds((prev) =>
                        e.target.checked ? [...prev, m.id] : prev.filter((id) => id !== m.id),
                      )
                    }
                    className="h-4 w-4 rounded border-slate-300 text-blue-600"
                  />
                  <span className="truncate">{m.full_name}</span>
                </label>
              )
            })}
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-600">
            Observações <span className="font-normal text-slate-400">(opcional)</span>
          </label>
          <textarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            disabled={isLocked}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500 disabled:bg-slate-50"
          />
        </div>

        {!isLocked && (
          <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-4">
            <button
              type="button"
              disabled={saveMutation.isPending}
              onClick={() => saveMutation.mutate()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              {saveMutation.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Save className="h-4 w-4" />
              )}
              <span>Salvar Rascunho</span>
            </button>
            <button
              type="button"
              disabled={
                submitMutation.isPending || !pastorApproved || selectedMemberIds.length < minDel
              }
              onClick={() => {
                if (window.confirm('Enviar a credencial oficialmente à Federação?')) {
                  submitMutation.mutate()
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitMutation.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
              <span>Enviar Credencial</span>
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

// ── VISÃO FEDERAÇÃO (CONGRESSOS, COMISSÕES, CREDENCIAIS, CONVOCAÇÃO) ──
function FederationCongressesView() {
  const { user } = useAuth()
  const queryClient = useQueryClient()

  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [tab, setTab] = useState<'commissions' | 'credentials' | 'convocation'>('commissions')
  const [msg, setMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null)
  const [copiedId, setCopiedId] = useState<string | null>(null)

  // Modal novo congresso
  const [newCongOpen, setNewCongOpen] = useState(false)
  const [congTitle, setCongTitle] = useState('')
  const [congYear, setCongYear] = useState(new Date().getFullYear())
  const [congDesc, setCongDesc] = useState('')

  // Modal nova comissão
  const [newCommOpen, setNewCommOpen] = useState(false)
  const [commName, setCommName] = useState('')
  const [commDesc, setCommDesc] = useState('')

  // Modal parecer comissão / convocação
  const [editingOpinionComm, setEditingOpinionComm] = useState<CommissionItem | null>(null)
  const [editingConvocation, setEditingConvocation] = useState(false)

  // Limites de delegados
  const [minDel, setMinDel] = useState(1)
  const [maxDel, setMaxDel] = useState(5)

  const { data: congresses = [], isLoading } = useQuery<CongressItem[]>({
    queryKey: ['congresses', user?.organization_id],
    queryFn: () => api.get<CongressItem[]>('/api/congresses/'),
  })

  const { data: congress, isLoading: loadingDetail } = useQuery<CongressItem>({
    queryKey: ['congress-detail', selectedId],
    queryFn: () => api.get<CongressItem>(`/api/congresses/${selectedId}`),
    enabled: !!selectedId,
  })

  const { data: credentialsData, isLoading: loadingCreds } = useQuery<CredentialsResponse>({
    queryKey: ['congress-credentials', selectedId],
    queryFn: () => api.get<CredentialsResponse>(`/api/congresses/${selectedId}/credentials`),
    enabled: !!selectedId && tab === 'credentials',
  })

  useEffect(() => {
    if (credentialsData) {
      setMinDel(credentialsData.min_delegates || 1)
      setMaxDel(credentialsData.max_delegates || 5)
    }
  }, [credentialsData?.congress_id, credentialsData?.min_delegates, credentialsData?.max_delegates])

  const createCongMutation = useMutation({
    mutationFn: () =>
      api.post<CongressItem>('/api/congresses/', {
        title: congTitle.trim(),
        fiscal_year: congYear,
        description: congDesc.trim() || null,
      }),
    onSuccess: (created) => {
      queryClient.invalidateQueries({ queryKey: ['congresses'] })
      setNewCongOpen(false)
      setSelectedId(created.id)
    },
    onError: (err: Error) => setMsg({ type: 'error', text: err.message }),
  })

  const createCommMutation = useMutation({
    mutationFn: () =>
      api.post(`/api/congresses/${selectedId}/commissions`, {
        name: commName.trim(),
        description: commDesc.trim() || null,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['congress-detail', selectedId] })
      setNewCommOpen(false)
      setCommName('')
      setCommDesc('')
    },
    onError: (err: Error) => setMsg({ type: 'error', text: err.message }),
  })

  const saveOpinionMutation = useMutation({
    mutationFn: ({ commId, text }: { commId: string; text: string }) =>
      api.put(`/api/congresses/commissions/${commId}/opinion`, { opinion_report: text }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['congress-detail', selectedId] })
      setEditingOpinionComm(null)
      setMsg({ type: 'success', text: 'Parecer salvo com sucesso!' })
    },
    onError: (err: Error) => setMsg({ type: 'error', text: err.message }),
  })

  const approveCommMutation = useMutation({
    mutationFn: (commId: string) => api.post(`/api/congresses/commissions/${commId}/approve`, {}),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['congress-detail', selectedId] })
      setMsg({ type: 'success', text: 'Parecer aprovado e documento final gerado!' })
    },
    onError: (err: Error) => setMsg({ type: 'error', text: err.message }),
  })

  const deleteCommMutation = useMutation({
    mutationFn: (commId: string) => api.delete(`/api/congresses/commissions/${commId}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['congress-detail', selectedId] }),
  })

  const saveLimitsMutation = useMutation({
    mutationFn: () =>
      api.put(`/api/congresses/${selectedId}/delegate-limits`, {
        min_delegates: minDel,
        max_delegates: maxDel,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['congress-credentials', selectedId] })
      setMsg({ type: 'success', text: 'Limites de delegados atualizados!' })
    },
    onError: (err: Error) => setMsg({ type: 'error', text: err.message }),
  })

  const credActionMutation = useMutation({
    mutationFn: ({ path }: { path: string }) => api.post(path, {}),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['congress-credentials', selectedId] })
      setMsg({ type: 'success', text: 'Status da credencial atualizado!' })
    },
    onError: (err: Error) => setMsg({ type: 'error', text: err.message }),
  })

  const saveConvocationMutation = useMutation({
    mutationFn: (text: string) =>
      api.put(`/api/congresses/${selectedId}/convocation`, {
        convocation_type: 'texto',
        convocation_text: text,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['congress-detail', selectedId] })
      setEditingConvocation(false)
      setMsg({ type: 'success', text: 'Texto da convocação salvo!' })
    },
    onError: (err: Error) => setMsg({ type: 'error', text: err.message }),
  })

  const toggleCongressStatusMutation = useMutation({
    mutationFn: (close: boolean) =>
      api.post(`/api/congresses/${selectedId}/${close ? 'close' : 'reopen'}`, {}),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['congress-detail', selectedId] })
      queryClient.invalidateQueries({ queryKey: ['congresses'] })
    },
    onError: (err: Error) => setMsg({ type: 'error', text: err.message }),
  })

  if (selectedId) {
    const isClosed = congress?.status === 'encerrado'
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
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl font-bold text-slate-900">{congress?.title || '...'}</h1>
                {congress && (
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                      isClosed
                        ? 'bg-slate-200 text-slate-700'
                        : 'bg-emerald-50 text-emerald-700'
                    }`}
                  >
                    {isClosed ? 'Encerrado' : 'Ativo'}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500">Exercício {congress?.fiscal_year}</p>
            </div>
          </div>

          {congress && (
            <button
              type="button"
              onClick={() => {
                if (
                  window.confirm(
                    isClosed ? 'Reabrir este congresso?' : 'Encerrar este congresso?',
                  )
                ) {
                  toggleCongressStatusMutation.mutate(!isClosed)
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              {isClosed ? <Unlock className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
              <span>{isClosed ? 'Reabrir Congresso' : 'Encerrar Congresso'}</span>
            </button>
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
              { id: 'commissions', label: 'Comissões' },
              { id: 'credentials', label: 'Credenciais dos Delegados' },
              { id: 'convocation', label: 'Convocação' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`rounded-lg px-4 py-1.5 transition ${
                tab === t.id ? 'bg-[#1a2a6c] text-white' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {loadingDetail || !congress ? (
          <div className="flex justify-center py-12">
            <Loader2 className="h-6 w-6 animate-spin text-blue-600" />
          </div>
        ) : tab === 'commissions' ? (
          <div className="space-y-4">
            {!isClosed && (
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setNewCommOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#1a2a6c] px-4 py-2 text-sm font-semibold text-white hover:opacity-95"
                >
                  <Plus className="h-4 w-4" />
                  <span>Nova Comissão</span>
                </button>
              </div>
            )}

            {(congress.commissions || []).length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white py-12 text-center text-sm text-slate-500">
                Nenhuma comissão cadastrada neste congresso.
              </div>
            ) : (
              <div className="grid gap-4 md:grid-cols-2">
                {congress.commissions!.map((comm) => (
                  <div
                    key={comm.id}
                    className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h3 className="font-bold text-slate-900">{comm.name}</h3>
                          <p className="text-xs text-slate-500">
                            Relator: {comm.relator_name || 'Não definido'} • {comm.members.length}{' '}
                            membros
                          </p>
                        </div>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                            comm.status === 'aprovado'
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-amber-50 text-amber-700'
                          }`}
                        >
                          {comm.status === 'aprovado' ? 'Aprovado' : 'Em Elaboração'}
                        </span>
                      </div>

                      {comm.description && (
                        <p className="mt-2 text-xs text-slate-600">{comm.description}</p>
                      )}
                    </div>

                    <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            const link = `${window.location.origin}/pages/comissao-relator.html?token=${comm.access_token}`
                            navigator.clipboard.writeText(link)
                            setCopiedId(comm.id)
                            setTimeout(() => setCopiedId(null), 2000)
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          {copiedId === comm.id ? (
                            <Check className="h-3.5 w-3.5 text-emerald-600" />
                          ) : (
                            <Copy className="h-3.5 w-3.5 text-slate-400" />
                          )}
                          <span>Link Relator</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setEditingOpinionComm(comm)}
                          className="inline-flex items-center gap-1 rounded-lg bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-100"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          <span>Parecer</span>
                        </button>

                        {comm.final_report_url ? (
                          <a
                            href={comm.final_report_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
                          >
                            <Download className="h-3.5 w-3.5" />
                            <span>PDF Final</span>
                          </a>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              openAuthPdf(`/api/congresses/commissions/${comm.id}/preview-pdf`)
                            }
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                          >
                            <FileText className="h-3.5 w-3.5" />
                            <span>Prévia</span>
                          </button>
                        )}
                      </div>

                      <div className="flex items-center gap-1">
                        {!comm.is_locked && comm.has_opinion && (
                          <button
                            type="button"
                            onClick={() => {
                              if (window.confirm(`Aprovar o parecer da comissão "${comm.name}"?`)) {
                                approveCommMutation.mutate(comm.id)
                              }
                            }}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700"
                          >
                            <ShieldCheck className="h-3.5 w-3.5" />
                            <span>Aprovar</span>
                          </button>
                        )}
                        {!comm.is_locked && (
                          <button
                            type="button"
                            onClick={() => {
                              if (window.confirm(`Excluir comissão "${comm.name}"?`)) {
                                deleteCommMutation.mutate(comm.id)
                              }
                            }}
                            className="rounded-lg p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : tab === 'credentials' ? (
          loadingCreds || !credentialsData ? (
            <div className="flex justify-center py-12">
              <Loader2 className="h-6 w-6 animate-spin text-blue-600" />
            </div>
          ) : (
            <div className="space-y-5">
              {/* Cards resumo (sem o card de Aprovadas pelo Pastor) */}
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                  <div className="text-xs font-semibold uppercase text-slate-400">UMPs Locais</div>
                  <div className="mt-1 text-2xl font-bold text-slate-900">
                    {credentialsData.summary.total_local_umps}
                  </div>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                  <div className="text-xs font-semibold uppercase text-slate-400">
                    Credenciais Enviadas
                  </div>
                  <div className="mt-1 text-2xl font-bold text-emerald-700">
                    {credentialsData.summary.total_submitted}
                  </div>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                  <div className="text-xs font-semibold uppercase text-slate-400">Pendentes</div>
                  <div className="mt-1 text-2xl font-bold text-amber-600">
                    {credentialsData.summary.total_pending}
                  </div>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                  <div className="text-xs font-semibold uppercase text-slate-400">
                    Total de Delegados
                  </div>
                  <div className="mt-1 text-2xl font-bold text-[#1a2a6c]">
                    {credentialsData.summary.total_delegates}
                  </div>
                </div>
              </div>

              {/* Limites de delegados */}
              {!isClosed && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                  <div className="flex items-center gap-2 text-xs font-semibold text-slate-600">
                    <Users className="h-4 w-4 text-[#1a2a6c]" />
                    <span>Limite de delegados por UMP Local:</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min={1}
                      max={20}
                      value={minDel}
                      onChange={(e) => setMinDel(Number(e.target.value))}
                      className="w-16 rounded-lg border border-slate-200 px-2 py-1 text-center text-sm"
                    />
                    <span className="text-xs text-slate-400">até</span>
                    <input
                      type="number"
                      min={1}
                      max={20}
                      value={maxDel}
                      onChange={(e) => setMaxDel(Number(e.target.value))}
                      className="w-16 rounded-lg border border-slate-200 px-2 py-1 text-center text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => saveLimitsMutation.mutate()}
                      disabled={saveLimitsMutation.isPending}
                      className="rounded-lg bg-[#1a2a6c] px-3 py-1.5 text-xs font-semibold text-white hover:opacity-95"
                    >
                      Salvar Limites
                    </button>
                  </div>
                </div>
              )}

              {/* Tabela de credenciais */}
              <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-slate-100 bg-slate-50 text-xs font-semibold uppercase text-slate-500">
                      <tr>
                        <th className="px-4 py-3">UMP Local</th>
                        <th className="px-4 py-3">Status</th>
                        <th className="px-4 py-3">Delegados</th>
                        <th className="px-4 py-3 text-right">Ações</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {credentialsData.credentials.map((c) => {
                        const st = CRED_STATUS_LABELS[c.status] || {
                          label: c.status,
                          cls: 'bg-slate-100 text-slate-600',
                        }
                        return (
                          <tr key={c.local_ump_id} className="hover:bg-slate-50/70">
                            <td className="px-4 py-3">
                              <div className="font-semibold text-slate-900">{c.local_ump_name}</div>
                              {c.church_name && (
                                <div className="text-xs text-slate-400">{c.church_name}</div>
                              )}
                            </td>
                            <td className="px-4 py-3">
                              <span
                                className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${st.cls}`}
                              >
                                {st.label}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-xs text-slate-600">
                              {c.delegates_count > 0 ? (
                                <div>
                                  <span className="font-semibold text-slate-800">
                                    {c.delegates_count}
                                  </span>{' '}
                                  — {c.delegates.map((d) => d.delegate_name).join(', ')}
                                </div>
                              ) : (
                                '—'
                              )}
                            </td>
                            <td className="px-4 py-3 text-right">
                              {c.id && (c.status === 'enviada' || c.status === 'homologada') && (
                                <div className="inline-flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      openAuthPdf(`/api/congresses/credentials/${c.id}/pdf`)
                                    }
                                    className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                                  >
                                    PDF
                                  </button>
                                  {c.status === 'enviada' && !isClosed && (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          credActionMutation.mutate({
                                            path: `/api/congresses/credentials/${c.id}/homologate`,
                                          })
                                        }
                                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700"
                                      >
                                        <CheckCircle2 className="h-3.5 w-3.5" />
                                        <span>Homologar</span>
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          credActionMutation.mutate({
                                            path: `/api/congresses/credentials/${c.id}/enable-correction`,
                                          })
                                        }
                                        className="inline-flex items-center gap-1 rounded-lg border border-amber-200 px-2.5 py-1 text-xs font-semibold text-amber-700 hover:bg-amber-50"
                                      >
                                        <RotateCcw className="h-3.5 w-3.5" />
                                        <span>Correção</span>
                                      </button>
                                    </>
                                  )}
                                </div>
                              )}
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )
        ) : (
          /* Aba Convocação */
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <h3 className="font-bold text-slate-900">Edital / Carta de Convocação</h3>
                <p className="text-xs text-slate-500">
                  Status: <strong>{congress.convocation_status || 'rascunho'}</strong>
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => openAuthPdf(`/api/congresses/${congress.id}/convocation/pdf`)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <Download className="h-3.5 w-3.5 text-blue-600" />
                  <span>PDF da Convocação</span>
                </button>
                {!isClosed && (
                  <button
                    type="button"
                    onClick={() => setEditingConvocation(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#1a2a6c] px-3.5 py-2 text-xs font-semibold text-white hover:opacity-95"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    <span>Editar Texto</span>
                  </button>
                )}
              </div>
            </div>
            <p className="mt-4 whitespace-pre-line text-sm text-slate-700">
              {congress.convocation_text || 'Nenhum texto de convocação redigido ainda.'}
            </p>
          </div>
        )}

        {/* Modal Parecer da Comissão */}
        {editingOpinionComm && (
          <TextSectionModal
            title={`Parecer — ${editingOpinionComm.name}`}
            subtitle={congress?.title}
            initialValue={editingOpinionComm.opinion_report || ''}
            readOnly={editingOpinionComm.is_locked}
            saving={saveOpinionMutation.isPending}
            onClose={() => setEditingOpinionComm(null)}
            onSave={(val) =>
              saveOpinionMutation.mutate({ commId: editingOpinionComm.id, text: val })
            }
          />
        )}

        {/* Modal Texto Convocação */}
        {editingConvocation && congress && (
          <TextSectionModal
            title="Texto da Convocação"
            subtitle={congress.title}
            initialValue={congress.convocation_text || ''}
            readOnly={isClosed}
            saving={saveConvocationMutation.isPending}
            onClose={() => setEditingConvocation(false)}
            onSave={(val) => saveConvocationMutation.mutate(val)}
          />
        )}

        {/* Modal Nova Comissão */}
        {newCommOpen && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]"
            onClick={() => setNewCommOpen(false)}
          >
            <div
              className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-lg font-bold text-slate-900">Nova Comissão</h2>
                <button
                  type="button"
                  onClick={() => setNewCommOpen(false)}
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <form
                onSubmit={(e: FormEvent) => {
                  e.preventDefault()
                  if (!commName.trim()) return
                  createCommMutation.mutate()
                }}
                className="space-y-4"
              >
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Nome da Comissão
                  </label>
                  <input
                    type="text"
                    value={commName}
                    onChange={(e) => setCommName(e.target.value)}
                    placeholder="Ex: Comissão de Exame de Contas"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Descrição <span className="font-normal text-slate-400">(opcional)</span>
                  </label>
                  <textarea
                    rows={3}
                    value={commDesc}
                    onChange={(e) => setCommDesc(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500"
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setNewCommOpen(false)}
                    className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={createCommMutation.isPending}
                    className="rounded-xl bg-[#1a2a6c] px-4 py-2 text-sm font-semibold text-white"
                  >
                    Criar
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    )
  }

  // ── Listagem de Congressos (Federação) ──
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Congressos</h1>
          <p className="text-sm text-slate-500">
            Gerencie congressos, comissões de exame, convocação e credenciais dos delegados.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setCongTitle('')
            setCongYear(new Date().getFullYear())
            setCongDesc('')
            setNewCongOpen(true)
          }}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#1a2a6c] px-4 py-2 text-sm font-semibold text-white shadow-xs hover:opacity-95"
        >
          <Plus className="h-4 w-4" />
          <span>Novo Congresso</span>
        </button>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-12">
          <Loader2 className="h-6 w-6 animate-spin text-blue-600" />
        </div>
      ) : congresses.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white py-14 text-center">
          <Landmark className="mb-2 h-8 w-8 text-slate-300" />
          <p className="text-sm text-slate-500">Nenhum congresso cadastrado ainda.</p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {congresses.map((c) => (
            <div
              key={c.id}
              onClick={() => {
                setSelectedId(c.id)
                setTab('commissions')
                setMsg(null)
              }}
              className="cursor-pointer rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition hover:border-blue-300 hover:bg-blue-50/20"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="font-bold text-slate-900">{c.title}</h3>
                  <p className="mt-0.5 text-xs text-slate-500">Ano {c.fiscal_year}</p>
                </div>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                    c.status === 'encerrado'
                      ? 'bg-slate-100 text-slate-600'
                      : 'bg-emerald-50 text-emerald-700'
                  }`}
                >
                  {c.status === 'encerrado' ? 'Encerrado' : 'Ativo'}
                </span>
              </div>
              {c.description && <p className="mt-2 line-clamp-2 text-xs text-slate-600">{c.description}</p>}
            </div>
          ))}
        </div>
      )}

      {/* Modal Novo Congresso */}
      {newCongOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]"
          onClick={() => setNewCongOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">Novo Congresso</h2>
              <button
                type="button"
                onClick={() => setNewCongOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form
              onSubmit={(e: FormEvent) => {
                e.preventDefault()
                if (!congTitle.trim()) return
                createCongMutation.mutate()
              }}
              className="space-y-4"
            >
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Título</label>
                <input
                  type="text"
                  value={congTitle}
                  onChange={(e) => setCongTitle(e.target.value)}
                  placeholder="Ex: Congresso Anual 2026"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Ano</label>
                <input
                  type="number"
                  value={congYear}
                  onChange={(e) => setCongYear(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Descrição <span className="font-normal text-slate-400">(opcional)</span>
                </label>
                <textarea
                  rows={3}
                  value={congDesc}
                  onChange={(e) => setCongDesc(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setNewCongOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={createCongMutation.isPending}
                  className="rounded-xl bg-[#1a2a6c] px-4 py-2 text-sm font-semibold text-white"
                >
                  Criar Congresso
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
