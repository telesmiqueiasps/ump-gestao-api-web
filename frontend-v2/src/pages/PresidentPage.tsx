import { useState, useEffect, type ChangeEvent, type FormEvent } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  FileText,
  Plus,
  Pencil,
  Trash2,
  Camera,
  X,
  Loader2,
  Calendar,
  ExternalLink,
  Send,
  Eye,
  Save,
  CheckCircle2,
  Clock,
  AlertCircle,
  Tag,
} from 'lucide-react'
import { api, API_BASE_URL, getAccessToken } from '../lib/api'
import { useAuth } from '../contexts/AuthContext'
import { TextSectionModal } from '../components/TextSectionModal'
import { formatDate } from '../lib/format'

const VALID_CUNHOS = [
  'Social',
  'Evangelístico/Missional',
  'Espiritual',
  'Recreativo',
  'Oração/Vigília',
] as const

interface ActivityPhoto {
  id: string
  photo_url: string
  photo_key: string
  display_order: number
}

interface ActivityItem {
  id: string
  fiscal_year: number
  title: string
  cunho?: string | null
  description?: string | null
  start_date?: string | null
  end_date?: string | null
  photos: ActivityPhoto[]
}

interface ActivityReportData {
  id: string
  fiscal_year: number
  status: 'draft' | 'generating' | 'published' | 'failed'
  section_intro?: string | null
  section_intro_verse?: string | null
  section_raio_x_strong?: string | null
  section_raio_x_weak?: string | null
  section_raio_x_achieved?: string | null
  section_raio_x_not_achieved?: string | null
  section_final_word?: string | null
  section_final_sign_name?: string | null
  section_final_sign_role?: string | null
  report_url?: string | null
  updated_at?: string | null
}

async function compressImage(file: File, maxDim = 1400, quality = 0.82): Promise<File> {
  if (!file.type.startsWith('image/')) return file
  return new Promise((resolve) => {
    const img = new Image()
    const url = URL.createObjectURL(file)
    img.onload = () => {
      URL.revokeObjectURL(url)
      let { width, height } = img
      if (width <= maxDim && height <= maxDim && file.size < 600 * 1024) {
        resolve(file)
        return
      }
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
      if (!ctx) {
        resolve(file)
        return
      }
      ctx.drawImage(img, 0, 0, width, height)
      canvas.toBlob(
        (blob) => {
          if (!blob) {
            resolve(file)
            return
          }
          const baseName = file.name.replace(/\.[^.]+$/, '')
          resolve(new File([blob], `${baseName}.jpg`, { type: 'image/jpeg' }))
        },
        'image/jpeg',
        quality,
      )
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      resolve(file)
    }
    img.src = url
  })
}

