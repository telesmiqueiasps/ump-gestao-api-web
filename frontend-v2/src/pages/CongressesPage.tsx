import { useState, useEffect, type FormEvent, type ChangeEvent } from 'react'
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
  FolderPlus,
  UserPlus,
  Upload,
  ExternalLink,
  BookOpen,
} from 'lucide-react'
import { api, API_BASE_URL, getAccessToken } from '../lib/api'
import { useAuth } from '../contexts/AuthContext'
import { TextSectionModal } from '../components/TextSectionModal'

interface CommissionMember {
  id: string
  delegate_id?: string | null
  delegate_name: string
  is_relator: boolean
}

interface CommissionDoc {
  id: string
  title: string
  category?: string
  origin_name?: string | null
  document_url?: string | null
}

interface CommissionItem {
  id: string
  name: string
  description?: string | null
  relator_id?: string | null
  relator_name?: string | null
  access_token: string
  opinion_report: string
  status: string
  is_locked: boolean
  has_opinion: boolean
  final_report_url?: string | null
  members: CommissionMember[]
  documents: CommissionDoc[]
}

interface CongressItem {
  id: string
  title: string
  fiscal_year: number
  description?: string | null
  status: string
  min_delegates?: number
  max_delegates?: number
  commissions?: CommissionItem[]
}

interface ConvocationData {
  congress_id: string
  convocation_type: string
  convocation_file_url?: string | null
  convocation_text: string
  convocation_status: string
  convocation_date: string
  convocation_city: string
  convocation_sent_at?: string | null
  president_name?: string | null
  secretary_name?: string | null
}

interface AvailableDoc {
  id: string
  title: string
  category: string
  origin_name?: string | null
  document_url: string
  external_reference_id?: string | null
}

