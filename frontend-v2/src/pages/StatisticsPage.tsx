import { useState, type FormEvent } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  BarChart3,
  Users,
  CheckCircle2,
  Clock,
  Send,
  ExternalLink,
  RefreshCw,
  Copy,
  Check,
  Pencil,
  X,
  Loader2,
  AlertTriangle,
  Wallet,
  Building2,
} from 'lucide-react'
import { api } from '../lib/api'
import { useAuth } from '../contexts/AuthContext'
import { formatCurrency } from '../lib/format'

const VALID_GENDERS = ['Masculino', 'Feminino']
const VALID_EDUCATION = [
  'Ensino Fundamental',
  'Ensino Médio',
  'Técnico',
  'Superior',
  'Pós-graduação',
]
const VALID_MARITAL = ['Solteiro(a)', 'Casado(a)', 'Divorciado(a)', 'Viúvo(a)']
const DISABILITY_LABELS: Record<string, string> = {
  surdo: 'Surdo',
  deficiente_auditivo: 'Deficiente Auditivo',
  cego: 'Cego',
  baixa_visao: 'Baixa Visão',
  deficiencia_fisica_membro_inferior: 'Deficiência Física (Membro Inferior)',
  deficiencia_fisica_membro_superior: 'Deficiência Física (Membro Superior)',
  transtorno_neurologico: 'Transtorno Neurológico',
  deficiencia_intelectual: 'Deficiência Intelectual',
  outros: 'Outros',
}

const AGE_LABELS: Record<string, string> = {
  ate_19: 'Até 19 anos',
  '19_23': '19 a 23 anos',
  '24_29': '24 a 29 anos',
  '30_35': '30 a 35 anos',
  acima_35: 'Acima de 35 anos',
}

interface MetricsResponse {
  fiscal_year: number
  is_federation: boolean
  is_consolidated: boolean
  local_ump_id?: string | null
  local_ump_name?: string | null
  collector_status: string
  report_url?: string | null
  published_at?: string | null
  is_published: boolean
  total_registered: number
  total_active: number
  total_cooperating: number
  total_responded: number
  response_rate_percent: number
  federation_metrics?: {
    total_locals: number
    active_locals: number
    inactive_locals: number
    published_locals_count: number
    locals_publication_status: {
      id: string
      name: string
      is_active: boolean
      status: string
      is_published: boolean
      published_at?: string | null
    }[]
  } | null
  available_locals: { id: string; name: string; is_active: boolean }[]
  age_metrics: { groups: Record<string, number>; average_age: number }
  gender_metrics: Record<string, number>
  education_metrics: Record<string, number>
  marital_status_metrics: Record<string, number>
  children_metrics: { com_filhos: number; sem_filhos: number; nao_informado: number }
  disabilities_metrics: {
    general: { com_deficiencia: number; sem_deficiencia: number; nao_informado: number }
    breakdown: Record<string, number>
    other_descriptions: string[]
  }
  events_metrics: { total_events: number; by_cunho: Record<string, number> }
  aci_metrics: {
    aci_year_value: number
    total_received: number
    total_to_collect: number
    total_collected: number
    remaining: number
    progress_percent: number
    is_complete: boolean
  }
}

interface CollectorVoter {
  response_id: string
  member_id: string
  full_name: string
  member_type: string
  phone?: string | null
  access_token: string
  has_responded: boolean
  responded_at?: string | null
  answers?: {
    birth_date?: string | null
    gender?: string | null
    education_level?: string | null
    marital_status?: string | null
    has_children?: boolean | null
    has_disabilities?: boolean | null
    disabilities?: string[]
    other_disability?: string | null
  } | null
}

interface CollectorResponse {
  collector_id: string
  local_ump_id: string
  local_ump_name: string
  fiscal_year: number
  status: string
  is_published: boolean
  total_members: number
  responded_count: number
  pending_count: number
  percent_complete: number
  voters: CollectorVoter[]
}

