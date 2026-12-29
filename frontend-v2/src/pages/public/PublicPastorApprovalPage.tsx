import { useState, useEffect, type ChangeEvent, type FormEvent } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  Camera,
  CheckCircle2,
  Loader2,
  AlertCircle,
  Users,
  ShieldCheck,
} from 'lucide-react'
import { API_BASE_URL } from '../../lib/api'

interface PublicCredentialResponse {
  society_type: string
  congress: { title: string; fiscal_year?: number; status: string }
  federation: { name: string; presbytery_name?: string }
  local_ump: { name: string; church_name?: string; president_name?: string | null }
  credential: {
    id: string
    status: string
    pastor_name?: string | null
    pastor_selfie_url?: string | null
    pastor_approved_at?: string | null
    delegates: { id?: string; delegate_name: string }[]
  }
}

async function compressSelfie(file: File): Promise<File> {
  return new Promise((resolve) => {
    const img = new Image()
    const url = URL.createObjectURL(file)
    img.onload = () => {
      URL.revokeObjectURL(url)
      const maxDim = 1000
      let { width, height } = img
      if (width > height && width > maxDim) {
        height = Math.round((height * maxDim) / width)
        width = maxDim
      } else if (height > maxDim) {
        width = Math.round((width * maxDim) / height)
        height = maxDim
      }
      const canvas = document.createElement('canvas')
      canvas.width = width
      canvas.height = height
      const ctx = canvas.getContext('2d')
      if (!ctx) return resolve(file)
      ctx.drawImage(img, 0, 0, width, height)
      canvas.toBlob(
        (blob) => {
          if (!blob) return resolve(file)
          resolve(new File([blob], 'pastor_selfie.jpg', { type: 'image/jpeg' }))
        },
        'image/jpeg',
        0.85,
      )
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      resolve(file)
    }
    img.src = url
  })
}

