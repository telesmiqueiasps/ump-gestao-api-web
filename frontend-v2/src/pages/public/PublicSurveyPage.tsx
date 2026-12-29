import { useState, useEffect, type FormEvent } from 'react'
import { useSearchParams } from 'react-router-dom'
import { CheckCircle2, Loader2, AlertCircle, Send, Lock } from 'lucide-react'
import { API_BASE_URL } from '../../lib/api'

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

interface SurveyData {
  member_name: string
  society_name: string
  fiscal_year: number
  title: string
  is_published: boolean
  has_responded: boolean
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

export function PublicSurveyPage() {
  const [searchParams] = useSearchParams()
  const token = searchParams.get('token') || ''

  const [survey, setSurvey] = useState<SurveyData | null>(null)
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState(false)

  const [birthDate, setBirthDate] = useState('')
  const [gender, setGender] = useState('')
  const [education, setEducation] = useState('')
  const [marital, setMarital] = useState('')
  const [hasChildren, setHasChildren] = useState<'true' | 'false' | ''>('')
  const [hasDisabilities, setHasDisabilities] = useState<'true' | 'false' | ''>('')
  const [disabilities, setDisabilities] = useState<string[]>([])
  const [otherDisability, setOtherDisability] = useState('')

  useEffect(() => {
    if (!token) {
      setError('Link inválido ou incompleto.')
      setLoading(false)
      return
    }
    ;(async () => {
      try {
        const res = await fetch(`${API_BASE_URL}/api/ump-statistics/survey/${token}`)
        const json = await res.json().catch(() => ({}))
        if (!res.ok) throw new Error(json.detail || 'Formulário não encontrado.')
        const data = json as SurveyData
        setSurvey(data)
        if (data.answers) {
          setBirthDate(data.answers.birth_date || '')
          setGender(data.answers.gender || '')
          setEducation(data.answers.education_level || '')
          setMarital(data.answers.marital_status || '')
          setHasChildren(
            data.answers.has_children === true
              ? 'true'
              : data.answers.has_children === false
                ? 'false'
                : '',
          )
          setHasDisabilities(
            data.answers.has_disabilities === true
              ? 'true'
              : data.answers.has_disabilities === false
                ? 'false'
                : '',
          )
          setDisabilities(data.answers.disabilities || [])
          setOtherDisability(data.answers.other_disability || '')
        }
      } catch (err) {
        setError((err as Error).message)
      } finally {
        setLoading(false)
      }
    })()
  }, [token])

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!birthDate || !gender || !education || !marital || !hasChildren || !hasDisabilities) {
      setError('Por favor, responda todas as perguntas obrigatórias.')
      return
    }
    setSubmitting(true)
    setError(null)
    try {
      const res = await fetch(`${API_BASE_URL}/api/ump-statistics/survey/${token}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          birth_date: birthDate,
          gender,
          education_level: education,
          marital_status: marital,
          has_children: hasChildren === 'true',
          has_disabilities: hasDisabilities === 'true',
          disabilities: hasDisabilities === 'true' ? disabilities : [],
          other_disability: hasDisabilities === 'true' ? otherDisability.trim() || null : null,
        }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(json.detail || 'Erro ao enviar respostas.')
      setDone(true)
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="min-h-[100dvh] bg-[#F5F6FA]">
      <header className="safe-top bg-[#101C4E] px-4 py-4 text-white">
        <div className="mx-auto flex max-w-xl items-center gap-3">
          <img src="/logo/simbolo.svg" alt="SIGES POPB" className="h-10 w-10 shrink-0" />
          <div>
            <div className="text-sm font-bold">SIGES POPB</div>
            <div className="text-xs text-[#C9D2F2]">Levantamento Estatístico Anual</div>
          </div>
        </div>
      </header>

      <main className="safe-bottom mx-auto max-w-xl p-4 pb-10">
        {loading ? (
          <div className="flex justify-center py-16">
            <Loader2 className="h-7 w-7 animate-spin text-[#1E3A9F]" />
          </div>
        ) : !survey ? (
          <div className="rounded-[16px] border border-[#A81C43]/30 bg-white p-6 text-center text-sm text-[#A81C43]">
            <AlertCircle className="mx-auto mb-2 h-8 w-8" />
            <p className="font-semibold">{error || 'Formulário indisponível.'}</p>
          </div>
        ) : done ? (
          <div className="rounded-[16px] border border-[#0B6E4C]/30 bg-white p-8 text-center">
            <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-[#0B6E4C]/10 text-[#0B6E4C]">
              <CheckCircle2 className="h-8 w-8" />
            </div>
            <h1 className="font-title text-2xl font-bold text-[#111936]">Respostas Enviadas!</h1>
            <p className="mt-2 text-sm text-[#525D7A]">
              Obrigado, <strong>{survey.member_name}</strong>! Seus dados estatísticos de{' '}
              {survey.fiscal_year} foram computados com sucesso para a{' '}
              <strong>{survey.society_name}</strong>.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="rounded-[16px] bg-[#1B2A68] p-5 text-white">
              <div className="text-xs font-bold uppercase tracking-wider text-[#C9D2F2]">
                {survey.society_name} • {survey.fiscal_year}
              </div>
              <h1 className="font-title mt-1 text-2xl font-bold text-white">
                Olá, {survey.member_name}
              </h1>
              <p className="mt-1 text-xs text-[#C9D2F2]">
                Preencha os dados abaixo para o relatório estatístico anual.
              </p>
            </div>

            {survey.is_published && (
              <div className="flex items-center gap-2 rounded-[10px] border border-amber-300 bg-amber-50 px-4 py-3 text-xs font-semibold text-[#8A5200]">
                <Lock className="h-4 w-4 shrink-0" />
                <span>
                  O relatório estatístico deste ano já foi publicado pela diretoria e a coleta está
                  encerrada.
                </span>
              </div>
            )}

            {error && (
              <div className="flex items-center gap-2 rounded-[10px] border border-[#A81C43]/30 bg-[#A81C43]/5 px-4 py-3 text-sm font-medium text-[#A81C43]">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <form
              onSubmit={handleSubmit}
              className="space-y-4 rounded-[16px] border border-[#E1E4EF] bg-white p-6"
            >
              <div>
                <label className="mb-1 block text-xs font-bold text-[#525D7A]">
                  Data de Nascimento
                </label>
                <input
                  type="date"
                  required
                  disabled={survey.is_published}
                  value={birthDate}
                  onChange={(e) => setBirthDate(e.target.value)}
                  className="h-[46px] w-full rounded-[10px] border border-[#7D88A8] px-3 text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-[#525D7A]">Sexo</label>
                <select
                  required
                  disabled={survey.is_published}
                  value={gender}
                  onChange={(e) => setGender(e.target.value)}
                  className="h-[46px] w-full rounded-[10px] border border-[#7D88A8] bg-white px-3 text-sm"
                >
                  <option value="">Selecione...</option>
                  {VALID_GENDERS.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-[#525D7A]">Escolaridade</label>
                <select
                  required
                  disabled={survey.is_published}
                  value={education}
                  onChange={(e) => setEducation(e.target.value)}
                  className="h-[46px] w-full rounded-[10px] border border-[#7D88A8] bg-white px-3 text-sm"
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
                <label className="mb-1 block text-xs font-bold text-[#525D7A]">Estado Civil</label>
                <select
                  required
                  disabled={survey.is_published}
                  value={marital}
                  onChange={(e) => setMarital(e.target.value)}
                  className="h-[46px] w-full rounded-[10px] border border-[#7D88A8] bg-white px-3 text-sm"
                >
                  <option value="">Selecione...</option>
                  {VALID_MARITAL.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-[#525D7A]">
                  Possui filhos?
                </label>
                <select
                  required
                  disabled={survey.is_published}
                  value={hasChildren}
                  onChange={(e) => setHasChildren(e.target.value as 'true' | 'false' | '')}
                  className="h-[46px] w-full rounded-[10px] border border-[#7D88A8] bg-white px-3 text-sm"
                >
                  <option value="">Selecione...</option>
                  <option value="false">Não</option>
                  <option value="true">Sim</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-[#525D7A]">
                  Possui alguma deficiência / necessidade de acessibilidade?
                </label>
                <select
                  required
                  disabled={survey.is_published}
                  value={hasDisabilities}
                  onChange={(e) => setHasDisabilities(e.target.value as 'true' | 'false' | '')}
                  className="h-[46px] w-full rounded-[10px] border border-[#7D88A8] bg-white px-3 text-sm"
                >
                  <option value="">Selecione...</option>
                  <option value="false">Não</option>
                  <option value="true">Sim</option>
                </select>
              </div>

              {hasDisabilities === 'true' && (
                <div className="space-y-2 rounded-[10px] border border-[#E1E4EF] bg-[#F5F6FA] p-3.5">
                  <div className="text-xs font-bold text-[#111936]">Selecione quais:</div>
                  <div className="grid gap-1.5 sm:grid-cols-2">
                    {Object.entries(DISABILITY_LABELS).map(([key, label]) => (
                      <label
                        key={key}
                        className="flex cursor-pointer items-center gap-2 text-xs text-[#111936]"
                      >
                        <input
                          type="checkbox"
                          disabled={survey.is_published}
                          checked={disabilities.includes(key)}
                          onChange={(e) =>
                            setDisabilities((prev) =>
                              e.target.checked ? [...prev, key] : prev.filter((k) => k !== key),
                            )
                          }
                          className="h-3.5 w-3.5 rounded accent-[#1E3A9F]"
                        />
                        <span>{label}</span>
                      </label>
                    ))}
                  </div>
                  <input
                    type="text"
                    disabled={survey.is_published}
                    value={otherDisability}
                    onChange={(e) => setOtherDisability(e.target.value)}
                    placeholder="Outras especificações (opcional)"
                    className="mt-2 w-full rounded-[10px] border border-[#7D88A8] bg-white px-3 py-2 text-xs"
                  />
                </div>
              )}

              {!survey.is_published && (
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex h-[48px] w-full items-center justify-center gap-2 rounded-[10px] bg-[#1E3A9F] text-base font-bold text-white hover:bg-[#1B2A68] disabled:opacity-60"
                >
                  {submitting ? (
                    <Loader2 className="h-5 w-5 animate-spin" />
                  ) : (
                    <Send className="h-5 w-5" />
                  )}
                  <span>Enviar Respostas</span>
                </button>
              )}
            </form>
          </div>
        )}
      </main>
    </div>
  )
}
