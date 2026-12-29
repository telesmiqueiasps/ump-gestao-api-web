import { useState, useEffect, useRef } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  FileText,
  Users,
  ExternalLink,
  Save,
  Download,
  Loader2,
  AlertCircle,
  Lock,
  List,
  ChevronRight,
  ListOrdered,
  Pilcrow,
  CheckCircle2,
} from 'lucide-react'
import { API_BASE_URL } from '../../lib/api'

interface PublicCommissionResponse {
  federation_name: string
  presbytery_name?: string
  congress: { title: string; fiscal_year?: number; status: string }
  commission: {
    id: string
    name: string
    description?: string | null
    relator_name?: string | null
    opinion_report: string
    status: string
    is_locked: boolean
    final_report_url?: string | null
    members: { id: string; delegate_name: string; is_relator: boolean }[]
    documents: {
      id: string
      title: string
      origin_name?: string | null
      document_url?: string | null
    }[]
  }
}

export function PublicCommissionPage() {
  const [searchParams] = useSearchParams()
  const token = searchParams.get('token') || ''

  const [data, setData] = useState<PublicCommissionResponse | null>(null)
  const [opinion, setOpinion] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [savedAt, setSavedAt] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const textareaRef = useRef<HTMLTextAreaElement | null>(null)

  useEffect(() => {
    if (!token) {
      setError('Link de comissão inválido ou incompleto.')
      setLoading(false)
      return
    }
    ;(async () => {
      try {
        const res = await fetch(`${API_BASE_URL}/api/congresses/public/commission/${token}`)
        const json = await res.json().catch(() => ({}))
        if (!res.ok) throw new Error(json.detail || 'Comissão não encontrada.')
        const parsed = json as PublicCommissionResponse
        setData(parsed)
        setOpinion(parsed.commission.opinion_report || '')
      } catch (err) {
        setError((err as Error).message)
      } finally {
        setLoading(false)
      }
    })()
  }, [token])

  const insertAtCursor = (buildPrefix: (before: string, full: string) => string) => {
    const ta = textareaRef.current
    if (!ta || data?.commission.is_locked) return
    const start = ta.selectionStart ?? opinion.length
    const end = ta.selectionEnd ?? opinion.length
    const before = opinion.slice(0, start)
    const after = opinion.slice(end)
    const prefix = buildPrefix(before, opinion)
    setOpinion(before + prefix + after)
    window.requestAnimationFrame(() => {
      ta.focus()
      const cursor = start + prefix.length
      ta.setSelectionRange(cursor, cursor)
    })
  }

  const handleSave = async () => {
    if (!token || data?.commission.is_locked) return
    setSaving(true)
    setError(null)
    try {
      const res = await fetch(`${API_BASE_URL}/api/congresses/public/commission/${token}/opinion`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ opinion_report: opinion }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(json.detail || 'Erro ao salvar parecer.')
      setSavedAt(json.saved_at || new Date().toLocaleTimeString('pt-BR'))
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="min-h-[100dvh] bg-[#F5F6FA]">
      <header className="safe-top bg-[#101C4E] px-4 py-4 text-white">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <img src="/logo/simbolo.svg" alt="SIGES POPB" className="h-10 w-10 shrink-0" />
            <div className="min-w-0">
              <div className="truncate text-sm font-bold">SIGES POPB</div>
              <div className="truncate text-xs text-[#C9D2F2]">Área do Relator — Comissão</div>
            </div>
          </div>

          {data && (
            <a
              href={
                data.commission.final_report_url ||
                `${API_BASE_URL}/api/congresses/public/commission/${token}/preview-pdf`
              }
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex shrink-0 items-center gap-1.5 rounded-[10px] bg-[#E8A33D] px-3 py-2 text-xs font-bold text-[#101C4E]"
            >
              <Download className="h-3.5 w-3.5" />
              <span>{data.commission.final_report_url ? 'PDF Final' : 'Prévia PDF'}</span>
            </a>
          )}
        </div>
      </header>

      <main className="safe-bottom mx-auto max-w-4xl space-y-5 p-4 pb-12">
        {loading ? (
          <div className="flex justify-center py-16">
            <Loader2 className="h-7 w-7 animate-spin text-[#1E3A9F]" />
          </div>
        ) : !data ? (
          <div className="rounded-[16px] border border-[#A81C43]/30 bg-white p-6 text-center text-sm text-[#A81C43]">
            <AlertCircle className="mx-auto mb-2 h-8 w-8" />
            <p className="font-semibold">{error || 'Comissão não encontrada.'}</p>
          </div>
        ) : (
          <>
            <div className="rounded-[16px] bg-[#1B2A68] p-5 text-white">
              <div className="text-xs font-bold uppercase tracking-wider text-[#C9D2F2]">
                {data.federation_name} • {data.congress.title}
              </div>
              <h1 className="font-title mt-1 text-2xl font-bold text-white">
                {data.commission.name}
              </h1>
              <p className="mt-1 text-xs text-[#C9D2F2]">
                Relator: <strong className="text-white">{data.commission.relator_name || '—'}</strong>
              </p>
            </div>

            {data.commission.is_locked && (
              <div className="flex items-center gap-2 rounded-[10px] border border-[#0B6E4C]/30 bg-[#0B6E4C]/5 px-4 py-3 text-xs font-semibold text-[#0B6E4C]">
                <Lock className="h-4 w-4 shrink-0" />
                <span>Este parecer já foi aprovado/encerrado e está em modo somente leitura.</span>
              </div>
            )}

            {error && (
              <div className="flex items-center gap-2 rounded-[10px] border border-[#A81C43]/30 bg-[#A81C43]/5 px-4 py-3 text-sm text-[#A81C43]">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div className="grid gap-4 md:grid-cols-2">
              {/* Membros */}
              <div className="rounded-[16px] border border-[#E1E4EF] bg-white p-5">
                <h2 className="mb-3 flex items-center gap-2 text-sm font-bold text-[#111936]">
                  <Users className="h-4 w-4 text-[#1E3A9F]" />
                  <span>Membros da Comissão ({data.commission.members.length})</span>
                </h2>
                {data.commission.members.length === 0 ? (
                  <p className="text-xs text-[#525D7A]">Nenhum membro listado.</p>
                ) : (
                  <ul className="space-y-1.5 text-sm text-[#111936]">
                    {data.commission.members.map((m) => (
                      <li key={m.id} className="flex items-center justify-between text-xs">
                        <span className="font-medium">{m.delegate_name}</span>
                        {m.is_relator && (
                          <span className="rounded-full bg-[#101C4E]/10 px-2 py-0.5 text-[10px] font-bold text-[#101C4E]">
                            Relator
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {/* Documentos para Exame */}
              <div className="rounded-[16px] border border-[#E1E4EF] bg-white p-5">
                <h2 className="mb-3 flex items-center gap-2 text-sm font-bold text-[#111936]">
                  <FileText className="h-4 w-4 text-[#8A5200]" />
                  <span>Documentos para Exame ({data.commission.documents.length})</span>
                </h2>
                {data.commission.documents.length === 0 ? (
                  <p className="text-xs text-[#525D7A]">Nenhum documento anexado.</p>
                ) : (
                  <div className="space-y-2">
                    {data.commission.documents.map((doc) => (
                      <div
                        key={doc.id}
                        className="flex items-center justify-between gap-2 rounded-[10px] border border-[#E1E4EF] px-3 py-2 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="truncate font-bold text-[#111936]">{doc.title}</div>
                          {doc.origin_name && (
                            <div className="text-[11px] text-[#525D7A]">{doc.origin_name}</div>
                          )}
                        </div>
                        {doc.document_url && (
                          <a
                            href={doc.document_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#1E3A9F]/10 px-2.5 py-1 font-semibold text-[#1E3A9F]"
                          >
                            <ExternalLink className="h-3 w-3" />
                            <span>Abrir</span>
                          </a>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Editor do Parecer */}
            <div className="overflow-hidden rounded-[16px] border border-[#E1E4EF] bg-white">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E1E4EF] px-5 py-3.5">
                <div>
                  <h2 className="text-sm font-bold text-[#111936]">Parecer da Comissão</h2>
                  {savedAt && (
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-[#0B6E4C]">
                      <CheckCircle2 className="h-3 w-3" />
                      Salvo às {savedAt}
                    </span>
                  )}
                </div>
                {!data.commission.is_locked && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={handleSave}
                    className="inline-flex h-[40px] items-center gap-1.5 rounded-[10px] bg-[#1E3A9F] px-4 text-xs font-bold text-white hover:bg-[#1B2A68] disabled:opacity-60"
                  >
                    {saving ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Save className="h-4 w-4" />
                    )}
                    <span>Salvar Parecer</span>
                  </button>
                )}
              </div>

              {!data.commission.is_locked && (
                <div className="flex flex-wrap items-center gap-1.5 border-b border-[#E1E4EF] bg-[#F5F6FA] px-5 py-2">
                  <button
                    type="button"
                    onClick={() =>
                      insertAtCursor((b) =>
                        !b.length || b.endsWith('\n\n') ? '' : b.endsWith('\n') ? '\n' : '\n\n',
                      )
                    }
                    className="inline-flex items-center gap-1 rounded-lg border border-[#E1E4EF] bg-white px-2.5 py-1 text-xs font-semibold text-[#111936]"
                  >
                    <Pilcrow className="h-3.5 w-3.5" />
                    <span>Parágrafo</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      insertAtCursor((b) => (b.length && !b.endsWith('\n') ? '\n• ' : '• '))
                    }
                    className="inline-flex items-center gap-1 rounded-lg border border-[#E1E4EF] bg-white px-2.5 py-1 text-xs font-semibold text-[#111936]"
                  >
                    <List className="h-3.5 w-3.5" />
                    <span>Tópico</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      insertAtCursor((b) => (b.length && !b.endsWith('\n') ? '\n  - ' : '  - '))
                    }
                    className="inline-flex items-center gap-1 rounded-lg border border-[#E1E4EF] bg-white px-2.5 py-1 text-xs font-semibold text-[#111936]"
                  >
                    <ChevronRight className="h-3.5 w-3.5" />
                    <span>Sub-tópico</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      insertAtCursor((b, full) => {
                        const n = full.split('\n').filter((l) => /^\d+\./.test(l.trim())).length + 1
                        return b.length && !b.endsWith('\n') ? `\n${n}. ` : `${n}. `
                      })
                    }
                    className="inline-flex items-center gap-1 rounded-lg border border-[#E1E4EF] bg-white px-2.5 py-1 text-xs font-semibold text-[#111936]"
                  >
                    <ListOrdered className="h-3.5 w-3.5" />
                    <span>Numerado</span>
                  </button>
                </div>
              )}

              <div className="p-5">
                <textarea
                  ref={textareaRef}
                  rows={14}
                  disabled={data.commission.is_locked}
                  value={opinion}
                  onChange={(e) => setOpinion(e.target.value)}
                  placeholder="Redija aqui o parecer completo da comissão..."
                  className="w-full resize-y rounded-[10px] border border-[#7D88A8] p-4 text-[15px] leading-relaxed text-[#111936] disabled:bg-[#F5F6FA]"
                />
              </div>
            </div>
          </>
        )}
      </main>
    </div>
  )
}