function BarBreakdownCard({
  title,
  items,
  total,
  colorClass = 'bg-[#1a2a6c]',
}: {
  title: string
  items: { label: string; value: number }[]
  total: number
  colorClass?: string
}) {
  const denom = total > 0 ? total : Math.max(1, ...items.map((i) => i.value))
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
      <h3 className="mb-3.5 text-sm font-bold text-slate-900">{title}</h3>
      <div className="space-y-2.5">
        {items.map((it) => {
          const pct = denom > 0 ? Math.round((it.value / denom) * 100) : 0
          return (
            <div key={it.label}>
              <div className="mb-1 flex items-center justify-between text-xs">
                <span className="font-medium text-slate-700">{it.label}</span>
                <span className="font-semibold text-slate-600">
                  {it.value} <span className="text-slate-400">({pct}%)</span>
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className={`h-full rounded-full ${colorClass}`}
                  style={{ width: `${Math.min(100, pct)}%` }}
                />
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

export function StatisticsPage() {
  const { user, isFederation, isLocalUmp } = useAuth()
  const queryClient = useQueryClient()
  const currentYear = new Date().getFullYear()
  const years = [currentYear, currentYear - 1, currentYear - 2]

  const [selectedYear, setSelectedYear] = useState(currentYear)
  const [selectedLocalId, setSelectedLocalId] = useState<string>('') // '' = consolidado (Federação)
  const [activeTab, setActiveTab] = useState<'metrics' | 'collector'>('metrics')
  const [msg, setMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null)
  const [copiedId, setCopiedId] = useState<string | null>(null)

  // Modal resposta manual
  const [manualVoter, setManualVoter] = useState<CollectorVoter | null>(null)
  const [mBirthDate, setMBirthDate] = useState('')
  const [mGender, setMGender] = useState('')
  const [mEducation, setMEducation] = useState('')
  const [mMarital, setMMarital] = useState('')
  const [mHasChildren, setMHasChildren] = useState<'true' | 'false' | ''>('')
  const [mHasDisabilities, setMHasDisabilities] = useState<'true' | 'false' | ''>('')
  const [mDisabilities, setMDisabilities] = useState<string[]>([])
  const [mOtherDisability, setMOtherDisability] = useState('')
  const [manualError, setManualError] = useState<string | null>(null)

  const localQueryParam = isFederation && selectedLocalId ? `&local_ump_id=${selectedLocalId}` : ''
  const showCollectorTab = isLocalUmp || (isFederation && !!selectedLocalId)

  const { data: metrics, isLoading } = useQuery<MetricsResponse>({
    queryKey: ['ump-stats-metrics', user?.organization_id, selectedYear, selectedLocalId],
    queryFn: () =>
      api.get<MetricsResponse>(`/api/ump-statistics/metrics?year=${selectedYear}${localQueryParam}`),
    refetchInterval: (q) => (q.state.data?.collector_status === 'generating' ? 3000 : false),
  })

  const { data: collector, isLoading: loadingCollector } = useQuery<CollectorResponse>({
    queryKey: ['ump-stats-collector', user?.organization_id, selectedYear, selectedLocalId],
    queryFn: () =>
      api.get<CollectorResponse>(
        `/api/ump-statistics/collector?year=${selectedYear}${localQueryParam}`,
      ),
    enabled: showCollectorTab && activeTab === 'collector',
  })

  const syncMutation = useMutation({
    mutationFn: () =>
      api.post(`/api/ump-statistics/collector/sync?year=${selectedYear}${localQueryParam}`, {}),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['ump-stats-collector'] })
      queryClient.invalidateQueries({ queryKey: ['ump-stats-metrics'] })
      setMsg({ type: 'success', text: 'Lista de sócios sincronizada com sucesso!' })
    },
    onError: (err: Error) => setMsg({ type: 'error', text: err.message }),
  })

  const publishMutation = useMutation({
    mutationFn: () => {
      const q = isFederation && selectedLocalId ? `?local_ump_id=${selectedLocalId}` : ''
      return api.post(`/api/ump-statistics/report/${selectedYear}/publish${q}`, {})
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['ump-stats-metrics'] })
      queryClient.invalidateQueries({ queryKey: ['ump-stats-collector'] })
      setMsg({
        type: 'success',
        text: 'Publicação do relatório estatístico iniciada! Aguarde alguns instantes.',
      })
    },
    onError: (err: Error) => setMsg({ type: 'error', text: err.message }),
  })

  const manualMutation = useMutation({
    mutationFn: () =>
      api.post('/api/ump-statistics/collector/manual-response', {
        response_id: manualVoter!.response_id,
        birth_date: mBirthDate || null,
        gender: mGender || null,
        education_level: mEducation || null,
        marital_status: mMarital || null,
        has_children: mHasChildren === '' ? null : mHasChildren === 'true',
        has_disabilities: mHasDisabilities === '' ? null : mHasDisabilities === 'true',
        disabilities: mHasDisabilities === 'true' ? mDisabilities : [],
        other_disability: mHasDisabilities === 'true' ? mOtherDisability.trim() || null : null,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['ump-stats-collector'] })
      queryClient.invalidateQueries({ queryKey: ['ump-stats-metrics'] })
      setManualVoter(null)
      setMsg({ type: 'success', text: 'Resposta registrada com sucesso!' })
    },
    onError: (err: Error) => setManualError(err.message),
  })

  const openManualModal = (v: CollectorVoter) => {
    setManualVoter(v)
    setMBirthDate(v.answers?.birth_date || '')
    setMGender(v.answers?.gender || '')
    setMEducation(v.answers?.education_level || '')
    setMMarital(v.answers?.marital_status || '')
    setMHasChildren(
      v.answers?.has_children === true ? 'true' : v.answers?.has_children === false ? 'false' : '',
    )
    setMHasDisabilities(
      v.answers?.has_disabilities === true
        ? 'true'
        : v.answers?.has_disabilities === false
          ? 'false'
          : '',
    )
    setMDisabilities(v.answers?.disabilities || [])
    setMOtherDisability(v.answers?.other_disability || '')
    setManualError(null)
  }

  const handleCopyLink = (v: CollectorVoter) => {
    const link = `${window.location.origin}/pages/survey.html?token=${v.access_token}`
    navigator.clipboard.writeText(link)
    setCopiedId(v.response_id)
    setTimeout(() => setCopiedId(null), 2000)
  }

  const handleOpenPublished = async () => {
    setMsg(null)
    try {
      const q = isFederation && selectedLocalId ? `?local_ump_id=${selectedLocalId}` : ''
      const data = await api.get<{ url: string }>(
        `/api/ump-statistics/report/${selectedYear}/published-url${q}`,
      )
      if (data.url) window.open(data.url, '_blank', 'noopener,noreferrer')
    } catch (err) {
      setMsg({ type: 'error', text: (err as Error).message })
    }
  }

  const isPublished = !!metrics?.is_published
  const isGenerating = metrics?.collector_status === 'generating'
  const isLocalContext = isLocalUmp || (isFederation && !!selectedLocalId)
  const canPublishLocal =
    !isLocalContext ||
    ((metrics?.total_registered ?? 0) > 0 && (metrics?.response_rate_percent ?? 0) >= 100)

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Estatísticas UMP</h1>
          <p className="text-sm text-slate-500">
            {isFederation && !selectedLocalId
              ? 'Visão consolidada da Federação e acompanhamento das UMPs Locais.'
              : `Coleta estatística e indicadores de ${metrics?.local_ump_name || 'sua UMP Local'}.`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isFederation && metrics?.available_locals && (
            <select
              value={selectedLocalId}
              onChange={(e) => {
                setSelectedLocalId(e.target.value)
                if (!e.target.value) setActiveTab('metrics')
              }}
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700 outline-none focus:border-blue-500"
            >
              <option value="">Consolidado da Federação</option>
              {metrics.available_locals.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </select>
          )}

          <select
            value={selectedYear}
            onChange={(e) => setSelectedYear(Number(e.target.value))}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700 outline-none focus:border-blue-500"
          >
            {years.map((y) => (
              <option key={y} value={y}>
                Ano {y}
              </option>
            ))}
          </select>

          {isPublished ? (
            <button
              type="button"
              onClick={handleOpenPublished}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
            >
              <ExternalLink className="h-4 w-4" />
              <span>Abrir PDF Publicado</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={isGenerating || publishMutation.isPending || !canPublishLocal}
              title={
                !canPublishLocal
                  ? 'É necessário atingir 100% de respostas dos sócios para publicar o relatório.'
                  : 'Publicar relatório estatístico'
              }
              onClick={() => {
                if (
                  window.confirm(
                    `Publicar o Relatório Estatístico de ${selectedYear}? Após publicado, somente a administração poderá reabrir.`,
                  )
                ) {
                  publishMutation.mutate()
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#1a2a6c] px-4 py-2 text-sm font-semibold text-white hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isGenerating || publishMutation.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
              <span>{isGenerating ? 'Gerando PDF...' : 'Publicar Relatório'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Aviso de trava de 100% para UMP Local */}
      {!isPublished && isLocalContext && metrics && !canPublishLocal && (
        <div className="flex items-center gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-800">
          <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
          <span>
            Envio bloqueado: para publicar o relatório estatístico, <strong>100% dos sócios</strong>{' '}
            precisam responder ({metrics.total_responded} de {metrics.total_registered} responderam).
          </span>
        </div>
      )}

      {isPublished && (
        <div className="flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          <span>
            Relatório Estatístico de {selectedYear} publicado oficialmente. (Para reabrir, solicite
            ao administrador.)
          </span>
        </div>
      )}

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

      {showCollectorTab && (
        <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 text-sm font-semibold">
          <button
            type="button"
            onClick={() => setActiveTab('metrics')}
            className={`rounded-lg px-4 py-1.5 transition ${
              activeTab === 'metrics'
                ? 'bg-[#1a2a6c] text-white'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            Painel Estatístico
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('collector')}
            className={`rounded-lg px-4 py-1.5 transition ${
              activeTab === 'collector'
                ? 'bg-[#1a2a6c] text-white'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            Coleta dos Sócios ({metrics?.total_responded ?? 0}/{metrics?.total_registered ?? 0})
          </button>
        </div>
      )}

      {isLoading || !metrics ? (
        <div className="flex justify-center py-12">
          <Loader2 className="h-6 w-6 animate-spin text-blue-600" />
        </div>
      ) : activeTab === 'metrics' ? (
        <div className="space-y-6">
          {/* KPIs principais */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
              <div className="flex items-center justify-between text-xs font-semibold uppercase text-slate-400">
                <span>Sócios Cadastrados</span>
                <Users className="h-4 w-4 text-blue-600" />
              </div>
              <div className="mt-2 text-2xl font-bold text-slate-900">
                {metrics.total_registered}
              </div>
              <div className="mt-1 text-xs text-slate-500">
                {metrics.total_active} ativos • {metrics.total_cooperating} cooperadores
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
              <div className="flex items-center justify-between text-xs font-semibold uppercase text-slate-400">
                <span>Taxa de Resposta</span>
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              </div>
              <div className="mt-2 text-2xl font-bold text-slate-900">
                {metrics.response_rate_percent}%
              </div>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-emerald-600"
                  style={{ width: `${Math.min(100, metrics.response_rate_percent)}%` }}
                />
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
              <div className="flex items-center justify-between text-xs font-semibold uppercase text-slate-400">
                <span>Idade Média / Atividades</span>
                <BarChart3 className="h-4 w-4 text-indigo-600" />
              </div>
              <div className="mt-2 text-2xl font-bold text-slate-900">
                {metrics.age_metrics.average_age || 0} anos
              </div>
              <div className="mt-1 text-xs text-slate-500">
                {metrics.events_metrics.total_events} atividades com cunho em {selectedYear}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
              <div className="flex items-center justify-between text-xs font-semibold uppercase text-slate-400">
                <span>ACI {selectedYear}</span>
                <Wallet className="h-4 w-4 text-emerald-600" />
              </div>
              <div className="mt-2 text-2xl font-bold text-emerald-700">
                {formatCurrency(metrics.aci_metrics.total_collected)}
              </div>
              <div className="mt-1 text-xs text-slate-500">
                Meta: {formatCurrency(metrics.aci_metrics.total_to_collect)} (
                {metrics.aci_metrics.progress_percent}%)
              </div>
            </div>
          </div>

          {/* Status das Locais na Federação */}
          {metrics.is_consolidated && metrics.federation_metrics && (
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Building2 className="h-4 w-4 text-[#1a2a6c]" />
                  <h2 className="text-sm font-bold text-slate-900">
                    Publicação das UMPs Locais ({metrics.federation_metrics.published_locals_count}/
                    {metrics.federation_metrics.active_locals} ativas)
                  </h2>
                </div>
              </div>
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {metrics.federation_metrics.locals_publication_status.map((loc) => (
                  <button
                    key={loc.id}
                    type="button"
                    onClick={() => setSelectedLocalId(loc.id)}
                    className="flex items-center justify-between rounded-xl border border-slate-200 px-3 py-2.5 text-left text-xs transition hover:border-blue-300 hover:bg-blue-50/30"
                  >
                    <span className="truncate font-semibold text-slate-800">{loc.name}</span>
                    <span
                      className={`ml-2 shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        loc.is_published
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-amber-50 text-amber-700'
                      }`}
                    >
                      {loc.is_published ? 'Publicado' : 'Pendente'}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Gráficos / Distribuições */}
          <div className="grid gap-4 md:grid-cols-2">
            <BarBreakdownCard
              title="Faixa Etária"
              total={metrics.total_responded}
              items={Object.entries(metrics.age_metrics.groups || {}).map(([k, v]) => ({
                label: AGE_LABELS[k] || k,
                value: v,
              }))}
            />
            <BarBreakdownCard
              title="Atividades por Cunho"
              total={metrics.events_metrics.total_events}
              colorClass="bg-blue-600"
              items={Object.entries(metrics.events_metrics.by_cunho || {}).map(([k, v]) => ({
                label: k,
                value: v,
              }))}
            />
            <BarBreakdownCard
              title="Sexo"
              total={metrics.total_responded}
              colorClass="bg-indigo-600"
              items={Object.entries(metrics.gender_metrics || {}).map(([k, v]) => ({
                label: k,
                value: v,
              }))}
            />
            <BarBreakdownCard
              title="Escolaridade"
              total={metrics.total_responded}
              colorClass="bg-teal-600"
              items={Object.entries(metrics.education_metrics || {}).map(([k, v]) => ({
                label: k,
                value: v,
              }))}
            />
            <BarBreakdownCard
              title="Estado Civil"
              total={metrics.total_responded}
              colorClass="bg-violet-600"
              items={Object.entries(metrics.marital_status_metrics || {}).map(([k, v]) => ({
                label: k,
                value: v,
              }))}
            />
            <BarBreakdownCard
              title="Filhos & Acessibilidade"
              total={metrics.total_responded}
              colorClass="bg-amber-600"
              items={[
                { label: 'Com filhos', value: metrics.children_metrics.com_filhos },
                { label: 'Sem filhos', value: metrics.children_metrics.sem_filhos },
                {
                  label: 'Com deficiência / acessibilidade',
                  value: metrics.disabilities_metrics.general.com_deficiencia,
                },
                {
                  label: 'Sem deficiência',
                  value: metrics.disabilities_metrics.general.sem_deficiencia,
                },
              ]}
            />
          </div>
        </div>
      ) : (
        /* Aba Coleta de Dados dos Sócios */
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-slate-600">
              Compartilhe o link individual com cada sócio ou preencha manualmente as respostas.
            </p>
            {!isPublished && (
              <button
                type="button"
                onClick={() => syncMutation.mutate()}
                disabled={syncMutation.isPending}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${syncMutation.isPending ? 'animate-spin' : ''}`} />
                <span>Sincronizar Sócios</span>
              </button>
            )}
          </div>

          {loadingCollector || !collector ? (
            <div className="flex justify-center py-12">
              <Loader2 className="h-6 w-6 animate-spin text-blue-600" />
            </div>
          ) : (
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-100 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Sócio</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {collector.voters.map((v) => (
                      <tr key={v.response_id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3">
                          <div className="font-semibold text-slate-900">{v.full_name}</div>
                          <div className="text-xs text-slate-400">
                            {v.member_type === 'ativo' ? 'Ativo' : 'Cooperador'}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          {v.has_responded ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Respondido
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-700">
                              <Clock className="h-3.5 w-3.5" />
                              Pendente
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleCopyLink(v)}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                            >
                              {copiedId === v.response_id ? (
                                <>
                                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                                  <span>Copiado</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="h-3.5 w-3.5 text-slate-500" />
                                  <span>Copiar Link</span>
                                </>
                              )}
                            </button>
                            {!isPublished && (
                              <button
                                type="button"
                                onClick={() => openManualModal(v)}
                                className="inline-flex items-center gap-1 rounded-lg bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-100"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                                <span>Preencher</span>
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Modal Resposta Manual */}
      {manualVoter && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]"
          onClick={() => setManualVoter(null)}
        >
          <div
            className="flex max-h-[90vh] w-full max-w-lg flex-col rounded-2xl bg-white shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
              <div>
                <h2 className="text-base font-bold text-slate-900">Preenchimento Manual</h2>
                <p className="text-xs text-slate-500">{manualVoter.full_name}</p>
              </div>
              <button
                type="button"
                onClick={() => setManualVoter(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form
              onSubmit={(e: FormEvent) => {
                e.preventDefault()
                setManualError(null)
                manualMutation.mutate()
              }}
              className="flex flex-1 flex-col overflow-hidden"
            >
              <div className="flex-1 space-y-4 overflow-y-auto px-6 py-5">
                {manualError && (
                  <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                    {manualError}
                  </div>
                )}

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">
                      Data de Nascimento
                    </label>
                    <input
                      type="date"
                      value={mBirthDate}
                      onChange={(e) => setMBirthDate(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">Sexo</label>
                    <select
                      value={mGender}
                      onChange={(e) => setMGender(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500"
                    >
                      <option value="">Selecione...</option>
                      {VALID_GENDERS.map((g) => (
                        <option key={g} value={g}>
                          {g}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">
                      Escolaridade
                    </label>
                    <select
                      value={mEducation}
                      onChange={(e) => setMEducation(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500"
                    >
                      <option value="">Selecione...</option>
                      {VALID_EDUCATION.map((ed) => (
                        <option key={ed} value={ed}>
                          {ed}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">
                      Estado Civil
                    </label>
                    <select
                      value={mMarital}
                      onChange={(e) => setMMarital(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500"
                    >
                      <option value="">Selecione...</option>
                      {VALID_MARITAL.map((ms) => (
                        <option key={ms} value={ms}>
                          {ms}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">
                      Possui filhos?
                    </label>
                    <select
                      value={mHasChildren}
                      onChange={(e) => setMHasChildren(e.target.value as 'true' | 'false' | '')}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500"
                    >
                      <option value="">Selecione...</option>
                      <option value="false">Não</option>
                      <option value="true">Sim</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">
                      Possui alguma deficiência?
                    </label>
                    <select
                      value={mHasDisabilities}
                      onChange={(e) => setMHasDisabilities(e.target.value as 'true' | 'false' | '')}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500"
                    >
                      <option value="">Selecione...</option>
                      <option value="false">Não</option>
                      <option value="true">Sim</option>
                    </select>
                  </div>
                </div>

                {mHasDisabilities === 'true' && (
                  <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
                    <div className="text-xs font-semibold text-slate-700">Selecione quais:</div>
                    <div className="grid gap-1.5 sm:grid-cols-2">
                      {Object.entries(DISABILITY_LABELS).map(([key, label]) => (
                        <label
                          key={key}
                          className="flex cursor-pointer items-center gap-2 text-xs text-slate-700"
                        >
                          <input
                            type="checkbox"
                            checked={mDisabilities.includes(key)}
                            onChange={(e) => {
                              setMDisabilities((prev) =>
                                e.target.checked ? [...prev, key] : prev.filter((k) => k !== key),
                              )
                            }}
                            className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600"
                          />
                          <span>{label}</span>
                        </label>
                      ))}
                    </div>
                    <input
                      type="text"
                      value={mOtherDisability}
                      onChange={(e) => setMOtherDisability(e.target.value)}
                      placeholder="Outras especificações (opcional)"
                      className="mt-2 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-blue-500"
                    />
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-2 border-t border-slate-100 px-6 py-3.5">
                <button
                  type="button"
                  onClick={() => setManualVoter(null)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={manualMutation.isPending}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#1a2a6c] px-4 py-2 text-sm font-semibold text-white hover:opacity-95 disabled:opacity-60"
                >
                  {manualMutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                  <span>Salvar Resposta</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
