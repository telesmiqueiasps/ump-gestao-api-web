import { useState, useRef, useEffect } from 'react'
import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { useQuery, useMutation } from '@tanstack/react-query'
import {
  LayoutDashboard,
  User,
  Wallet,
  Users,
  ShieldCheck,
  Building2,
  FileText,
  Award,
  BarChart3,
  Bell,
  Calendar,
  PenTool,
  Vote,
  Landmark,
  Menu,
  X,
  LogOut,
  Settings,
  ArrowRightLeft,
  CheckCircle2,
  Loader2,
  UserCog,
  Globe,
  Smartphone,
} from 'lucide-react'
import { api } from '../lib/api'
import { useAuth } from '../contexts/AuthContext'
import { Avatar } from './Avatar'
import { getRoleLabel } from '../lib/format'
import type { LoginResponse, OrgType } from '../types/auth'

interface MyOrgItem {
  user_id: string
  organization_id: string
  org_name: string
  organization_type: OrgType
  role: string
}

interface NavItem {
  id: string
  label: string
  to: string
  icon: React.ComponentType<{ className?: string }>
  group: 'gestao' | 'atividades' | 'conta'
  fedOnly?: boolean
}

const NAV_ITEMS: NavItem[] = [
  // Gestão
  { id: 'dashboard', label: 'Início', to: '/', icon: LayoutDashboard, group: 'gestao' },
  { id: 'finances', label: 'Financeiro', to: '/finances', icon: Wallet, group: 'gestao' },
  { id: 'members', label: 'Sócios', to: '/members', icon: Users, group: 'gestao' },
  { id: 'board', label: 'Diretoria', to: '/board', icon: ShieldCheck, group: 'gestao' },
  { id: 'users', label: 'Usuários', to: '/users', icon: UserCog, group: 'gestao', fedOnly: true },
  {
    id: 'local-umps',
    label: 'UMPs Locais',
    to: '/local-umps',
    icon: Building2,
    group: 'gestao',
    fedOnly: true,
  },
  // Atividades
  { id: 'secretary', label: 'Secretaria', to: '/secretary', icon: FileText, group: 'atividades' },
  { id: 'president', label: 'Presidência', to: '/president', icon: Award, group: 'atividades' },
  {
    id: 'ump-statistics',
    label: 'Estatísticas',
    to: '/statistics',
    icon: BarChart3,
    group: 'atividades',
  },
  { id: 'calendar', label: 'Calendário', to: '/calendar', icon: Calendar, group: 'atividades' },
  { id: 'notices', label: 'Avisos', to: '/notices', icon: Bell, group: 'atividades' },
  { id: 'eleicoes', label: 'Eleições', to: '/eleicoes', icon: Vote, group: 'atividades' },
  { id: 'site', label: 'Site', to: '/site', icon: Globe, group: 'atividades', fedOnly: true },
  // Minha conta
  { id: 'congressos', label: 'Congressos', to: '/congressos', icon: Landmark, group: 'conta' },
  { id: 'signature', label: 'Assinatura', to: '/signature', icon: PenTool, group: 'conta' },
  { id: 'profile', label: 'Perfil', to: '/profile', icon: User, group: 'conta' },
]

const GROUP_LABELS: Record<NavItem['group'], string> = {
  gestao: 'Gestão',
  atividades: 'Atividades',
  conta: 'Minha conta',
}

const PWA_V2_NOTICE_KEY = 'siges_pwa_v2_icon_notice_dismissed'

function isStandalonePwa(): boolean {
  if (typeof window === 'undefined') return false
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone === true
  )
}

