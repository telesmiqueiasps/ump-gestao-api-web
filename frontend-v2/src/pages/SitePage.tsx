import { useState, useEffect, type ChangeEvent, type FormEvent } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  Globe,
  Save,
  Camera,
  Trash2,
  Pencil,
  Loader2,
  X,
  CheckCircle2,
  Info,
  Copy,
  Check,
  ExternalLink,
} from 'lucide-react'
import { api } from '../lib/api'
import { useAuth } from '../contexts/AuthContext'
import { TextSectionModal } from '../components/TextSectionModal'

interface GalleryPhoto {
  id: string
  url: string
  key?: string
  caption?: string
}

interface SiteConfigData {
  federation_id: string
  slug: string
  is_published: boolean
  hero_title: string
  hero_subtitle: string
  history_text: string
  instagram_url: string
  contact_email: string
  contact_whatsapp: string
  gallery_photos: GalleryPhoto[]
  display_board_year?: number | null
  available_board_years?: number[]
}

async function compressPhoto(file: File): Promise<File> {
  return new Promise((resolve) => {
    const img = new Image()
    const url = URL.createObjectURL(file)
    img.onload = () => {
      URL.revokeObjectURL(url)
      const maxDim = 1400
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
          resolve(new File([blob], 'gallery.jpg', { type: 'image/jpeg' }))
        },
        'image/jpeg',
        0.84,
      )
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      resolve(file)
    }
    img.src = url
  })
}

