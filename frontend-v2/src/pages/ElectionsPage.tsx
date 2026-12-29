import { useState, type FormEvent } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  Vote,
  Plus,
  Play,
  Square,
  ArrowRight,
  RotateCcw,
  Trash2,
  Copy,
  Check,
  Share2,
  Download,
  FileText,
  Trophy,
  X,
  Loader2,
  Users,
  CheckCircle2,
  Clock,
  UserX,
  Undo2,
} from 'lucide-react'
import { api, API_BASE_URL, getAccessToken } from '../lib/api'
import { useAuth } from '../contexts/AuthContext'

const ROLE_OPTIONS = [
  { key: 'presidente', label: 'Presidente' },
  { key: 'vice_presidente', label: 'Vice-Presidente' },
  { key: 'secretario_executivo', label: 'Secretário Executivo' },
  { key: '1_secretario', label: '1º Secretário' },
  { key: '2_secretario', label: '2º Secretário' },
  { key: 'tesoureiro', label: 'Tesoureiro' },
]

const ROLE_LABELS: Record<string, string> = Object.fromEntries(
  ROLE_OPTIONS.map((r) => [r.key, r.label]),
)

interface ActiveVoter {
  id: string
  member_id: string
  full_name: string
  avatar_url?: string | null
  access_code: string
  can_be_voted: boolean
  has_voted: boolean
}

interface ActiveStatus {
  session_id: string
  title: string
  status: 'config' | 'voting' | 'results' | 'completed'
  current_role: string
  current_round: number
  total_voters: number
  votes_cast: number
  voters: ActiveVoter[]
  current_round_candidates: { id: string; full_name: string; avatar_url?: string | null }[]
  declined_candidates: { id: string; full_name: string; avatar_url?: string | null }[]
}

interface RoundResultRow {
  candidate_id: string
  name: string
  votes: number
  percentage?: number
  is_declined?: boolean
  is_elected?: boolean
  will_advance_round_3?: boolean
}

interface RoundResults {
  elected: boolean
  winner_name?: string | null
  winner_id?: string | null
  winner_declined?: boolean
  declined_winner_name?: string | null
  next_step: string
  results: RoundResultRow[]
  total_votes: number
  current_round: number
  current_role: string
}

interface HistorySession {
  id: string
  title: string
  created_at: string
  elected_positions: Record<string, string>
}

interface MemberOption {
  id: string
  full_name: string
  member_type: string
  local_society?: string | null
  is_active: boolean
}

