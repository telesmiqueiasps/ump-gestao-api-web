import { useState, useEffect } from 'react'
import {
  MapPin,
  Users,
  ShieldCheck,
  Building2,
  Mail,
  Phone,
  Instagram,
  ExternalLink,
  X,
  Loader2,
  AlertCircle,
  BookOpen,
  Camera,
} from 'lucide-react'
import { LocalsMap, type PublicLocalPin } from './components/LocalsMap'

const API_BASE_URL =
  import.meta.env.VITE_API_URL || 'https://umpgestaopopb-825585682536.us-west1.run.app'

interface BoardMemberOut {
  id: string
  member_name: string
  role: string
  role_label: string
  avatar_url?: string | null
}

interface LocalUmpOut extends PublicLocalPin {
  organization_date?: string | null
  board: { id: string; member_name: string; role: string; role_label: string }[]
}

interface PublicSitePayload {
  fiscal_year: number
  board_year: number
  federation: {
    id: string
    name: string
    presbytery_name?: string | null
    synodal_name?: string | null
    address?: string | null
    logo_url?: string | null
    theme_color: string
    society_type: string
  }
  site: {
    slug: string
    hero_title: string
    hero_subtitle: string
    history_text: string
    instagram_url: string
    contact_email: string
    contact_whatsapp: string
    gallery_photos: { id: string; url: string; caption?: string }[]
  }
  board: BoardMemberOut[]
  local_umps: LocalUmpOut[]
}

function initials(name: string) {
  return (name || '?')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0])
    .join('')
    .toUpperCase()
}

