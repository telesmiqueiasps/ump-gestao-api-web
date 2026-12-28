import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import {
  Wallet,
  ShieldCheck,
  Users,
  Building2,
  CheckCircle2,
  AlertTriangle,
  ArrowUpRight,
} from 'lucide-react'
import { api } from '../lib/api'
import { useAuth } from '../contexts/AuthContext'
import { formatCurrency } from '../lib/format'

interface FinanceTx {
  transaction_type: string
  amount: number
}

interface FinanceResponse {
  period: {
    fiscal_year: number
    initial_balance: number
    final_balance: number
    is_closed: boolean
    is_congress_closed?: boolean
  }
  transactions: FinanceTx[]
}

interface AciSummary {
  year: number
  aci_year_value: number
  total_members: number
  total_to_collect: number
  total_collected: number
  remaining: number
  progress_percent: number
  is_complete: boolean
}

export function DashboardPage() {
  const { user, isFederation, isLocalUmp } = useAuth()
  const year = new Date().getFullYear()

  const { data: financeData, isLoading: loadingFin } = useQuery<FinanceResponse>({
    queryKey: ['dashboard-finances', user?.organization_id, year],
    queryFn: () => api.get<FinanceResponse>(`/api/finances/transactions?year=${year}`),
    retry: false,
  })

  const { data: boardData } = useQuery<unknown[]>({
    queryKey: ['board', user?.organization_id, year],
    queryFn: () => api.get<unknown[]>(`/api/board/?fiscal_year=${year}`),
  })

  const { data: membersData } = useQuery<Array<{ member_type: string }>>({
    queryKey: ['members-active', user?.organization_id],
    queryFn: () => api.get<Array<{ member_type: string }>>('/api/members/?active_only=true'),
    enabled: isLocalUmp,
  })

  const { data: aciData } = useQuery<AciSummary>({
    queryKey: ['aci-summary', user?.organization_id, year],
    queryFn: () => api.get<AciSummary>(`/api/member-fees/aci-summary?year=${year}`),
    enabled: isLocalUmp,
  })

  const { data: localsData } = useQuery<unknown[]>({
    queryKey: ['federation-locals', user?.organization_id],
    queryFn: () => api.get<unknown[]>('/api/federations/me/local-umps'),
    enabled: isFederation,
  })

  const txs = financeData?.transactions ?? []
  const totalIn = txs
    .filter((t) => ['outras_receitas', 'aci_recebida'].includes(t.transaction_type))
    .reduce((sum, t) => sum + Number(t.amount), 0)
  const totalOut = txs
    .filter((t) => ['outras_despesas', 'aci_enviada'].includes(t.transaction_type))
    .reduce((sum, t) => sum + Number(t.amount), 0)

  const initialBalance = financeData?.period?.initial_balance ?? 0
  const finalBalance = financeData?.period?.final_balance ?? 0
  const deficit = totalOut > totalIn ? totalOut - totalIn : 0

  const activeMembers = (membersData ?? []).filter((m) => m.member_type === 'ativo').length
  const coopMembers = (membersData ?? []).filter((m) => m.member_type === 'cooperador').length

  return (
    <div className="space-y-6">
      {/* Cabeçalho da página */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-title text-[30px] leading-tight font-bold text-[#111936] sm:text-[34px]">
            Olá, {user?.full_name?.split(' ')[0]}
          </h1>
          <p className="mt-1 text-[15px] text-[#525D7A]">
            Resumo geral da gestão no exercício {year}
          </p>
        </div>

        <Link
          to="/finances"
          className="inline-flex h-[44px] items-center gap-1.5 rounded-[10px] border border-[#1E3A9F] bg-[#1E3A9F] px-4 text-sm font-bold text-white transition hover:bg-[#1B2A68]"
        >
          <span>Abrir Financeiro</span>
          <ArrowUpRight className="h-4 w-4" />
        </Link>
      </div>

      {/* 1. Card de Saldo Principal (Navy 700 chapado, valor 52px) */}
      <section className="rounded-[16px] bg-[#1B2A68] p-6 text-white sm:p-7">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-bold uppercase tracking-wider text-[#C9D2F2]">
            Saldo Atual ({year})
          </span>
          <Wallet className="h-5 w-5 text-[#E8A33D]" />
        </div>

        <div className="mt-2 text-4xl leading-none font-bold tracking-tight text-white sm:text-[52px]">
          {loadingFin ? '...' : financeData ? formatCurrency(finalBalance) : '—'}
        </div>

        {/* Fórmula: saldo inicial + entradas - saídas = saldo atual */}
        {financeData ? (
          <div className="mt-5 grid gap-3 border-t border-white/15 pt-4 sm:grid-cols-3">
            <div>
              <div className="text-xs font-semibold text-[#C9D2F2]">Saldo inicial</div>
              <div className="mt-0.5 text-lg font-bold text-white">
                {formatCurrency(initialBalance)}
              </div>
            </div>
            <div>
              <div className="text-xs font-semibold text-[#C9D2F2]">+ Entradas</div>
              <div className="mt-0.5 text-lg font-bold text-emerald-300">
                {formatCurrency(totalIn)}
              </div>
            </div>
            <div>
              <div className="text-xs font-semibold text-[#C9D2F2]">− Saídas</div>
              <div className="mt-0.5 text-lg font-bold text-rose-300">
                {formatCurrency(totalOut)}
              </div>
            </div>
          </div>
        ) : (
          <p className="mt-3 text-sm text-[#C9D2F2]">
            Nenhum período financeiro aberto para {year}.
          </p>
        )}

        {/* 2. Aviso quando saídas superarem entradas (dourado claro sobre navy) */}
        {deficit > 0 && (
          <div className="mt-4 flex items-center gap-2.5 rounded-[10px] border border-[#F5C679]/40 bg-[#101C4E] px-4 py-3 text-sm font-semibold text-[#F5C679]">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>
              As saídas do exercício superam as entradas em{' '}
              <strong>{formatCurrency(deficit)}</strong>.
            </span>
          </div>
        )}
      </section>

      {/* 3. ACI (UMP Local) */}
      {isLocalUmp && aciData && (
        <section className="rounded-[16px] border border-[#E1E4EF] bg-white p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-[#111936]">ACI {year}</h2>
              <p className="text-sm text-[#525D7A]">
                {aciData.total_members} sócios × {formatCurrency(aciData.aci_year_value)} ={' '}
                <strong className="text-[#111936]">
                  {formatCurrency(aciData.total_to_collect)}
                </strong>
              </p>
            </div>

            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${
                aciData.is_complete
                  ? 'bg-[#0B6E4C]/10 text-[#0B6E4C]'
                  : 'bg-[#E8A33D]/15 text-[#8A5200]'
              }`}
            >
              {aciData.is_complete && <CheckCircle2 className="h-3.5 w-3.5" />}
              {aciData.is_complete
                ? 'Meta atingida'
                : `${aciData.progress_percent}% arrecadado`}
            </span>
          </div>

          <div className="mt-4 h-3 w-full overflow-hidden rounded-[6px] bg-[#E6E9F3]">
            <div
              className="h-full rounded-[6px] bg-[#E8A33D] transition-all"
              style={{ width: `${Math.min(100, aciData.progress_percent)}%` }}
            />
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm">
            <span className="text-[#525D7A]">
              Arrecadado:{' '}
              <strong className="text-[#0B6E4C]">{formatCurrency(aciData.total_collected)}</strong>
            </span>
            <span className="text-[#525D7A]">
              Falta:{' '}
              <strong className={aciData.remaining > 0 ? 'text-[#8A5200]' : 'text-[#0B6E4C]'}>
                {formatCurrency(aciData.remaining)}
              </strong>
            </span>
          </div>
        </section>
      )}

      {/* 4. Sócios / UMPs Locais e Diretoria */}
      <div className="grid gap-4 sm:grid-cols-2">
        {isLocalUmp ? (
          <Link
            to="/members"
            className="rounded-[16px] border border-[#E1E4EF] bg-white p-6 transition hover:border-[#1E3A9F]"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-[#525D7A]">
                Quadro de Sócios
              </span>
              <Users className="h-5 w-5 text-[#1E3A9F]" />
            </div>
            <div className="mt-4 grid grid-cols-2 gap-4">
              <div>
                <div className="text-[30px] leading-none font-bold text-[#111936]">
                  {activeMembers}
                </div>
                <div className="mt-1 text-sm text-[#525D7A]">Sócios ativos</div>
              </div>
              <div>
                <div className="text-[30px] leading-none font-bold text-[#525D7A]">
                  {coopMembers}
                </div>
                <div className="mt-1 text-sm text-[#525D7A]">Cooperadores</div>
              </div>
            </div>
          </Link>
        ) : (
          <Link
            to="/local-umps"
            className="rounded-[16px] border border-[#E1E4EF] bg-white p-6 transition hover:border-[#1E3A9F]"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-[#525D7A]">
                UMPs Locais
              </span>
              <Building2 className="h-5 w-5 text-[#1E3A9F]" />
            </div>
            <div className="mt-3 text-[30px] leading-none font-bold text-[#111936]">
              {localsData?.length ?? 0}
            </div>
            <div className="mt-1 text-sm text-[#525D7A]">Sociedades vinculadas à Federação</div>
          </Link>
        )}

        <Link
          to="/board"
          className="rounded-[16px] border border-[#E1E4EF] bg-white p-6 transition hover:border-[#1E3A9F]"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-[#525D7A]">
              Diretoria
            </span>
            <ShieldCheck className="h-5 w-5 text-[#1E3A9F]" />
          </div>
          <div className="mt-3 text-[30px] leading-none font-bold text-[#111936]">
            {boardData?.length ?? 0}
          </div>
          <div className="mt-1 text-sm text-[#525D7A]">Membros ativos no mandato {year}</div>
        </Link>
      </div>
    </div>
  )
}
