import { useState, useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  Search,
  Building2,
  MapPin,
  UserCheck,
  Loader2,
  FileText,
  Wallet,
  BarChart3,
  ExternalLink,
  X,
  Image as ImageIcon,
} from 'lucide-react'
import { api } from '../lib/api'
import { useAuth } from '../contexts/AuthContext'
import { Avatar } from '../components/Avatar'
import { formatDate } from '../lib/format'

interface LocalUmpItem {
  id: string
  name: string
  church_name?: string | null
  pastor_name?: string | null
  cidade?: string | null
  estado?: string | null
  logo_url?: string | null
  is_active?: boolean
}

interface LocalFinReport {
  id: string
  fiscal_year: number
  closed_at?: string | null
  report_url?: string | null
  receipts_report_url?: string | null
  validation_code?: string | null
  is_congress_closed?: boolean
  is_closed?: boolean
}

interface LocalActReport {
  id: string
  fiscal_year: number
  updated_at?: string | null
  report_url?: string | null
}

interface LocalStatReport {
  id: string
  fiscal_year: number
  published_at?: string | null
  validation_code?: string | null
}

type ReportTab = 'financeiro' | 'atividades' | 'estatisticas'

export function LocalUmpsPage() {
  const { user, org } = useAuth()
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('active')

  // Modal de Relatórios
  const [selectedLocal, setSelectedLocal] = useState<LocalUmpItem | null>(null)
  const [reportTab, setReportTab] = useState<ReportTab>('financeiro')
  const [openingId, setOpeningId] = useState<string | null>(null)

  const societyType = org?.society_type || 'UMP'

  const { data: locals = [], isLoading } = useQuery<LocalUmpItem[]>({
    queryKey: ['federation-locals', user?.organization_id],
    queryFn: () => api.get<LocalUmpItem[]>('/api/federations/me/local-umps'),
  })

  const { data: finReports = [], isLoading: loadingFin } = useQuery<LocalFinReport[]>({
    queryKey: ['local-fin-reports', selectedLocal?.id],
    queryFn: () => api.get<LocalFinReport[]>(`/api/local-umps/${selectedLocal!.id}/reports`),
    enabled: !!selectedLocal && reportTab === 'financeiro',
  })

  const { data: actReports = [], isLoading: loadingAct } = useQuery<LocalActReport[]>({
    queryKey: ['local-act-reports', selectedLocal?.id],
    queryFn: () => api.get<LocalActReport[]>(`/api/local-umps/${selectedLocal!.id}/activity-reports`),
    enabled: !!selectedLocal && reportTab === 'atividades',
  })

  const { data: statReports = [], isLoading: loadingStat } = useQuery<LocalStatReport[]>({
    queryKey: ['local-stat-reports', selectedLocal?.id],
    queryFn: () => api.get<LocalStatReport[]>(`/api/local-umps/${selectedLocal!.id}/statistic-reports`),
    enabled: !!selectedLocal && reportTab === 'estatisticas',
  })

  const openFinReport = async (periodId: string, type: 'financial' | 'receipts') => {
    if (!selectedLocal) return
    setOpeningId(`${periodId}-${type}`)
    try {
      const data = await api.get<{ report_url?: string; receipts_report_url?: string }>(
        `/api/local-umps/${selectedLocal.id}/reports/${periodId}/urls`
      )
      const url = type === 'financial' ? data.report_url : data.receipts_report_url
      if (url) window.open(url, '_blank', 'noopener')
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Erro ao abrir relatório.')
    } finally {
      setOpeningId(null)
    }
  }

  const openActReport = async (reportId: string) => {
    if (!selectedLocal) return
    setOpeningId(reportId)
    try {
      const data = await api.get<{ url?: string }>(
        `/api/local-umps/${selectedLocal.id}/activity-reports/${reportId}/url`
      )
      if (data.url) window.open(data.url, '_blank', 'noopener')
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Erro ao abrir relatório de atividades.')
    } finally {
      setOpeningId(null)
    }
  }

  const openStatReport = async (collectorId: string) => {
    if (!selectedLocal) return
    setOpeningId(collectorId)
    try {
      const data = await api.get<{ url?: string }>(
        `/api/local-umps/${selectedLocal.id}/statistic-reports/${collectorId}/url`
      )
      if (data.url) window.open(data.url, '_blank', 'noopener')
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Erro ao abrir relatório estatístico.')
    } finally {
      setOpeningId(null)
    }
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return locals
      .filter((l) => {
        if (statusFilter === 'active') return l.is_active !== false
        if (statusFilter === 'inactive') return l.is_active === false
        return true
      })
      .filter((l) => {
        if (!q) return true
        return (
          (l.name || '').toLowerCase().includes(q) ||
          (l.church_name || '').toLowerCase().includes(q) ||
          (l.pastor_name || '').toLowerCase().includes(q) ||
          (l.cidade || '').toLowerCase().includes(q)
        )
      })
      .sort((a, b) => (a.name || '').localeCompare(b.name || '', 'pt-BR'))
  }, [locals, search, statusFilter])

  const activeCount = locals.filter((l) => l.is_active !== false).length
  const inactiveCount = locals.length - activeCount

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            {societyType}s Locais
          </h1>
          <p className="text-sm text-slate-500">
            {activeCount} ativas • {inactiveCount} inativas
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar local, igreja ou cidade..."
              className="w-60 rounded-xl border border-slate-200 bg-white py-2 pr-3 pl-9 text-sm outline-none focus:border-blue-500"
            />
          </div>

          <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 text-xs font-semibold">
            {(['active', 'inactive', 'all'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`rounded-lg px-2.5 py-1 transition ${
                  statusFilter === st
                    ? 'bg-[#1a2a6c] text-white'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {st === 'active' ? 'Ativas' : st === 'inactive' ? 'Inativas' : 'Todas'}
              </button>
            ))}
          </div>
        </div>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-12">
          <Loader2 className="h-6 w-6 animate-spin text-blue-600" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white py-14 text-center">
          <Building2 className="mb-2 h-8 w-8 text-slate-300" />
          <p className="text-sm text-slate-500">Nenhuma sociedade local encontrada.</p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((l) => (
            <div
              key={l.id}
              className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition hover:border-slate-300"
            >
              <div>
                <div className="flex items-center gap-3">
                  <Avatar name={l.name} avatarUrl={l.logo_url} size="md" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-bold text-slate-900">{l.name}</div>
                    <span
                      className={`mt-0.5 inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                        l.is_active !== false
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      {l.is_active !== false ? 'Ativa' : 'Inativa'}
                    </span>
                  </div>
                </div>

                <div className="mt-3 space-y-1 text-xs text-slate-500">
                  {l.church_name && (
                    <div className="flex items-center gap-1.5 truncate">
                      <Building2 className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                      <span className="truncate">{l.church_name}</span>
                    </div>
                  )}
                  {l.pastor_name && (
                    <div className="flex items-center gap-1.5 truncate">
                      <UserCheck className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                      <span className="truncate">Pr. {l.pastor_name}</span>
                    </div>
                  )}
                  {l.cidade && (
                    <div className="flex items-center gap-1.5 truncate">
                      <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                      <span className="truncate">
                        {l.cidade}
                        {l.estado ? ` - ${l.estado}` : ''}
                      </span>
                    </div>
                  )}
                </div>
              </div>

              <div className="mt-4 flex items-center justify-end border-t border-slate-100 pt-3">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedLocal(l)
                    setReportTab('financeiro')
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
                >
                  <FileText className="h-3.5 w-3.5" />
                  <span>Ver Relatórios</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Modal de Relatórios da Local */}
      {selectedLocal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]">
          <div className="flex max-h-[85vh] w-full max-w-2xl flex-col rounded-2xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
              <div>
                <h2 className="text-lg font-bold text-slate-900">Relatórios Publicados</h2>
                <p className="text-xs text-slate-500">{selectedLocal.name}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedLocal(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Abas */}
            <div className="flex gap-1 border-b border-slate-100 px-6 pt-2">
              {[
                { id: 'financeiro' as const, label: 'Financeiro', icon: Wallet },
                { id: 'atividades' as const, label: 'Atividades', icon: FileText },
                { id: 'estatisticas' as const, label: 'Estatísticas', icon: BarChart3 },
              ].map((t) => {
                const Icon = t.icon
                const active = reportTab === t.id
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setReportTab(t.id)}
                    className={`inline-flex items-center gap-1.5 border-b-2 px-3.5 py-2.5 text-sm font-semibold transition ${
                      active
                        ? 'border-[#1a2a6c] text-[#1a2a6c]'
                        : 'border-transparent text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    <span>{t.label}</span>
                  </button>
                )
              })}
            </div>

            {/* Conteúdo da Aba */}
            <div className="flex-1 overflow-y-auto p-6">
              {reportTab === 'financeiro' && (
                loadingFin ? (
                  <div className="flex justify-center py-10">
                    <Loader2 className="h-6 w-6 animate-spin text-blue-600" />
                  </div>
                ) : finReports.length === 0 ? (
                  <div className="py-10 text-center text-sm text-slate-400">
                    Nenhum relatório financeiro encerrado para esta local.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {finReports.map((r) => (
                      <div
                        key={r.id}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4"
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-slate-900">Exercício {r.fiscal_year}</span>
                            <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-700">
                              {r.is_closed ? 'Encerrado' : 'Fechado p/ Congresso'}
                            </span>
                          </div>
                          {r.closed_at && (
                            <div className="mt-0.5 text-xs text-slate-500">
                              Fechado em {formatDate(r.closed_at)}
                            </div>
                          )}
                        </div>

                        <div className="flex flex-wrap gap-2">
                          {r.report_url && (
                            <button
                              type="button"
                              disabled={openingId === `${r.id}-financial`}
                              onClick={() => openFinReport(r.id, 'financial')}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-[#1a2a6c] px-3 py-1.5 text-xs font-semibold text-white hover:opacity-95 disabled:opacity-60"
                            >
                              {openingId === `${r.id}-financial` ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <ExternalLink className="h-3.5 w-3.5" />
                              )}
                              <span>Relatório Financeiro</span>
                            </button>
                          )}
                          {r.receipts_report_url && (
                            <button
                              type="button"
                              disabled={openingId === `${r.id}-receipts`}
                              onClick={() => openFinReport(r.id, 'receipts')}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
                            >
                              {openingId === `${r.id}-receipts` ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <ImageIcon className="h-3.5 w-3.5" />
                              )}
                              <span>Comprovantes</span>
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )
              )}

              {reportTab === 'atividades' && (
                loadingAct ? (
                  <div className="flex justify-center py-10">
                    <Loader2 className="h-6 w-6 animate-spin text-blue-600" />
                  </div>
                ) : actReports.length === 0 ? (
                  <div className="py-10 text-center text-sm text-slate-400">
                    Nenhum relatório de atividades publicado.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {actReports.map((r) => (
                      <div
                        key={r.id}
                        className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4"
                      >
                        <div>
                          <div className="font-bold text-slate-900">
                            Relatório de Atividades {r.fiscal_year}
                          </div>
                          {r.updated_at && (
                            <div className="mt-0.5 text-xs text-slate-500">
                              Atualizado em {formatDate(r.updated_at)}
                            </div>
                          )}
                        </div>
                        <button
                          type="button"
                          disabled={openingId === r.id}
                          onClick={() => openActReport(r.id)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#1a2a6c] px-3 py-1.5 text-xs font-semibold text-white hover:opacity-95 disabled:opacity-60"
                        >
                          {openingId === r.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <ExternalLink className="h-3.5 w-3.5" />
                          )}
                          <span>Abrir PDF</span>
                        </button>
                      </div>
                    ))}
                  </div>
                )
              )}

              {reportTab === 'estatisticas' && (
                loadingStat ? (
                  <div className="flex justify-center py-10">
                    <Loader2 className="h-6 w-6 animate-spin text-blue-600" />
                  </div>
                ) : statReports.length === 0 ? (
                  <div className="py-10 text-center text-sm text-slate-400">
                    Nenhum relatório estatístico publicado.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {statReports.map((r) => (
                      <div
                        key={r.id}
                        className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4"
                      >
                        <div>
                          <div className="font-bold text-slate-900">
                            Estatísticas Anuais {r.fiscal_year}
                          </div>
                          {r.published_at && (
                            <div className="mt-0.5 text-xs text-slate-500">
                              Publicado em {formatDate(r.published_at)}
                            </div>
                          )}
                        </div>
                        <button
                          type="button"
                          disabled={openingId === r.id}
                          onClick={() => openStatReport(r.id)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#1a2a6c] px-3 py-1.5 text-xs font-semibold text-white hover:opacity-95 disabled:opacity-60"
                        >
                          {openingId === r.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <ExternalLink className="h-3.5 w-3.5" />
                          )}
                          <span>Abrir PDF</span>
                        </button>
                      </div>
                    ))}
                  </div>
                )
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
