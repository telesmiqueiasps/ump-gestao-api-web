import { useState, type FormEvent } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  Wallet,
  Plus,
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Pencil,
  Trash2,
  Upload,
  X,
  Loader2,
  Banknote,
  Lock,
  FileText,
  FolderPlus,
  CalendarClock,
  CheckCircle2,
  Info,
} from 'lucide-react'
import { api } from '../lib/api'
import { useAuth } from '../contexts/AuthContext'
import { formatCurrency, formatDate } from '../lib/format'

type TxType = 'outras_receitas' | 'outras_despesas' | 'aci_recebida' | 'aci_enviada'

interface FinancialTransaction {
  id: string
  transaction_date: string
  transaction_type: TxType
  description: string
  amount: number
  receipt_url?: string | null
}

interface MonthData {
  month_num: number
  month_label: string
  transactions: FinancialTransaction[]
  total_in: number
  total_out: number
  opening_balance: number
  closing_balance: number
  has_transactions: boolean
}

interface PeriodData {
  id: string
  fiscal_year: number
  initial_balance: number
  final_balance: number
  is_closed: boolean
  is_locked: boolean
  is_congress_closed?: boolean
  congress_cutoff_date?: string | null
  report_url?: string | null
  congress_report_url?: string | null
}

interface ByMonthResponse {
  period: PeriodData
  months: MonthData[]
  total_in: number
  total_out: number
}

interface MemberOption {
  id: string
  full_name: string
}

interface LocalUmpOption {
  id: string
  name: string
  is_active?: boolean
}

const TX_TYPE_LABELS: Record<TxType, { label: string; isIncome: boolean }> = {
  outras_receitas: { label: 'Outras Receitas', isIncome: true },
  aci_recebida: { label: 'ACI Recebida', isIncome: true },
  outras_despesas: { label: 'Outras Despesas', isIncome: false },
  aci_enviada: { label: 'ACI Enviada', isIncome: false },
}

const MONTH_SHORT = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez']

function lastDayOfMonthIso(year: number, monthNum: number): string {
  const d = new Date(year, monthNum, 0)
  const mm = String(monthNum).padStart(2, '0')
  const dd = String(d.getDate()).padStart(2, '0')
  return `${year}-${mm}-${dd}`
}