interface DelegateOption {
  id: string
  full_name: string
  local_society?: string | null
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
  delegates: {
    id?: string
    member_id?: string | null
    delegate_name: string
    is_optional?: boolean
  }[]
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

// ── VISÃO UMP LOCAL (CREDENCIAL DOS DELEGADOS + CONVOCAÇÃO) ───
function LocalCredentialView() {
  const { user } = useAuth()
  const queryClient = useQueryClient()
  const [selectedCongressId, setSelectedCongressId] = useState('')
  const [selectedMemberIds, setSelectedMemberIds] = useState<string[]>([])
  const [pastorName, setPastorName] = useState('')
  const [city, setCity] = useState('')
  const [notes, setNotes] = useState('')
  const [copied, setCopied] = useState(false)
  const [readingConvocation, setReadingConvocation] = useState(false)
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

  const activeCongressId = data?.congress?.id

  const { data: convocation } = useQuery<ConvocationData>({
    queryKey: ['local-congress-convocation', activeCongressId],
    queryFn: () => api.get<ConvocationData>(`/api/congresses/${activeCongressId}/convocation`),
    enabled: !!activeCongressId,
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
        <Loader2 className="h-6 w-6 animate-spin text-[#1E3A9F]" />
      </div>
    )
  }

  if (!data?.has_active_congress || !data.congress || !data.credential) {
    return (
      <div className="space-y-4">
        <h1 className="font-title text-2xl font-bold text-[#111936]">Credencial de Delegados</h1>
        <div className="flex flex-col items-center justify-center rounded-[16px] border border-dashed border-[#E1E4EF] bg-white py-16 text-center">
          <Landmark className="mb-2 h-9 w-9 text-[#7D88A8]" />
          <p className="text-sm text-[#525D7A]">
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
            <h1 className="font-title text-2xl font-bold text-[#111936] sm:text-3xl">
              {congress.title}
            </h1>
            <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${stInfo.cls}`}>
              {stInfo.label}
            </span>
          </div>
          <p className="mt-1 text-sm text-[#525D7A]">
            Selecione entre {minDel} e {maxDel} delegados e obtenha a aprovação do pastor para envio.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(data.active_congresses?.length || 0) > 1 && (
            <select
              value={selectedCongressId || congress.id}
              onChange={(e) => setSelectedCongressId(e.target.value)}
              className="rounded-[10px] border border-[#7D88A8] bg-white px-3 py-2 text-sm font-semibold text-[#111936]"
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
              className="inline-flex items-center gap-1.5 rounded-[10px] border border-[#E1E4EF] bg-white px-3.5 py-2 text-sm font-semibold text-[#111936] hover:bg-[#F5F6FA]"
            >
              <Download className="h-4 w-4 text-[#1E3A9F]" />
              <span>PDF da Credencial</span>
            </button>
          )}
        </div>
      </div>

      {/* Card da Convocação Oficial para a Sociedade Local */}
      {convocation && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[16px] border border-[#1E3A9F]/25 bg-[#101C4E] p-4 text-white">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-[#1B2A68] text-[#E8A33D]">
              <BookOpen className="h-5 w-5" />
            </div>
            <div>
              <div className="text-sm font-bold text-white">Edital de Convocação do Congresso</div>
              <div className="text-xs text-[#C9D2F2]">
                Leia a convocação oficial emitida pela Federação ou baixe o PDF.
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setReadingConvocation(true)}
              className="inline-flex items-center gap-1.5 rounded-[10px] bg-white px-3.5 py-2 text-xs font-bold text-[#101C4E] hover:bg-[#F5F6FA]"
            >
              <BookOpen className="h-3.5 w-3.5" />
              <span>Ler Convocação</span>
            </button>
            <button
              type="button"
              onClick={() => openAuthPdf(`/api/congresses/${congress.id}/convocation/pdf`)}
              className="inline-flex items-center gap-1.5 rounded-[10px] border border-white/25 bg-[#1B2A68] px-3.5 py-2 text-xs font-bold text-white hover:bg-white/10"
            >
              <Download className="h-3.5 w-3.5 text-[#E8A33D]" />
              <span>Baixar PDF</span>
            </button>
          </div>
        </div>
      )}

      {msg && (
        <div
          className={`flex items-center justify-between rounded-[10px] border px-4 py-3 text-sm ${
            msg.type === 'success'
              ? 'border-[#0B6E4C]/30 bg-[#0B6E4C]/5 text-[#0B6E4C]'
              : 'border-[#A81C43]/30 bg-[#A81C43]/5 text-[#A81C43]'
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
        className={`rounded-[16px] border p-5 ${
          pastorApproved
            ? 'border-emerald-200 bg-emerald-50/70'
            : 'border-amber-200 bg-amber-50/60'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            {cred.pastor_selfie_url ? (
              <a href={cred.pastor_selfie_url} target="_blank" rel="noopener noreferrer">
                <img
                  src={cred.pastor_selfie_url}
                  alt="Aprovação pastoral"
                  className="h-12 w-12 rounded-full border-2 border-emerald-600 object-cover"
                />
              </a>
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
              <div className="text-sm font-bold text-[#111936]">
                {pastorApproved
                  ? 'Credencial aprovada pelo Pastor!'
                  : 'Aguardando aprovação do Pastor'}
              </div>
              <p className="text-xs text-[#525D7A]">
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
                const link = `${window.location.origin}/credencial-pastor?token=${cred.pastor_token}`
                navigator.clipboard.writeText(link)
                setCopied(true)
                setTimeout(() => setCopied(false), 2000)
              }}
              className="inline-flex items-center gap-1.5 rounded-[10px] bg-white px-3.5 py-2 text-xs font-semibold text-[#111936] ring-1 ring-[#E1E4EF] hover:bg-[#F5F6FA]"
            >
              {copied ? (
                <Check className="h-3.5 w-3.5 text-[#0B6E4C]" />
              ) : (
                <Copy className="h-3.5 w-3.5 text-[#1E3A9F]" />
              )}
              <span>{copied ? 'Link Copiado!' : 'Copiar Link do Pastor'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Formulário da Credencial */}
      <div className="space-y-5 rounded-[16px] border border-[#E1E4EF] bg-white p-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#525D7A]">
              Nome do Pastor
            </label>
            <input
              type="text"
              value={pastorName}
              onChange={(e) => setPastorName(e.target.value)}
              disabled={isLocked}
              className="w-full rounded-[10px] border border-[#7D88A8] px-3 py-2 text-sm disabled:bg-[#F5F6FA]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#525D7A]">Cidade</label>
            <input
              type="text"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              disabled={isLocked}
              className="w-full rounded-[10px] border border-[#7D88A8] px-3 py-2 text-sm disabled:bg-[#F5F6FA]"
            />
          </div>
        </div>

        <div>
          <label className="mb-2 block text-xs font-semibold text-[#525D7A]">
            Delegados Selecionados ({selectedMemberIds.length}/{maxDel})
          </label>
          <div className="grid max-h-64 gap-2 overflow-y-auto rounded-[10px] border border-[#E1E4EF] p-3 sm:grid-cols-2">
            {members.map((m) => {
              const checked = selectedMemberIds.includes(m.id)
              const disabledCheck = isLocked || (!checked && selectedMemberIds.length >= maxDel)
              return (
                <label
                  key={m.id}
                  className={`flex cursor-pointer items-center gap-2.5 rounded-[10px] border px-3 py-2 text-sm transition ${
                    checked
                      ? 'border-[#1E3A9F] bg-[#1E3A9F]/5 font-semibold text-[#101C4E]'
                      : 'border-[#E1E4EF] text-[#111936] hover:bg-[#F5F6FA]'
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
                    className="h-4 w-4 rounded accent-[#1E3A9F]"
                  />
                  <span className="truncate">{m.full_name}</span>
                </label>
              )
            })}
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-[#525D7A]">
            Observações <span className="font-normal">(opcional)</span>
          </label>
          <textarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            disabled={isLocked}
            className="w-full rounded-[10px] border border-[#7D88A8] px-3 py-2 text-sm disabled:bg-[#F5F6FA]"
          />
        </div>

        {!isLocked && (
          <div className="flex flex-wrap justify-end gap-2 border-t border-[#E1E4EF] pt-4">
            <button
              type="button"
              disabled={saveMutation.isPending}
              onClick={() => saveMutation.mutate()}
              className="inline-flex h-[44px] items-center gap-1.5 rounded-[10px] border border-[#1E3A9F] bg-white px-4 text-sm font-bold text-[#1E3A9F] hover:bg-[#F5F6FA]"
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
              className="inline-flex h-[44px] items-center gap-1.5 rounded-[10px] bg-[#0B6E4C] px-4 text-sm font-bold text-white hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-50"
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

      {/* Modal Leitura da Convocação */}
      {readingConvocation && convocation && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#111936]/55 p-4"
          onClick={() => setReadingConvocation(false)}
        >
          <div
            className="flex max-h-[86vh] w-full max-w-2xl flex-col overflow-hidden rounded-[16px] bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#E1E4EF] px-6 py-4">
              <div>
                <h2 className="text-lg font-bold text-[#111936]">Edital de Convocação</h2>
                <p className="text-xs text-[#525D7A]">{congress.title}</p>
              </div>
              <button type="button" onClick={() => setReadingConvocation(false)}>
                <X className="h-5 w-5 text-[#525D7A]" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-6">
              <div className="whitespace-pre-line text-sm leading-relaxed text-[#111936]">
                {convocation.convocation_text || 'Nenhum texto disponível.'}
              </div>
            </div>
            <div className="flex justify-end gap-2 border-t border-[#E1E4EF] px-6 py-3.5">
              <button
                type="button"
                onClick={() => openAuthPdf(`/api/congresses/${congress.id}/convocation/pdf`)}
                className="inline-flex items-center gap-1.5 rounded-[10px] bg-[#1E3A9F] px-4 py-2 text-sm font-bold text-white"
              >
                <Download className="h-4 w-4" />
                <span>Baixar PDF</span>
              </button>
              <button
                type="button"
                onClick={() => setReadingConvocation(false)}
                className="rounded-[10px] border border-[#E1E4EF] px-4 py-2 text-sm font-semibold text-[#525D7A]"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}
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

  // Modais da comissão: Parecer, Membros, Documentos
  const [editingOpinionComm, setEditingOpinionComm] = useState<CommissionItem | null>(null)
  const [membersModalComm, setMembersModalComm] = useState<CommissionItem | null>(null)
  const [selectedCommMemberIds, setSelectedCommMemberIds] = useState<string[]>([])
  const [selectedRelatorId, setSelectedRelatorId] = useState<string>('')

  const [docsModalComm, setDocsModalComm] = useState<CommissionItem | null>(null)
  const [uploadDocTitle, setUploadDocTitle] = useState('')
  const [uploadDocOrigin, setUploadDocOrigin] = useState('')
  const [uploadDocFile, setUploadDocFile] = useState<File | null>(null)

  // Modal foto pastor
  const [viewingSelfie, setViewingSelfie] = useState<{ url: string; label: string } | null>(null)

  // Convocação
  const [editingConvocation, setEditingConvocation] = useState(false)
  const [convCity, setConvCity] = useState('')
  const [convDate, setConvDate] = useState('')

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

  const { data: convocationData, isLoading: loadingConv } = useQuery<ConvocationData>({
    queryKey: ['congress-convocation', selectedId],
    queryFn: () => api.get<ConvocationData>(`/api/congresses/${selectedId}/convocation`),
    enabled: !!selectedId && tab === 'convocation',
  })

  const { data: fedDelegates = [] } = useQuery<DelegateOption[]>({
    queryKey: ['fed-delegates-comm', user?.organization_id],
    queryFn: () => api.get<DelegateOption[]>('/api/members/?active_only=true'),
    enabled: !!membersModalComm,
  })

  const { data: availableDocs = [], isLoading: loadingAvailDocs } = useQuery<AvailableDoc[]>({
    queryKey: ['congress-available-docs', selectedId, congress?.fiscal_year],
    queryFn: () =>
      api.get<AvailableDoc[]>(
        `/api/congresses/available-documents/list?year=${congress!.fiscal_year}&congress_id=${selectedId}`,
      ),
    enabled: !!docsModalComm && !!congress,
  })

  useEffect(() => {
    if (convocationData) {
      setConvCity(convocationData.convocation_city || '')
      setConvDate(convocationData.convocation_date || '')
    }
  }, [convocationData?.congress_id, convocationData?.convocation_city, convocationData?.convocation_date])

  useEffect(() => {
    if (credentialsData) {
      setMinDel(credentialsData.min_delegates || 1)
      setMaxDel(credentialsData.max_delegates || 5)
    }
  }, [credentialsData?.congress_id, credentialsData?.min_delegates, credentialsData?.max_delegates])

  // Sincroniza modal de documentos com a comissão mais recente
  const activeDocsComm = docsModalComm
    ? congress?.commissions?.find((c) => c.id === docsModalComm.id) || docsModalComm
    : null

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

  const saveCommMembersMutation = useMutation({
    mutationFn: () => {
      const membersPayload = selectedCommMemberIds
        .map((id) => fedDelegates.find((d) => d.id === id))
        .filter((d): d is DelegateOption => !!d)
        .map((d) => ({
          delegate_id: d.id,
          delegate_name: d.full_name,
          is_relator: d.id === selectedRelatorId,
        }))
      const relatorObj = fedDelegates.find((d) => d.id === selectedRelatorId)
      return api.put(`/api/congresses/commissions/${membersModalComm!.id}/members`, {
        relator_id: selectedRelatorId || null,
        relator_name: relatorObj?.full_name || null,
        members: membersPayload,
      })
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['congress-detail', selectedId] })
      setMembersModalComm(null)
      setMsg({ type: 'success', text: 'Membros e relator da comissão salvos!' })
    },
    onError: (err: Error) => setMsg({ type: 'error', text: err.message }),
  })

  const attachDocMutation = useMutation({
    mutationFn: (doc: AvailableDoc) =>
      api.post(`/api/congresses/commissions/${activeDocsComm!.id}/documents`, {
        title: doc.title,
        category: doc.category || 'sistema',
        origin_name: doc.origin_name || null,
        document_url: doc.document_url,
        external_reference_id: doc.external_reference_id || doc.id,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['congress-detail', selectedId] })
      queryClient.invalidateQueries({ queryKey: ['congress-available-docs'] })
      setMsg({ type: 'success', text: 'Documento anexado à comissão!' })
    },
    onError: (err: Error) => setMsg({ type: 'error', text: err.message }),
  })

  const uploadDocMutation = useMutation({
    mutationFn: async () => {
      const fd = new FormData()
      fd.append('title', uploadDocTitle.trim())
      fd.append('category', 'avulso')
      if (uploadDocOrigin.trim()) fd.append('origin_name', uploadDocOrigin.trim())
      fd.append('file', uploadDocFile!)
      return api.upload(`/api/congresses/commissions/${activeDocsComm!.id}/documents/upload`, fd)
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['congress-detail', selectedId] })
      setUploadDocTitle('')
      setUploadDocOrigin('')
      setUploadDocFile(null)
      setMsg({ type: 'success', text: 'Documento enviado com sucesso!' })
    },
    onError: (err: Error) => setMsg({ type: 'error', text: err.message }),
  })