export default function App() {
  const [data, setData] = useState<PublicSitePayload | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [selectedLocal, setSelectedLocal] = useState<LocalUmpOut | null>(null)
  const [lightboxPhoto, setLightboxPhoto] = useState<{ url: string; caption?: string } | null>(null)

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const pathSlug = window.location.pathname.replace(/^\/+|\/+$/g, '').split('/')[0] || ''
    const slug = pathSlug || params.get('slug') || ''
    const url = slug
      ? `${API_BASE_URL}/api/site/public?slug=${encodeURIComponent(slug)}`
      : `${API_BASE_URL}/api/site/public`

    ;(async () => {
      try {
        const res = await fetch(url)
        const json = await res.json().catch(() => ({}))
        if (!res.ok) throw new Error(json.detail || 'Site indisponível no momento.')
        const parsed = json as PublicSitePayload
        setData(parsed)
        document.title = parsed.site.hero_title || parsed.federation.name
      } catch (err) {
        setError((err as Error).message)
      } finally {
        setLoading(false)
      }
    })()
  }, [])

  if (loading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#101C4E] text-white">
        <img src="/logo/simbolo.svg" alt="SIGES POPB" className="mb-4 h-16 w-16" />
        <Loader2 className="h-6 w-6 animate-spin text-[#E8A33D]" />
      </div>
    )
  }

  if (error || !data) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F5F6FA] p-6">
        <div className="max-w-md rounded-[16px] border border-[#E1E4EF] bg-white p-8 text-center">
          <AlertCircle className="mx-auto mb-3 h-10 w-10 text-[#A81C43]" />
          <h1 className="text-xl font-bold text-[#111936]">Site indisponível</h1>
          <p className="mt-2 text-sm text-[#525D7A]">{error || 'Tente novamente em instantes.'}</p>
        </div>
      </div>
    )
  }

  const { federation, site, board, local_umps, fiscal_year, board_year } = data

  return (
    <div className="min-h-screen bg-[#F5F6FA] text-[#111936]">
      {/* Navbar fixa */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#101C4E] text-white">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 lg:px-6">
          <a href="#topo" className="flex min-w-0 items-center gap-3">
            {federation.logo_url ? (
              <img
                src={federation.logo_url}
                alt={federation.name}
                className="h-10 w-10 shrink-0 rounded-full border border-white/20 bg-white object-contain p-0.5"
              />
            ) : (
              <img src="/logo/simbolo.svg" alt="SIGES POPB" className="h-10 w-10 shrink-0" />
            )}
            <span className="truncate text-sm font-bold tracking-wide sm:text-base">
              {federation.name}
            </span>
          </a>

          <nav className="hidden items-center gap-6 text-sm font-semibold text-[#C9D2F2] md:flex">
            {site.history_text && (
              <a href="#historia" className="hover:text-white">
                História
              </a>
            )}
            {site.gallery_photos.length > 0 && (
              <a href="#galeria" className="hover:text-white">
                Fotos
              </a>
            )}
            <a href="#diretoria" className="hover:text-white">
              Diretoria {board_year}
            </a>
            <a href="#locais" className="hover:text-white">
              {federation.society_type}s Locais
            </a>
            <a href="#mapa" className="hover:text-white">
              Mapa
            </a>
          </nav>
        </div>
      </header>

      {/* Hero Institucional */}
      <section id="topo" className="bg-[#101C4E] px-4 py-16 text-white sm:py-20">
        <div className="mx-auto max-w-6xl">
          <div className="max-w-3xl space-y-5">
            {federation.presbytery_name && (
              <div className="inline-flex items-center gap-2 rounded-full border border-[#E8A33D]/40 bg-[#1B2A68] px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-[#F5C679]">
                <span>{federation.presbytery_name}</span>
                {federation.synodal_name && <span>• {federation.synodal_name}</span>}
              </div>
            )}

            <h1 className="text-3xl leading-tight font-bold text-white sm:text-5xl">
              {site.hero_title || federation.name}
            </h1>

            {site.hero_subtitle && (
              <p className="text-lg leading-relaxed text-[#C9D2F2]">{site.hero_subtitle}</p>
            )}

            <div className="flex flex-wrap gap-3 pt-2">
              <a
                href="#locais"
                className="inline-flex h-[44px] items-center gap-2 rounded-[10px] bg-[#E8A33D] px-5 text-sm font-bold text-[#101C4E] transition hover:opacity-95"
              >
                <Building2 className="h-4 w-4" />
                <span>Conhecer as {federation.society_type}s Locais</span>
              </a>
              <a
                href="#diretoria"
                className="inline-flex h-[44px] items-center gap-2 rounded-[10px] border border-white/25 bg-[#1B2A68] px-5 text-sm font-bold text-white transition hover:bg-white/10"
              >
                <ShieldCheck className="h-4 w-4 text-[#E8A33D]" />
                <span>Diretoria {board_year}</span>
              </a>
            </div>
          </div>

          <div className="mt-12 grid gap-4 border-t border-white/15 pt-8 sm:grid-cols-3">
            <div>
              <div className="text-3xl font-bold text-[#E8A33D]">{local_umps.length}</div>
              <div className="text-sm text-[#C9D2F2]">
                {federation.society_type}s Locais ativas
              </div>
            </div>
            <div>
              <div className="text-3xl font-bold text-white">{board.length}</div>
              <div className="text-sm text-[#C9D2F2]">Membros na Diretoria {board_year}</div>
            </div>
            <div>
              <div className="text-3xl font-bold text-white">{fiscal_year}</div>
              <div className="text-sm text-[#C9D2F2]">Exercício atual</div>
            </div>
          </div>
        </div>
      </section>

      <main className="mx-auto max-w-6xl space-y-16 px-4 py-14 lg:px-6">
        {/* Nossa História */}
        {site.history_text && (
          <section id="historia" className="scroll-mt-20">
            <div className="rounded-[16px] border border-[#E1E4EF] bg-white p-6 sm:p-10">
              <div className="mb-4 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#8A5200]">
                <BookOpen className="h-4 w-4" />
                <span>Nossa História</span>
              </div>
              <h2 className="text-2xl font-bold text-[#111936] sm:text-3xl">
                Trajetória e Propósito
              </h2>
              <div className="mt-5 whitespace-pre-line text-base leading-relaxed text-[#525D7A]">
                {site.history_text}
              </div>
            </div>
          </section>
        )}

        {/* Galeria de Fotos */}
        {site.gallery_photos.length > 0 && (
          <section id="galeria" className="scroll-mt-20 space-y-5">
            <div>
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#8A5200]">
                <Camera className="h-4 w-4" />
                <span>Galeria</span>
              </div>
              <h2 className="mt-1 text-2xl font-bold text-[#111936] sm:text-3xl">
                Momentos Marcantes
              </h2>
            </div>

            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
              {site.gallery_photos.map((photo) => (
                <button
                  key={photo.id}
                  type="button"
                  onClick={() => setLightboxPhoto(photo)}
                  className="group overflow-hidden rounded-[14px] border border-[#E1E4EF] bg-white text-left transition hover:border-[#1E3A9F]"
                >
                  <img
                    src={photo.url}
                    alt={photo.caption || federation.name}
                    loading="lazy"
                    className="aspect-[4/3] w-full object-cover transition group-hover:scale-105"
                  />
                  {photo.caption && (
                    <div className="truncate px-3 py-2 text-xs font-semibold text-[#111936]">
                      {photo.caption}
                    </div>
                  )}
                </button>
              ))}
            </div>
          </section>
        )}

        {/* Diretoria do Ano Atual */}
        <section id="diretoria" className="scroll-mt-20 space-y-5">
          <div>
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#8A5200]">
              <ShieldCheck className="h-4 w-4" />
              <span>Gestão {board_year}</span>
            </div>
            <h2 className="mt-1 text-2xl font-bold text-[#111936] sm:text-3xl">
              Diretoria da Federação
            </h2>
          </div>

          {board.length === 0 ? (
            <div className="rounded-[16px] border border-[#E1E4EF] bg-white p-8 text-center text-sm text-[#525D7A]">
              Diretoria do exercício {board_year} ainda não cadastrada.
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {board.map((m) => (
                <div
                  key={m.id}
                  className="flex items-center gap-4 rounded-[16px] border border-[#E1E4EF] bg-white p-5"
                >
                  {m.avatar_url ? (
                    <img
                      src={m.avatar_url}
                      alt={m.member_name}
                      loading="lazy"
                      className="h-16 w-16 shrink-0 rounded-full border-2 border-[#E1E4EF] object-cover"
                    />
                  ) : (
                    <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-[#101C4E] text-lg font-bold text-white">
                      {initials(m.member_name)}
                    </div>
                  )}
                  <div className="min-w-0">
                    <span className="inline-block rounded-full bg-[#101C4E]/10 px-2.5 py-0.5 text-[11px] font-bold text-[#101C4E]">
                      {m.role_label}
                    </span>
                    <div className="mt-1 truncate text-base font-bold text-[#111936]">
                      {m.member_name}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* UMPs Locais */}
        <section id="locais" className="scroll-mt-20 space-y-5">
          <div>
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#8A5200]">
              <Building2 className="h-4 w-4" />
              <span>Sociedades Filiadas</span>
            </div>
            <h2 className="mt-1 text-2xl font-bold text-[#111936] sm:text-3xl">
              Nossas {federation.society_type}s Locais ({local_umps.length})
            </h2>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {local_umps.map((loc) => (
              <div
                key={loc.id}
                className="flex flex-col justify-between rounded-[16px] border border-[#E1E4EF] bg-white p-5"
              >
                <div>
                  <div className="flex items-center gap-3">
                    {loc.logo_url ? (
                      <img
                        src={loc.logo_url}
                        alt={loc.name}
                        loading="lazy"
                        className="h-12 w-12 shrink-0 rounded-xl border border-[#E1E4EF] object-contain p-1"
                      />
                    ) : (
                      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#101C4E] text-sm font-bold text-white">
                        {initials(loc.name)}
                      </div>
                    )}
                    <div className="min-w-0">
                      <h3 className="truncate font-bold text-[#111936]">{loc.name}</h3>
                      {loc.church_name && (
                        <p className="truncate text-xs text-[#525D7A]">{loc.church_name}</p>
                      )}
                    </div>
                  </div>

                  <div className="mt-3 space-y-1 text-xs text-[#525D7A]">
                    {loc.cidade && (
                      <div className="flex items-center gap-1.5">
                        <MapPin className="h-3.5 w-3.5 shrink-0 text-[#1E3A9F]" />
                        <span>
                          {loc.cidade}
                          {loc.estado ? ` - ${loc.estado}` : ''}
                        </span>
                      </div>
                    )}
                    {loc.pastor_name && (
                      <div className="truncate">Pastor: {loc.pastor_name}</div>
                    )}
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between gap-2 border-t border-[#E1E4EF] pt-3">
                  <button
                    type="button"
                    onClick={() => setSelectedLocal(loc)}
                    className="inline-flex items-center gap-1.5 rounded-[10px] bg-[#1E3A9F]/10 px-3 py-1.5 text-xs font-bold text-[#1E3A9F] hover:bg-[#1E3A9F]/15"
                  >
                    <Users className="h-3.5 w-3.5" />
                    <span>Diretoria ({loc.board.length})</span>
                  </button>

                  {loc.latitude != null && loc.longitude != null && (
                    <a
                      href={`https://www.google.com/maps?q=${loc.latitude},${loc.longitude}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#525D7A] hover:text-[#1E3A9F]"
                    >
                      <span>Mapa</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Mapa das UMPs Locais */}
        <section id="mapa" className="scroll-mt-20 space-y-5">
          <div>
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#8A5200]">
              <MapPin className="h-4 w-4" />
              <span>Localização</span>
            </div>
            <h2 className="mt-1 text-2xl font-bold text-[#111936] sm:text-3xl">
              Onde Estamos
            </h2>
          </div>

          <LocalsMap locals={local_umps} />
        </section>
      </main>

      {/* Rodapé */}
      <footer className="border-t border-white/10 bg-[#101C4E] px-4 py-10 text-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-6">
          <div className="flex items-center gap-3">
            <img src="/logo/simbolo.svg" alt="SIGES POPB" className="h-10 w-10" />
            <div>
              <div className="font-bold">{federation.name}</div>
              <div className="text-xs text-[#C9D2F2]">
                {federation.presbytery_name || 'Presbitério Oeste da Paraíba'}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs font-semibold text-[#C9D2F2]">
            {site.instagram_url && (
              <a
                href={site.instagram_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 hover:text-white"
              >
                <Instagram className="h-4 w-4 text-[#E8A33D]" />
                <span>Instagram</span>
              </a>
            )}
            {site.contact_email && (
              <a
                href={`mailto:${site.contact_email}`}
                className="inline-flex items-center gap-1.5 hover:text-white"
              >
                <Mail className="h-4 w-4 text-[#E8A33D]" />
                <span>{site.contact_email}</span>
              </a>
            )}
            {site.contact_whatsapp && (
              <span className="inline-flex items-center gap-1.5">
                <Phone className="h-4 w-4 text-[#E8A33D]" />
                <span>{site.contact_whatsapp}</span>
              </span>
            )}
          </div>
        </div>
      </footer>

      {/* Modal Diretoria da UMP Local */}
      {selectedLocal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#111936]/60 p-4"
          onClick={() => setSelectedLocal(null)}
        >
          <div
            className="w-full max-w-md overflow-hidden rounded-[16px] bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#E1E4EF] px-6 py-4">
              <div>
                <h3 className="font-bold text-[#111936]">{selectedLocal.name}</h3>
                <p className="text-xs text-[#525D7A]">
                  Diretoria {fiscal_year}
                  {selectedLocal.church_name ? ` • ${selectedLocal.church_name}` : ''}
                </p>
              </div>
              <button type="button" onClick={() => setSelectedLocal(null)}>
                <X className="h-5 w-5 text-[#525D7A]" />
              </button>
            </div>
            <div className="max-h-[65vh] overflow-y-auto p-6">
              {selectedLocal.board.length === 0 ? (
                <p className="text-center text-sm text-[#525D7A]">
                  Diretoria de {fiscal_year} ainda não cadastrada para esta sociedade.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {selectedLocal.board.map((b) => (
                    <div
                      key={b.id}
                      className="rounded-[12px] border border-[#E1E4EF] bg-[#F5F6FA] px-4 py-3"
                    >
                      <div className="text-[11px] font-bold uppercase text-[#1E3A9F]">
                        {b.role_label}
                      </div>
                      <div className="mt-0.5 text-sm font-bold text-[#111936]">
                        {b.member_name}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Lightbox Foto */}
      {lightboxPhoto && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4"
          onClick={() => setLightboxPhoto(null)}
        >
          <div className="relative max-w-4xl" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => setLightboxPhoto(null)}
              className="absolute -top-10 right-0 rounded-full bg-white/15 p-2 text-white hover:bg-white/25"
            >
              <X className="h-5 w-5" />
            </button>
            <img
              src={lightboxPhoto.url}
              alt={lightboxPhoto.caption || ''}
              className="max-h-[82vh] rounded-[12px] object-contain"
            />
            {lightboxPhoto.caption && (
              <p className="mt-2 text-center text-sm font-semibold text-white">
                {lightboxPhoto.caption}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
