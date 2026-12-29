import { useState, useEffect, useMemo } from 'react'
import { useSearchParams, Link } from 'react-router-dom'
import { Copy, Check, Search, Vote, Loader2, AlertCircle, Users } from 'lucide-react'
import { API_BASE_URL } from '../../lib/api'

interface PublicVoterRow {
  id: string
  full_name: string
  access_code: string
  has_voted: boolean
}

interface PublicVotersResponse {
  session_id: string
  title: string
  organization_name: string
  church_name?: string
  total_voters: number
  voters: PublicVoterRow[]
}

export function PublicVoterCodesPage() {
  const [searchParams] = useSearchParams()
  const sessionId = searchParams.get('session') || ''

  const [data, setData] = useState<PublicVotersResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [copiedId, setCopiedId] = useState<string | null>(null)

  useEffect(() => {
    if (!sessionId) {
      setError('Link inválido: sessão de eleição não informada.')
      setLoading(false)
      return
    }
    ;(async () => {
      try {
        const res = await fetch(`${API_BASE_URL}/api/elections/public/session/${sessionId}/voters`)
        const json = await res.json().catch(() => ({}))
        if (!res.ok) throw new Error(json.detail || 'Sessão não encontrada.')
        setData(json as PublicVotersResponse)
      } catch (err) {
        setError((err as Error).message)
      } finally {
        setLoading(false)
      }
    })()
  }, [sessionId])

  const filtered = useMemo(() => {
    if (!data) return []
    const q = search.trim().toLowerCase()
    if (!q) return data.voters
    return data.voters.filter((v) => v.full_name.toLowerCase().includes(q))
  }, [data, search])

  const handleCopy = (v: PublicVoterRow) => {
    navigator.clipboard.writeText(v.access_code)
    setCopiedId(v.id)
    setTimeout(() => setCopiedId(null), 2000)
  }

  return (
    <div className="min-h-[100dvh] bg-[#F5F6FA]">
      <header className="safe-top bg-[#101C4E] px-4 py-4 text-white">
        <div className="mx-auto flex max-w-2xl items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <img src="/logo/simbolo.svg" alt="SIGES POPB" className="h-10 w-10 shrink-0" />
            <div className="min-w-0">
              <div className="truncate text-sm font-bold">SIGES POPB</div>
              <div className="truncate text-xs text-[#C9D2F2]">Códigos dos Eleitores</div>
            </div>
          </div>
          <Link
            to="/votacao"
            className="inline-flex shrink-0 items-center gap-1.5 rounded-[10px] bg-[#E8A33D] px-3 py-2 text-xs font-bold text-[#101C4E]"
          >
            <Vote className="h-3.5 w-3.5" />
            <span>Abrir Urna</span>
          </Link>
        </div>
      </header>

      <main className="safe-bottom mx-auto max-w-2xl space-y-4 p-4 pb-10">
        {loading ? (
          <div className="flex justify-center py-16">
            <Loader2 className="h-7 w-7 animate-spin text-[#1E3A9F]" />
          </div>
        ) : error || !data ? (
          <div className="rounded-[16px] border border-[#A81C43]/30 bg-white p-6 text-center text-sm text-[#A81C43]">
            <AlertCircle className="mx-auto mb-2 h-8 w-8" />
            <p className="font-semibold">{error || 'Sessão indisponível.'}</p>
          </div>
        ) : (
          <>
            <div className="rounded-[16px] border border-[#E1E4EF] bg-white p-5">
              <h1 className="font-title text-xl font-bold text-[#111936]">{data.title}</h1>
              <p className="mt-0.5 text-xs text-[#525D7A]">
                {data.organization_name}
                {data.church_name ? ` • ${data.church_name}` : ''} • {data.total_voters} eleitores
              </p>

              <div className="relative mt-4">
                <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#525D7A]" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Encontre seu nome..."
                  className="h-[46px] w-full rounded-[10px] border border-[#7D88A8] bg-white pr-3 pl-10 text-sm text-[#111936]"
                />
              </div>
            </div>

            <div className="overflow-hidden rounded-[16px] border border-[#E1E4EF] bg-white">
              {filtered.length === 0 ? (
                <div className="py-12 text-center text-sm text-[#525D7A]">
                  <Users className="mx-auto mb-2 h-7 w-7 text-[#7D88A8]" />
                  Nenhum eleitor encontrado.
                </div>
              ) : (
                <div className="divide-y divide-[#E1E4EF]">
                  {filtered.map((v) => (
                    <div
                      key={v.id}
                      className="flex items-center justify-between gap-3 px-4 py-3.5"
                    >
                      <div className="min-w-0">
                        <div className="truncate text-sm font-bold text-[#111936]">
                          {v.full_name}
                        </div>
                        <div className="mt-0.5 font-mono text-xs font-bold tracking-widest text-[#1E3A9F]">
                          {v.access_code}
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleCopy(v)}
                          className={`inline-flex items-center gap-1.5 rounded-[10px] px-3 py-2 text-xs font-bold transition ${
                            copiedId === v.id
                              ? 'bg-[#0B6E4C] text-white'
                              : 'bg-[#1E3A9F] text-white hover:bg-[#1B2A68]'
                          }`}
                        >
                          {copiedId === v.id ? (
                            <>
                              <Check className="h-3.5 w-3.5" />
                              <span>Copiado</span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-3.5 w-3.5" />
                              <span>Copiar</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </main>
    </div>
  )
}
