import { Fragment, useEffect, useState, type ReactNode } from 'react'
import { AlertCircle, ExternalLink, Loader2, MapPin, Menu, X } from 'lucide-react'
import {
  LocalsMap,
  formatPastorOrDirigente,
  type PublicLocalPin,
} from './components/LocalsMap'

const API_BASE_URL =
  import.meta.env.VITE_API_URL || 'https://umpgestaopopb-825585682536.us-west1.run.app'
const SIGES_LOGIN_URL = 'https://umpgestao.netlify.app'

const SOCIETY_MOTTOS: Record<string, { title: string; motto: string }> = {
  UMP: {
    title: 'UMP – União de Mocidade Presbiteriana',
    motto: '“Alegres na esperança, fortes na fé, dedicados no amor, unidos no trabalho.”',
  },
  SAF: {
    title: 'SAF – Sociedade Auxiliadora Feminina',
    motto:
      '“Sejamos verdadeiras auxiliadoras, irrepreensíveis na conduta, incansáveis na luta, firmes na fé e vitoriosas por Cristo Jesus.”',
  },
  UPH: {
    title: 'UPH – União Presbiteriana de Homens',
    motto: '“Confiança em Jesus, entusiasmo na ação, união fraternal.”',
  },
  UPA: {
    title: 'UPA – União Presbiteriana de Adolescentes',
    motto:
      '“Ao Mestre sejamos fiéis, nas trevas sejamos luz, nas lutas sejamos fortes, servindo ao Senhor Jesus.”',
  },
  UCP: {
    title: 'UCP – União de Crianças Presbiterianas',
    motto: '“Batalhando por Cristo, lutando com amor, sou um soldado de nosso Senhor.”',
  },
}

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

interface UpcomingEventOut {
  id: string
  title: string
  start_date: string
  city?: string | null
}

interface PublicSitePayload {
  fiscal_year: number
  board_year: number
  total_members?: number | null
  upcoming_events?: UpcomingEventOut[]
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
    hero_photo_url?: string | null
    history_text: string
    instagram_url: string
    contact_email: string
    contact_whatsapp: string
    gallery_photos: { id: string; url: string; caption?: string }[]
  }
  board: BoardMemberOut[]
  local_umps: LocalUmpOut[]
}

interface DirectorySiteItem {
  id: string
  name: string
  society_type: string
  presbytery_name?: string | null
  logo_url?: string | null
  slug: string
  hero_title: string
  hero_subtitle: string
}

function initials(name: string): string {
  return (name || '?')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0])
    .join('')
    .toUpperCase()
}

function dedupePresbytery(value?: string | null): string {
  const raw = (value || '').trim()
  if (!raw) return ''
  return raw.replace(/\b(Presbit[ée]rio)(?:\s+\1)+\b/gi, '$1')
}

function formatPresbytery(name?: string | null): string {
  const raw = (name || '').trim()
  if (!raw) return ''
  const cleaned = raw.replace(/^(Presbit[ée]rio\s+)+/i, '').trim()
  return cleaned ? `Presbitério ${cleaned}` : ''
}

function formatEventDate(value: string): string {
  if (!value) return ''
  const parsed = new Date(value.includes('T') ? value : `${value}T12:00:00`)
  if (Number.isNaN(parsed.getTime())) return value
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  }).format(parsed)
}

function cleanHistoryParagraphs(raw?: string | null): string[] {
  if (!raw) return []
  return raw
    .split(/\r?\n\s*\r?\n/)
    .map((block) =>
      block
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter((line) => line && !/fict[íi]ci/i.test(line))
        .join(' '),
    )
    .map((p) => p.replace(/[^.!?]*fict[íi]ci[^.!?]*[.!?]?/gi, '').trim())
    .filter(Boolean)
}

/**
 * Converte Markdown simples (**negrito** e *itálico*) em nós React seguros,
 * sem dangerouslySetInnerHTML — prevenindo qualquer injeção de HTML.
 */
function renderMarkdownInline(text: string): ReactNode[] {
  const nodes: ReactNode[] = []
  const tokenRegex = /(\*\*[^*]+\*\*|\*[^*]+\*)/g
  let lastIndex = 0
  let match: RegExpExecArray | null
  let key = 0

  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(<Fragment key={key++}>{text.slice(lastIndex, match.index)}</Fragment>)
    }
    const token = match[0]
    if (token.startsWith('**') && token.endsWith('**')) {
      nodes.push(<strong key={key++}>{token.slice(2, -2)}</strong>)
    } else if (token.startsWith('*') && token.endsWith('*')) {
      nodes.push(<em key={key++}>{token.slice(1, -1)}</em>)
    }
    lastIndex = match.index + token.length
  }

  if (lastIndex < text.length) {
    nodes.push(<Fragment key={key++}>{text.slice(lastIndex)}</Fragment>)
  }
  return nodes
}