  const removeDocMutation = useMutation({
    mutationFn: ({ commId, docId }: { commId: string; docId: string }) =>
      api.delete(`/api/congresses/commissions/${commId}/documents/${docId}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['congress-detail', selectedId] })
      queryClient.invalidateQueries({ queryKey: ['congress-available-docs'] })
    },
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
    mutationFn: (override?: { text?: string; city?: string; date?: string }) =>
      api.put(`/api/congresses/${selectedId}/convocation`, {
        convocation_type: 'texto',
        convocation_text: override?.text ?? convocationData?.convocation_text ?? '',
        convocation_city: override?.city ?? convCity,
        convocation_date: (override?.date ?? convDate) || null,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['congress-convocation', selectedId] })
      setEditingConvocation(false)
      setMsg({ type: 'success', text: 'Convocação salva com sucesso!' })
    },
    onError: (err: Error) => setMsg({ type: 'error', text: err.message }),
  })

  const sendConvocationMutation = useMutation({
    mutationFn: () => api.post(`/api/congresses/${selectedId}/convocation/send`, {}),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['congress-convocation', selectedId] })
      setMsg({ type: 'success', text: 'Convocação enviada oficialmente às Sociedades Locais!' })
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

  const deleteCongressMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/api/congresses/${id}`),
    onSuccess: (_, id) => {
      queryClient.invalidateQueries({ queryKey: ['congresses'] })
      if (selectedId === id) setSelectedId(null)
      setMsg({ type: 'success', text: 'Congresso excluído com sucesso.' })
    },
    onError: (err: Error) => setMsg({ type: 'error', text: err.message }),
  })

