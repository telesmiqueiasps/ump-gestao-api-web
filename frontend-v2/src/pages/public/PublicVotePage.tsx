import { useState, useEffect, type FormEvent } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  Vote,
  CheckCircle2,
  Loader2,
  RefreshCw,
  AlertCircle,
  KeyRound,
  ShieldCheck,
  LogOut,
} from 'lucide-react'
import { API_BASE_URL } from '../../lib/api'
import { Avatar } from '../../components/Avatar'

const ROLE_LABELS: Record<string, string> = {
  presidente: 'Presidente',
  vice_presidente: 'Vice-Presidente',
  secretario_executivo: 'Secretário Executivo',
  '1_secretario': '1º Secretário',
  '2_secretario': '2º Secretário',
  tesoureiro: 'Tesoureiro',
}

interface PublicSessionData {
  session_id: string
  title: string
  status: 'config' | 'voting' | 'round_result' | 'completed'
  current_role: string
  current_round: number
  has_voted: boolean
  candidates: { id: string; full_name: string; avatar_url?: string | null }[]
}

export function PublicVotePage() {
  const [searchParams] = useSearchParams()
  const [code, setCode] = useState((searchParams.get('code') || '').toUpperCase())
  const [session, setSession] = useState<PublicSessionData | null>(null)
  const [selectedCandidateId, setSelectedCandidateId] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [votedSuccess, setVotedSuccess] = useState(false)

  const loadSession = async (rawCode: string) => {
    const clean = rawCode.trim().toUpperCase()
    if (!clean) {
      setError('Informe o seu código de acesso.')
      return
    }
    setLoading(true)
    setError(null)
    try {
      const res = await fetch(
        `${API_BASE_URL}/api/elections/public/session?code=${encodeURIComponent(clean)}`,
      )
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(data.detail || 'Código inválido ou votação indisponível.')
      }
      setSession(data as PublicSessionData)
      setSelectedCandidateId(null)
      setVotedSuccess(false)
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    const initial = searchParams.get('code')
    if (initial) {
      loadSession(initial)
    }
  }, [searchParams])

  const handleSubmitCode = (e: FormEvent) => {
    e.preventDefault()
    loadSession(code)
  }

  const handleVote = async () => {
    if (!session || !selectedCandidateId) return
    const cand = session.candidates.find((c) => c.id === selectedCandidateId)
    if (!window.confirm(`Confirmar seu voto secreto em "${cand?.full_name}"?`)) return

    setSubmitting(true)
    setError(null)
    try {
      const res = await fetch(`${API_BASE_URL}/api/elections/public/vote`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code: code.trim().toUpperCase(),
          candidate_member_id: selectedCandidateId,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.detail || 'Erro ao registrar voto.')
      setVotedSuccess(true)
      setSession((prev) => (prev ? { ...prev, has_voted: true } : prev))
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setSubmitting(false)
    }
  }

  const handleSwitchCode = () => {
    setSession(null)
    setCode('')
    setSelectedCandidateId(null)
    setVotedSuccess(false)
    setError(null)
  }

  return (
    <div className="min-h-[100dvh] bg-[#F5F6FA]">
      <header className="safe-top bg-[#101C4E] px-4 py-4 text-white">
        <div className="mx-auto flex max-w-xl items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <img src="/logo/simbolo.svg" alt="SIGES POPB" className="h-10 w-10 shrink-0" />
            <div className="min-w-0">
              <div className="text-sm font-bold tracking-wide">SIGES POPB</div>
              <div className="text-xs text-[#C9D2F2]">Urna Eletrônica — Voto Secreto</div>
            </div>
          </div>

          {session && (
            <button
              type="button"
              onClick={handleSwitchCode}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-[10px] border border-white/25 bg-white/10 px-3 py-1.5 text-xs font-bold text-white hover:bg-white/20"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Trocar Código</span>
            </button>
          )}
        </div>
      </header>

      <main className="safe-bottom mx-auto max-w-xl p-4 pb-10">
        {error && (
          <div className="mb-4 flex items-center gap-2 rounded-[10px] border border-[#A81C43]/30 bg-[#A81C43]/5 px-4 py-3 text-sm font-medium text-[#A81C43]">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {!session ? (
          <div className="rounded-[16px] border border-[#E1E4EF] bg-white p-6">
            <div className="mb-4 flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-[10px] bg-[#101C4E] text-[#E8A33D]">
                <KeyRound className="h-5 w-5" />
              </div>
              <div>
                <h1 className="font-title text-xl font-bold text-[#111936]">Acessar Urna</h1>
                <p className="text-xs text-[#525D7A]">
                  Digite o código individual fornecido pela diretoria.
                </p>
              </div>
            </div>

            <form onSubmit={handleSubmitCode} className="space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-bold uppercase text-[#525D7A]">
                  Código de Acesso
                </label>
                <input
                  type="text"
                  value={code}
                  onChange={(e) => setCode(e.target.value.toUpperCase())}
                  placeholder="EX: A7K9P2"
                  maxLength={10}
                  className="h-[54px] w-full rounded-[10px] border border-[#7D88A8] px-4 text-center font-mono text-2xl font-bold tracking-[0.25em] uppercase text-[#111936]"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="inline-flex h-[48px] w-full items-center justify-center gap-2 rounded-[10px] bg-[#1E3A9F] text-base font-bold text-white hover:bg-[#1B2A68] disabled:opacity-60"
              >
                {loading ? <Loader2 className="h-5 w-5 animate-spin" /> : <Vote className="h-5 w-5" />}
                <span>Entrar na Votação</span>
              </button>
            </form>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="rounded-[16px] bg-[#1B2A68] p-5 text-white">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-xs font-bold uppercase tracking-wider text-[#C9D2F2]">
                    {session.title}
                  </div>
                  <h1 className="font-title mt-1 text-2xl font-bold text-white">
                    {ROLE_LABELS[session.current_role] || session.current_role}
                  </h1>
                  <div className="mt-1 text-xs font-semibold text-[#F5C679]">
                    {session.current_round}º Escrutínio
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => loadSession(code)}
                  disabled={loading}
                  className="inline-flex items-center gap-1 rounded-[10px] border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/20"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
                  <span>Atualizar</span>
                </button>
              </div>
            </div>

            {session.has_voted || votedSuccess ? (
              <div className="rounded-[16px] border border-[#0B6E4C]/30 bg-white p-8 text-center">
                <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-[#0B6E4C]/10 text-[#0B6E4C]">
                  <CheckCircle2 className="h-8 w-8" />
                </div>
                <h2 className="font-title text-xl font-bold text-[#111936]">
                  Voto registrado com sucesso!
                </h2>
                <p className="mt-2 text-sm text-[#525D7A]">
                  Seu voto secreto foi computado para este escrutínio. Quando a mesa abrir o próximo
                  escrutínio ou cargo, clique em <strong>Atualizar</strong> acima.
                </p>
                <button
                  type="button"
                  onClick={handleSwitchCode}
                  className="mt-5 inline-flex items-center gap-1.5 rounded-[10px] border border-[#1E3A9F] bg-white px-4 py-2 text-xs font-bold text-[#1E3A9F] hover:bg-[#F5F6FA]"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>Sair e entrar com outro código</span>
                </button>
              </div>
            ) : session.status !== 'voting' ? (
              <div className="rounded-[16px] border border-[#E1E4EF] bg-white p-8 text-center">
                <ShieldCheck className="mx-auto mb-3 h-10 w-10 text-[#1E3A9F]" />
                <h2 className="font-title text-lg font-bold text-[#111936]">
                  Aguardando liberação da próxima rodada
                </h2>
                <p className="mt-1 text-sm text-[#525D7A]">
                  A mesa está apurando os votos. Clique em <strong>Atualizar</strong> assim que a
                  próxima votação for aberta.
                </p>
              </div>
            ) : (
              <div className="space-y-3 rounded-[16px] border border-[#E1E4EF] bg-white p-5">
                <p className="text-xs font-bold uppercase tracking-wide text-[#525D7A]">
                  Selecione 1 candidato(a):
                </p>

                <div className="space-y-2">
                  {session.candidates.map((c) => {
                    const active = selectedCandidateId === c.id
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => setSelectedCandidateId(c.id)}
                        className={`flex w-full items-center gap-3 rounded-[12px] border-2 px-3.5 py-3 text-left transition ${
                          active
                            ? 'border-[#1E3A9F] bg-[#1E3A9F]/5'
                            : 'border-[#E1E4EF] bg-white hover:border-[#7D88A8]'
                        }`}
                      >
                        <Avatar name={c.full_name} avatarUrl={c.avatar_url} size="md" />
                        <span className="flex-1 text-sm font-bold text-[#111936]">
                          {c.full_name}
                        </span>
                        <span
                          className={`flex h-5 w-5 items-center justify-center rounded-full border-2 ${
                            active ? 'border-[#1E3A9F] bg-[#1E3A9F]' : 'border-[#7D88A8]'
                          }`}
                        >
                          {active && <span className="h-2 w-2 rounded-full bg-white" />}
                        </span>
                      </button>
                    )
                  })}
                </div>

                <button
                  type="button"
                  disabled={!selectedCandidateId || submitting}
                  onClick={handleVote}
                  className="mt-3 inline-flex h-[48px] w-full items-center justify-center gap-2 rounded-[10px] bg-[#0B6E4C] text-base font-bold text-white hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {submitting ? (
                    <Loader2 className="h-5 w-5 animate-spin" />
                  ) : (
                    <CheckCircle2 className="h-5 w-5" />
                  )}
                  <span>Confirmar Voto Secreto</span>
                </button>
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  )
}