function formatContactHref(email?: string, whatsapp?: string): { href: string; label: string } | null {
  if (email?.trim()) {
    return { href: `mailto:${email.trim()}`, label: 'Contato' }
  }
  if (whatsapp?.trim()) {
    const digits = whatsapp.replace(/\D/g, '')
    if (digits) {
      const normalized = digits.startsWith('55') ? digits : `55${digits}`
      return { href: `https://wa.me/${normalized}`, label: 'Contato' }
    }
  }
  return null
}

function formatLocalAddress(loc: LocalUmpOut): string {
  return [
    loc.logradouro ? `${loc.logradouro}${loc.numero ? `, ${loc.numero}` : ''}` : null,
    loc.bairro,
    loc.cidade ? `${loc.cidade}${loc.estado ? ` - ${loc.estado}` : ''}` : null,
  ]
    .filter(Boolean)
    .join(' · ')
}

export default function App() {
  const [data, setData] = useState<PublicSitePayload | null>(null)
  const [directory, setDirectory] = useState<DirectorySiteItem[] | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [historyModalOpen, setHistoryModalOpen] = useState(false)
  const [allPhotosModalOpen, setAllPhotosModalOpen] = useState(false)
  const [mapModalOpen, setMapModalOpen] = useState(false)
  const [selectedLocal, setSelectedLocal] = useState<LocalUmpOut | null>(null)
  const [lightboxPhoto, setLightboxPhoto] = useState<{ url: string; caption?: string } | null>(null)

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const pathSlug = window.location.pathname.replace(/^\/+|\/+$/g, '').split('/')[0] || ''
    const slug = pathSlug || params.get('slug') || ''

    ;(async () => {
      try {
        if (!slug) {
          const dirRes = await fetch(`${API_BASE_URL}/api/site/public/directory`)
          const dirJson = await dirRes.json().catch(() => ({}))
          const sites = (dirJson.sites || []) as DirectorySiteItem[]

          if (dirRes.ok && sites.length > 1) {
            setDirectory(sites)
            document.title = 'Federações — Presbitério Oeste da Paraíba'
            return
          }

          if (dirRes.ok && sites.length === 1) {
            const only = sites[0]
            window.history.replaceState(null, '', `/${only.slug}`)
            const res = await fetch(
              `${API_BASE_URL}/api/site/public?slug=${encodeURIComponent(only.slug)}`,
            )
            const json = await res.json().catch(() => ({}))
            if (!res.ok) throw new Error(json.detail || 'Site indisponível no momento.')
            const parsed = json as PublicSitePayload
            setData(parsed)
            document.title = parsed.site.hero_title || parsed.federation.name
            return
          }

          throw new Error('Nenhum site de federação publicado no momento.')
        }

        const res = await fetch(
          `${API_BASE_URL}/api/site/public?slug=${encodeURIComponent(slug)}`,
        )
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

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      if (lightboxPhoto) {
        setLightboxPhoto(null)
      } else if (selectedLocal) {
        setSelectedLocal(null)
      } else if (mapModalOpen) {
        setMapModalOpen(false)
      } else if (allPhotosModalOpen) {
        setAllPhotosModalOpen(false)
      } else if (historyModalOpen) {
        setHistoryModalOpen(false)
      } else if (mobileMenuOpen) {
        setMobileMenuOpen(false)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [
    lightboxPhoto,
    selectedLocal,
    mapModalOpen,
    allPhotosModalOpen,
    historyModalOpen,
    mobileMenuOpen,
  ])

  if (loading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-white text-[#101C4E]">
        <img src="/logo/simbolo.svg" alt="Federação" className="mb-4 h-12 w-12" />
        <Loader2 className="h-6 w-6 animate-spin text-[#101C4E]" />
      </div>
    )
  }

  if (directory && directory.length > 0) {
    return (
      <div className="s">
        <header className="top">
          <div className="w">
            <div className="brand">
              <img src="/logo/simbolo.svg" alt="Presbitério Oeste da Paraíba" />
              <span>Federações · POPB</span>
            </div>
            <div className="menu">
              <a
                href={SIGES_LOGIN_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="btn"
              >
                Entrar
              </a>
            </div>
          </div>
        </header>

        <main>
          <section className="sec">
            <div className="w">
              <div style={{ maxWidth: 680, marginBottom: 40 }}>
                <h1 style={{ fontSize: 44, marginBottom: 14 }}>Federações do Presbitério</h1>
                <p style={{ fontSize: 19, color: '#525D7A' }}>
                  Escolha uma federação abaixo para acessar sua página institucional, diretoria,
                  agenda e sociedades locais.
                </p>
              </div>

              <div className="ump">
                {directory.map((item) => (
                  <div key={item.id} className="ump-row">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 14, minWidth: 0 }}>
                      <img
                        src={item.logo_url || '/logo/simbolo.svg'}
                        alt={item.name}
                        className="av"
                        style={{ width: 48, height: 48, background: '#fff', border: '1px solid #E8EAF2', objectFit: 'contain' }}
                      />
                      <div style={{ minWidth: 0 }}>
                        <strong>{item.hero_title || item.name}</strong>
                        <span>
                          {[item.society_type, formatPresbytery(item.presbytery_name)]
                            .filter(Boolean)
                            .join(' · ')}
                        </span>
                      </div>
                    </div>
                    <a href={`/${item.slug}`}>Acessar</a>
                  </div>
                ))}
              </div>
            </div>
          </section>
        </main>

        <footer className="foot">
          <div className="w">
            <div className="foot-moto">
              <h2>Presbitério Oeste da Paraíba · IPB</h2>
              <p>Portal oficial das Federações de Sociedades Internas.</p>
            </div>
          </div>
        </footer>
      </div>
    )
  }

  if (error || !data) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F6F7FA] p-6">
        <div className="max-w-md rounded-[16px] border border-[#E8EAF2] bg-white p-8 text-center">
          <AlertCircle className="mx-auto mb-3 h-10 w-10 text-[#A81C43]" />
          <h1 className="text-xl font-bold text-[#111936]">Site indisponível</h1>
          <p className="mt-2 text-sm text-[#525D7A]">{error || 'Tente novamente em instantes.'}</p>
        </div>
      </div>
    )
  }

  const { federation, site, board, local_umps, fiscal_year, board_year } = data
  const societySingular = (federation.society_type || 'UMP').toUpperCase()
  const societyPlural = `${societySingular}s`
  const societyMotto = SOCIETY_MOTTOS[societySingular] || SOCIETY_MOTTOS.UMP

  const heroPhotoUrl = site.hero_photo_url || site.gallery_photos[0]?.url || null
  const heroTitle = site.hero_title?.trim() || federation.name
  const heroSubtitle = dedupePresbytery(site.hero_subtitle)

  const historyParagraphs = cleanHistoryParagraphs(site.history_text)
  const hasHistory = historyParagraphs.length > 0
  const historySummary = historyParagraphs.slice(0, 2)
  const hasMoreHistory = historyParagraphs.length > 2

  const photos = site.gallery_photos || []
  const hasPhotos = photos.length > 0
  const isMosaicGallery = photos.length >= 5
  const visiblePhotos = isMosaicGallery ? photos.slice(0, 5) : photos
  const hasMorePhotos = photos.length > 5

  const upcomingEvents = (data.upcoming_events || []).slice(0, 3)
  const hasAgenda = upcomingEvents.length > 0
  const hasBoard = board.length > 0
  const hasLocals = local_umps.length > 0
  const hasPinnedLocals = local_umps.some((l) => l.latitude != null && l.longitude != null)

  const presbyteryLabel = formatPresbytery(federation.presbytery_name)
  const contactLink = formatContactHref(site.contact_email, site.contact_whatsapp)

  // Alterna fundo branco / #F6F7FA entre seções visíveis após Hero+Números (que são brancos)
  let altIndex = 0
  const nextAltClass = () => {
    const isAlt = altIndex % 2 === 0
    altIndex += 1
    return isAlt ? 'sec alt' : 'sec'
  }

  const historySectionClass = hasHistory ? nextAltClass() : ''
  const photosSectionClass = hasPhotos ? nextAltClass() : ''
  const agendaSectionClass = hasAgenda ? nextAltClass() : ''
  const boardSectionClass = hasBoard ? nextAltClass() : ''
  const localsSectionClass = hasLocals ? nextAltClass() : ''

  const navItems: { href: string; label: string }[] = [
    ...(hasHistory ? [{ href: '#historia', label: 'História' }] : []),
    ...(hasPhotos ? [{ href: '#fotos', label: 'Fotos' }] : []),
    ...(hasAgenda ? [{ href: '#agenda', label: 'Agenda' }] : []),
    ...(hasBoard ? [{ href: '#diretoria', label: 'Diretoria' }] : []),
    ...(hasLocals ? [{ href: '#ump', label: societyPlural }] : []),
  ]

  const selectedLocalLeader = selectedLocal
    ? formatPastorOrDirigente(selectedLocal.pastor_name)
    : null
  const selectedLocalAddress = selectedLocal ? formatLocalAddress(selectedLocal) : ''

  return (
    <div className="s">
      {/* 1. Cabeçalho */}
      <header className="top">
        <div className="w">
          <a href="#topo" className="brand">
            <img
              src={federation.logo_url || '/logo/simbolo.svg'}
              alt={`Logo ${federation.name}`}
            />
            <span>{federation.name}</span>
          </a>

          <nav className="menu" aria-label="Navegação principal">
            {navItems.map((item) => (
              <a key={item.href} href={item.href}>
                {item.label}
              </a>
            ))}

            {navItems.length > 0 && (
              <button
                type="button"
                className="menu-toggle"
                aria-expanded={mobileMenuOpen}
                aria-controls="mobile-menu-panel"
                onClick={() => setMobileMenuOpen((prev) => !prev)}
              >
                {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
                <span>Menu</span>
              </button>
            )}

            <a
              href={SIGES_LOGIN_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="btn"
            >
              Entrar
            </a>
          </nav>
        </div>

        {mobileMenuOpen && navItems.length > 0 && (
          <nav id="mobile-menu-panel" className="mobile-nav" aria-label="Menu móvel">
            <div className="w">
              {navItems.map((item) => (
                <a
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileMenuOpen(false)}
                >
                  {item.label}
                </a>
              ))}
            </div>
          </nav>
        )}
      </header>

      <main>
        {/* 2. Destaque (Hero) */}
        <section id="topo">
          <div className={`w hero ${heroPhotoUrl ? '' : 'hero-single'}`}>
            <div>
              <h1>{heroTitle}</h1>
              {heroSubtitle && <p>{heroSubtitle}</p>}
              {(hasLocals || hasAgenda) && (
                <div className="act">
                  {hasLocals && (
                    <a href="#ump" className="btn">
                      Encontre uma {societySingular}
                    </a>
                  )}
                  {hasAgenda && (
                    <a href="#agenda" className="btn ghost">
                      Ver agenda
                    </a>
                  )}
                </div>
              )}
            </div>

            {heroPhotoUrl && (
              <img
                src={heroPhotoUrl}
                alt={`Encontro da ${federation.name}`}
              />
            )}
          </div>

          {/* 3. Números */}
          {(hasLocals || hasBoard || typeof data.total_members === 'number') && (
            <div className="w nums">
              {hasLocals && (
                <div>
                  <b>{local_umps.length}</b>
                  <span>{societyPlural} locais</span>
                </div>
              )}
              {hasBoard && (
                <div>
                  <b>{board.length}</b>
                  <span>membros na diretoria</span>
                </div>
              )}
              {typeof data.total_members === 'number' && (
                <div>
                  <b>{data.total_members}</b>
                  <span>sócios</span>
                </div>
              )}
            </div>
          )}
        </section>

        {/* 4. Nossa história */}
        {hasHistory && (
          <section id="historia" className={historySectionClass}>
            <div className="w two">
              <h2>Nossa história</h2>
              <div>
                {historySummary.map((paragraph, idx) => (
                  <p key={idx}>{renderMarkdownInline(paragraph)}</p>
                ))}
                {hasMoreHistory && (
                  <button
                    type="button"
                    className="link-btn"
                    onClick={() => setHistoryModalOpen(true)}
                  >
                    Ler a história completa
                  </button>
                )}
              </div>
            </div>
          </section>
        )}

        {/* 5. Momentos marcantes */}
        {hasPhotos && (
          <section id="fotos" className={photosSectionClass}>
            <div className="w">
              <div className="head">
                <h2>Momentos marcantes</h2>
                {hasMorePhotos && (
                  <button
                    type="button"
                    className="link-btn"
                    onClick={() => setAllPhotosModalOpen(true)}
                  >
                    Ver todas
                  </button>
                )}
              </div>

              <div className={isMosaicGallery ? 'gal' : 'gal-simple'}>
                {visiblePhotos.map((photo, index) => (
                  <button
                    key={photo.id}
                    type="button"
                    className="gal-item"
                    onClick={() => setLightboxPhoto(photo)}
                    aria-label={photo.caption || `Abrir foto ${index + 1} da galeria`}
                  >
                    <img
                      src={photo.url}
                      alt={photo.caption || `Momento da ${federation.name} (${index + 1})`}
                      loading="lazy"
                    />
                  </button>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* 6. Próximos encontros */}
        {hasAgenda && (
          <section id="agenda" className={agendaSectionClass}>
            <div className="w">
              <div className="head">
                <h2>Próximos encontros</h2>
              </div>

              <div className="ev">
                {upcomingEvents.map((ev) => (
                  <div key={ev.id}>
                    <strong>{ev.title}</strong>
                    <span>
                      {[formatEventDate(ev.start_date), ev.city].filter(Boolean).join(' · ')}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* 7. Diretoria */}
        {hasBoard && (
          <section id="diretoria" className={boardSectionClass}>
            <div className="w">
              <div className="head">
                <h2>Diretoria {board_year}</h2>
              </div>

              <div className="dir">
                {board.map((member) => (
                  <div key={member.id} className="pe">
                    {member.avatar_url ? (
                      <img
                        src={member.avatar_url}
                        alt={member.member_name}
                        loading="lazy"
                        className="av"
                      />
                    ) : (
                      <div className="av" aria-hidden="true">
                        {initials(member.member_name)}
                      </div>
                    )}
                    <div>
                      <strong>{member.member_name}</strong>
                      <span>{member.role_label}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* 8. UMPs locais */}
        {hasLocals && (
          <section id="ump" className={localsSectionClass}>
            <div className="w">
              <div className="head">
                <h2>{societyPlural} locais</h2>
                {hasPinnedLocals && (
                  <button
                    type="button"
                    className="link-btn"
                    onClick={() => setMapModalOpen(true)}
                  >
                    Abrir mapa
                  </button>
                )}
              </div>

              <div className="ump">
                {local_umps.map((loc) => (
                  <div key={loc.id} className="ump-row">
                    <div>
                      <strong>{loc.name}</strong>
                      {loc.church_name && <span>{loc.church_name}</span>}
                    </div>
                    <button
                      type="button"
                      className="link-btn"
                      onClick={() => setSelectedLocal(loc)}
                    >
                      Ver
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </section>
        )}
      </main>

      {/* 9. Rodapé */}
      <footer className="foot">
        <div className="w">
          <div className="foot-moto">
            <h2>{societyMotto.title}</h2>
            <p>{societyMotto.motto}</p>
          </div>

          <div className="foot-meta">
            {(site.instagram_url || contactLink) && (
              <div className="foot-links">
                {site.instagram_url && (
                  <a
                    href={site.instagram_url}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Instagram
                  </a>
                )}
                {site.instagram_url && contactLink && <span aria-hidden="true">·</span>}
                {contactLink && (
                  <a
                    href={contactLink.href}
                    target={contactLink.href.startsWith('http') ? '_blank' : undefined}
                    rel={contactLink.href.startsWith('http') ? 'noopener noreferrer' : undefined}
                  >
                    {contactLink.label}
                  </a>
                )}
              </div>
            )}
            {presbyteryLabel && <div>{presbyteryLabel} · IPB</div>}
          </div>
        </div>
      </footer>

      {/* Modal: História completa */}
      {historyModalOpen && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-history-title"
          onClick={() => setHistoryModalOpen(false)}
        >
          <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 id="modal-history-title">Nossa história</h3>
              <button
                type="button"
                className="modal-close"
                aria-label="Fechar história"
                onClick={() => setHistoryModalOpen(false)}
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="modal-body space-y-4 text-[#525D7A]">
              {historyParagraphs.map((paragraph, idx) => (
                <p key={idx}>{renderMarkdownInline(paragraph)}</p>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Modal: Todas as fotos */}
      {allPhotosModalOpen && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-photos-title"
          onClick={() => setAllPhotosModalOpen(false)}
        >
          <div className="modal-panel modal-wide" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 id="modal-photos-title">Momentos marcantes ({photos.length})</h3>
              <button
                type="button"
                className="modal-close"
                aria-label="Fechar galeria"
                onClick={() => setAllPhotosModalOpen(false)}
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="modal-body">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {photos.map((photo, index) => (
                  <button
                    key={photo.id}
                    type="button"
                    className="gal-item aspect-[4/3]"
                    onClick={() => setLightboxPhoto(photo)}
                    aria-label={photo.caption || `Ampliar foto ${index + 1}`}
                  >
                    <img
                      src={photo.url}
                      alt={photo.caption || `Momento da ${federation.name} (${index + 1})`}
                      loading="lazy"
                    />
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Mapa das UMPs locais */}
      {mapModalOpen && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-map-title"
          onClick={() => setMapModalOpen(false)}
        >
          <div className="modal-panel modal-wide" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 id="modal-map-title">Mapa das {societyPlural} locais</h3>
              <button
                type="button"
                className="modal-close"
                aria-label="Fechar mapa"
                onClick={() => setMapModalOpen(false)}
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="modal-body">
              <LocalsMap locals={local_umps} />
            </div>
          </div>
        </div>
      )}

      {/* Modal: Detalhes da UMP Local */}
      {selectedLocal && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-local-title"
          onClick={() => setSelectedLocal(null)}
        >
          <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h3 id="modal-local-title">{selectedLocal.name}</h3>
                {selectedLocal.church_name && (
                  <p className="mt-1 text-sm text-[#525D7A]">{selectedLocal.church_name}</p>
                )}
              </div>
              <button
                type="button"
                className="modal-close"
                aria-label="Fechar detalhes"
                onClick={() => setSelectedLocal(null)}
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="modal-body space-y-5">
              {(selectedLocalAddress || selectedLocalLeader || (selectedLocal.latitude != null && selectedLocal.longitude != null)) && (
                <div className="space-y-2 border-b border-[#E8EAF2] pb-4 text-[15px] text-[#525D7A]">
                  {selectedLocalAddress && (
                    <div className="flex items-start gap-2">
                      <MapPin className="mt-1 h-4 w-4 shrink-0 text-[#1E3A9F]" />
                      <span>{selectedLocalAddress}</span>
                    </div>
                  )}
                  {selectedLocalLeader && (
                    <div>
                      <strong className="text-[#111936]">{selectedLocalLeader.label}:</strong>{' '}
                      {selectedLocalLeader.name}
                    </div>
                  )}
                  {selectedLocal.latitude != null && selectedLocal.longitude != null && (
                    <div className="pt-1">
                      <a
                        href={`https://www.google.com/maps?q=${selectedLocal.latitude},${selectedLocal.longitude}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 text-[15px]"
                      >
                        <span>Abrir localização no Google Maps</span>
                        <ExternalLink className="h-4 w-4" />
                      </a>
                    </div>
                  )}
                </div>
              )}

              <div>
                <div className="mb-3 text-sm font-bold text-[#101C4E]">
                  Diretoria {fiscal_year}
                </div>
                {selectedLocal.board.length === 0 ? (
                  <p className="text-[15px] text-[#525D7A]">
                    Diretoria de {fiscal_year} ainda não cadastrada para esta sociedade.
                  </p>
                ) : (
                  <div className="divide-y divide-[#E8EAF2]">
                    {selectedLocal.board.map((b) => (
                      <div key={b.id} className="py-2.5">
                        <div className="text-xs font-semibold text-[#525D7A]">{b.role_label}</div>
                        <div className="font-bold text-[#111936]">{b.member_name}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Lightbox Foto */}
      {lightboxPhoto && (
        <div
          className="modal-backdrop"
          style={{ background: 'rgba(17, 25, 54, 0.88)', zIndex: 60 }}
          role="dialog"
          aria-modal="true"
          aria-label="Visualização da foto"
          onClick={() => setLightboxPhoto(null)}
        >
          <div className="relative max-w-4xl" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => setLightboxPhoto(null)}
              aria-label="Fechar foto"
              className="absolute -top-11 right-0 inline-flex h-9 w-9 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25"
            >
              <X className="h-5 w-5" />
            </button>
            <img
              src={lightboxPhoto.url}
              alt={lightboxPhoto.caption || `Foto da ${federation.name}`}
              className="max-h-[82vh] max-w-full rounded-[12px] object-contain"
            />
            {lightboxPhoto.caption && (
              <p className="mt-3 text-center text-sm font-semibold text-white">
                {lightboxPhoto.caption}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
