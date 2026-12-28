import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  PenTool,
  CheckCircle2,
  XCircle,
  Clock,
  ExternalLink,
  Copy,
  Check,
  Send,
  Loader2,
  X,
  ShieldCheck,
  AlertTriangle,
} from 'lucide-react'
import { api } from '../lib/api'
import { useAuth } from '../contexts/AuthContext'
import { PdfDocumentSigner } from '../components/PdfDocumentSigner'
import { formatCurrency } from '../lib/format'

interface SignatureItem {
  id: string
  fiscal_year: number
  period_id?: string | null
  status: 'pending' | 'approved' | 'rejected' | 'invalidated'
  requested_by: string
  requester_name?: string | null
  requested_at?: string | null
  reviewer_name?: string | null
  reviewed_at?: string | null
  rejection_reason?: string | null
  validation_code?: string | null
  report_url?: string | null
  snapshot_data?: {
    initial_balance?: number
    total_in?: number
    total_out?: number
    final_balance?: number
    total_transactions?: number
  } | null
}

interface PeriodOption {
  id: string
  fiscal_year: number
  is_closed?: boolean
  is_locked?: boolean
}

const REQUEST_ROLES = new Set(['tesoureiro', 'vice_presidente'])
const APPROVE_ROLES = new Set([
  'presidente',
  'vice_presidente',
  'secretario_presbiterial',
  'conselheiro',
])