  const openMembersModal = (comm: CommissionItem) => {
    setMembersModalComm(comm)
    setSelectedCommMemberIds(
      comm.members.map((m) => m.delegate_id).filter((id): id is string => !!id),
    )
    setSelectedRelatorId(comm.relator_id || '')
  }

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
              className="rounded-[10px] border border-[#E1E4EF] bg-white p-2 text-[#525D7A] hover:bg-[#F5F6FA]"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="font-title text-xl font-bold text-[#111936]">
                  {congress?.title || '...'}
                </h1>
                {congress && (
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                      isClosed
                        ? 'bg-slate-200 text-slate-700'
                        : 'bg-[#0B6E4C]/10 text-[#0B6E4C]'
                    }`}
                  >
                    {isClosed ? 'Encerrado' : 'Ativo'}
                  </span>
                )}
              </div>
              <p className="text-xs text-[#525D7A]">Exercício {congress?.fiscal_year}</p>
            </div>
          </div>

          {congress && (
            <div className="flex flex-wrap items-center gap-2">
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
                className="inline-flex items-center gap-1.5 rounded-[10px] border border-[#E1E4EF] bg-white px-3.5 py-2 text-xs font-semibold text-[#111936] hover:bg-[#F5F6FA]"
              >
                {isClosed ? <Unlock className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
                <span>{isClosed ? 'Reabrir Congresso' : 'Encerrar Congresso'}</span>
              </button>
              <button
                type="button"
                disabled={deleteCongressMutation.isPending}
                onClick={() => {
                  if (
                    window.confirm(
                      `Tem certeza que deseja EXCLUIR permanentemente o congresso "${congress.title}" e todas as suas comissões e credenciais?`,
                    )
                  ) {
                    deleteCongressMutation.mutate(congress.id)
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-[10px] border border-[#A81C43]/30 bg-white px-3 py-2 text-xs font-semibold text-[#A81C43] hover:bg-[#A81C43]/5"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Excluir</span>
              </button>
            </div>
          )}
        </div>

        {msg && (
          <div
            className={`flex items-center justify-between rounded-[10px] border px-4 py-3 text-sm ${
              msg.type === 'success'
                ? 'border-[#0B6E4C]/30 bg-[#0B6E4C]/5 text-[#0B6E4C]'
                : 'border-[#A81C43]/30 bg-[#A81C43]/5 text-[#A81C43]'
            }`}
          >
            <span>{msg.text}</span>
            <button type="button" onClick={() => setMsg(null)}>
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        <div className="inline-flex flex-wrap rounded-[10px] border border-[#E1E4EF] bg-white p-1 text-sm font-semibold">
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
              className={`rounded-[8px] px-4 py-1.5 transition ${
                tab === t.id ? 'bg-[#101C4E] text-white' : 'text-[#525D7A] hover:bg-[#F5F6FA]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {loadingDetail || !congress ? (
          <div className="flex justify-center py-12">
            <Loader2 className="h-6 w-6 animate-spin text-[#1E3A9F]" />
          </div>
        ) : tab === 'commissions' ? (
          <div className="space-y-4">
            {!isClosed && (
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setNewCommOpen(true)}
                  className="inline-flex h-[44px] items-center gap-1.5 rounded-[10px] bg-[#1E3A9F] px-4 text-sm font-bold text-white hover:bg-[#1B2A68]"
                >
                  <Plus className="h-4 w-4" />
                  <span>Nova Comissão</span>
                </button>
              </div>
            )}

            {(congress.commissions || []).length === 0 ? (
              <div className="rounded-[16px] border border-dashed border-[#E1E4EF] bg-white py-12 text-center text-sm text-[#525D7A]">
                Nenhuma comissão cadastrada neste congresso.
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {congress.commissions!.map((comm) => (
                  <div
                    key={comm.id}
                    className="flex min-w-0 flex-col justify-between overflow-hidden rounded-[16px] border border-[#E1E4EF] bg-white p-5"
                  >
                    <div className="min-w-0">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="font-bold text-[#111936]">{comm.name}</h3>
                          <p className="text-xs text-[#525D7A]">
                            Relator: <strong>{comm.relator_name || 'Não definido'}</strong> •{' '}
                            {comm.members.length} membros • {comm.documents.length} docs
                          </p>
                        </div>
                        <span
                          className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                            comm.status === 'aprovado'
                              ? 'bg-[#0B6E4C]/10 text-[#0B6E4C]'
                              : 'bg-amber-50 text-amber-700'
                          }`}
                        >
                          {comm.status === 'aprovado' ? 'Aprovado' : 'Em Elaboração'}
                        </span>
                      </div>

                      {comm.description && (
                        <p className="mt-2 text-xs text-[#525D7A]">{comm.description}</p>
                      )}
                    </div>

                    <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#E1E4EF] pt-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openMembersModal(comm)}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#E1E4EF] px-2.5 py-1 text-xs font-semibold text-[#111936] hover:bg-[#F5F6FA]"
                        >
                          <UserPlus className="h-3.5 w-3.5 text-[#1E3A9F]" />
                          <span>Membros ({comm.members.length})</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setDocsModalComm(comm)}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#E1E4EF] px-2.5 py-1 text-xs font-semibold text-[#111936] hover:bg-[#F5F6FA]"
                        >
                          <FolderPlus className="h-3.5 w-3.5 text-[#8A5200]" />
                          <span>Documentos ({comm.documents.length})</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setEditingOpinionComm(comm)}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#1E3A9F]/10 px-2.5 py-1 text-xs font-semibold text-[#1E3A9F] hover:bg-[#1E3A9F]/15"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          <span>Parecer</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            const link = `${window.location.origin}/comissao?token=${comm.access_token}`
                            navigator.clipboard.writeText(link)
                            setCopiedId(comm.id)
                            setTimeout(() => setCopiedId(null), 2000)
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#E1E4EF] px-2.5 py-1 text-xs font-semibold text-[#525D7A] hover:bg-[#F5F6FA]"
                        >
                          {copiedId === comm.id ? (
                            <Check className="h-3.5 w-3.5 text-[#0B6E4C]" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                          <span>Link Relator</span>
                        </button>

                        {comm.final_report_url ? (
                          <a
                            href={comm.final_report_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-lg bg-[#0B6E4C]/10 px-2.5 py-1 text-xs font-semibold text-[#0B6E4C]"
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
                            className="inline-flex items-center gap-1 rounded-lg border border-[#E1E4EF] px-2.5 py-1 text-xs font-semibold text-[#525D7A] hover:bg-[#F5F6FA]"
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
                            className="inline-flex items-center gap-1 rounded-lg bg-[#0B6E4C] px-2.5 py-1 text-xs font-semibold text-white hover:opacity-95"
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
                            className="rounded-lg p-1 text-[#525D7A] hover:bg-red-50 hover:text-[#A81C43]"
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
              <Loader2 className="h-6 w-6 animate-spin text-[#1E3A9F]" />
            </div>
          ) : (
            <div className="space-y-5">
              {/* Cards resumo (sem o card de Aprovadas pelo Pastor) */}
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-[16px] border border-[#E1E4EF] bg-white p-4">
                  <div className="text-xs font-bold uppercase text-[#525D7A]">UMPs Locais</div>
                  <div className="mt-1 text-2xl font-bold text-[#111936]">
                    {credentialsData.summary.total_local_umps}
                  </div>
                </div>
                <div className="rounded-[16px] border border-[#E1E4EF] bg-white p-4">
                  <div className="text-xs font-bold uppercase text-[#525D7A]">
                    Credenciais Enviadas
                  </div>
                  <div className="mt-1 text-2xl font-bold text-[#0B6E4C]">
                    {credentialsData.summary.total_submitted}
                  </div>
                </div>
                <div className="rounded-[16px] border border-[#E1E4EF] bg-white p-4">
                  <div className="text-xs font-bold uppercase text-[#525D7A]">Pendentes</div>
                  <div className="mt-1 text-2xl font-bold text-[#8A5200]">
                    {credentialsData.summary.total_pending}
                  </div>
                </div>
                <div className="rounded-[16px] border border-[#E1E4EF] bg-white p-4">
                  <div className="text-xs font-bold uppercase text-[#525D7A]">
                    Total de Delegados
                  </div>
                  <div className="mt-1 text-2xl font-bold text-[#101C4E]">
                    {credentialsData.summary.total_delegates}
                  </div>
                </div>
              </div>

              {/* Limites de delegados */}
              {!isClosed && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-[16px] border border-[#E1E4EF] bg-white p-4">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#525D7A]">
                    <Users className="h-4 w-4 text-[#1E3A9F]" />
                    <span>Limite de delegados por UMP Local:</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min={1}
                      max={20}
                      value={minDel}
                      onChange={(e) => setMinDel(Number(e.target.value))}
                      className="w-16 rounded-lg border border-[#7D88A8] px-2 py-1 text-center text-sm"
                    />
                    <span className="text-xs text-[#525D7A]">até</span>
                    <input
                      type="number"
                      min={1}
                      max={20}
                      value={maxDel}
                      onChange={(e) => setMaxDel(Number(e.target.value))}
                      className="w-16 rounded-lg border border-[#7D88A8] px-2 py-1 text-center text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => saveLimitsMutation.mutate()}
                      disabled={saveLimitsMutation.isPending}
                      className="rounded-lg bg-[#1E3A9F] px-3 py-1.5 text-xs font-bold text-white"
                    >
                      Salvar Limites
                    </button>
                  </div>
                </div>
              )}

              {/* Tabela de credenciais com Foto do Pastor + Reverter Homologação / Voltar p/ Correção */}
              <div className="overflow-hidden rounded-[16px] border border-[#E1E4EF] bg-white">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-[#E1E4EF] bg-[#F5F6FA] text-xs font-bold uppercase text-[#525D7A]">
                      <tr>
                        <th className="px-4 py-3">UMP Local</th>
                        <th className="px-4 py-3">Status</th>
                        <th className="px-4 py-3">Aprovação Pastoral</th>
                        <th className="px-4 py-3">Delegados</th>
                        <th className="px-4 py-3 text-right">Ações</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E1E4EF]">
                      {credentialsData.credentials.map((c) => {
                        const st = CRED_STATUS_LABELS[c.status] || {
                          label: c.status,
                          cls: 'bg-slate-100 text-slate-600',
                        }
                        return (
                          <tr key={c.local_ump_id} className="hover:bg-[#F5F6FA]/60">
                            <td className="px-4 py-3">
                              <div className="font-semibold text-[#111936]">{c.local_ump_name}</div>
                              {c.church_name && (
                                <div className="text-xs text-[#525D7A]">{c.church_name}</div>
                              )}
                            </td>
                            <td className="px-4 py-3">
                              <span
                                className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${st.cls}`}
                              >
                                {st.label}
                              </span>
                            </td>
                            <td className="px-4 py-3">
                              {c.pastor_selfie_url ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setViewingSelfie({
                                      url: c.pastor_selfie_url!,
                                      label: `${c.pastor_name || 'Pastor'} — ${c.local_ump_name}`,
                                    })
                                  }
                                  className="inline-flex items-center gap-2 rounded-lg border border-[#E1E4EF] bg-white px-2 py-1 text-xs font-semibold text-[#111936] hover:border-[#1E3A9F]"
                                >
                                  <img
                                    src={c.pastor_selfie_url}
                                    alt="Selfie Pastor"
                                    className="h-7 w-7 rounded-full object-cover"
                                  />
                                  <span className="max-w-28 truncate">
                                    {c.pastor_name || 'Ver foto'}
                                  </span>
                                </button>
                              ) : (
                                <span className="text-xs text-[#525D7A]">—</span>
                              )}
                            </td>
                            <td className="px-4 py-3 text-xs text-[#525D7A]">
                              {c.delegates_count > 0 ? (
                                <div>
                                  <span className="font-bold text-[#111936]">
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
                                <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      openAuthPdf(`/api/congresses/credentials/${c.id}/pdf`)
                                    }
                                    className="rounded-lg border border-[#E1E4EF] px-2.5 py-1 text-xs font-semibold text-[#111936] hover:bg-[#F5F6FA]"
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
                                        className="inline-flex items-center gap-1 rounded-lg bg-[#0B6E4C] px-2.5 py-1 text-xs font-semibold text-white hover:opacity-95"
                                      >
                                        <CheckCircle2 className="h-3.5 w-3.5" />
                                        <span>Homologar</span>
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          if (
                                            window.confirm(
                                              `Devolver a credencial de ${c.local_ump_name} para ajuste?`,
                                            )
                                          ) {
                                            credActionMutation.mutate({
                                              path: `/api/congresses/credentials/${c.id}/enable-correction`,
                                            })
                                          }
                                        }}
                                        className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-[#8A5200] hover:bg-amber-100"
                                      >
                                        <RotateCcw className="h-3.5 w-3.5" />
                                        <span>Voltar p/ Ajuste</span>
                                      </button>
                                    </>
                                  )}
                                  {c.status === 'homologada' && !isClosed && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        if (
                                          window.confirm(
                                            `Reverter homologação e liberar correção para ${c.local_ump_name}? Os delegados homologados serão removidos até novo envio.`,
                                          )
                                        ) {
                                          credActionMutation.mutate({
                                            path: `/api/congresses/credentials/${c.id}/enable-correction`,
                                          })
                                        }
                                      }}
                                      className="inline-flex items-center gap-1 rounded-lg border border-[#A81C43]/40 bg-[#A81C43]/5 px-2.5 py-1 text-xs font-semibold text-[#A81C43] hover:bg-[#A81C43]/10"
                                    >
                                      <RotateCcw className="h-3.5 w-3.5" />
                                      <span>Reverter Homologação</span>
                                    </button>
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
          /* Aba Convocação (busca via GET /{id}/convocation) */
          loadingConv || !convocationData ? (
            <div className="flex justify-center py-12">
              <Loader2 className="h-6 w-6 animate-spin text-[#1E3A9F]" />
            </div>
          ) : (
            <div className="space-y-4 rounded-[16px] border border-[#E1E4EF] bg-white p-6">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E1E4EF] pb-4">
                <div>
                  <h3 className="font-bold text-[#111936]">Edital / Carta de Convocação</h3>
                  <p className="text-xs text-[#525D7A]">
                    Status: <strong className="uppercase">{convocationData.convocation_status}</strong>
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => openAuthPdf(`/api/congresses/${congress.id}/convocation/pdf`)}
                    className="inline-flex items-center gap-1.5 rounded-[10px] border border-[#E1E4EF] px-3.5 py-2 text-xs font-semibold text-[#111936] hover:bg-[#F5F6FA]"
                  >
                    <Download className="h-3.5 w-3.5 text-[#1E3A9F]" />
                    <span>PDF da Convocação</span>
                  </button>
                  {!isClosed && (
                    <>
                      <button
                        type="button"
                        onClick={() => setEditingConvocation(true)}
                        className="inline-flex items-center gap-1.5 rounded-[10px] bg-[#1E3A9F] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#1B2A68]"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        <span>Editar Texto</span>
                      </button>
                      <button
                        type="button"
                        disabled={sendConvocationMutation.isPending}
                        onClick={() => {
                          if (
                            window.confirm(
                              'Enviar a convocação oficialmente para todas as Sociedades Locais?',
                            )
                          ) {
                            sendConvocationMutation.mutate()
                          }
                        }}
                        className="inline-flex items-center gap-1.5 rounded-[10px] bg-[#0B6E4C] px-3.5 py-2 text-xs font-bold text-white hover:opacity-95"
                      >
                        <Send className="h-3.5 w-3.5" />
                        <span>Enviar Convocação</span>
                      </button>
                    </>
                  )}
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#525D7A]">Cidade</label>
                  <input
                    type="text"
                    value={convCity}
                    onChange={(e) => setConvCity(e.target.value)}
                    disabled={isClosed}
                    className="w-full rounded-[10px] border border-[#7D88A8] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#525D7A]">Data</label>
                  <input
                    type="date"
                    value={convDate}
                    onChange={(e) => setConvDate(e.target.value)}
                    disabled={isClosed}
                    className="w-full rounded-[10px] border border-[#7D88A8] px-3 py-2 text-sm"
                  />
                </div>
                {!isClosed && (
                  <div className="flex items-end">
                    <button
                      type="button"
                      disabled={saveConvocationMutation.isPending}
                      onClick={() => saveConvocationMutation.mutate({ city: convCity, date: convDate })}
                      className="inline-flex h-[38px] items-center gap-1.5 rounded-[10px] border border-[#1E3A9F] px-4 text-xs font-bold text-[#1E3A9F] hover:bg-[#F5F6FA]"
                    >
                      <Save className="h-3.5 w-3.5" />
                      <span>Salvar Cidade/Data</span>
                    </button>
                  </div>
                )}
              </div>

              <div className="rounded-[12px] border border-[#E1E4EF] bg-[#F5F6FA]/70 p-4 whitespace-pre-line text-sm leading-relaxed text-[#111936]">
                {convocationData.convocation_text || 'Nenhum texto de convocação redigido ainda.'}
              </div>
            </div>
          )
        )}

        {/* Modal Membros & Relator da Comissão */}
        {membersModalComm && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#111936]/55 p-4"
            onClick={() => setMembersModalComm(null)}
          >
            <div
              className="flex max-h-[88vh] w-full max-w-lg flex-col rounded-[16px] bg-white shadow-xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between border-b border-[#E1E4EF] px-6 py-4">
                <div>
                  <h2 className="text-base font-bold text-[#111936]">Membros da Comissão</h2>
                  <p className="text-xs text-[#525D7A]">{membersModalComm.name}</p>
                </div>
                <button type="button" onClick={() => setMembersModalComm(null)}>
                  <X className="h-5 w-5 text-[#525D7A]" />
                </button>
              </div>

              <div className="flex-1 space-y-4 overflow-y-auto p-6">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#525D7A]">
                    Relator da Comissão
                  </label>
                  <select
                    value={selectedRelatorId}
                    disabled={membersModalComm.is_locked}
                    onChange={(e) => {
                      const rid = e.target.value
                      setSelectedRelatorId(rid)
                      if (rid && !selectedCommMemberIds.includes(rid)) {
                        setSelectedCommMemberIds((prev) => [...prev, rid])
                      }
                    }}
                    className="w-full rounded-[10px] border border-[#7D88A8] bg-white px-3 py-2 text-sm"
                  >
                    <option value="">Selecione o relator...</option>
                    {fedDelegates.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.full_name} {d.local_society ? `(${d.local_society})` : ''}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-2 block text-xs font-semibold text-[#525D7A]">
                    Delegados na Comissão ({selectedCommMemberIds.length})
                  </label>
                  <div className="max-h-64 space-y-1.5 overflow-y-auto rounded-[10px] border border-[#E1E4EF] p-3">
                    {fedDelegates.map((d) => {
                      const checked = selectedCommMemberIds.includes(d.id)
                      return (
                        <label
                          key={d.id}
                          className="flex cursor-pointer items-center justify-between rounded-lg px-2 py-1.5 text-sm hover:bg-[#F5F6FA]"
                        >
                          <div className="flex items-center gap-2">
                            <input
                              type="checkbox"
                              checked={checked}
                              disabled={membersModalComm.is_locked}
                              onChange={(e) =>
                                setSelectedCommMemberIds((prev) =>
                                  e.target.checked
                                    ? [...prev, d.id]
                                    : prev.filter((id) => id !== d.id),
                                )
                              }
                              className="h-4 w-4 rounded accent-[#1E3A9F]"
                            />
                            <span className="font-medium text-[#111936]">{d.full_name}</span>
                          </div>
                          {d.local_society && (
                            <span className="text-xs text-[#525D7A]">{d.local_society}</span>
                          )}
                        </label>
                      )
                    })}
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-2 border-t border-[#E1E4EF] px-6 py-3.5">
                <button
                  type="button"
                  onClick={() => setMembersModalComm(null)}
                  className="rounded-[10px] border border-[#E1E4EF] px-4 py-2 text-sm font-semibold text-[#525D7A]"
                >
                  Fechar
                </button>
                {!membersModalComm.is_locked && (
                  <button
                    type="button"
                    disabled={saveCommMembersMutation.isPending}
                    onClick={() => saveCommMembersMutation.mutate()}
                    className="inline-flex items-center gap-1.5 rounded-[10px] bg-[#1E3A9F] px-4 py-2 text-sm font-bold text-white"
                  >
                    {saveCommMembersMutation.isPending && (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    )}
                    <span>Salvar Membros</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Modal Documentos da Comissão */}
        {activeDocsComm && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#111936]/55 p-4"
            onClick={() => setDocsModalComm(null)}
          >
            <div
              className="flex max-h-[90vh] w-full max-w-2xl flex-col rounded-[16px] bg-white shadow-xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between border-b border-[#E1E4EF] px-6 py-4">
                <div>
                  <h2 className="text-base font-bold text-[#111936]">Documentos da Comissão</h2>
                  <p className="text-xs text-[#525D7A]">{activeDocsComm.name}</p>
                </div>
                <button type="button" onClick={() => setDocsModalComm(null)}>
                  <X className="h-5 w-5 text-[#525D7A]" />
                </button>
              </div>

              <div className="flex-1 space-y-5 overflow-y-auto p-6">
                {/* Já anexados */}
                <div>
                  <h3 className="mb-2 text-xs font-bold uppercase text-[#525D7A]">
                    Documentos Vinculados ({activeDocsComm.documents.length})
                  </h3>
                  {activeDocsComm.documents.length === 0 ? (
                    <p className="text-xs text-[#525D7A]">Nenhum documento anexado ainda.</p>
                  ) : (
                    <div className="space-y-2">
                      {activeDocsComm.documents.map((doc) => (
                        <div
                          key={doc.id}
                          className="flex items-center justify-between gap-2 rounded-[10px] border border-[#E1E4EF] px-3 py-2 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="truncate font-bold text-[#111936]">{doc.title}</div>
                            {doc.origin_name && (
                              <div className="text-[#525D7A]">{doc.origin_name}</div>
                            )}
                          </div>
                          <div className="flex shrink-0 items-center gap-1.5">
                            {doc.document_url && (
                              <a
                                href={doc.document_url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 rounded-lg bg-[#1E3A9F]/10 px-2.5 py-1 font-semibold text-[#1E3A9F]"
                              >
                                <ExternalLink className="h-3 w-3" />
                                <span>Abrir</span>
                              </a>
                            )}
                            {!activeDocsComm.is_locked && (
                              <button
                                type="button"
                                onClick={() =>
                                  removeDocMutation.mutate({
                                    commId: activeDocsComm.id,
                                    docId: doc.id,
                                  })
                                }
                                className="rounded-lg p-1 text-[#525D7A] hover:bg-red-50 hover:text-[#A81C43]"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Anexar do Sistema */}
                {!activeDocsComm.is_locked && (
                  <>
                    <div className="border-t border-[#E1E4EF] pt-4">
                      <h3 className="mb-2 text-xs font-bold uppercase text-[#525D7A]">
                        Anexar Relatórios Publicados no Sistema
                      </h3>
                      {loadingAvailDocs ? (
                        <Loader2 className="h-4 w-4 animate-spin text-[#1E3A9F]" />
                      ) : availableDocs.length === 0 ? (
                        <p className="text-xs text-[#525D7A]">
                          Todos os relatórios disponíveis já foram vinculados ou não há novos.
                        </p>
                      ) : (
                        <div className="max-h-48 space-y-1.5 overflow-y-auto rounded-[10px] border border-[#E1E4EF] p-2.5">
                          {availableDocs.map((d) => (
                            <div
                              key={d.id}
                              className="flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-xs hover:bg-[#F5F6FA]"
                            >
                              <div className="min-w-0">
                                <div className="truncate font-semibold text-[#111936]">
                                  {d.title}
                                </div>
                                {d.origin_name && (
                                  <div className="text-[11px] text-[#525D7A]">{d.origin_name}</div>
                                )}
                              </div>
                              <button
                                type="button"
                                disabled={attachDocMutation.isPending}
                                onClick={() => attachDocMutation.mutate(d)}
                                className="shrink-0 rounded-lg bg-[#1E3A9F] px-2.5 py-1 font-bold text-white"
                              >
                                Anexar
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Upload de documento avulso */}
                    <form
                      onSubmit={(e: FormEvent) => {
                        e.preventDefault()
                        if (!uploadDocTitle.trim() || !uploadDocFile) return
                        uploadDocMutation.mutate()
                      }}
                      className="space-y-3 border-t border-[#E1E4EF] pt-4"
                    >
                      <h3 className="text-xs font-bold uppercase text-[#525D7A]">
                        Enviar Documento Avulso (PDF / Imagem)
                      </h3>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <input
                          type="text"
                          value={uploadDocTitle}
                          onChange={(e) => setUploadDocTitle(e.target.value)}
                          placeholder="Título do documento"
                          className="rounded-[10px] border border-[#7D88A8] px-3 py-2 text-xs"
                        />
                        <input
                          type="text"
                          value={uploadDocOrigin}
                          onChange={(e) => setUploadDocOrigin(e.target.value)}
                          placeholder="Origem (opcional)"
                          className="rounded-[10px] border border-[#7D88A8] px-3 py-2 text-xs"
                        />
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="file"
                          accept=".pdf,image/*"
                          onChange={(e: ChangeEvent<HTMLInputElement>) =>
                            setUploadDocFile(e.target.files?.[0] || null)
                          }
                          className="flex-1 text-xs"
                        />
                        <button
                          type="submit"
                          disabled={!uploadDocTitle.trim() || !uploadDocFile || uploadDocMutation.isPending}
                          className="inline-flex items-center gap-1.5 rounded-[10px] bg-[#0B6E4C] px-3.5 py-2 text-xs font-bold text-white disabled:opacity-50"
                        >
                          {uploadDocMutation.isPending ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Upload className="h-3.5 w-3.5" />
                          )}
                          <span>Enviar Arquivo</span>
                        </button>
                      </div>
                    </form>
                  </>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Modal Foto do Pastor */}
        {viewingSelfie && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#111936]/75 p-4"
            onClick={() => setViewingSelfie(null)}
          >
            <div
              className="w-full max-w-md overflow-hidden rounded-[16px] bg-white shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between border-b border-[#E1E4EF] px-5 py-3.5">
                <span className="text-sm font-bold text-[#111936]">{viewingSelfie.label}</span>
                <button type="button" onClick={() => setViewingSelfie(null)}>
                  <X className="h-5 w-5 text-[#525D7A]" />
                </button>
              </div>
              <div className="bg-black p-2">
                <img
                  src={viewingSelfie.url}
                  alt={viewingSelfie.label}
                  className="mx-auto max-h-[70vh] w-auto object-contain"
                />
              </div>
            </div>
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
        {editingConvocation && convocationData && (
          <TextSectionModal
            title="Texto da Convocação"
            subtitle={congress?.title}
            initialValue={convocationData.convocation_text || ''}
            readOnly={isClosed}
            saving={saveConvocationMutation.isPending}
            onClose={() => setEditingConvocation(false)}
            onSave={(val) => saveConvocationMutation.mutate({ text: val })}
          />
        )}

        {/* Modal Nova Comissão */}
        {newCommOpen && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#111936]/50 p-4"
            onClick={() => setNewCommOpen(false)}
          >
            <div
              className="w-full max-w-md rounded-[16px] bg-white p-6 shadow-xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-lg font-bold text-[#111936]">Nova Comissão</h2>
                <button type="button" onClick={() => setNewCommOpen(false)}>
                  <X className="h-5 w-5 text-[#525D7A]" />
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
                  <label className="mb-1 block text-xs font-semibold text-[#525D7A]">
                    Nome da Comissão
                  </label>
                  <input
                    type="text"
                    value={commName}
                    onChange={(e) => setCommName(e.target.value)}
                    placeholder="Ex: Comissão de Exame de Contas"
                    className="w-full rounded-[10px] border border-[#7D88A8] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#525D7A]">
                    Descrição <span className="font-normal">(opcional)</span>
                  </label>
                  <textarea
                    rows={3}
                    value={commDesc}
                    onChange={(e) => setCommDesc(e.target.value)}
                    className="w-full rounded-[10px] border border-[#7D88A8] px-3 py-2 text-sm"
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setNewCommOpen(false)}
                    className="rounded-[10px] border border-[#E1E4EF] px-4 py-2 text-sm font-semibold text-[#525D7A]"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={createCommMutation.isPending}
                    className="rounded-[10px] bg-[#1E3A9F] px-4 py-2 text-sm font-bold text-white"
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
          <h1 className="font-title text-[30px] leading-tight font-bold text-[#111936] sm:text-[34px]">
            Congressos
          </h1>
          <p className="mt-1 text-sm text-[#525D7A]">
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
          className="inline-flex h-[44px] items-center gap-1.5 rounded-[10px] bg-[#1E3A9F] px-4 text-sm font-bold text-white hover:bg-[#1B2A68]"
        >
          <Plus className="h-4 w-4" />
          <span>Novo Congresso</span>
        </button>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-12">
          <Loader2 className="h-6 w-6 animate-spin text-[#1E3A9F]" />
        </div>
      ) : congresses.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-[16px] border border-dashed border-[#E1E4EF] bg-white py-14 text-center">
          <Landmark className="mb-2 h-8 w-8 text-[#7D88A8]" />
          <p className="text-sm text-[#525D7A]">Nenhum congresso cadastrado ainda.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {congresses.map((c) => (
            <div
              key={c.id}
              onClick={() => {
                setSelectedId(c.id)
                setTab('commissions')
                setMsg(null)
              }}
              className="cursor-pointer rounded-[16px] border border-[#E1E4EF] bg-white p-5 transition hover:border-[#1E3A9F]"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="font-bold text-[#111936]">{c.title}</h3>
                  <p className="mt-0.5 text-xs text-[#525D7A]">Ano {c.fiscal_year}</p>
                </div>
                <div className="flex items-center gap-1.5">
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                      c.status === 'encerrado'
                        ? 'bg-slate-100 text-slate-600'
                        : 'bg-[#0B6E4C]/10 text-[#0B6E4C]'
                    }`}
                  >
                    {c.status === 'encerrado' ? 'Encerrado' : 'Ativo'}
                  </span>
                  <button
                    type="button"
                    title="Excluir congresso"
                    onClick={(e) => {
                      e.stopPropagation()
                      if (
                        window.confirm(
                          `Tem certeza que deseja EXCLUIR permanentemente o congresso "${c.title}"?`,
                        )
                      ) {
                        deleteCongressMutation.mutate(c.id)
                      }
                    }}
                    className="rounded-lg p-1.5 text-[#525D7A] hover:bg-[#A81C43]/10 hover:text-[#A81C43]"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
              {c.description && (
                <p className="mt-2 line-clamp-2 text-xs text-[#525D7A]">{c.description}</p>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Modal Novo Congresso */}
      {newCongOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#111936]/50 p-4"
          onClick={() => setNewCongOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-[16px] bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold text-[#111936]">Novo Congresso</h2>
              <button type="button" onClick={() => setNewCongOpen(false)}>
                <X className="h-5 w-5 text-[#525D7A]" />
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
                <label className="mb-1 block text-xs font-semibold text-[#525D7A]">Título</label>
                <input
                  type="text"
                  value={congTitle}
                  onChange={(e) => setCongTitle(e.target.value)}
                  placeholder="Ex: Congresso Anual 2026"
                  className="w-full rounded-[10px] border border-[#7D88A8] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#525D7A]">Ano</label>
                <input
                  type="number"
                  value={congYear}
                  onChange={(e) => setCongYear(Number(e.target.value))}
                  className="w-full rounded-[10px] border border-[#7D88A8] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#525D7A]">
                  Descrição <span className="font-normal">(opcional)</span>
                </label>
                <textarea
                  rows={3}
                  value={congDesc}
                  onChange={(e) => setCongDesc(e.target.value)}
                  className="w-full rounded-[10px] border border-[#7D88A8] px-3 py-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setNewCongOpen(false)}
                  className="rounded-[10px] border border-[#E1E4EF] px-4 py-2 text-sm font-semibold text-[#525D7A]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={createCongMutation.isPending}
                  className="rounded-[10px] bg-[#1E3A9F] px-4 py-2 text-sm font-bold text-white"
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