export function PublicPastorApprovalPage() {
  const [searchParams] = useSearchParams()
  const token = searchParams.get('token') || ''

  const [data, setData] = useState<PublicCredentialResponse | null>(null)
  const [pastorName, setPastorName] = useState('')
  const [selfieFile, setSelfieFile] = useState<File | null>(null)
  const [selfiePreview, setSelfiePreview] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [approvedSuccess, setApprovedSuccess] = useState(false)

  useEffect(() => {
    if (!token) {
      setError('Link de aprovação inválido ou incompleto.')
      setLoading(false)
      return
    }
    ;(async () => {
      try {
        const res = await fetch(`${API_BASE_URL}/api/congresses/public/credential/${token}`)
        const json = await res.json().catch(() => ({}))
        if (!res.ok) throw new Error(json.detail || 'Credencial não encontrada.')
        const parsed = json as PublicCredentialResponse
        setData(parsed)
        setPastorName(parsed.credential.pastor_name || '')
        if (parsed.credential.pastor_selfie_url) {
          setSelfiePreview(parsed.credential.pastor_selfie_url)
        }
      } catch (err) {
        setError((err as Error).message)
      } finally {
        setLoading(false)
      }
    })()
  }, [token])

  const handleSelfieSelect = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    const compressed = await compressSelfie(file)
    setSelfieFile(compressed)
    const reader = new FileReader()
    reader.onload = (ev) => setSelfiePreview((ev.target?.result as string) || null)
    reader.readAsDataURL(compressed)
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!selfieFile) {
      setError('Por favor, tire uma selfie para confirmar sua aprovação pastoral.')
      return
    }
    setSubmitting(true)
    setError(null)
    try {
      const fd = new FormData()
      if (pastorName.trim()) fd.append('pastor_name', pastorName.trim())
      fd.append('selfie_file', selfieFile)

      const res = await fetch(`${API_BASE_URL}/api/congresses/public/credential/${token}/approve`, {
        method: 'POST',
        body: fd,
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(json.detail || 'Erro ao enviar aprovação.')
      setApprovedSuccess(true)
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setSubmitting(false)
    }
  }

  const alreadyApproved =
    approvedSuccess ||
    Boolean(data?.credential.pastor_approved_at || data?.credential.pastor_selfie_url)

  return (
    <div className="min-h-[100dvh] bg-[#F5F6FA]">
      <header className="safe-top bg-[#101C4E] px-4 py-4 text-white">
        <div className="mx-auto flex max-w-xl items-center gap-3">
          <img src="/logo/simbolo.svg" alt="SIGES POPB" className="h-10 w-10 shrink-0" />
          <div>
            <div className="text-sm font-bold">SIGES POPB</div>
            <div className="text-xs text-[#C9D2F2]">Aprovação Pastoral de Credencial</div>
          </div>
        </div>
      </header>

      <main className="safe-bottom mx-auto max-w-xl space-y-4 p-4 pb-10">
        {loading ? (
          <div className="flex justify-center py-16">
            <Loader2 className="h-7 w-7 animate-spin text-[#1E3A9F]" />
          </div>
        ) : !data ? (
          <div className="rounded-[16px] border border-[#A81C43]/30 bg-white p-6 text-center text-sm text-[#A81C43]">
            <AlertCircle className="mx-auto mb-2 h-8 w-8" />
            <p className="font-semibold">{error || 'Credencial não encontrada.'}</p>
          </div>
        ) : (
          <>
            <div className="rounded-[16px] bg-[#1B2A68] p-5 text-white">
              <div className="text-xs font-bold uppercase tracking-wider text-[#C9D2F2]">
                {data.federation.name}
              </div>
              <h1 className="font-title mt-1 text-2xl font-bold text-white">
                {data.congress.title}
              </h1>
              <p className="mt-1 text-xs text-[#C9D2F2]">
                Sociedade: <strong className="text-white">{data.local_ump.name}</strong>
                {data.local_ump.church_name ? ` — ${data.local_ump.church_name}` : ''}
              </p>
            </div>

            {/* Lista de Delegados */}
            <div className="rounded-[16px] border border-[#E1E4EF] bg-white p-5">
              <h2 className="mb-3 flex items-center gap-2 text-sm font-bold text-[#111936]">
                <Users className="h-4 w-4 text-[#1E3A9F]" />
                <span>Delegados Indicados ({data.credential.delegates.length})</span>
              </h2>
              {data.credential.delegates.length === 0 ? (
                <p className="text-xs text-[#525D7A]">Nenhum delegado listado ainda.</p>
              ) : (
                <ol className="list-decimal space-y-1.5 pl-5 text-sm font-medium text-[#111936]">
                  {data.credential.delegates.map((d, idx) => (
                    <li key={d.id || idx}>{d.delegate_name}</li>
                  ))}
                </ol>
              )}
            </div>

            {error && (
              <div className="flex items-center gap-2 rounded-[10px] border border-[#A81C43]/30 bg-[#A81C43]/5 px-4 py-3 text-sm font-medium text-[#A81C43]">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {alreadyApproved ? (
              <div className="rounded-[16px] border border-[#0B6E4C]/30 bg-white p-6 text-center">
                <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-[#0B6E4C]/10 text-[#0B6E4C]">
                  <CheckCircle2 className="h-8 w-8" />
                </div>
                <h2 className="font-title text-xl font-bold text-[#111936]">
                  Credencial Aprovada pelo Pastor!
                </h2>
                <p className="mt-1 text-sm text-[#525D7A]">
                  A aprovação pastoral foi registrada com sucesso. A diretoria local já pode enviar
                  a credencial para a Federação.
                </p>
                {selfiePreview && (
                  <img
                    src={selfiePreview}
                    alt="Foto do Pastor"
                    className="mx-auto mt-4 h-36 w-36 rounded-2xl border-2 border-[#0B6E4C] object-cover"
                  />
                )}
              </div>
            ) : (
              <form
                onSubmit={handleSubmit}
                className="space-y-4 rounded-[16px] border border-[#E1E4EF] bg-white p-6"
              >
                <div>
                  <label className="mb-1 block text-xs font-bold text-[#525D7A]">
                    Nome do Pastor
                  </label>
                  <input
                    type="text"
                    value={pastorName}
                    onChange={(e) => setPastorName(e.target.value)}
                    placeholder="Rev. ..."
                    className="h-[46px] w-full rounded-[10px] border border-[#7D88A8] px-3 text-sm"
                  />
                </div>

                <div>
                  <label className="mb-2 block text-xs font-bold text-[#525D7A]">
                    Selfie de Confirmação Pastoral (Obrigatória)
                  </label>
                  <div className="flex flex-col items-center gap-3 rounded-[12px] border-2 border-dashed border-[#E1E4EF] bg-[#F5F6FA] p-5 text-center">
                    {selfiePreview ? (
                      <img
                        src={selfiePreview}
                        alt="Prévia selfie"
                        className="h-40 w-40 rounded-2xl border-2 border-[#1E3A9F] object-cover"
                      />
                    ) : (
                      <div className="flex h-14 w-14 items-center justify-center rounded-full bg-[#101C4E] text-[#E8A33D]">
                        <Camera className="h-6 w-6" />
                      </div>
                    )}
                    <label className="inline-flex cursor-pointer items-center gap-2 rounded-[10px] border border-[#1E3A9F] bg-white px-4 py-2 text-xs font-bold text-[#1E3A9F] hover:bg-[#1E3A9F]/5">
                      <Camera className="h-4 w-4" />
                      <span>{selfiePreview ? 'Tirar outra foto' : 'Tirar Selfie com a Câmera'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        capture="user"
                        className="hidden"
                        onChange={handleSelfieSelect}
                      />
                    </label>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={!selfieFile || submitting}
                  className="inline-flex h-[48px] w-full items-center justify-center gap-2 rounded-[10px] bg-[#0B6E4C] text-base font-bold text-white hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {submitting ? (
                    <Loader2 className="h-5 w-5 animate-spin" />
                  ) : (
                    <ShieldCheck className="h-5 w-5" />
                  )}
                  <span>Confirmar Aprovação Pastoral</span>
                </button>
              </form>
            )}
          </>
        )}
      </main>
    </div>
  )
}