export function ElectionsPage() {
  const { user, isFederation } = useAuth()
  const queryClient = useQueryClient()

  const [msg, setMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null)
  const [copiedKey, setCopiedKey] = useState<string | null>(null)
  const [downloadingId, setDownloadingId] = useState<string | null>(null)
  const [voterFilter, setVoterFilter] = useState<'pending' | 'voted' | 'all'>('pending')
  const [declineSelectId, setDeclineSelectId] = useState('')

  // Modal nova eleição
  const [createOpen, setCreateOpen] = useState(false)
  const [newTitle, setNewTitle] = useState(`Eleição Diretoria ${new Date().getFullYear() + 1}`)
  const [selectedRoles, setSelectedRoles] = useState<string[]>([
    'presidente',
    'vice_presidente',
    '1_secretario',
    '2_secretario',
    'tesoureiro',
  ])
  const [participatingIds, setParticipatingIds] = useState<string[]>([])
  const [ineligibleIds, setIneligibleIds] = useState<string[]>([])
  const [createError, setCreateError] = useState<string | null>(null)

  const { data: activeStatus, isLoading: loadingActive } = useQuery<ActiveStatus | null>({
    queryKey: ['election-active-status', user?.organization_id],
    queryFn: async () => {
      try {
        return await api.get<ActiveStatus>('/api/elections/active/status')
      } catch {
        return null
      }
    },
    refetchInterval: (q) => (q.state.data?.status === 'voting' ? 4000 : false),
  })

  const { data: roundResults } = useQuery<RoundResults>({
    queryKey: ['election-active-results', activeStatus?.session_id, activeStatus?.current_role, activeStatus?.current_round, activeStatus?.status],
    queryFn: () => api.get<RoundResults>('/api/elections/active/results'),
    enabled: activeStatus?.status === 'results',
  })

  const { data: history = [], isLoading: loadingHistory } = useQuery<HistorySession[]>({
    queryKey: ['election-history', user?.organization_id],
    queryFn: () => api.get<HistorySession[]>('/api/elections/history'),
  })

  const { data: members = [] } = useQuery<MemberOption[]>({
    queryKey: ['election-members', user?.organization_id],
    queryFn: () => api.get<MemberOption[]>('/api/members/?active_only=true'),
    enabled: createOpen,
  })

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ['election-active-status'] })
    queryClient.invalidateQueries({ queryKey: ['election-active-results'] })
    queryClient.invalidateQueries({ queryKey: ['election-history'] })
  }

  const createMutation = useMutation({
    mutationFn: () =>
      api.post('/api/elections/', {
        title: newTitle.trim(),
        roles_to_dispute: selectedRoles,
        participating_member_ids: participatingIds.length > 0 ? participatingIds : undefined,
        ineligible_member_ids: ineligibleIds,
      }),
    onSuccess: () => {
      setCreateOpen(false)
      invalidateAll()
      setMsg({ type: 'success', text: 'Sessão eleitoral criada com sucesso!' })
    },
    onError: (err: Error) => setCreateError(err.message),
  })

  const actionMutation = useMutation({
    mutationFn: ({ path, body }: { path: string; body?: Record<string, unknown> }) =>
      api.post(path, body || {}),
    onSuccess: () => {
      invalidateAll()
    },
    onError: (err: Error) => setMsg({ type: 'error', text: err.message }),
  })

  const removeVoterMutation = useMutation({
    mutationFn: (voterId: string) => api.delete(`/api/elections/active/voters/${voterId}`),
    onSuccess: () => invalidateAll(),
    onError: (err: Error) => setMsg({ type: 'error', text: err.message }),
  })

  const deleteHistoryMutation = useMutation({
    mutationFn: (sessionId: string) => api.delete(`/api/elections/session/${sessionId}`),
    onSuccess: () => {
      invalidateAll()
      setMsg({ type: 'success', text: 'Registro removido do histórico.' })
    },
    onError: (err: Error) => setMsg({ type: 'error', text: err.message }),
  })

  const openCreateModal = () => {
    setCreateError(null)
    setParticipatingIds([])
    setIneligibleIds([])
    setCreateOpen(true)
  }

  const copyText = (key: string, text: string) => {
    navigator.clipboard.writeText(text)
    setCopiedKey(key)
    setTimeout(() => setCopiedKey(null), 2000)
  }

  const handleDownloadFile = async (urlPath: string, filename: string, key: string) => {
    setDownloadingId(key)
    setMsg(null)
    try {
      const token = getAccessToken()
      const res = await fetch(`${API_BASE_URL}${urlPath}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      })
      if (!res.ok) throw new Error('Erro ao baixar documento.')
      const blob = await res.blob()
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = filename
      a.click()
      URL.revokeObjectURL(url)
    } catch (err) {
      setMsg({ type: 'error', text: (err as Error).message })
    } finally {
      setDownloadingId(null)
    }
  }

  const activeEligibleMembers = members.filter(
    (m) => m.is_active !== false && m.member_type === 'ativo',
  )

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Eleições</h1>
          <p className="text-sm text-slate-500">
            Conduza escrutínios secretos em tempo real, distribua códigos e gere a ata oficial.
          </p>
        </div>

        {!activeStatus && !loadingActive && (
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#1a2a6c] px-4 py-2 text-sm font-semibold text-white shadow-xs hover:opacity-95"
          >
            <Plus className="h-4 w-4" />
            <span>Nova Sessão Eleitoral</span>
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

      {/* Sessão Ativa */}
      {loadingActive ? (
        <div className="flex justify-center py-10">
          <Loader2 className="h-6 w-6 animate-spin text-blue-600" />
        </div>
      ) : activeStatus ? (
        <div className="space-y-5">
          {/* Card de Controle */}
          <div className="rounded-2xl border-2 border-blue-200 bg-white p-5 shadow-xs">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-lg font-bold text-slate-900">{activeStatus.title}</h2>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                      activeStatus.status === 'voting'
                        ? 'bg-emerald-50 text-emerald-700'
                        : activeStatus.status === 'results'
                          ? 'bg-blue-50 text-blue-700'
                          : 'bg-amber-50 text-amber-700'
                    }`}
                  >
                    {activeStatus.status === 'config'
                      ? 'Configuração'
                      : activeStatus.status === 'voting'
                        ? 'Votação Aberta'
                        : 'Apuração do Escrutínio'}
                  </span>
                </div>
                <p className="mt-1 text-sm text-slate-600">
                  Cargo atual:{' '}
                  <strong className="text-[#1a2a6c]">
                    {ROLE_LABELS[activeStatus.current_role] || activeStatus.current_role}
                  </strong>{' '}
                  • <strong>{activeStatus.current_round}º Escrutínio</strong>
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {activeStatus.status === 'config' && (
                  <button
                    type="button"
                    disabled={actionMutation.isPending}
                    onClick={() => actionMutation.mutate({ path: '/api/elections/active/start' })}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
                  >
                    <Play className="h-4 w-4" />
                    <span>Abrir Votação</span>
                  </button>
                )}

                {activeStatus.status === 'voting' && (
                  <>
                    <button
                      type="button"
                      disabled={actionMutation.isPending}
                      onClick={() => {
                        if (window.confirm('Reiniciar os votos deste escrutínio?')) {
                          actionMutation.mutate({ path: '/api/elections/active/restart-round' })
                        }
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>Reiniciar Rodada</span>
                    </button>
                    <button
                      type="button"
                      disabled={actionMutation.isPending}
                      onClick={() => {
                        if (
                          window.confirm(
                            `Encerrar o ${activeStatus.current_round}º escrutínio e apurar os votos?`,
                          )
                        ) {
                          actionMutation.mutate({ path: '/api/elections/active/close-round' })
                        }
                      }}
                      className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-semibold text-white transition ${
                        activeStatus.total_voters > 0 &&
                        activeStatus.votes_cast >= activeStatus.total_voters
                          ? 'bg-emerald-600 shadow-sm hover:bg-emerald-700'
                          : 'bg-[#1a2a6c] hover:opacity-95'
                      }`}
                    >
                      <Square className="h-4 w-4" />
                      <span>Encerrar e Apurar</span>
                    </button>
                  </>
                )}

                <button
                  type="button"
                  disabled={actionMutation.isPending}
                  onClick={() => {
                    if (
                      window.confirm(
                        'Cancelar e excluir toda esta sessão eleitoral em andamento?',
                      )
                    ) {
                      actionMutation.mutate({ path: '/api/elections/active/cancel' })
                    }
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 px-3 py-2 text-xs font-semibold text-red-600 hover:bg-red-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Cancelar</span>
                </button>
              </div>
            </div>

            {/* Barra de progresso + Quorum para ser eleito + Links de compartilhamento */}
            <div className="mt-4 grid gap-4 border-t border-slate-100 pt-4 md:grid-cols-2">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-slate-600">
                  <span>Progresso de Votos</span>
                  <span>
                    {activeStatus.votes_cast} / {activeStatus.total_voters} eleitores (faltam{' '}
                    <strong className="text-amber-700">
                      {Math.max(0, activeStatus.total_voters - activeStatus.votes_cast)}
                    </strong>
                    )
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full bg-emerald-600 transition-all"
                    style={{
                      width: `${
                        activeStatus.total_voters > 0
                          ? Math.min(100, (activeStatus.votes_cast / activeStatus.total_voters) * 100)
                          : 0
                      }%`,
                    }}
                  />
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#101C4E]/10 px-2.5 py-0.5 font-bold text-[#101C4E]">
                    <Trophy className="h-3.5 w-3.5 text-[#E8A33D]" />
                    {activeStatus.current_round <= 2
                      ? `Para ser eleito (maioria absoluta): ${Math.floor(activeStatus.total_voters / 2) + 1} votos`
                      : '3º Escrutínio: maioria simples entre os 2 mais votados'}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() =>
                    copyText('vote-link', `${window.location.origin}/votacao`)
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                >
                  {copiedKey === 'vote-link' ? (
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                  ) : (
                    <Vote className="h-3.5 w-3.5 text-blue-600" />
                  )}
                  <span>Link da Urna</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    copyText(
                      'codes-link',
                      `${window.location.origin}/codigos-eleicao?session=${activeStatus.session_id}`,
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100"
                >
                  {copiedKey === 'codes-link' ? (
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                  ) : (
                    <Share2 className="h-3.5 w-3.5" />
                  )}
                  <span>Link Público de Códigos</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const txt = activeStatus.voters
                      .map((v) => `${v.full_name}: ${v.access_code}`)
                      .join('\n')
                    copyText('all-codes', txt)
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  {copiedKey === 'all-codes' ? (
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="h-3.5 w-3.5 text-slate-500" />
                  )}
                  <span>Copiar Todos</span>
                </button>
              </div>
            </div>
          </div>

          {/* Resultado do Escrutínio */}
          {activeStatus.status === 'results' && roundResults && (
            <div className="rounded-2xl border-2 border-emerald-200 bg-white p-5 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
                <div>
                  <h3 className="flex items-center gap-2 text-base font-bold text-slate-900">
                    <Trophy className="h-5 w-5 text-amber-500" />
                    <span>
                      Resultado — {ROLE_LABELS[roundResults.current_role] || roundResults.current_role}{' '}
                      ({roundResults.current_round}º Escrutínio)
                    </span>
                  </h3>
                  <p className="mt-1 text-sm text-slate-600">{roundResults.next_step}</p>
                </div>

                <button
                  type="button"
                  disabled={actionMutation.isPending}
                  onClick={() => actionMutation.mutate({ path: '/api/elections/active/advance' })}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
                >
                  <span>Avançar Etapa</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-4 space-y-2.5">
                {roundResults.results.map((row) => {
                  const pct =
                    typeof row.percentage === 'number'
                      ? row.percentage
                      : roundResults.total_votes > 0
                        ? Math.round((row.votes / roundResults.total_votes) * 100)
                        : 0
                  return (
                  <div
                    key={row.candidate_id}
                    className={`rounded-xl border p-3 ${
                      row.is_elected
                        ? 'border-emerald-300 bg-emerald-50/70'
                        : row.is_declined
                          ? 'border-slate-200 bg-slate-50 opacity-65'
                          : 'border-slate-200 bg-white'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                      <div className="flex items-center gap-2 font-semibold text-slate-900">
                        <span className={row.is_declined ? 'line-through text-slate-400' : ''}>
                          {row.name}
                        </span>
                        {row.is_elected && (
                          <span className="rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-bold text-white">
                            ELEITO(A)
                          </span>
                        )}
                        {row.is_declined && (
                          <span className="rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-bold text-red-700">
                            DECLINOU
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-3">
                        <span className="text-xs font-bold text-slate-700">
                          {row.votes} votos ({pct}%)
                        </span>
                        {row.candidate_id !== 'blank' && (
                          row.is_declined ? (
                            <button
                              type="button"
                              onClick={() =>
                                actionMutation.mutate({
                                  path: '/api/elections/active/undecline-candidate',
                                  body: { member_id: row.candidate_id },
                                })
                              }
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-600 hover:bg-white"
                            >
                              <Undo2 className="h-3 w-3" />
                              <span>Desfazer</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                if (window.confirm(`Registrar declínio de ${row.name} para este cargo?`)) {
                                  actionMutation.mutate({
                                    path: '/api/elections/active/decline-candidate',
                                    body: { member_id: row.candidate_id },
                                  })
                                }
                              }}
                              className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2 py-1 text-[11px] font-semibold text-red-600 hover:bg-red-50"
                            >
                              <UserX className="h-3 w-3" />
                              <span>Declinar</span>
                            </button>
                          )
                        )}
                      </div>
                    </div>
                    <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={`h-full rounded-full ${
                          row.is_elected ? 'bg-emerald-600' : 'bg-[#1a2a6c]'
                        }`}
                        style={{ width: `${Math.min(100, pct)}%` }}
                      />
                    </div>
                  </div>
                )
                })}
              </div>
            </div>
          )}

          {/* Gerenciar Declínio de Candidato (disponível também antes/durante a votação) */}
          {activeStatus.status !== 'completed' && (
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-slate-600">
                  <UserX className="h-4 w-4 text-red-600" />
                  <span>
                    Declínio de Candidatura —{' '}
                    {ROLE_LABELS[activeStatus.current_role] || activeStatus.current_role}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={declineSelectId}
                    onChange={(e) => setDeclineSelectId(e.target.value)}
                    className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700"
                  >
                    <option value="">Selecionar candidato para declinar...</option>
                    {activeStatus.current_round_candidates.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.full_name}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={!declineSelectId || actionMutation.isPending}
                    onClick={() => {
                      const cand = activeStatus.current_round_candidates.find(
                        (c) => c.id === declineSelectId,
                      )
                      if (
                        cand &&
                        window.confirm(
                          `Registrar declínio de "${cand.full_name}" para o cargo de ${ROLE_LABELS[activeStatus.current_role] || activeStatus.current_role}?`,
                        )
                      ) {
                        actionMutation.mutate({
                          path: '/api/elections/active/decline-candidate',
                          body: { member_id: declineSelectId, reset_current_round: false },
                        })
                        setDeclineSelectId('')
                      }
                    }}
                    className="inline-flex items-center gap-1 rounded-xl bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                  >
                    <UserX className="h-3.5 w-3.5" />
                    <span>Registrar Declínio</span>
                  </button>
                </div>
              </div>

              {activeStatus.declined_candidates.length > 0 && (
                <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
                  <span className="text-[11px] font-semibold text-slate-500">Declinaram:</span>
                  {activeStatus.declined_candidates.map((d) => (
                    <span
                      key={d.id}
                      className="inline-flex items-center gap-1.5 rounded-full border border-red-200 bg-red-50 px-2.5 py-0.5 text-xs font-semibold text-red-700"
                    >
                      <span>{d.full_name}</span>
                      <button
                        type="button"
                        onClick={() =>
                          actionMutation.mutate({
                            path: '/api/elections/active/undecline-candidate',
                            body: { member_id: d.id },
                          })
                        }
                        title="Desfazer declínio"
                        className="rounded-full p-0.5 hover:bg-red-100"
                      >
                        <Undo2 className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Tabela de Eleitores e Códigos com Abas (Faltam Votar / Já Votaram / Todos) */}
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50 px-5 py-3">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-slate-600">
                <Users className="h-4 w-4 text-[#1a2a6c]" />
                <span>Eleitores e Códigos ({activeStatus.voters.length})</span>
              </div>

              <div className="inline-flex rounded-xl border border-slate-200 bg-white p-0.5 text-xs font-semibold">
                {(
                  [
                    {
                      id: 'pending' as const,
                      label: `Faltam Votar (${activeStatus.voters.filter((v) => !v.has_voted).length})`,
                    },
                    {
                      id: 'voted' as const,
                      label: `Já Votaram (${activeStatus.voters.filter((v) => v.has_voted).length})`,
                    },
                    {
                      id: 'all' as const,
                      label: `Todos (${activeStatus.voters.length})`,
                    },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setVoterFilter(t.id)}
                    className={`rounded-lg px-2.5 py-1 transition ${
                      voterFilter === t.id
                        ? 'bg-[#101C4E] text-white'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-100 text-xs font-semibold uppercase text-slate-400">
                  <tr>
                    <th className="px-4 py-2.5">Eleitor</th>
                    <th className="px-4 py-2.5">Código</th>
                    <th className="px-4 py-2.5">Status</th>
                    <th className="px-4 py-2.5 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {activeStatus.voters
                    .filter((v) => {
                      if (voterFilter === 'pending') return !v.has_voted
                      if (voterFilter === 'voted') return v.has_voted
                      return true
                    })
                    .map((v) => (
                    <tr key={v.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-2.5">
                        <span className="font-semibold text-slate-900">{v.full_name}</span>
                        {!v.can_be_voted && (
                          <span className="ml-2 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-500">
                            Inelegível
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-2.5">
                        <button
                          type="button"
                          onClick={() => copyText(v.id, v.access_code)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 font-mono text-xs font-bold tracking-wider text-slate-800 hover:bg-blue-50"
                        >
                          <span>{v.access_code}</span>
                          {copiedKey === v.id ? (
                            <Check className="h-3.5 w-3.5 text-emerald-600" />
                          ) : (
                            <Copy className="h-3 w-3 text-slate-400" />
                          )}
                        </button>
                      </td>
                      <td className="px-4 py-2.5">
                        {v.has_voted ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Votou
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-700">
                            <Clock className="h-3.5 w-3.5" />
                            Aguardando
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            if (window.confirm(`Remover ${v.full_name} desta votação?`)) {
                              removeVoterMutation.mutate(v.id)
                            }
                          }}
                          className="rounded-lg p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                          title="Remover eleitor"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : null}

      {/* Histórico de Eleições (oculto enquanto há uma eleição ativa em andamento) */}
      {!activeStatus && (
        <div className="rounded-2xl border border-slate-200 bg-white shadow-xs">
          <div className="border-b border-slate-100 px-5 py-3.5">
            <h2 className="text-sm font-bold text-slate-900">Histórico de Eleições Concluídas</h2>
          </div>
        {loadingHistory ? (
          <div className="flex justify-center py-10">
            <Loader2 className="h-6 w-6 animate-spin text-blue-600" />
          </div>
        ) : history.length === 0 ? (
          <div className="py-12 text-center text-sm text-slate-400">
            Nenhuma eleição concluída registrada ainda.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {history.map((h) => (
              <div key={h.id} className="p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="font-bold text-slate-900">{h.title}</h3>
                    <p className="text-xs text-slate-500">
                      Realizada em {new Date(h.created_at).toLocaleDateString('pt-BR')}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      disabled={downloadingId === `pdf-${h.id}`}
                      onClick={() =>
                        handleDownloadFile(
                          `/api/elections/session/${h.id}/pdf`,
                          `Resultado_${h.title}.pdf`,
                          `pdf-${h.id}`,
                        )
                      }
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <Download className="h-3.5 w-3.5 text-blue-600" />
                      <span>Relatório PDF</span>
                    </button>
                    <button
                      type="button"
                      disabled={downloadingId === `min-${h.id}`}
                      onClick={() =>
                        handleDownloadFile(
                          `/api/elections/session/${h.id}/minutes-pdf`,
                          `Ata_Eleicao_${h.title}.pdf`,
                          `min-${h.id}`,
                        )
                      }
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <FileText className="h-3.5 w-3.5 text-emerald-600" />
                      <span>Ata PDF</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (window.confirm(`Excluir o histórico de "${h.title}"?`)) {
                          deleteHistoryMutation.mutate(h.id)
                        }
                      }}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                      title="Excluir"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {Object.keys(h.elected_positions || {}).length > 0 && (
                  <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {Object.entries(h.elected_positions).map(([role, name]) => (
                      <div
                        key={role}
                        className="rounded-xl bg-slate-50 px-3 py-2 text-xs ring-1 ring-slate-200/70"
                      >
                        <div className="font-semibold text-slate-400">
                          {ROLE_LABELS[role] || role}
                        </div>
                        <div className="mt-0.5 font-bold text-slate-800">{name}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
      )}

      {/* Modal Nova Sessão Eleitoral */}
      {createOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]"
          onClick={() => setCreateOpen(false)}
        >
          <div
            className="flex max-h-[90vh] w-full max-w-2xl flex-col rounded-2xl bg-white shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
              <h2 className="text-lg font-bold text-slate-900">Nova Sessão Eleitoral</h2>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form
              onSubmit={(e: FormEvent) => {
                e.preventDefault()
                if (!newTitle.trim() || selectedRoles.length === 0) {
                  setCreateError('Informe o título e selecione ao menos um cargo.')
                  return
                }
                setCreateError(null)
                createMutation.mutate()
              }}
              className="flex flex-1 flex-col overflow-hidden"
            >
              <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
                {createError && (
                  <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                    {createError}
                  </div>
                )}

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Título da Eleição
                  </label>
                  <input
                    type="text"
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500"
                  />
                </div>

                <div>
                  <label className="mb-2 block text-xs font-semibold text-slate-600">
                    Cargos em Disputa (na ordem)
                  </label>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {ROLE_OPTIONS.map((r) => (
                      <label
                        key={r.key}
                        className="flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-700 hover:bg-slate-50"
                      >
                        <input
                          type="checkbox"
                          checked={selectedRoles.includes(r.key)}
                          onChange={(e) =>
                            setSelectedRoles((prev) =>
                              e.target.checked
                                ? [...prev, r.key]
                                : prev.filter((k) => k !== r.key),
                            )
                          }
                          className="h-4 w-4 rounded border-slate-300 text-blue-600"
                        />
                        <span>{r.label}</span>
                      </label>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <label className="text-xs font-semibold text-slate-600">
                      {isFederation ? 'Delegados' : 'Sócios Ativos'} — Marque inelegíveis se houver
                    </label>
                    <span className="text-xs text-slate-400">
                      {activeEligibleMembers.length} aptos a votar
                    </span>
                  </div>
                  <div className="max-h-52 space-y-1.5 overflow-y-auto rounded-xl border border-slate-200 p-3">
                    {activeEligibleMembers.map((m) => {
                      const isIneligible = ineligibleIds.includes(m.id)
                      return (
                        <div
                          key={m.id}
                          className="flex items-center justify-between rounded-lg px-2 py-1.5 text-xs hover:bg-slate-50"
                        >
                          <span className="font-medium text-slate-800">
                            {m.full_name}
                            {m.local_society && (
                              <span className="ml-1 text-slate-400">({m.local_society})</span>
                            )}
                          </span>
                          <label className="flex cursor-pointer items-center gap-1.5 text-slate-500">
                            <input
                              type="checkbox"
                              checked={isIneligible}
                              onChange={(e) =>
                                setIneligibleIds((prev) =>
                                  e.target.checked
                                    ? [...prev, m.id]
                                    : prev.filter((id) => id !== m.id),
                                )
                              }
                              className="h-3.5 w-3.5 rounded border-slate-300 text-red-600"
                            />
                            <span>Não pode ser votado</span>
                          </label>
                        </div>
                      )
                    })}
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-2 border-t border-slate-100 px-6 py-3.5">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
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
                  <span>Criar Sessão</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