export function FinancesPage() {
  const { user, isFederation, isLocalUmp, hasRole } = useAuth()
  const queryClient = useQueryClient()

  const now = new Date()
  const nowYear = now.getFullYear()
  const nowMonth = now.getMonth() + 1

  const [year, setYear] = useState(nowYear)
  const [selectedMonthIdx, setSelectedMonthIdx] = useState<number | null>(null)

  // Modal Criar Período
  const [periodModalOpen, setPeriodModalOpen] = useState(false)
  const [initialBalance, setInitialBalance] = useState('0')

  // Modal Config ACI
  const [aciModalOpen, setAciModalOpen] = useState(false)
  const [aciInput, setAciInput] = useState('')

  // Modal Lançamento
  const [txModalOpen, setTxModalOpen] = useState(false)
  const [editingTx, setEditingTx] = useState<FinancialTransaction | null>(null)
  const [txDate, setTxDate] = useState('')
  const [txType, setTxType] = useState<TxType>('outras_receitas')
  const [txDesc, setTxDesc] = useState('')
  const [txAmount, setTxAmount] = useState('')
  const [txReceiptFile, setTxReceiptFile] = useState<File | null>(null)
  const [isMonthlyFee, setIsMonthlyFee] = useState(false)
  const [txMemberId, setTxMemberId] = useState('')
  const [txRefMonth, setTxRefMonth] = useState('')
  const [txAciMemberId, setTxAciMemberId] = useState('')
  const [txLocalUmpId, setTxLocalUmpId] = useState('')
  const [txError, setTxError] = useState<string | null>(null)

  const canClose = hasRole('presidente', 'vice_presidente', 'secretario_presbiterial', 'conselheiro')

  const {
    data,
    isLoading,
    error: periodError,
  } = useQuery<ByMonthResponse>({
    queryKey: ['finances-by-month', user?.organization_id, year],
    queryFn: () => api.get<ByMonthResponse>(`/api/finances/transactions/by-month?year=${year}`),
    retry: false,
  })

  const { data: aciConfig } = useQuery<{ fiscal_year?: number; aci_year_value: number }>({
    queryKey: ['aci-config', user?.organization_id, year],
    queryFn: () =>
      api.get<{ fiscal_year?: number; aci_year_value: number }>(
        `/api/finances/aci-config?year=${year}`,
      ),
  })

  const { data: localFeesConfig } = useQuery<{ monthly_fee_value: number; aci_year_value: number }>({
    queryKey: ['member-fees-config', user?.organization_id],
    queryFn: () => api.get<{ monthly_fee_value: number; aci_year_value: number }>('/api/member-fees/config'),
    enabled: isLocalUmp,
  })

  const { data: localMembers = [] } = useQuery<MemberOption[]>({
    queryKey: ['members-active-select', user?.organization_id],
    queryFn: () => api.get<MemberOption[]>('/api/members/?active_only=true&include_board=true'),
    enabled: isLocalUmp && txModalOpen,
  })

  const { data: fedLocals = [] } = useQuery<LocalUmpOption[]>({
    queryKey: ['federation-locals', user?.organization_id],
    queryFn: () => api.get<LocalUmpOption[]>('/api/federations/me/local-umps'),
    enabled: isFederation && txModalOpen,
  })

  const saveAciMutation = useMutation({
    mutationFn: (val: number) =>
      api.put('/api/finances/aci-config', { aci_year_value: val, fiscal_year: year }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['aci-config', user?.organization_id, year] })
      queryClient.invalidateQueries({ queryKey: ['aci-summary'] })
      setAciModalOpen(false)
    },
  })

  const createPeriodMutation = useMutation({
    mutationFn: () =>
      api.post('/api/finances/periods', {
        fiscal_year: year,
        initial_balance: parseFloat(initialBalance || '0'),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['finances-by-month', user?.organization_id, year] })
      setPeriodModalOpen(false)
    },
  })

  const saveTxMutation = useMutation({
    mutationFn: async () => {
      const payload: Record<string, unknown> = {
        transaction_date: txDate,
        transaction_type: txType,
        description: txDesc.trim(),
        amount: parseFloat(txAmount),
      }

      if (!editingTx) {
        if (isLocalUmp && txType === 'outras_receitas' && isMonthlyFee && txMemberId) {
          payload.is_monthly_fee = true
          payload.member_id = txMemberId
          payload.reference_month = txRefMonth ? `${txRefMonth}-01` : `${txDate.slice(0, 7)}-01`
        } else if (isLocalUmp && txType === 'aci_recebida' && txAciMemberId) {
          payload.aci_member_id = txAciMemberId
        } else if (isFederation && txType === 'aci_recebida' && txLocalUmpId) {
          payload.local_ump_id = txLocalUmpId
        }
      }

      const saved = editingTx
        ? await api.put<FinancialTransaction>(`/api/finances/transactions/${editingTx.id}`, payload)
        : await api.post<FinancialTransaction>('/api/finances/transactions', payload)

      if (txReceiptFile && saved?.id) {
        const fd = new FormData()
        fd.append('file', txReceiptFile)
        await api.upload(`/api/finances/transactions/${saved.id}/receipt`, fd)
      }
      return saved
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['finances-by-month', user?.organization_id, year] })
      queryClient.invalidateQueries({ queryKey: ['dashboard-finances', user?.organization_id, year] })
      setTxModalOpen(false)
    },
    onError: (err: Error) => setTxError(err.message),
  })

  const deleteTxMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/api/finances/transactions/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['finances-by-month', user?.organization_id, year] })
      queryClient.invalidateQueries({ queryKey: ['dashboard-finances', user?.organization_id, year] })
    },
  })

  const closePeriodMutation = useMutation({
    mutationFn: (periodId: string) => api.post(`/api/finances/periods/${periodId}/close`, {}),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['finances-by-month', user?.organization_id, year] })
    },
  })

  const openReportUrls = async (periodId: string) => {
    try {
      const urls = await api.get<{
        report_url?: string
        congress_report_url?: string
      }>(`/api/finances/periods/${periodId}/report-urls`)
      const target = urls.report_url || urls.congress_report_url
      if (target) window.open(target, '_blank', 'noopener')
      else alert('Relatório ainda não disponível.')
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Erro ao abrir relatório.')
    }
  }

  const isMonthClosedByCongress = (monthNum: number): boolean => {
    if (!data?.period.is_congress_closed || !data.period.congress_cutoff_date) return false
    return lastDayOfMonthIso(year, monthNum) <= data.period.congress_cutoff_date
  }

  const isTxLockedByCongress = (txDateStr: string): boolean => {
    if (!data?.period.is_congress_closed || !data.period.congress_cutoff_date) return false
    return txDateStr <= data.period.congress_cutoff_date
  }

  const getMonthTimeState = (monthNum: number): 'past' | 'current' | 'future' => {
    if (year < nowYear) return 'past'
    if (year > nowYear) return 'future'
    if (monthNum < nowMonth) return 'past'
    if (monthNum === nowMonth) return 'current'
    return 'future'
  }

  const openNewTx = () => {
    setEditingTx(null)
    const mNum = selectedMonthIdx !== null ? selectedMonthIdx + 1 : nowMonth
    const mStr = String(mNum).padStart(2, '0')
    setTxDate(`${year}-${mStr}-01`)
    setTxType('outras_receitas')
    setTxDesc('')
    setTxAmount('')
    setTxReceiptFile(null)
    setIsMonthlyFee(false)
    setTxMemberId('')
    setTxRefMonth(`${year}-${mStr}`)
    setTxAciMemberId('')
    setTxLocalUmpId('')
    setTxError(null)
    setTxModalOpen(true)
  }

  const openEditTx = (tx: FinancialTransaction) => {
    setEditingTx(tx)
    setTxDate(tx.transaction_date)
    setTxType(tx.transaction_type)
    setTxDesc(tx.description)
    setTxAmount(String(tx.amount))
    setTxReceiptFile(null)
    setIsMonthlyFee(false)
    setTxMemberId('')
    setTxAciMemberId('')
    setTxLocalUmpId('')
    setTxError(null)
    setTxModalOpen(true)
  }

  const handleSelectMonthlyMember = (memberId: string) => {
    setTxMemberId(memberId)
    const m = localMembers.find((x) => x.id === memberId)
    if (m) {
      const refM = txRefMonth ? txRefMonth.split('-')[1] : txDate.slice(5, 7)
      const refY = txRefMonth ? txRefMonth.split('-')[0] : String(year)
      setTxDesc(`Mensalidade ${refM}/${refY} - ${m.full_name}`)
      if (localFeesConfig?.monthly_fee_value && !txAmount) {
        setTxAmount(String(localFeesConfig.monthly_fee_value))
      }
    }
  }

  const handleSelectAciMember = (memberId: string) => {
    setTxAciMemberId(memberId)
    const m = localMembers.find((x) => x.id === memberId)
    if (m) {
      setTxDesc(`ACI ${year} - ${m.full_name}`)
      const aciVal = aciConfig?.aci_year_value || localFeesConfig?.aci_year_value
      if (aciVal && !txAmount) {
        setTxAmount(String(aciVal))
      }
    }
  }

  const handleSelectAciLocal = (localId: string) => {
    setTxLocalUmpId(localId)
    const l = fedLocals.find((x) => x.id === localId)
    if (l) {
      setTxDesc(`ACI ${year} - ${l.name}`)
    }
  }

  const handleSaveTx = (e: FormEvent) => {
    e.preventDefault()
    if (!txDate || !txDesc.trim() || !txAmount || Number(txAmount) <= 0) {
      setTxError('Preencha data, descrição e um valor maior que zero.')
      return
    }
    if (!editingTx && isLocalUmp && txType === 'outras_receitas' && isMonthlyFee && !txMemberId) {
      setTxError('Selecione o sócio para vincular a mensalidade.')
      return
    }
    setTxError(null)
    saveTxMutation.mutate()
  }

  const currentMonth = selectedMonthIdx !== null && data ? data.months[selectedMonthIdx] : null
  const isPeriodOpen = data ? !data.period.is_closed && !data.period.is_locked : false
  const isCurrentMonthClosed = currentMonth
    ? !isPeriodOpen || isMonthClosedByCongress(currentMonth.month_num)
    : !isPeriodOpen

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          {currentMonth && (
            <button
              type="button"
              onClick={() => setSelectedMonthIdx(null)}
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
              title="Voltar para meses"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
          )}
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              {currentMonth ? `${currentMonth.month_label} ${year}` : 'Financeiro'}
            </h1>
            <p className="text-sm text-slate-500">
              {currentMonth
                ? 'Lançamentos e comprovantes do mês'
                : `Livro caixa e controle do período ${year}`}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!currentMonth && (
            <>
              <select
                value={year}
                onChange={(e) => {
                  setYear(Number(e.target.value))
                  setSelectedMonthIdx(null)
                }}
                className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700 outline-none focus:border-blue-500"
              >
                {[2023, 2024, 2025, 2026, 2027].map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => {
                  setAciInput(String(aciConfig?.aci_year_value || ''))
                  setAciModalOpen(true)
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 shadow-xs hover:bg-slate-50"
              >
                <Banknote className="h-4 w-4 text-emerald-600" />
                <span>
                  {aciConfig?.aci_year_value
                    ? `ACI ${year}: ${formatCurrency(aciConfig.aci_year_value)}`
                    : `Valor da ACI (${year})`}
                </span>
              </button>
            </>
          )}

          {currentMonth && (
            <div className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white p-1">
              <button
                type="button"
                disabled={selectedMonthIdx === 0}
                onClick={() => setSelectedMonthIdx((i) => (i !== null && i > 0 ? i - 1 : i))}
                className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 disabled:opacity-30"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                disabled={selectedMonthIdx === 11}
                onClick={() => setSelectedMonthIdx((i) => (i !== null && i < 11 ? i + 1 : i))}
                className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 disabled:opacity-30"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          )}

          {currentMonth && !isCurrentMonthClosed && (
            <button
              type="button"
              onClick={openNewTx}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#1a2a6c] px-4 py-2 text-sm font-semibold text-white shadow-xs hover:opacity-95"
            >
              <Plus className="h-4 w-4" />
              <span>Novo Lançamento</span>
            </button>
          )}
        </div>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-14">
          <Loader2 className="h-6 w-6 animate-spin text-blue-600" />
        </div>
      ) : periodError || !data ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white py-16 text-center">
          <FolderPlus className="mb-3 h-10 w-10 text-slate-300" />
          <h2 className="text-base font-bold text-slate-800">
            Nenhum período financeiro aberto para {year}
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Crie o período financeiro para começar a registrar receitas e despesas.
          </p>
          <button
            type="button"
            onClick={() => {
              setInitialBalance('0')
              setPeriodModalOpen(true)
            }}
            className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[#1a2a6c] px-4 py-2.5 text-sm font-semibold text-white hover:opacity-95"
          >
            <Plus className="h-4 w-4" />
            <span>Criar Período {year}</span>
          </button>
        </div>
      ) : !currentMonth ? (
        <>
          {/* Resumo Anual */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <div className="text-xs font-semibold uppercase text-slate-400">Saldo Inicial</div>
                <div className="mt-1 text-xl font-extrabold text-slate-800">
                  {formatCurrency(data.period.initial_balance)}
                </div>
              </div>
              <div>
                <div className="text-xs font-semibold uppercase text-slate-400">Entradas</div>
                <div className="mt-1 text-xl font-extrabold text-emerald-700">
                  {formatCurrency(data.total_in)}
                </div>
              </div>
              <div>
                <div className="text-xs font-semibold uppercase text-slate-400">Saídas</div>
                <div className="mt-1 text-xl font-extrabold text-rose-700">
                  {formatCurrency(data.total_out)}
                </div>
              </div>
              <div>
                <div className="text-xs font-semibold uppercase text-slate-400">Saldo Final</div>
                <div className="mt-1 text-xl font-extrabold text-blue-700">
                  {formatCurrency(data.period.final_balance)}
                </div>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
                  data.period.is_closed
                    ? 'bg-slate-100 text-slate-700'
                    : data.period.is_congress_closed
                      ? 'bg-indigo-50 text-indigo-700'
                      : 'bg-emerald-50 text-emerald-700'
                }`}
              >
                {data.period.is_closed ? (
                  <>
                    <Lock className="h-3.5 w-3.5" />
                    Encerrado Definitivamente
                  </>
                ) : data.period.is_congress_closed ? (
                  <>
                    <Lock className="h-3.5 w-3.5" />
                    Fechado p/ Congresso (até {formatDate(data.period.congress_cutoff_date)})
                  </>
                ) : (
                  'Período Aberto'
                )}
              </span>

              <div className="flex flex-wrap items-center gap-2">
                {(data.period.is_closed || data.period.is_congress_closed) && (
                  <button
                    type="button"
                    onClick={() => openReportUrls(data.period.id)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100"
                  >
                    <FileText className="h-3.5 w-3.5" />
                    <span>Ver Relatório PDF</span>
                  </button>
                )}

                {!data.period.is_closed && canClose && (
                  <button
                    type="button"
                    disabled={closePeriodMutation.isPending}
                    onClick={() => {
                      if (
                        window.confirm(
                          `Encerrar definitivamente o período ${year}? Será gerado o Relatório Financeiro leve com links clicáveis para todos os comprovantes.`
                        )
                      ) {
                        closePeriodMutation.mutate(data.period.id)
                      }
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-60"
                  >
                    {closePeriodMutation.isPending ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Lock className="h-3.5 w-3.5" />
                    )}
                    <span>Encerrar Ano</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Legenda visual dos meses */}
          <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-[#1a2a6c]" />
              Mês Atual
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
              Meses Anteriores
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full border border-dashed border-slate-400 bg-slate-100" />
              Meses Futuros
            </span>
            {(data.period.is_closed || data.period.is_congress_closed) && (
              <span className="inline-flex items-center gap-1.5">
                <Lock className="h-3 w-3 text-indigo-600" />
                Fechado / Auditado
              </span>
            )}
          </div>

          {/* Grid de Meses com diferenciação visual */}
          <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
            {data.months.map((m, idx) => {
              const timeState = getMonthTimeState(m.month_num)
              const monthLocked = !isPeriodOpen || isMonthClosedByCongress(m.month_num)

              const cardStyle =
                timeState === 'current'
                  ? 'border-2 border-[#1a2a6c] bg-gradient-to-br from-blue-50/70 to-white ring-2 ring-[#1a2a6c]/10 shadow-sm'
                  : timeState === 'future'
                    ? 'border border-dashed border-slate-300 bg-slate-50/70 opacity-70 hover:opacity-100'
                    : monthLocked
                      ? 'border border-indigo-200/80 bg-indigo-50/25 hover:border-indigo-300'
                      : 'border border-slate-200 bg-white hover:border-emerald-300 shadow-xs'

              return (
                <button
                  key={m.month_num}
                  type="button"
                  onClick={() => setSelectedMonthIdx(idx)}
                  className={`flex flex-col rounded-2xl p-4 text-left transition hover:shadow-sm ${cardStyle}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        className={`font-bold ${
                          timeState === 'current'
                            ? 'text-[#1a2a6c]'
                            : timeState === 'future'
                              ? 'text-slate-500'
                              : 'text-slate-900'
                        }`}
                      >
                        {m.month_label}
                      </span>
                      {timeState === 'current' && (
                        <span className="rounded-full bg-[#1a2a6c] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">
                          Atual
                        </span>
                      )}
                      {timeState === 'future' && (
                        <span className="inline-flex items-center gap-0.5 rounded-full bg-slate-200/80 px-2 py-0.5 text-[10px] font-semibold text-slate-500">
                          <CalendarClock className="h-2.5 w-2.5" />
                          Em breve
                        </span>
                      )}
                      {monthLocked && timeState !== 'future' && (
                        <span className="inline-flex items-center gap-0.5 rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-semibold text-indigo-700">
                          <Lock className="h-2.5 w-2.5" />
                          Fechado
                        </span>
                      )}
                      {!monthLocked && timeState === 'past' && (
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                      )}
                    </div>
                    <span className="rounded-full bg-white/90 px-2 py-0.5 text-[11px] font-semibold text-slate-600 ring-1 ring-slate-200/80">
                      {m.transactions.length} lanç.
                    </span>
                  </div>

                  <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                    <div>
                      <div className="text-slate-400">Entradas</div>
                      <div className="font-bold text-emerald-700">{formatCurrency(m.total_in)}</div>
                    </div>
                    <div>
                      <div className="text-slate-400">Saídas</div>
                      <div className="font-bold text-rose-700">{formatCurrency(m.total_out)}</div>
                    </div>
                  </div>
                  <div className="mt-3 flex items-center justify-between border-t border-slate-200/70 pt-2 text-xs">
                    <span className="text-slate-400">Saldo do mês</span>
                    <span className="font-extrabold text-slate-800">
                      {formatCurrency(m.closing_balance)}
                    </span>
                  </div>
                </button>
              )
            })}
          </div>
        </>
      ) : (
        /* Detalhe do Mês */
        <div className="space-y-4">
          {isCurrentMonthClosed && (
            <div className="flex items-start gap-2.5 rounded-2xl border border-indigo-200 bg-indigo-50 px-4 py-3 text-xs text-indigo-900">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600" />
              <div>
                <strong>Mês fechado para lançamentos:</strong>{' '}
                {data.period.is_closed
                  ? `O exercício ${year} foi encerrado definitivamente.`
                  : `Este mês está incluído na prestação de contas do Congresso (corte em ${formatDate(data.period.congress_cutoff_date)}).`}
              </div>
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <div className="text-xs font-semibold text-slate-400">Saldo Anterior</div>
              <div className="mt-1 text-lg font-extrabold text-slate-800">
                {formatCurrency(currentMonth.opening_balance)}
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <div className="text-xs font-semibold text-slate-400">Entradas</div>
              <div className="mt-1 text-lg font-extrabold text-emerald-700">
                {formatCurrency(currentMonth.total_in)}
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <div className="text-xs font-semibold text-slate-400">Saídas</div>
              <div className="mt-1 text-lg font-extrabold text-rose-700">
                {formatCurrency(currentMonth.total_out)}
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <div className="text-xs font-semibold text-slate-400">Saldo Final</div>
              <div className="mt-1 text-lg font-extrabold text-blue-700">
                {formatCurrency(currentMonth.closing_balance)}
              </div>
            </div>
          </div>

          {currentMonth.transactions.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white py-14 text-center">
              <Wallet className="mb-2 h-8 w-8 text-slate-300" />
              <p className="text-sm text-slate-500">
                Nenhum lançamento em {currentMonth.month_label}.
              </p>
            </div>
          ) : (
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-100 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Data</th>
                      <th className="px-4 py-3">Tipo</th>
                      <th className="px-4 py-3">Descrição</th>
                      <th className="px-4 py-3 text-right">Valor</th>
                      <th className="px-4 py-3 text-center">Comprovante</th>
                      {!isCurrentMonthClosed && <th className="px-4 py-3 text-right">Ações</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {currentMonth.transactions.map((tx) => {
                      const meta = TX_TYPE_LABELS[tx.transaction_type]
                      const txLocked = !isPeriodOpen || isTxLockedByCongress(tx.transaction_date)
                      return (
                        <tr key={tx.id} className="hover:bg-slate-50/70">
                          <td className="px-4 py-3 text-xs font-medium text-slate-600">
                            {formatDate(tx.transaction_date)}
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                                meta?.isIncome
                                  ? 'bg-emerald-50 text-emerald-700'
                                  : 'bg-rose-50 text-rose-700'
                              }`}
                            >
                              {meta?.label || tx.transaction_type}
                            </span>
                          </td>
                          <td className="px-4 py-3 font-medium text-slate-800">{tx.description}</td>
                          <td
                            className={`px-4 py-3 text-right font-bold ${
                              meta?.isIncome ? 'text-emerald-700' : 'text-rose-700'
                            }`}
                          >
                            {meta?.isIncome ? '+' : '-'} {formatCurrency(tx.amount)}
                          </td>
                          <td className="px-4 py-3 text-center">
                            {tx.receipt_url ? (
                              <a
                                href={tx.receipt_url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-100"
                              >
                                <ExternalLink className="h-3 w-3" />
                                <span>Visualizar</span>
                              </a>
                            ) : (
                              <span className="text-xs text-slate-400">—</span>
                            )}
                          </td>
                          {!isCurrentMonthClosed && (
                            <td className="px-4 py-3 text-right">
                              {txLocked ? (
                                <span
                                  className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-400"
                                  title="Congelado para o Congresso"
                                >
                                  <Lock className="h-3 w-3" />
                                </span>
                              ) : (
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => openEditTx(tx)}
                                    className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                                    title="Editar"
                                  >
                                    <Pencil className="h-4 w-4" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (window.confirm(`Excluir lançamento "${tx.description}"?`)) {
                                        deleteTxMutation.mutate(tx.id)
                                      }
                                    }}
                                    className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                                    title="Excluir"
                                  >
                                    <Trash2 className="h-4 w-4" />
                                  </button>
                                </div>
                              )}
                            </td>
                          )}
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Modal Criar Período */}
      {periodModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]">
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">Criar Período {year}</h2>
              <button
                type="button"
                onClick={() => setPeriodModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Saldo Inicial (R$)
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={initialBalance}
                  onChange={(e) => setInitialBalance(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPeriodModalOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={createPeriodMutation.isPending}
                  onClick={() => createPeriodMutation.mutate()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#1a2a6c] px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
                >
                  {createPeriodMutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                  <span>Criar</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal Configurar ACI */}
      {aciModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]">
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">Valor da ACI — {year}</h2>
              <button
                type="button"
                onClick={() => setAciModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Valor unitário por sócio (R$)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={aciInput}
                  onChange={(e) => setAciInput(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500"
                  placeholder="0,00"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setAciModalOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={saveAciMutation.isPending}
                  onClick={() => saveAciMutation.mutate(parseFloat(aciInput || '0'))}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#1a2a6c] px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
                >
                  {saveAciMutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                  <span>Salvar</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal Lançamento */}
      {txModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]">
          <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">
                {editingTx ? 'Editar Lançamento' : 'Novo Lançamento'}
              </h2>
              <button
                type="button"
                onClick={() => setTxModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {txError && (
              <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                {txError}
              </div>
            )}

            <form onSubmit={handleSaveTx} className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Data</label>
                  <input
                    type="date"
                    value={txDate}
                    onChange={(e) => setTxDate(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Tipo</label>
                  <select
                    value={txType}
                    onChange={(e) => {
                      const next = e.target.value as TxType
                      setTxType(next)
                      setIsMonthlyFee(false)
                      setTxMemberId('')
                      setTxAciMemberId('')
                      setTxLocalUmpId('')
                    }}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500"
                  >
                    <option value="outras_receitas">Outras Receitas</option>
                    <option value="aci_recebida">ACI Recebida</option>
                    <option value="outras_despesas">Outras Despesas</option>
                    <option value="aci_enviada">ACI Enviada</option>
                  </select>
                </div>
              </div>

              {/* Vínculo: Mensalidade de Sócio (UMP Local + Outras Receitas) */}
              {!editingTx && isLocalUmp && txType === 'outras_receitas' && (
                <div className="rounded-xl border border-blue-200 bg-blue-50/60 p-3.5 space-y-3">
                  <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-blue-900">
                    <input
                      type="checkbox"
                      checked={isMonthlyFee}
                      onChange={(e) => {
                        setIsMonthlyFee(e.target.checked)
                        if (!e.target.checked) setTxMemberId('')
                      }}
                      className="h-4 w-4 rounded border-blue-300 text-blue-600"
                    />
                    <span>Vincular a pagamento de Mensalidade de Sócio</span>
                  </label>

                  {isMonthlyFee && (
                    <div className="grid gap-2.5 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                          Sócio
                        </label>
                        <select
                          value={txMemberId}
                          onChange={(e) => handleSelectMonthlyMember(e.target.value)}
                          className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-blue-500"
                        >
                          <option value="">Selecione o sócio...</option>
                          {localMembers.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.full_name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                          Mês de Referência
                        </label>
                        <select
                          value={txRefMonth}
                          onChange={(e) => setTxRefMonth(e.target.value)}
                          className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-blue-500"
                        >
                          {MONTH_SHORT.map((lbl, idx) => {
                            const val = `${year}-${String(idx + 1).padStart(2, '0')}`
                            return (
                              <option key={val} value={val}>
                                {lbl}/{year}
                              </option>
                            )
                          })}
                        </select>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Vínculo: ACI Recebida de Sócio (UMP Local) */}
              {!editingTx && isLocalUmp && txType === 'aci_recebida' && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3.5">
                  <label className="mb-1.5 block text-xs font-semibold text-emerald-900">
                    Vincular ACI ao Sócio (opcional)
                  </label>
                  <select
                    value={txAciMemberId}
                    onChange={(e) => handleSelectAciMember(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-emerald-500"
                  >
                    <option value="">Sem vínculo individual</option>
                    {localMembers.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.full_name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Vínculo: ACI Recebida de UMP Local (Federação) */}
              {!editingTx && isFederation && txType === 'aci_recebida' && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3.5">
                  <label className="mb-1.5 block text-xs font-semibold text-emerald-900">
                    Vincular ACI à Sociedade Local (opcional)
                  </label>
                  <select
                    value={txLocalUmpId}
                    onChange={(e) => handleSelectAciLocal(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-emerald-500"
                  >
                    <option value="">Selecione a UMP Local...</option>
                    {fedLocals
                      .filter((l) => l.is_active !== false)
                      .map((l) => (
                        <option key={l.id} value={l.id}>
                          {l.name}
                        </option>
                      ))}
                  </select>
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Descrição</label>
                <input
                  type="text"
                  value={txDesc}
                  onChange={(e) => setTxDesc(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500"
                  placeholder="Ex: Mensalidade / Oferta / Material"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Valor (R$)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={txAmount}
                  onChange={(e) => setTxAmount(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500"
                  placeholder="0,00"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Comprovante (opcional — JPG, PNG ou PDF)
                </label>
                <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3 py-3 text-xs font-semibold text-slate-600 hover:border-blue-400 hover:bg-blue-50/40">
                  <Upload className="h-4 w-4 text-slate-400" />
                  <span className="truncate">
                    {txReceiptFile ? txReceiptFile.name : 'Clique para selecionar arquivo'}
                  </span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,application/pdf"
                    className="hidden"
                    onChange={(e) => setTxReceiptFile(e.target.files?.[0] || null)}
                  />
                </label>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setTxModalOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saveTxMutation.isPending}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#1a2a6c] px-4 py-2 text-sm font-semibold text-white hover:opacity-95 disabled:opacity-60"
                >
                  {saveTxMutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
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