export function PresidentPage() {
  const { user } = useAuth()
  const queryClient = useQueryClient()
  const currentYear = new Date().getFullYear()
  const years = [currentYear + 1, currentYear, currentYear - 1, currentYear - 2]

  const [selectedYear, setSelectedYear] = useState(currentYear)
  const [activeTab, setActiveTab] = useState<'activities' | 'report'>('activities')
  const [pageMsg, setPageMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null)
  const [previewLoading, setPreviewLoading] = useState(false)
  const [uploadingActivityId, setUploadingActivityId] = useState<string | null>(null)

  // Modal atividade
  const [actModalOpen, setActModalOpen] = useState(false)
  const [editingAct, setEditingAct] = useState<ActivityItem | null>(null)
  const [actTitle, setActTitle] = useState('')
  const [actCunho, setActCunho] = useState('')
  const [actStartDate, setActStartDate] = useState('')
  const [actEndDate, setActEndDate] = useState('')
  const [actDesc, setActDesc] = useState('')
  const [actError, setActError] = useState<string | null>(null)

  // Form do relatório
  const [intro, setIntro] = useState('')
  const [introVerse, setIntroVerse] = useState('')
  const [raioStrong, setRaioStrong] = useState('')
  const [raioWeak, setRaioWeak] = useState('')
  const [raioAchieved, setRaioAchieved] = useState('')
  const [raioNotAchieved, setRaioNotAchieved] = useState('')
  const [finalWord, setFinalWord] = useState('')
  const [signName, setSignName] = useState('')
  const [signRole, setSignRole] = useState('')
  const [editingSection, setEditingSection] = useState<
    null | 'intro' | 'strong' | 'weak' | 'achieved' | 'not_achieved' | 'final'
  >(null)

  const { data: report, isLoading: loadingReport } = useQuery<ActivityReportData>({
    queryKey: ['activity-report', user?.organization_id, selectedYear],
    queryFn: () => api.get<ActivityReportData>(`/api/activity-reports/report/${selectedYear}`),
    refetchInterval: (query) => (query.state.data?.status === 'generating' ? 3000 : false),
  })

  const { data: activities = [], isLoading: loadingActs } = useQuery<ActivityItem[]>({
    queryKey: ['activities-list', user?.organization_id, selectedYear],
    queryFn: () => api.get<ActivityItem[]>(`/api/activity-reports/activities/${selectedYear}`),
  })

  useEffect(() => {
    if (!report) return
    setIntro(report.section_intro || '')
    setIntroVerse(report.section_intro_verse || '')
    setRaioStrong(report.section_raio_x_strong || '')
    setRaioWeak(report.section_raio_x_weak || '')
    setRaioAchieved(report.section_raio_x_achieved || '')
    setRaioNotAchieved(report.section_raio_x_not_achieved || '')
    setFinalWord(report.section_final_word || '')
    setSignName(report.section_final_sign_name || '')
    setSignRole(report.section_final_sign_role || '')
  }, [report])

  const isPublished = report?.status === 'published'
  const isGenerating = report?.status === 'generating'

  const saveActMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        title: actTitle.trim(),
        cunho: actCunho || null,
        description: actDesc.trim() || null,
        start_date: actStartDate,
        end_date: actEndDate || null,
        fiscal_year: selectedYear,
      }
      if (editingAct) {
        return api.put(`/api/activity-reports/activities/${editingAct.id}`, payload)
      }
      return api.post('/api/activity-reports/activities', payload)
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['activities-list', user?.organization_id, selectedYear] })
      setActModalOpen(false)
    },
    onError: (err: Error) => setActError(err.message),
  })

  const deleteActMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/api/activity-reports/activities/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['activities-list', user?.organization_id, selectedYear] })
    },
  })

  const deletePhotoMutation = useMutation({
    mutationFn: ({ activityId, photoId }: { activityId: string; photoId: string }) =>
      api.delete(`/api/activity-reports/activities/${activityId}/photos/${photoId}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['activities-list', user?.organization_id, selectedYear] })
    },
  })

  const saveReportMutation = useMutation({
    mutationFn: (override?: Record<string, string>) =>
      api.put(`/api/activity-reports/report/${selectedYear}`, {
        section_intro: intro,
        section_intro_verse: introVerse,
        section_raio_x_strong: raioStrong,
        section_raio_x_weak: raioWeak,
        section_raio_x_achieved: raioAchieved,
        section_raio_x_not_achieved: raioNotAchieved,
        section_final_word: finalWord,
        section_final_sign_name: signName,
        section_final_sign_role: signRole,
        ...(override || {}),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['activity-report', user?.organization_id, selectedYear] })
      setEditingSection(null)
      setPageMsg({ type: 'success', text: 'Seção do relatório salva com sucesso!' })
    },
    onError: (err: Error) => setPageMsg({ type: 'error', text: err.message }),
  })

  const publishMutation = useMutation({
    mutationFn: async () => {
      if (!isPublished) {
        await api.put(`/api/activity-reports/report/${selectedYear}`, {
          section_intro: intro,
          section_intro_verse: introVerse,
          section_raio_x_strong: raioStrong,
          section_raio_x_weak: raioWeak,
          section_raio_x_achieved: raioAchieved,
          section_raio_x_not_achieved: raioNotAchieved,
          section_final_word: finalWord,
          section_final_sign_name: signName,
          section_final_sign_role: signRole,
        })
      }
      return api.post(`/api/activity-reports/report/${selectedYear}/publish`, {})
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['activity-report', user?.organization_id, selectedYear] })
      setPageMsg({
        type: 'success',
        text: 'Geração do relatório iniciada! Aguarde alguns segundos até ficar disponível.',
      })
    },
    onError: (err: Error) => setPageMsg({ type: 'error', text: err.message }),
  })

  const openNewAct = () => {
    setEditingAct(null)
    setActTitle('')
    setActCunho('')
    setActStartDate(`${selectedYear}-${String(new Date().getMonth() + 1).padStart(2, '0')}-${String(new Date().getDate()).padStart(2, '0')}`)
    setActEndDate('')
    setActDesc('')
    setActError(null)
    setActModalOpen(true)
  }

  const openEditAct = (a: ActivityItem) => {
    setEditingAct(a)
    setActTitle(a.title)
    setActCunho(a.cunho || '')
    setActStartDate(a.start_date || '')
    setActEndDate(a.end_date || '')
    setActDesc(a.description || '')
    setActError(null)
    setActModalOpen(true)
  }

  const handleActSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (!actTitle.trim() || !actStartDate) {
      setActError('Informe o título e a data de início da atividade.')
      return
    }
    setActError(null)
    saveActMutation.mutate()
  }

  const handleUploadPhotos = async (activityId: string, e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || [])
    e.target.value = ''
    if (!files.length) return

    setUploadingActivityId(activityId)
    setPageMsg(null)
    try {
      for (const file of files) {
        const compressed = await compressImage(file)
        const fd = new FormData()
        fd.append('file', compressed)
        await api.upload(`/api/activity-reports/activities/${activityId}/photos`, fd)
      }
      queryClient.invalidateQueries({ queryKey: ['activities-list', user?.organization_id, selectedYear] })
    } catch (err) {
      setPageMsg({ type: 'error', text: (err as Error).message || 'Erro ao enviar foto.' })
    } finally {
      setUploadingActivityId(null)
    }
  }

  const handlePreviewPdf = async () => {
    setPreviewLoading(true)
    setPageMsg(null)
    try {
      const token = getAccessToken()
      const res = await fetch(`${API_BASE_URL}/api/activity-reports/report/${selectedYear}/preview-pdf`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      })
      if (!res.ok) throw new Error('Erro ao gerar prévia do PDF.')
      const blob = await res.blob()
      const url = URL.createObjectURL(blob)
      window.open(url, '_blank', 'noopener,noreferrer')
    } catch (err) {
      setPageMsg({ type: 'error', text: (err as Error).message })
    } finally {
      setPreviewLoading(false)
    }
  }

  const handleOpenPublished = async () => {
    setPageMsg(null)
    try {
      const data = await api.get<{ url: string }>(`/api/activity-reports/report/${selectedYear}/published-url`)
      if (data.url) window.open(data.url, '_blank', 'noopener,noreferrer')
    } catch (err) {
      setPageMsg({ type: 'error', text: (err as Error).message })
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Presidência — Relatório de Atividades
          </h1>
          <p className="text-sm text-slate-500">
            Cadastre as atividades realizadas, seus cunhos e elabore o relatório anual.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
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
              onClick={handlePreviewPdf}
              disabled={previewLoading}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
            >
              {previewLoading ? (
                <Loader2 className="h-4 w-4 animate-spin text-blue-600" />
              ) : (
                <Eye className="h-4 w-4 text-blue-600" />
              )}
              <span>Prévia PDF</span>
            </button>
          )}

          {!isPublished && activeTab === 'activities' && (
            <button
              type="button"
              onClick={openNewAct}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#1a2a6c] px-4 py-2 text-sm font-semibold text-white shadow-xs hover:opacity-95"
            >
              <Plus className="h-4 w-4" />
              <span>Nova Atividade</span>
            </button>
          )}
        </div>
      </div>

      {/* Status banner */}
      {report && (
        <div
          className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-sm ${
            isPublished
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : isGenerating
                ? 'border-blue-200 bg-blue-50 text-blue-800'
                : report.status === 'failed'
                  ? 'border-red-200 bg-red-50 text-red-800'
                  : 'border-slate-200 bg-white text-slate-700'
          }`}
        >
          <div className="flex items-center gap-2 font-medium">
            {isPublished ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            ) : isGenerating ? (
              <Loader2 className="h-4 w-4 animate-spin text-blue-600" />
            ) : report.status === 'failed' ? (
              <AlertCircle className="h-4 w-4 text-red-600" />
            ) : (
              <Clock className="h-4 w-4 text-slate-400" />
            )}
            <span>
              {isPublished
                ? `Relatório de ${selectedYear} publicado oficialmente.`
                : isGenerating
                  ? `Gerando PDF do relatório de ${selectedYear}...`
                  : report.status === 'failed'
                    ? 'Ocorreu uma falha na última geração do PDF. Tente publicar novamente.'
                    : `Relatório de ${selectedYear} em elaboração (${activities.length} ${activities.length === 1 ? 'atividade' : 'atividades'}).`}
            </span>
          </div>
          {!isPublished && !isGenerating && (
            <button
              type="button"
              onClick={() => {
                if (
                  window.confirm(
                    `Publicar o Relatório de Atividades de ${selectedYear}? Após publicado, ele ficará disponível para a Federação.`,
                  )
                ) {
                  publishMutation.mutate()
                }
              }}
              disabled={publishMutation.isPending}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
            >
              {publishMutation.isPending ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Send className="h-3.5 w-3.5" />
              )}
              <span>Publicar Relatório</span>
            </button>
          )}
        </div>
      )}

      {pageMsg && (
        <div
          className={`flex items-center justify-between rounded-xl border px-4 py-3 text-sm ${
            pageMsg.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-red-200 bg-red-50 text-red-700'
          }`}
        >
          <span>{pageMsg.text}</span>
          <button type="button" onClick={() => setPageMsg(null)}>
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Abas */}
      <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 text-sm font-semibold">
        <button
          type="button"
          onClick={() => setActiveTab('activities')}
          className={`rounded-lg px-4 py-1.5 transition ${
            activeTab === 'activities'
              ? 'bg-[#1a2a6c] text-white'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          Atividades ({activities.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('report')}
          className={`rounded-lg px-4 py-1.5 transition ${
            activeTab === 'report'
              ? 'bg-[#1a2a6c] text-white'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          Texto do Relatório
        </button>
      </div>

      {/* Aba 1: Atividades */}
      {activeTab === 'activities' ? (
        loadingActs ? (
          <div className="flex justify-center py-12">
            <Loader2 className="h-6 w-6 animate-spin text-blue-600" />
          </div>
        ) : activities.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white py-14 text-center">
            <FileText className="mb-2 h-8 w-8 text-slate-300" />
            <p className="text-sm text-slate-500">
              Nenhuma atividade cadastrada para {selectedYear}.
            </p>
            {!isPublished && (
              <button
                type="button"
                onClick={openNewAct}
                className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-[#1a2a6c] px-4 py-2 text-xs font-semibold text-white"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Cadastrar primeira atividade</span>
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {activities.map((act) => (
              <div
                key={act.id}
                className="flex min-w-0 flex-col justify-between overflow-hidden rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="font-bold text-slate-900">{act.title}</h3>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="h-3.5 w-3.5 text-slate-400" />
                          {formatDate(act.start_date)}
                          {act.end_date && act.end_date !== act.start_date
                            ? ` até ${formatDate(act.end_date)}`
                            : ''}
                        </span>
                        {act.cunho && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-blue-700">
                            <Tag className="h-3 w-3" />
                            {act.cunho}
                          </span>
                        )}
                      </div>
                    </div>

                    {!isPublished && (
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEditAct(act)}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                          title="Editar"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (window.confirm(`Excluir atividade "${act.title}"?`)) {
                              deleteActMutation.mutate(act.id)
                            }
                          }}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                          title="Excluir"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    )}
                  </div>

                  {act.description && (
                    <p className="mt-3 whitespace-pre-line text-sm text-slate-600">
                      {act.description}
                    </p>
                  )}
                </div>

                {/* Galeria de fotos (URLs diretas do R2 com lazy loading) */}
                <div className="mt-4 border-t border-slate-100 pt-3">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                      Fotos ({act.photos.length}/4)
                    </span>
                    {!isPublished && act.photos.length < 4 && (
                      <label className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50">
                        {uploadingActivityId === act.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-600" />
                        ) : (
                          <Camera className="h-3.5 w-3.5 text-blue-600" />
                        )}
                        <span>Adicionar foto</span>
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          multiple
                          className="hidden"
                          onChange={(e) => handleUploadPhotos(act.id, e)}
                        />
                      </label>
                    )}
                  </div>

                  {act.photos.length > 0 ? (
                    <div className="grid grid-cols-4 gap-2">
                      {act.photos.map((p) => (
                        <div
                          key={p.id}
                          className="group relative aspect-square overflow-hidden rounded-xl border border-slate-200 bg-slate-50"
                        >
                          <a
                            href={p.photo_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="block h-full w-full"
                          >
                            <img
                              src={p.photo_url}
                              alt={act.title}
                              loading="lazy"
                              decoding="async"
                              className="h-full w-full object-cover transition group-hover:scale-105"
                            />
                          </a>
                          {!isPublished && (
                            <button
                              type="button"
                              onClick={() => {
                                if (window.confirm('Remover esta foto?')) {
                                  deletePhotoMutation.mutate({
                                    activityId: act.id,
                                    photoId: p.id,
                                  })
                                }
                              }}
                              className="absolute top-1 right-1 rounded-full bg-slate-900/70 p-1 text-white opacity-0 transition group-hover:opacity-100 hover:bg-red-600"
                              title="Remover foto"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-slate-400">Nenhuma foto anexada.</p>
                  )}
                </div>
              </div>
            ))}
          </div>
        )
      ) : (
        /* Aba 2: Texto do Relatório (Cards + Modal focado por seção) */
        loadingReport ? (
          <div className="flex justify-center py-12">
            <Loader2 className="h-6 w-6 animate-spin text-blue-600" />
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {(
              [
                {
                  id: 'intro' as const,
                  title: 'Introdução / Palavra Inicial',
                  subtitle: introVerse ? `Versículo: ${introVerse}` : 'Palavra de abertura e epígrafe',
                  value: intro,
                },
                {
                  id: 'strong' as const,
                  title: 'Raio-X: Pontos Fortes',
                  subtitle: 'Destaques e conquistas do ano',
                  value: raioStrong,
                },
                {
                  id: 'weak' as const,
                  title: 'Raio-X: Pontos a Melhorar',
                  subtitle: 'Desafios e oportunidades de melhoria',
                  value: raioWeak,
                },
                {
                  id: 'achieved' as const,
                  title: 'Metas Alcançadas',
                  subtitle: 'Objetivos cumpridos no exercício',
                  value: raioAchieved,
                },
                {
                  id: 'not_achieved' as const,
                  title: 'Metas Não Alcançadas / Próximos Passos',
                  subtitle: 'Pendências e recomendações futuras',
                  value: raioNotAchieved,
                },
                {
                  id: 'final' as const,
                  title: 'Palavra Final e Assinatura',
                  subtitle: signName
                    ? `Assinatura: ${signName}${signRole ? ` (${signRole})` : ''}`
                    : 'Considerações finais e nome/cargo',
                  value: finalWord,
                },
              ] as const
            ).map((sec) => {
              const filled = sec.value.trim().length > 0
              return (
                <div
                  key={sec.id}
                  onClick={() => setEditingSection(sec.id)}
                  className="flex min-w-0 cursor-pointer flex-col justify-between overflow-hidden rounded-2xl border border-slate-200 bg-white p-4 shadow-xs transition hover:border-blue-300 hover:bg-blue-50/20 sm:p-5"
                >
                  <div className="min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <h3 className="break-words font-bold text-slate-900">{sec.title}</h3>
                        <p className="mt-0.5 truncate text-xs text-slate-500">{sec.subtitle}</p>
                      </div>
                      <span
                        className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          filled
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-slate-100 text-slate-500'
                        }`}
                      >
                        {filled ? 'Preenchido' : 'Vazio'}
                      </span>
                    </div>

                    <p className="mt-3 line-clamp-4 break-words whitespace-pre-line text-sm text-slate-600">
                      {filled
                        ? sec.value
                        : 'Clique no botão abaixo para abrir o editor dedicado e redigir esta seção.'}
                    </p>
                  </div>

                  <div className="mt-4 flex justify-end border-t border-slate-100 pt-3">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation()
                        setEditingSection(sec.id)
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#1a2a6c] px-3.5 py-1.5 text-xs font-semibold text-white hover:opacity-95"
                    >
                      {isPublished ? (
                        <>
                          <Eye className="h-3.5 w-3.5" />
                          <span>Visualizar Texto</span>
                        </>
                      ) : (
                        <>
                          <Pencil className="h-3.5 w-3.5" />
                          <span>Editar Seção</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        )
      )}

      {/* Modal focado de edição de seção do relatório */}
      {editingSection === 'intro' && (
        <TextSectionModal
          title="Introdução / Palavra Inicial"
          subtitle={`Relatório de Atividades ${selectedYear}`}
          placeholder="Escreva a introdução do relatório anual..."
          initialValue={intro}
          readOnly={isPublished}
          saving={saveReportMutation.isPending}
          onClose={() => setEditingSection(null)}
          onSave={(val) => {
            setIntro(val)
            saveReportMutation.mutate({ section_intro: val, section_intro_verse: introVerse })
          }}
          extraFields={
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Versículo / Epígrafe <span className="font-normal text-slate-400">(opcional)</span>
              </label>
              <input
                type="text"
                value={introVerse}
                onChange={(e) => setIntroVerse(e.target.value)}
                disabled={isPublished}
                placeholder="Ex: Tudo quanto fizerdes, fazei-o de todo o coração... (Cl 3.23)"
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-blue-500 disabled:bg-slate-50"
              />
            </div>
          }
        />
      )}

      {editingSection === 'strong' && (
        <TextSectionModal
          title="Raio-X: Pontos Fortes"
          subtitle="Destaque os pontos positivos e conquistas da organização no ano"
          initialValue={raioStrong}
          readOnly={isPublished}
          saving={saveReportMutation.isPending}
          onClose={() => setEditingSection(null)}
          onSave={(val) => {
            setRaioStrong(val)
            saveReportMutation.mutate({ section_raio_x_strong: val })
          }}
        />
      )}

      {editingSection === 'weak' && (
        <TextSectionModal
          title="Raio-X: Pontos a Melhorar"
          subtitle="Descreva os principais desafios encontrados e o que pode evoluir"
          initialValue={raioWeak}
          readOnly={isPublished}
          saving={saveReportMutation.isPending}
          onClose={() => setEditingSection(null)}
          onSave={(val) => {
            setRaioWeak(val)
            saveReportMutation.mutate({ section_raio_x_weak: val })
          }}
        />
      )}

      {editingSection === 'achieved' && (
        <TextSectionModal
          title="Metas Alcançadas"
          subtitle="Liste os objetivos e projetos cumpridos neste exercício"
          initialValue={raioAchieved}
          readOnly={isPublished}
          saving={saveReportMutation.isPending}
          onClose={() => setEditingSection(null)}
          onSave={(val) => {
            setRaioAchieved(val)
            saveReportMutation.mutate({ section_raio_x_achieved: val })
          }}
        />
      )}

      {editingSection === 'not_achieved' && (
        <TextSectionModal
          title="Metas Não Alcançadas / Próximos Passos"
          subtitle="Registre o que ficou pendente e recomendações para a próxima gestão"
          initialValue={raioNotAchieved}
          readOnly={isPublished}
          saving={saveReportMutation.isPending}
          onClose={() => setEditingSection(null)}
          onSave={(val) => {
            setRaioNotAchieved(val)
            saveReportMutation.mutate({ section_raio_x_not_achieved: val })
          }}
        />
      )}

      {editingSection === 'final' && (
        <TextSectionModal
          title="Palavra Final e Assinatura"
          subtitle="Encerramento e identificação de quem assina o relatório"
          initialValue={finalWord}
          readOnly={isPublished}
          saving={saveReportMutation.isPending}
          onClose={() => setEditingSection(null)}
          onSave={(val) => {
            setFinalWord(val)
            saveReportMutation.mutate({
              section_final_word: val,
              section_final_sign_name: signName,
              section_final_sign_role: signRole,
            })
          }}
          extraFields={
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Nome na Assinatura
                </label>
                <input
                  type="text"
                  value={signName}
                  onChange={(e) => setSignName(e.target.value)}
                  disabled={isPublished}
                  placeholder="Nome do(a) Presidente"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-blue-500 disabled:bg-slate-50"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Cargo na Assinatura
                </label>
                <input
                  type="text"
                  value={signRole}
                  onChange={(e) => setSignRole(e.target.value)}
                  disabled={isPublished}
                  placeholder="Presidente"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-blue-500 disabled:bg-slate-50"
                />
              </div>
            </div>
          }
        />
      )}

      {/* Modal Nova/Editar Atividade */}
      {actModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]"
          onClick={() => setActModalOpen(false)}
        >
          <div
            className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">
                {editingAct ? 'Editar Atividade' : 'Nova Atividade'}
              </h2>
              <button
                type="button"
                onClick={() => setActModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {actError && (
              <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                {actError}
              </div>
            )}

            <form onSubmit={handleActSubmit} className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Título da Atividade
                </label>
                <input
                  type="text"
                  value={actTitle}
                  onChange={(e) => setActTitle(e.target.value)}
                  placeholder="Ex: Vigília da Mocidade, Ação Social..."
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Cunho da Atividade (reflete nas Estatísticas)
                </label>
                <select
                  value={actCunho}
                  onChange={(e) => setActCunho(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500"
                >
                  <option value="">Sem cunho específico</option>
                  {VALID_CUNHOS.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Data de Início
                  </label>
                  <input
                    type="date"
                    value={actStartDate}
                    onChange={(e) => setActStartDate(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Data de Término <span className="font-normal text-slate-400">(opcional)</span>
                  </label>
                  <input
                    type="date"
                    value={actEndDate}
                    onChange={(e) => setActEndDate(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Descrição / Resumo
                </label>
                <textarea
                  rows={4}
                  value={actDesc}
                  onChange={(e) => setActDesc(e.target.value)}
                  placeholder="Descreva como foi a atividade, objetivos alcançados e participação..."
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setActModalOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saveActMutation.isPending}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#1a2a6c] px-4 py-2 text-sm font-semibold text-white hover:opacity-95 disabled:opacity-60"
                >
                  {saveActMutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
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