export function SitePage() {
  const { isFederation, user } = useAuth()
  const queryClient = useQueryClient()

  const [slug, setSlug] = useState('')
  const [isPublished, setIsPublished] = useState(true)
  const [heroTitle, setHeroTitle] = useState('')
  const [heroSubtitle, setHeroSubtitle] = useState('')
  const [historyText, setHistoryText] = useState('')
  const [instagramUrl, setInstagramUrl] = useState('')
  const [contactEmail, setContactEmail] = useState('')
  const [contactWhatsapp, setContactWhatsapp] = useState('')
  const [displayBoardYear, setDisplayBoardYear] = useState<string>('')
  const [caption, setCaption] = useState('')
  const [editingHistory, setEditingHistory] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [copiedUrl, setCopiedUrl] = useState(false)
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null)

  const publicSiteUrl = slug.trim()
    ? `https://fpopb.netlify.app/${slug.trim()}`
    : 'https://fpopb.netlify.app/'

  const { data: config, isLoading } = useQuery<SiteConfigData>({
    queryKey: ['site-config', user?.organization_id],
    queryFn: () => api.get<SiteConfigData>('/api/site/config'),
    enabled: isFederation,
  })

  useEffect(() => {
    if (!config) return
    setSlug(config.slug || '')
    setIsPublished(config.is_published)
    setHeroTitle(config.hero_title || '')
    setHeroSubtitle(config.hero_subtitle || '')
    setHistoryText(config.history_text || '')
    setInstagramUrl(config.instagram_url || '')
    setContactEmail(config.contact_email || '')
    setContactWhatsapp(config.contact_whatsapp || '')
    setDisplayBoardYear(config.display_board_year ? String(config.display_board_year) : '')
  }, [config])

  const saveMutation = useMutation({
    mutationFn: (overrideHistory?: string) =>
      api.put<SiteConfigData>('/api/site/config', {
        slug: slug.trim(),
        is_published: isPublished,
        hero_title: heroTitle.trim(),
        hero_subtitle: heroSubtitle.trim(),
        history_text: overrideHistory !== undefined ? overrideHistory : historyText,
        instagram_url: instagramUrl.trim(),
        contact_email: contactEmail.trim(),
        contact_whatsapp: contactWhatsapp.trim(),
        display_board_year: displayBoardYear ? Number(displayBoardYear) : null,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['site-config', user?.organization_id] })
      setEditingHistory(false)
      setMsg({ type: 'ok', text: 'Configurações do site público salvas com sucesso!' })
    },
    onError: (err: Error) => setMsg({ type: 'err', text: err.message }),
  })

  const deletePhotoMutation = useMutation({
    mutationFn: (photoId: string) => api.delete(`/api/site/gallery/${photoId}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['site-config', user?.organization_id] })
      setMsg({ type: 'ok', text: 'Foto removida da galeria.' })
    },
    onError: (err: Error) => setMsg({ type: 'err', text: err.message }),
  })

  const handlePhotoUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setUploading(true)
    setMsg(null)
    try {
      const compressed = await compressPhoto(file)
      const fd = new FormData()
      fd.append('file', compressed)
      if (caption.trim()) fd.append('caption', caption.trim())
      await api.upload('/api/site/gallery', fd)
      setCaption('')
      queryClient.invalidateQueries({ queryKey: ['site-config', user?.organization_id] })
      setMsg({ type: 'ok', text: 'Foto adicionada à galeria do site!' })
    } catch (err) {
      setMsg({ type: 'err', text: (err as Error).message })
    } finally {
      setUploading(false)
    }
  }

  if (!isFederation) {
    return (
      <div className="rounded-[16px] border border-[#E1E4EF] bg-white p-10 text-center">
        <Globe className="mx-auto mb-3 h-10 w-10 text-[#7D88A8]" />
        <h1 className="font-title text-2xl font-bold text-[#111936]">Acesso Restrito</h1>
        <p className="mt-1 text-sm text-[#525D7A]">
          A gestão do site público está disponível apenas para Federações.
        </p>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-title text-[30px] leading-tight font-bold text-[#111936] sm:text-[34px]">
          Site Público da Federação
        </h1>
        <p className="mt-1 text-sm text-[#525D7A]">
          Personalize a história, fotos e contatos exibidos no site público institucional.
        </p>
      </div>

      {/* Link Público da Federação em fpopb.netlify.app */}
      {config && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[16px] bg-[#101C4E] p-4 text-white">
          <div className="min-w-0">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#C9D2F2]">
              Endereço Público desta Federação
            </div>
            <div className="mt-0.5 truncate font-mono text-sm font-bold text-[#F5C679]">
              {publicSiteUrl}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                navigator.clipboard.writeText(publicSiteUrl)
                setCopiedUrl(true)
                setTimeout(() => setCopiedUrl(false), 2000)
              }}
              className="inline-flex items-center gap-1.5 rounded-[10px] bg-white px-3.5 py-2 text-xs font-bold text-[#101C4E] hover:bg-[#F5F6FA]"
            >
              {copiedUrl ? (
                <>
                  <Check className="h-3.5 w-3.5 text-[#0B6E4C]" />
                  <span>Copiado</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  <span>Copiar Link</span>
                </>
              )}
            </button>
            <a
              href={publicSiteUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-[10px] bg-[#E8A33D] px-3.5 py-2 text-xs font-bold text-[#101C4E]"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span>Abrir Site</span>
            </a>
          </div>
        </div>
      )}

      {/* Info de sincronização automática */}
      <div className="flex items-start gap-3 rounded-[14px] border border-[#1E3A9F]/20 bg-[#1E3A9F]/5 px-4 py-3 text-xs text-[#101C4E]">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#1E3A9F]" />
        <span>
          <strong>Sincronização automática:</strong> a <strong>Diretoria do ano atual</strong>, a
          lista de <strong>UMPs Locais ativas</strong>, suas <strong>diretorias</strong> e o{' '}
          <strong>mapa de localizações</strong> são carregados automaticamente do SIGES POPB em
          tempo real.
        </span>
      </div>

      {msg && (
        <div
          className={`flex items-center justify-between rounded-[10px] border px-4 py-3 text-sm ${
            msg.type === 'ok'
              ? 'border-[#0B6E4C]/30 bg-[#0B6E4C]/5 text-[#0B6E4C]'
              : 'border-[#A81C43]/30 bg-[#A81C43]/5 text-[#A81C43]'
          }`}
        >
          <span className="font-medium">{msg.text}</span>
          <button type="button" onClick={() => setMsg(null)}>
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {isLoading ? (
        <div className="flex justify-center py-12">
          <Loader2 className="h-6 w-6 animate-spin text-[#1E3A9F]" />
        </div>
      ) : (
        <div className="space-y-6">
          {/* Card Identidade e Contatos */}
          <form
            onSubmit={(e: FormEvent) => {
              e.preventDefault()
              saveMutation.mutate(undefined)
            }}
            className="space-y-4 rounded-[16px] border border-[#E1E4EF] bg-white p-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E1E4EF] pb-4">
              <div className="flex items-center gap-2">
                <Globe className="h-5 w-5 text-[#1E3A9F]" />
                <h2 className="text-base font-bold text-[#111936]">Apresentação e Contatos</h2>
              </div>

              <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-bold text-[#111936]">
                <input
                  type="checkbox"
                  checked={isPublished}
                  onChange={(e) => setIsPublished(e.target.checked)}
                  className="h-4 w-4 rounded accent-[#0B6E4C]"
                />
                <span className="inline-flex items-center gap-1">
                  {isPublished && <CheckCircle2 className="h-3.5 w-3.5 text-[#0B6E4C]" />}
                  Site Publicado
                </span>
              </label>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#525D7A]">
                  Título Principal (Topo)
                </label>
                <input
                  type="text"
                  value={heroTitle}
                  onChange={(e) => setHeroTitle(e.target.value)}
                  className="w-full rounded-[10px] border border-[#7D88A8] px-3 py-2 text-sm text-[#111936]"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[#525D7A]">
                  Identificador (Slug)
                </label>
                <input
                  type="text"
                  value={slug}
                  onChange={(e) => setSlug(e.target.value)}
                  placeholder="ump-popb"
                  className="w-full rounded-[10px] border border-[#7D88A8] px-3 py-2 font-mono text-sm text-[#111936]"
                />
              </div>

              <div className="md:col-span-2">
                <label className="mb-1 block text-xs font-semibold text-[#525D7A]">
                  Subtítulo / Chamada de Abertura
                </label>
                <input
                  type="text"
                  value={heroSubtitle}
                  onChange={(e) => setHeroSubtitle(e.target.value)}
                  placeholder="Ex: Servindo ao Senhor com alegria no Presbitério Oeste da Paraíba"
                  className="w-full rounded-[10px] border border-[#7D88A8] px-3 py-2 text-sm text-[#111936]"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[#525D7A]">
                  Instagram (URL)
                </label>
                <input
                  type="url"
                  value={instagramUrl}
                  onChange={(e) => setInstagramUrl(e.target.value)}
                  placeholder="https://instagram.com/..."
                  className="w-full rounded-[10px] border border-[#7D88A8] px-3 py-2 text-sm text-[#111936]"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[#525D7A]">
                  E-mail de Contato
                </label>
                <input
                  type="email"
                  value={contactEmail}
                  onChange={(e) => setContactEmail(e.target.value)}
                  placeholder="contato@federacao.org.br"
                  className="w-full rounded-[10px] border border-[#7D88A8] px-3 py-2 text-sm text-[#111936]"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[#525D7A]">
                  WhatsApp (com DDD)
                </label>
                <input
                  type="text"
                  value={contactWhatsapp}
                  onChange={(e) => setContactWhatsapp(e.target.value)}
                  placeholder="(83) 99999-9999"
                  className="w-full rounded-[10px] border border-[#7D88A8] px-3 py-2 text-sm text-[#111936]"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[#525D7A]">
                  Ano da Diretoria Exibida no Site
                </label>
                <select
                  value={displayBoardYear}
                  onChange={(e) => setDisplayBoardYear(e.target.value)}
                  className="w-full rounded-[10px] border border-[#7D88A8] bg-white px-3 py-2 text-sm text-[#111936]"
                >
                  <option value="">Automático (ano atual do calendário)</option>
                  {(config?.available_board_years || [new Date().getFullYear() + 1, new Date().getFullYear()]).map(
                    (yr) => (
                      <option key={yr} value={String(yr)}>
                        Fixar em {yr}
                      </option>
                    ),
                  )}
                </select>
                <p className="mt-1 text-[11px] text-[#525D7A]">
                  No modo automático, o site muda de diretoria automaticamente na virada do ano.
                </p>
              </div>
            </div>

            <div className="flex justify-end border-t border-[#E1E4EF] pt-4">
              <button
                type="submit"
                disabled={saveMutation.isPending}
                className="inline-flex h-[44px] items-center gap-1.5 rounded-[10px] bg-[#1E3A9F] px-5 text-sm font-bold text-white hover:bg-[#1B2A68] disabled:opacity-60"
              >
                {saveMutation.isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Save className="h-4 w-4" />
                )}
                <span>Salvar Configurações</span>
              </button>
            </div>
          </form>

          {/* Card Nossa História (abre modal dedicado) */}
          <div className="rounded-[16px] border border-[#E1E4EF] bg-white p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-[#111936]">Nossa História</h2>
                <p className="text-xs text-[#525D7A]">
                  Conte a trajetória, propósito e marcos da Federação.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingHistory(true)}
                className="inline-flex h-[40px] items-center gap-1.5 rounded-[10px] bg-[#101C4E] px-4 text-xs font-bold text-white hover:bg-[#1B2A68]"
              >
                <Pencil className="h-3.5 w-3.5" />
                <span>Editar História</span>
              </button>
            </div>

            <p className="mt-3 line-clamp-5 break-words whitespace-pre-line text-sm leading-relaxed text-[#525D7A]">
              {historyText.trim()
                ? historyText
                : 'Nenhuma história redigida ainda. Clique em "Editar História" para escrever.'}
            </p>
          </div>

          {/* Card Galeria de Fotos */}
          <div className="rounded-[16px] border border-[#E1E4EF] bg-white p-6">
            <div className="mb-4 flex flex-wrap items-end justify-between gap-3 border-b border-[#E1E4EF] pb-4">
              <div>
                <h2 className="text-base font-bold text-[#111936]">
                  Galeria de Fotos ({config?.gallery_photos?.length || 0}/12)
                </h2>
                <p className="text-xs text-[#525D7A]">
                  Fotos de congressos, encontros e momentos marcantes da Federação.
                </p>
              </div>

              {(config?.gallery_photos?.length || 0) < 12 && (
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={caption}
                    onChange={(e) => setCaption(e.target.value)}
                    placeholder="Legenda opcional..."
                    className="h-[38px] w-48 rounded-[10px] border border-[#7D88A8] px-3 text-xs"
                  />
                  <label className="inline-flex h-[38px] cursor-pointer items-center gap-1.5 rounded-[10px] bg-[#1E3A9F] px-3.5 text-xs font-bold text-white hover:bg-[#1B2A68]">
                    {uploading ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Camera className="h-3.5 w-3.5" />
                    )}
                    <span>{uploading ? 'Enviando...' : 'Adicionar Foto'}</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="hidden"
                      onChange={handlePhotoUpload}
                    />
                  </label>
                </div>
              )}
            </div>

            {!config?.gallery_photos?.length ? (
              <p className="py-6 text-center text-sm text-[#525D7A]">
                Nenhuma foto adicionada à galeria ainda.
              </p>
            ) : (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
                {config.gallery_photos.map((p) => (
                  <div
                    key={p.id}
                    className="group relative overflow-hidden rounded-[12px] border border-[#E1E4EF] bg-[#F5F6FA]"
                  >
                    <img
                      src={p.url}
                      alt={p.caption || 'Foto da galeria'}
                      loading="lazy"
                      className="aspect-[4/3] w-full object-cover"
                    />
                    {p.caption && (
                      <div className="truncate bg-white px-2.5 py-1.5 text-[11px] font-medium text-[#111936]">
                        {p.caption}
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        if (window.confirm('Remover esta foto da galeria?')) {
                          deletePhotoMutation.mutate(p.id)
                        }
                      }}
                      className="absolute top-2 right-2 rounded-full bg-[#111936]/75 p-1.5 text-white hover:bg-[#A81C43]"
                      title="Remover foto"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {editingHistory && (
        <TextSectionModal
          title="Nossa História"
          subtitle="Texto exibido na seção História do site público da Federação"
          placeholder="Conte a história da Federação, fundação, missão e conquistas..."
          initialValue={historyText}
          saving={saveMutation.isPending}
          onClose={() => setEditingHistory(false)}
          onSave={(val) => {
            setHistoryText(val)
            saveMutation.mutate(val)
          }}
        />
      )}
    </div>
  )
}