function formatDateTime(iso?: string | null) {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function SignaturePage() {
  const { user } = useAuth()
  const queryClient = useQueryClient()

  const userRoles = user?.roles || []
  const canRequest = userRoles.some((r) => REQUEST_ROLES.has(r))
  const canApprove = userRoles.some((r) => APPROVE_ROLES.has(r))

  const [activeTab, setActiveTab] = useState<'pdf' | 'financial'>('pdf')
  const [selectedPeriodId, setSelectedPeriodId] = useState('')
  const [rejectingId, setRejectingId] = useState<string | null>(null)
  const [rejectReason, setRejectReason] = useState('')
  const [copiedCode, setCopiedCode] = useState<string | null>(null)
  const [msg, setMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

  const { data: signatures = [], isLoading } = useQuery<SignatureItem[]>({
    queryKey: ['signatures', user?.organization_id],
    queryFn: () => api.get<SignatureItem[]>('/api/signatures/'),
  })

  const { data: periods = [] } = useQuery<PeriodOption[]>({
    queryKey: ['finance-periods-sig', user?.organization_id],
    queryFn: () => api.get<PeriodOption[]>('/api/finances/periods'),
    enabled: canRequest,
  })

  const requestMutation = useMutation({
    mutationFn: () => {
      const period = periods.find((p) => p.id === selectedPeriodId)
      if (!period) throw new Error('Selecione um período financeiro.')
      return api.post('/api/signatures/request', {
        fiscal_year: period.fiscal_year,
        period_id: period.id,
      })
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['signatures', user?.organization_id] })
      setSelectedPeriodId('')
      setMsg({ type: 'success', text: 'Solicitação de assinatura enviada com sucesso!' })
    },
    onError: (err: Error) => setMsg({ type: 'error', text: err.message }),
  })

  const approveMutation = useMutation({
    mutationFn: (id: string) => api.post(`/api/signatures/${id}/approve`, {}),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['signatures', user?.organization_id] })
      setMsg({ type: 'success', text: 'Relatório aprovado e assinado digitalmente!' })
    },
    onError: (err: Error) => setMsg({ type: 'error', text: err.message }),
  })

  const rejectMutation = useMutation({
    mutationFn: () =>
      api.post(`/api/signatures/${rejectingId}/reject`, { reason: rejectReason.trim() }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['signatures', user?.organization_id] })
      setRejectingId(null)
      setRejectReason('')
      setMsg({ type: 'success', text: 'Solicitação rejeitada.' })
    },
    onError: (err: Error) => setMsg({ type: 'error', text: err.message }),
  })

  const handleOpenPdf = async (id: string) => {
    setMsg(null)
    try {
      const data = await api.get<{ url: string }>(`/api/signatures/${id}/report-url`)
      if (data.url) window.open(data.url, '_blank', 'noopener,noreferrer')
    } catch (err) {
      setMsg({ type: 'error', text: (err as Error).message })
    }
  }

  const pendingList = signatures.filter((s) => s.status === 'pending')

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Assinatura Digital</h1>
          <p className="text-sm text-slate-500">
            Assine qualquer documento PDF com seu carimbo digital ou aprove relatórios financeiros.
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 text-sm font-semibold">
          <button
            type="button"
            onClick={() => setActiveTab('pdf')}
            className={`rounded-lg px-4 py-1.5 transition ${
              activeTab === 'pdf'
                ? 'bg-[#1a2a6c] text-white'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            Assinar Documento PDF
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('financial')}
            className={`rounded-lg px-4 py-1.5 transition ${
              activeTab === 'financial'
                ? 'bg-[#1a2a6c] text-white'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            Relatórios Financeiros{pendingList.length > 0 ? ` (${pendingList.length})` : ''}
          </button>
        </div>
      </div>

      {activeTab === 'pdf' ? (
        <PdfDocumentSigner />
      ) : (
        <>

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

      {/* Card Solicitar Assinatura */}
      {canRequest && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
                <PenTool className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  Solicitar Assinatura de Relatório Financeiro
                </h2>
                <p className="text-xs text-slate-500">
                  Selecione o ano fiscal para enviar o balancete para aprovação da presidência.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={selectedPeriodId}
                onChange={(e) => setSelectedPeriodId(e.target.value)}
                className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-blue-500"
              >
                <option value="">Selecione o período...</option>
                {periods
                  .filter((p) => !p.is_closed)
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      Exercício {p.fiscal_year}
                    </option>
                  ))}
              </select>

              <button
                type="button"
                disabled={!selectedPeriodId || requestMutation.isPending}
                onClick={() => requestMutation.mutate()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#1a2a6c] px-4 py-2 text-sm font-semibold text-white hover:opacity-95 disabled:opacity-50"
              >
                {requestMutation.isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
                <span>Enviar Solicitação</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Pendentes de Aprovação */}
      {canApprove && pendingList.length > 0 && (
        <div className="space-y-3">
          <h2 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wide text-amber-700">
            <AlertTriangle className="h-4 w-4" />
            <span>Aguardando sua Aprovação ({pendingList.length})</span>
          </h2>
          {pendingList.map((sig) => (
            <div
              key={sig.id}
              className="rounded-2xl border-2 border-amber-200 bg-amber-50/40 p-5 shadow-xs"
            >
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="text-base font-bold text-slate-900">
                    Relatório Financeiro — Exercício {sig.fiscal_year}
                  </div>
                  <p className="mt-0.5 text-xs text-slate-600">
                    Solicitado por <strong>{sig.requester_name || 'Tesouraria'}</strong> em{' '}
                    {formatDateTime(sig.requested_at)}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setRejectingId(sig.id)
                      setRejectReason('')
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-white px-3.5 py-2 text-xs font-semibold text-red-700 hover:bg-red-50"
                  >
                    <XCircle className="h-4 w-4" />
                    <span>Rejeitar</span>
                  </button>
                  <button
                    type="button"
                    disabled={approveMutation.isPending}
                    onClick={() => {
                      if (
                        window.confirm(
                          `Aprovar e assinar digitalmente o relatório financeiro de ${sig.fiscal_year}?`,
                        )
                      ) {
                        approveMutation.mutate(sig.id)
                      }
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                  >
                    {approveMutation.isPending ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <ShieldCheck className="h-4 w-4" />
                    )}
                    <span>Aprovar e Assinar</span>
                  </button>
                </div>
              </div>

              {sig.snapshot_data && (
                <div className="mt-4 grid gap-3 sm:grid-cols-4">
                  <div className="rounded-xl bg-white p-3 ring-1 ring-slate-200/80">
                    <div className="text-[11px] font-semibold uppercase text-slate-400">
                      Saldo Inicial
                    </div>
                    <div className="mt-1 text-sm font-bold text-slate-800">
                      {formatCurrency(sig.snapshot_data.initial_balance || 0)}
                    </div>
                  </div>
                  <div className="rounded-xl bg-white p-3 ring-1 ring-slate-200/80">
                    <div className="text-[11px] font-semibold uppercase text-slate-400">
                      Entradas
                    </div>
                    <div className="mt-1 text-sm font-bold text-emerald-700">
                      {formatCurrency(sig.snapshot_data.total_in || 0)}
                    </div>
                  </div>
                  <div className="rounded-xl bg-white p-3 ring-1 ring-slate-200/80">
                    <div className="text-[11px] font-semibold uppercase text-slate-400">Saídas</div>
                    <div className="mt-1 text-sm font-bold text-red-600">
                      {formatCurrency(sig.snapshot_data.total_out || 0)}
                    </div>
                  </div>
                  <div className="rounded-xl bg-white p-3 ring-1 ring-slate-200/80">
                    <div className="text-[11px] font-semibold uppercase text-slate-400">
                      Saldo Final
                    </div>
                    <div className="mt-1 text-sm font-bold text-[#1a2a6c]">
                      {formatCurrency(sig.snapshot_data.final_balance || 0)}
                    </div>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Histórico */}
      <div className="rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="border-b border-slate-100 px-5 py-3.5">
          <h2 className="text-sm font-bold text-slate-900">Histórico de Assinaturas</h2>
        </div>

        {isLoading ? (
          <div className="flex justify-center py-12">
            <Loader2 className="h-6 w-6 animate-spin text-blue-600" />
          </div>
        ) : signatures.length === 0 ? (
          <div className="py-12 text-center text-sm text-slate-400">
            Nenhuma assinatura registrada até o momento.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {signatures.map((sig) => (
              <div
                key={sig.id}
                className="flex flex-wrap items-center justify-between gap-4 px-5 py-4"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-slate-900">Exercício {sig.fiscal_year}</span>
                    {sig.status === 'approved' && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                        <CheckCircle2 className="h-3 w-3" />
                        Aprovado
                      </span>
                    )}
                    {sig.status === 'pending' && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-700">
                        <Clock className="h-3 w-3" />
                        Pendente
                      </span>
                    )}
                    {sig.status === 'rejected' && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2.5 py-0.5 text-[11px] font-semibold text-red-700">
                        <XCircle className="h-3 w-3" />
                        Rejeitado
                      </span>
                    )}
                    {sig.status === 'invalidated' && (
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-500">
                        Invalidado
                      </span>
                    )}
                  </div>
                  <div className="mt-1 text-xs text-slate-500">
                    Solicitado por {sig.requester_name || '—'} em {formatDateTime(sig.requested_at)}
                    {sig.reviewer_name && ` • Revisado por ${sig.reviewer_name}`}
                  </div>
                  {sig.rejection_reason && (
                    <div className="mt-1 text-xs font-medium text-red-600">
                      Motivo: {sig.rejection_reason}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {sig.validation_code && (
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(sig.validation_code!)
                        setCopiedCode(sig.id)
                        setTimeout(() => setCopiedCode(null), 2000)
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-mono text-slate-600 hover:bg-slate-50"
                      title="Copiar código de validação"
                    >
                      {copiedCode === sig.id ? (
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="h-3.5 w-3.5 text-slate-400" />
                      )}
                      <span>{sig.validation_code.slice(0, 12)}…</span>
                    </button>
                  )}

                  {sig.status === 'approved' && (
                    <button
                      type="button"
                      onClick={() => handleOpenPdf(sig.id)}
                      className="inline-flex items-center gap-1 rounded-xl bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      <span>Abrir PDF</span>
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Modal Rejeitar */}
      {rejectingId && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]"
          onClick={() => setRejectingId(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">Rejeitar Solicitação</h2>
              <button
                type="button"
                onClick={() => setRejectingId(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Motivo da rejeição
            </label>
            <textarea
              rows={3}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Descreva o ajuste necessário no balancete..."
              className="w-full rounded-xl border border-slate-200 p-3 text-sm outline-none focus:border-blue-500"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRejectingId(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={!rejectReason.trim() || rejectMutation.isPending}
                onClick={() => rejectMutation.mutate()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50"
              >
                {rejectMutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>Confirmar Rejeição</span>
              </button>
            </div>
          </div>
        </div>
      )}
        </>
      )}
    </div>
  )
}