export function AppShell() {
  const { user, org, isFederation, isAdmin, canAccessPage, completeLogin, logout } = useAuth()
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [orgMenuOpen, setOrgMenuOpen] = useState(false)
  const [showPwaUpdateNotice, setShowPwaUpdateNotice] = useState(() => {
    if (!isStandalonePwa()) return false
    try {
      return localStorage.getItem(PWA_V2_NOTICE_KEY) !== '1'
    } catch {
      return false
    }
  })
  const orgMenuRef = useRef<HTMLDivElement | null>(null)
  const navigate = useNavigate()

  const dismissPwaNotice = () => {
    setShowPwaUpdateNotice(false)
    try {
      localStorage.setItem(PWA_V2_NOTICE_KEY, '1')
    } catch {
      // ignora indisponibilidade de storage
    }
  }

  const { data: myOrgs = [] } = useQuery<MyOrgItem[]>({
    queryKey: ['my-organizations', user?.id],
    queryFn: () => api.get<MyOrgItem[]>('/api/users/my-organizations'),
    enabled: !!user?.id,
    staleTime: 5 * 60 * 1000,
  })

  const switchOrgMutation = useMutation({
    mutationFn: (targetUserId: string) =>
      api.post<LoginResponse>('/api/auth/login/select-org', { user_id: targetUserId }),
    onSuccess: (data) => {
      completeLogin(data)
      setOrgMenuOpen(false)
      navigate('/', { replace: true })
    },
  })

  useEffect(() => {
    if (!orgMenuOpen) return
    const handleClickOutside = (e: MouseEvent) => {
      if (orgMenuRef.current && !orgMenuRef.current.contains(e.target as Node)) {
        setOrgMenuOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [orgMenuOpen])

  const currentYear = new Date().getFullYear()
  const societyType = org?.society_type || 'UMP'

  const visibleItems = NAV_ITEMS.filter((item) => {
    if (item.fedOnly && !isFederation) return false
    return canAccessPage(item.id)
  }).map((item) => {
    if (item.id === 'members' && isFederation) return { ...item, label: 'Delegados' }
    if (item.id === 'local-umps') return { ...item, label: `${societyType}s Locais` }
    if (item.id === 'congressos' && !isFederation) return { ...item, label: 'Credencial' }
    return item
  })

  const groupedItems = (['gestao', 'atividades', 'conta'] as const)
    .map((group) => ({
      group,
      label: GROUP_LABELS[group],
      items: visibleItems.filter((i) => i.group === group),
    }))
    .filter((g) => g.items.length > 0)

  const handleLogout = () => {
    logout()
    navigate('/login', { replace: true })
  }

  return (
    <div className="flex h-[100dvh] w-full overflow-hidden bg-[#F5F6FA]">
      {/* Backdrop Mobile */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-[#111936]/50 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar Azul-Marinho Fixa (248px) */}
      <aside
        className={`safe-top safe-bottom fixed inset-y-0 left-0 z-40 flex h-full w-[248px] shrink-0 flex-col bg-[#101C4E] text-white transition-transform duration-200 lg:static lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-16 shrink-0 items-center justify-between border-b border-white/10 px-4">
          <div className="flex min-w-0 items-center gap-3">
            <img
              src="/logo/simbolo.svg"
              alt="SIGES POPB"
              className="h-11 w-11 shrink-0 object-contain"
            />
            <span className="truncate text-base font-bold tracking-wide text-white">
              SIGES POPB
            </span>
          </div>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="rounded-lg p-1.5 text-[#C9D2F2] hover:bg-white/10 hover:text-white lg:hidden"
            aria-label="Fechar menu"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="scroll-touch flex-1 space-y-5 overflow-y-auto px-3 py-4">
          {groupedItems.map((section) => (
            <div key={section.group}>
              <div className="mb-1.5 px-3 text-[11px] font-bold uppercase tracking-wider text-[#C9D2F2]/70">
                {section.label}
              </div>
              <div className="space-y-0.5">
                {section.items.map((item) => {
                  const Icon = item.icon
                  return (
                    <NavLink
                      key={item.id}
                      to={item.to}
                      end={item.to === '/'}
                      onClick={() => setSidebarOpen(false)}
                      className={({ isActive }) =>
                        `relative flex items-center gap-3 rounded-[10px] px-3 py-2.5 text-[15px] font-semibold transition-colors ${
                          isActive
                            ? 'bg-[#1B2A68] text-white before:absolute before:top-2 before:bottom-2 before:left-0 before:w-1 before:rounded-r before:bg-[#E8A33D]'
                            : 'text-[#C9D2F2] hover:bg-white/5 hover:text-white'
                        }`
                      }
                    >
                      <Icon className="h-[18px] w-[18px] shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </NavLink>
                  )
                })}
              </div>
            </div>
          ))}

          {isAdmin && (
            <div className="border-t border-white/10 pt-3">
              <NavLink
                to="/admin"
                onClick={() => setSidebarOpen(false)}
                className={({ isActive }) =>
                  `relative flex items-center gap-3 rounded-[10px] px-3 py-2.5 text-[15px] font-semibold transition-colors ${
                    isActive
                      ? 'bg-[#1B2A68] text-[#F5C679] before:absolute before:top-2 before:bottom-2 before:left-0 before:w-1 before:rounded-r before:bg-[#E8A33D]'
                      : 'text-[#F5C679] hover:bg-white/5'
                  }`
                }
              >
                <Settings className="h-[18px] w-[18px] shrink-0" />
                <span className="truncate">Admin</span>
              </NavLink>
            </div>
          )}
        </nav>

        <div className="border-t border-white/10 px-4 py-3 text-xs text-[#C9D2F2]/70">
          SIGES POPB • {currentYear}
        </div>
      </aside>

      {/* Área Principal (Header fixo + Conteúdo com rolagem isolada + Barra Inferior Mobile) */}
      <div className="flex h-full min-w-0 flex-1 flex-col overflow-hidden">
        {/* Topo Branco Fixo */}
        <header className="safe-top z-20 shrink-0 border-b border-[#E1E4EF] bg-white">
          <div className="flex h-16 items-center justify-between px-4 lg:px-6">
            <div className="flex min-w-0 items-center gap-3">
              <img
                src="/logo/simbolo.svg"
                alt="SIGES POPB"
                className="h-10 w-10 shrink-0 lg:hidden"
              />
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="truncate text-[15px] font-bold text-[#111936] sm:text-base">
                    {org?.name || 'Carregando...'}
                  </span>
                  <span className="hidden rounded-full border border-[#E1E4EF] bg-[#F5F6FA] px-2.5 py-0.5 text-xs font-semibold text-[#525D7A] sm:inline-block">
                    Exercício {currentYear}
                  </span>
                </div>
                <div className="truncate text-xs text-[#525D7A]">
                  {isFederation ? `Federação ${societyType}` : `${societyType} Local`}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 sm:gap-3">
              {myOrgs.length > 1 && (
                <div ref={orgMenuRef} className="relative">
                  <button
                    type="button"
                    onClick={() => setOrgMenuOpen((prev) => !prev)}
                    title="Trocar de organização"
                    aria-label="Trocar de organização"
                    className={`inline-flex h-9 items-center gap-1.5 rounded-[10px] border px-2.5 text-xs font-bold transition-colors ${
                      orgMenuOpen
                        ? 'border-[#1E3A9F] bg-[#1E3A9F] text-white'
                        : 'border-[#E1E4EF] bg-white text-[#111936] hover:border-[#1E3A9F] hover:text-[#1E3A9F]'
                    }`}
                  >
                    {switchOrgMutation.isPending ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <ArrowRightLeft className="h-4 w-4" />
                    )}
                    <span className="hidden md:inline">Trocar</span>
                  </button>

                  {orgMenuOpen && (
                    <div className="fixed inset-x-4 top-[calc(4rem+env(safe-area-inset-top)+0.5rem)] z-50 overflow-hidden rounded-[14px] border border-[#E1E4EF] bg-white shadow-lg sm:absolute sm:inset-x-auto sm:top-auto sm:right-0 sm:mt-2 sm:w-72">
                      <div className="border-b border-[#E1E4EF] bg-[#F5F6FA] px-3.5 py-2.5 text-[11px] font-bold uppercase tracking-wider text-[#525D7A]">
                        Trocar de Organização
                      </div>
                      <div className="max-h-72 divide-y divide-[#E1E4EF] overflow-y-auto">
                        {myOrgs.map((o) => {
                          const isCurrent = o.organization_id === user?.organization_id
                          return (
                            <button
                              key={o.user_id}
                              type="button"
                              disabled={isCurrent || switchOrgMutation.isPending}
                              onClick={() => switchOrgMutation.mutate(o.user_id)}
                              className={`flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left text-sm transition ${
                                isCurrent
                                  ? 'bg-[#1E3A9F]/5 font-semibold text-[#101C4E]'
                                  : 'bg-white text-[#111936] hover:bg-[#F5F6FA]'
                              }`}
                            >
                              <div className="flex min-w-0 items-center gap-2.5">
                                <Building2 className="h-4 w-4 shrink-0 text-[#525D7A]" />
                                <div className="min-w-0">
                                  <div className="truncate text-xs font-bold">{o.org_name}</div>
                                  <div className="truncate text-[11px] text-[#525D7A]">
                                    {getRoleLabel(o.role)}
                                  </div>
                                </div>
                              </div>
                              {isCurrent && (
                                <CheckCircle2 className="h-4 w-4 shrink-0 text-[#1E3A9F]" />
                              )}
                            </button>
                          )
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}

              <div className="hidden text-right sm:block">
                <div className="text-sm font-semibold text-[#111936]">{user?.full_name}</div>
                <div className="text-xs text-[#525D7A]">
                  {user?.roles?.[0] ? getRoleLabel(user.roles[0]) : 'Membro'}
                </div>
              </div>
              <Avatar name={user?.full_name || 'U'} size="sm" />
              <button
                type="button"
                onClick={handleLogout}
                title="Sair"
                aria-label="Sair"
                className="inline-flex h-9 w-9 items-center justify-center rounded-[10px] border border-[#E1E4EF] bg-white text-[#525D7A] transition-colors hover:border-[#A81C43]/40 hover:bg-[#A81C43]/5 hover:text-[#A81C43]"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          </div>
        </header>

        {/* Área de Rolagem Independente */}
        <div className="scroll-touch flex-1 overflow-x-hidden overflow-y-auto overscroll-contain">
          <main className="mx-auto w-full max-w-6xl min-w-0 p-4 pb-8 lg:p-6">
            {showPwaUpdateNotice && (
              <div className="mb-4 flex items-start justify-between gap-3 rounded-[14px] border border-[#E8A33D]/50 bg-[#101C4E] px-4 py-3 text-white">
                <div className="flex items-start gap-2.5">
                  <Smartphone className="mt-0.5 h-4 w-4 shrink-0 text-[#E8A33D]" />
                  <div className="text-xs leading-relaxed text-[#E9ECF6]">
                    <strong className="font-bold text-white">Nova versão do SIGES instalada!</strong>{' '}
                    Para atualizar o ícone e a tela inicial do aplicativo no celular (especialmente
                    no iPhone), remova o atalho antigo da tela inicial e adicione novamente pelo
                    navegador.
                  </div>
                </div>
                <button
                  type="button"
                  onClick={dismissPwaNotice}
                  aria-label="Dispensar aviso"
                  className="shrink-0 rounded-lg p-1 text-[#C9D2F2] hover:bg-white/10 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            )}
            <Outlet />
          </main>
        </div>

        {/* Barra Inferior Mobile PWA (Início, Financeiro, Sócios/Delegados, Menu) */}
        <nav
          aria-label="Navegação rápida"
          className="safe-bottom z-20 shrink-0 border-t border-[#E1E4EF] bg-white lg:hidden"
        >
          <div className="grid h-16 grid-cols-4">
            <NavLink
              to="/"
              end
              className={({ isActive }) =>
                `flex flex-col items-center justify-center gap-1 text-[11px] font-semibold transition-colors ${
                  isActive ? 'text-[#1E3A9F]' : 'text-[#525D7A]'
                }`
              }
            >
              <LayoutDashboard className="h-5 w-5" />
              <span>Início</span>
            </NavLink>

            <NavLink
              to="/finances"
              className={({ isActive }) =>
                `flex flex-col items-center justify-center gap-1 text-[11px] font-semibold transition-colors ${
                  isActive ? 'text-[#1E3A9F]' : 'text-[#525D7A]'
                }`
              }
            >
              <Wallet className="h-5 w-5" />
              <span>Financeiro</span>
            </NavLink>

            <NavLink
              to="/members"
              className={({ isActive }) =>
                `flex flex-col items-center justify-center gap-1 text-[11px] font-semibold transition-colors ${
                  isActive ? 'text-[#1E3A9F]' : 'text-[#525D7A]'
                }`
              }
            >
              <Users className="h-5 w-5" />
              <span>{isFederation ? 'Delegados' : 'Sócios'}</span>
            </NavLink>

            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="flex flex-col items-center justify-center gap-1 text-[11px] font-semibold text-[#525D7A] hover:text-[#1E3A9F]"
            >
              <Menu className="h-5 w-5" />
              <span>Menu</span>
            </button>
          </div>
        </nav>
      </div>
    </div>
  )
}
