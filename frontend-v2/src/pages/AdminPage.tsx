import { useState, type FormEvent } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  ShieldAlert,
  Search,
  KeyRound,
  UserCheck,
  UserX,
  Sliders,
  Unlock,
  Building2,
  Plus,
  X,
  Loader2,
  Save,
  RotateCcw,
} from 'lucide-react'
import { api } from '../lib/api'
import { useAuth } from '../contexts/AuthContext'
import { getRoleLabel } from '../lib/format'

interface AdminUser {
  id: string
  full_name: string
  email: string
  organization_id: string
  organization_type: string
  org_name: string
  is_active: boolean
  roles: string[]
  has_custom_permissions?: boolean
}

interface AdminOrgOption {
  id: string
  name: string
  presbytery_name?: string | null
  federation_name?: string | null
  is_active?: boolean
}

interface OrgPeriodsResponse {
  org_id: string
  org_name: string
  org_type: string
  financial_periods: {
    id: string
    fiscal_year: number
    is_closed: boolean
    is_congress_closed: boolean
    is_locked: boolean
  }[]
  activity_reports: {
    id: string
    fiscal_year: number
    status: string
  }[]
  statistic_reports: {
    id: string
    fiscal_year: number
    status: string
    published_at?: string | null
  }[]
}

interface TabMeta {
  id: string
  name?: string
  label?: string
  description?: string
}

interface RolePermRow {
  role: string
  role_label: string
  is_custom: boolean
  allowed_pages: string[]
  default_pages: string[]
}

interface UserPermResponse {
  user_id: string
  full_name: string
  email: string
  has_custom_permissions: boolean
  custom_permissions?: Record<string, boolean> | null
  effective_permissions: Record<string, boolean>
  available_tabs: TabMeta[]
}

export function AdminPage() {
  const { isAdmin } = useAuth()
  const queryClient = useQueryClient()

  const [tab, setTab] = useState<'users' | 'reopen' | 'roles' | 'federations'>('users')
  const [userSearch, setUserSearch] = useState('')
  const [selectedOrgId, setSelectedOrgId] = useState('')
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null)

  // Modal permissões individuais
  const [permUserId, setPermUserId] = useState<string | null>(null)
  const [draftUserPerms, setDraftUserPerms] = useState<Record<string, boolean>>({})

  // Modal nova federação
  const [newFedOpen, setNewFedOpen] = useState(false)
  const [fedName, setFedName] = useState('')
  const [fedPresbytery, setFedPresbytery] = useState('')
  const [fedPresName, setFedPresName] = useState('')
  const [fedPresEmail, setFedPresEmail] = useState('')
  const [fedPresPassword, setFedPresPassword] = useState('')

  const { data: users = [], isLoading: loadingUsers } = useQuery<AdminUser[]>({
    queryKey: ['admin-users', userSearch],
    queryFn: () =>
      api.get<AdminUser[]>(
        userSearch.trim()
          ? `/api/admin/users?search=${encodeURIComponent(userSearch.trim())}`
          : '/api/admin/users',
      ),
    enabled: isAdmin && tab === 'users',
  })

  const { data: federations = [] } = useQuery<AdminOrgOption[]>({
    queryKey: ['admin-federations'],
    queryFn: () => api.get<AdminOrgOption[]>('/api/admin/federations'),
    enabled: isAdmin && (tab === 'reopen' || tab === 'federations'),
  })

  const { data: localUmps = [] } = useQuery<AdminOrgOption[]>({
    queryKey: ['admin-local-umps'],
    queryFn: () => api.get<AdminOrgOption[]>('/api/admin/local-umps'),
    enabled: isAdmin && tab === 'reopen',
  })

  const { data: orgPeriods, isLoading: loadingPeriods } = useQuery<OrgPeriodsResponse>({
    queryKey: ['admin-org-periods', selectedOrgId],
    queryFn: () => api.get<OrgPeriodsResponse>(`/api/admin/organizations/${selectedOrgId}/periods`),
    enabled: isAdmin && tab === 'reopen' && !!selectedOrgId,
  })

  const { data: rolesData, isLoading: loadingRoles } = useQuery<{
    roles: RolePermRow[]
    available_tabs: TabMeta[]
  }>({
    queryKey: ['admin-roles-perms'],
    queryFn: () => api.get('/api/admin/roles/permissions'),
    enabled: isAdmin && tab === 'roles',
  })

  const { data: userPermData, isLoading: loadingUserPerm } = useQuery<UserPermResponse>({
    queryKey: ['admin-user-perm', permUserId],
    queryFn: async () => {
      const res = await api.get<UserPermResponse>(`/api/admin/users/${permUserId}/permissions`)
      setDraftUserPerms(res.effective_permissions || {})
      return res
    },
    enabled: isAdmin && !!permUserId,
  })

  const resetPassMutation = useMutation({
    mutationFn: (userId: string) =>
      api.post<{ temp_password?: string; detail?: string }>(
        `/api/admin/users/${userId}/reset-password`,
        {},
      ),
    onSuccess: (res) => {
      setMsg({
        type: 'ok',
        text: res.temp_password
          ? `Senha redefinida! Nova senha temporária: ${res.temp_password}`
          : res.detail || 'Senha redefinida com sucesso!',
      })
    },
    onError: (err: Error) => setMsg({ type: 'err', text: err.message }),
  })

  const toggleActiveMutation = useMutation({
    mutationFn: (userId: string) => api.post(`/api/admin/users/${userId}/toggle-active`, {}),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-users'] })
      setMsg({ type: 'ok', text: 'Status do usuário atualizado.' })
    },
    onError: (err: Error) => setMsg({ type: 'err', text: err.message }),
  })

  const saveUserPermMutation = useMutation({
    mutationFn: (customPerms: Record<string, boolean> | null) =>
      api.put(`/api/admin/users/${permUserId}/permissions`, {
        custom_permissions: customPerms,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-users'] })
      setPermUserId(null)
      setMsg({ type: 'ok', text: 'Permissões do usuário atualizadas!' })
    },
    onError: (err: Error) => setMsg({ type: 'err', text: err.message }),
  })

  const reopenMutation = useMutation({
    mutationFn: (path: string) => api.post(path, {}),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-org-periods', selectedOrgId] })
      setMsg({ type: 'ok', text: 'Documento/período reaberto com sucesso!' })
    },
    onError: (err: Error) => setMsg({ type: 'err', text: err.message }),
  })

  const saveRolePermMutation = useMutation({
    mutationFn: ({ role, allowed }: { role: string; allowed: string[] }) =>
      api.put(`/api/admin/roles/${role}/permissions`, { allowed_pages: allowed }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-roles-perms'] })
      setMsg({ type: 'ok', text: 'Permissões do cargo salvas!' })
    },
    onError: (err: Error) => setMsg({ type: 'err', text: err.message }),
  })

  const createFedMutation = useMutation({
    mutationFn: () =>
      api.post('/api/admin/federations', {
        name: fedName.trim(),
        presbytery_name: fedPresbytery.trim() || null,
        president_name: fedPresName.trim(),
        president_email: fedPresEmail.trim(),
        president_password: fedPresPassword || undefined,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-federations'] })
      setNewFedOpen(false)
      setFedName('')
      setFedPresbytery('')
      setFedPresName('')
      setFedPresEmail('')
      setFedPresPassword('')
      setMsg({ type: 'ok', text: 'Federação criada com sucesso!' })
    },
    onError: (err: Error) => setMsg({ type: 'err', text: err.message }),
  })

  if (!isAdmin) {
    return (
      <div className="rounded-[16px] border border-[#E1E4EF] bg-white p-10 text-center">
        <ShieldAlert className="mx-auto mb-3 h-10 w-10 text-[#A81C43]" />
        <h1 className="font-title text-2xl font-bold text-[#111936]">Acesso Restrito</h1>
        <p className="mt-1 text-sm text-[#525D7A]">
          Esta área é exclusiva da administração da plataforma SIGES POPB.
        </p>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-title text-[30px] leading-tight font-bold text-[#111936] sm:text-[34px]">
            Painel Administrativo
          </h1>
          <p className="mt-1 text-sm text-[#525D7A]">
            Gestão global de usuários, permissões, federações e reabertura de relatórios.
          </p>
        </div>

        <div className="inline-flex flex-wrap rounded-[10px] border border-[#E1E4EF] bg-white p-1 text-xs font-bold">
          {(
            [
              { id: 'users', label: 'Usuários' },
              { id: 'reopen', label: 'Reabrir / Despublicar' },
              { id: 'roles', label: 'Permissões por Cargo' },
              { id: 'federations', label: 'Federações' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`rounded-[8px] px-3 py-1.5 transition ${
                tab === t.id ? 'bg-[#101C4E] text-white' : 'text-[#525D7A] hover:bg-[#F5F6FA]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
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

      {/* ABA 1: USUÁRIOS */}
      {tab === 'users' && (
        <div className="space-y-4">
          <div className="relative max-w-md">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#525D7A]" />
            <input
              type="text"
              value={userSearch}
              onChange={(e) => setUserSearch(e.target.value)}
              placeholder="Buscar usuário por nome ou e-mail..."
              className="h-[44px] w-full rounded-[10px] border border-[#7D88A8] bg-white pr-3 pl-10 text-sm text-[#111936]"
            />
          </div>

          {loadingUsers ? (
            <div className="flex justify-center py-12">
              <Loader2 className="h-6 w-6 animate-spin text-[#1E3A9F]" />
            </div>
          ) : (
            <div className="overflow-hidden rounded-[16px] border border-[#E1E4EF] bg-white">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-[#E1E4EF] bg-[#F5F6FA] text-xs font-bold uppercase text-[#525D7A]">
                    <tr>
                      <th className="px-4 py-3">Usuário</th>
                      <th className="px-4 py-3">Organização / Cargo</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E1E4EF]">
                    {users.map((u) => (
                      <tr key={u.id} className="hover:bg-[#F5F6FA]/60">
                        <td className="px-4 py-3">
                          <div className="font-semibold text-[#111936]">{u.full_name}</div>
                          <div className="text-xs text-[#525D7A]">{u.email}</div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="text-xs font-semibold text-[#111936]">{u.org_name}</div>
                          <div className="text-xs text-[#525D7A]">
                            {(u.roles || []).map(getRoleLabel).join(', ') || 'Sem cargo'}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                              u.is_active
                                ? 'bg-[#0B6E4C]/10 text-[#0B6E4C]'
                                : 'bg-[#A81C43]/10 text-[#A81C43]'
                            }`}
                          >
                            {u.is_active ? 'Ativo' : 'Inativo'}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setPermUserId(u.id)}
                              className="inline-flex items-center gap-1 rounded-lg border border-[#E1E4EF] px-2.5 py-1 text-xs font-semibold text-[#111936] hover:bg-[#F5F6FA]"
                              title="Permissões"
                            >
                              <Sliders className="h-3.5 w-3.5 text-[#1E3A9F]" />
                              <span>Abas</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                if (window.confirm(`Resetar a senha de ${u.full_name}?`)) {
                                  resetPassMutation.mutate(u.id)
                                }
                              }}
                              className="inline-flex items-center gap-1 rounded-lg border border-[#E1E4EF] px-2.5 py-1 text-xs font-semibold text-[#111936] hover:bg-[#F5F6FA]"
                              title="Resetar senha"
                            >
                              <KeyRound className="h-3.5 w-3.5 text-[#8A5200]" />
                              <span>Senha</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => toggleActiveMutation.mutate(u.id)}
                              className="rounded-lg border border-[#E1E4EF] p-1.5 text-[#525D7A] hover:bg-[#F5F6FA]"
                              title={u.is_active ? 'Desativar' : 'Ativar'}
                            >
                              {u.is_active ? (
                                <UserX className="h-3.5 w-3.5 text-[#A81C43]" />
                              ) : (
                                <UserCheck className="h-3.5 w-3.5 text-[#0B6E4C]" />
                              )}
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ABA 2: REABRIR PERÍODOS E DESPUBLICAR RELATÓRIOS */}
      {tab === 'reopen' && (
        <div className="space-y-5">
          <div className="rounded-[16px] border border-[#E1E4EF] bg-white p-5">
            <label className="mb-1.5 block text-xs font-bold uppercase text-[#525D7A]">
              Selecione a Organização (Federação ou Sociedade Local)
            </label>
            <select
              value={selectedOrgId}
              onChange={(e) => setSelectedOrgId(e.target.value)}
              className="h-[44px] w-full max-w-lg rounded-[10px] border border-[#7D88A8] bg-white px-3 text-sm text-[#111936]"
            >
              <option value="">Selecione...</option>
              <optgroup label="Federações">
                {federations.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </optgroup>
              <optgroup label="Sociedades Locais">
                {localUmps.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name}
                  </option>
                ))}
              </optgroup>
            </select>
          </div>

          {selectedOrgId && (
            loadingPeriods || !orgPeriods ? (
              <div className="flex justify-center py-10">
                <Loader2 className="h-6 w-6 animate-spin text-[#1E3A9F]" />
              </div>
            ) : (
              <div className="grid gap-4 lg:grid-cols-3">
                {/* Períodos Financeiros */}
                <div className="rounded-[16px] border border-[#E1E4EF] bg-white p-5">
                  <h3 className="mb-3 text-sm font-bold text-[#111936]">Períodos Financeiros</h3>
                  {orgPeriods.financial_periods.length === 0 ? (
                    <p className="text-xs text-[#525D7A]">Nenhum período encontrado.</p>
                  ) : (
                    <div className="space-y-2">
                      {orgPeriods.financial_periods.map((p) => (
                        <div
                          key={p.id}
                          className="flex items-center justify-between rounded-[10px] border border-[#E1E4EF] px-3 py-2.5 text-xs"
                        >
                          <div>
                            <div className="font-bold text-[#111936]">Ano {p.fiscal_year}</div>
                            <div className="text-[#525D7A]">
                              {p.is_closed
                                ? 'Encerrado'
                                : p.is_congress_closed
                                  ? 'Fechado p/ Congresso'
                                  : p.is_locked
                                    ? 'Bloqueado (Assinado)'
                                    : 'Aberto'}
                            </div>
                          </div>
                          {(p.is_closed || p.is_congress_closed || p.is_locked) && (
                            <button
                              type="button"
                              onClick={() => {
                                if (window.confirm(`Reabrir o período financeiro ${p.fiscal_year}?`)) {
                                  reopenMutation.mutate(`/api/admin/financial-periods/${p.id}/reopen`)
                                }
                              }}
                              className="inline-flex items-center gap-1 rounded-lg bg-[#1E3A9F] px-2.5 py-1 font-semibold text-white hover:bg-[#1B2A68]"
                            >
                              <Unlock className="h-3 w-3" />
                              <span>Reabrir</span>
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Relatórios de Atividades */}
                <div className="rounded-[16px] border border-[#E1E4EF] bg-white p-5">
                  <h3 className="mb-3 text-sm font-bold text-[#111936]">Relatórios de Atividades</h3>
                  {orgPeriods.activity_reports.length === 0 ? (
                    <p className="text-xs text-[#525D7A]">Nenhum relatório encontrado.</p>
                  ) : (
                    <div className="space-y-2">
                      {orgPeriods.activity_reports.map((r) => (
                        <div
                          key={r.id}
                          className="flex items-center justify-between rounded-[10px] border border-[#E1E4EF] px-3 py-2.5 text-xs"
                        >
                          <div>
                            <div className="font-bold text-[#111936]">Ano {r.fiscal_year}</div>
                            <div className="text-[#525D7A]">{r.status}</div>
                          </div>
                          {r.status !== 'draft' && (
                            <button
                              type="button"
                              onClick={() => {
                                if (window.confirm(`Despublicar relatório de atividades ${r.fiscal_year}?`)) {
                                  reopenMutation.mutate(`/api/admin/activity-reports/${r.id}/reopen`)
                                }
                              }}
                              className="inline-flex items-center gap-1 rounded-lg bg-[#1E3A9F] px-2.5 py-1 font-semibold text-white hover:bg-[#1B2A68]"
                            >
                              <Unlock className="h-3 w-3" />
                              <span>Despublicar</span>
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Relatórios Estatísticos */}
                <div className="rounded-[16px] border border-[#E1E4EF] bg-white p-5">
                  <h3 className="mb-3 text-sm font-bold text-[#111936]">Relatórios Estatísticos</h3>
                  {orgPeriods.statistic_reports.length === 0 ? (
                    <p className="text-xs text-[#525D7A]">Nenhum relatório encontrado.</p>
                  ) : (
                    <div className="space-y-2">
                      {orgPeriods.statistic_reports.map((s) => (
                        <div
                          key={s.id}
                          className="flex items-center justify-between rounded-[10px] border border-[#E1E4EF] px-3 py-2.5 text-xs"
                        >
                          <div>
                            <div className="font-bold text-[#111936]">Ano {s.fiscal_year}</div>
                            <div className="text-[#525D7A]">{s.status}</div>
                          </div>
                          {s.status !== 'draft' && (
                            <button
                              type="button"
                              onClick={() => {
                                if (window.confirm(`Despublicar relatório estatístico ${s.fiscal_year}?`)) {
                                  reopenMutation.mutate(`/api/admin/ump-statistics/${s.id}/reopen`)
                                }
                              }}
                              className="inline-flex items-center gap-1 rounded-lg bg-[#1E3A9F] px-2.5 py-1 font-semibold text-white hover:bg-[#1B2A68]"
                            >
                              <Unlock className="h-3 w-3" />
                              <span>Despublicar</span>
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )
          )}
        </div>
      )}

      {/* ABA 3: PERMISSÕES POR CARGO */}
      {tab === 'roles' && (
        loadingRoles || !rolesData ? (
          <div className="flex justify-center py-12">
            <Loader2 className="h-6 w-6 animate-spin text-[#1E3A9F]" />
          </div>
        ) : (
          <div className="space-y-4">
            {rolesData.roles.map((roleRow) => (
              <RolePermissionCard
                key={roleRow.role}
                roleRow={roleRow}
                tabs={rolesData.available_tabs}
                saving={saveRolePermMutation.isPending}
                onSave={(allowed) => saveRolePermMutation.mutate({ role: roleRow.role, allowed })}
              />
            ))}
          </div>
        )
      )}

      {/* ABA 4: FEDERAÇÕES */}
      {tab === 'federations' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setNewFedOpen(true)}
              className="inline-flex h-[44px] items-center gap-1.5 rounded-[10px] bg-[#1E3A9F] px-4 text-sm font-bold text-white hover:bg-[#1B2A68]"
            >
              <Plus className="h-4 w-4" />
              <span>Nova Federação</span>
            </button>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {federations.map((f) => (
              <div key={f.id} className="rounded-[16px] border border-[#E1E4EF] bg-white p-5">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-[#101C4E] text-white">
                    <Building2 className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="font-bold text-[#111936]">{f.name}</div>
                    <div className="text-xs text-[#525D7A]">{f.presbytery_name || '—'}</div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Modal Permissões do Usuário */}
      {permUserId && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#111936]/50 p-4"
          onClick={() => setPermUserId(null)}
        >
          <div
            className="w-full max-w-lg rounded-[16px] bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-[#111936]">Permissões de Abas</h2>
                <p className="text-xs text-[#525D7A]">{userPermData?.full_name || '...'}</p>
              </div>
              <button type="button" onClick={() => setPermUserId(null)}>
                <X className="h-5 w-5 text-[#525D7A]" />
              </button>
            </div>

            {loadingUserPerm || !userPermData ? (
              <div className="flex justify-center py-8">
                <Loader2 className="h-6 w-6 animate-spin text-[#1E3A9F]" />
              </div>
            ) : (
              <>
                <div className="grid max-h-80 gap-2 overflow-y-auto sm:grid-cols-2">
                  {userPermData.available_tabs.map((t) => (
                    <label
                      key={t.id}
                      title={t.description || ''}
                      className="flex cursor-pointer items-start gap-2.5 rounded-[10px] border border-[#E1E4EF] px-3 py-2.5 text-sm text-[#111936] hover:bg-[#F5F6FA]"
                    >
                      <input
                        type="checkbox"
                        checked={!!draftUserPerms[t.id]}
                        onChange={(e) =>
                          setDraftUserPerms((prev) => ({ ...prev, [t.id]: e.target.checked }))
                        }
                        className="mt-0.5 h-4 w-4 shrink-0 rounded accent-[#1E3A9F]"
                      />
                      <div className="min-w-0">
                        <div className="font-semibold text-[#111936]">
                          {t.name || t.label || t.id}
                        </div>
                        {t.description && (
                          <div className="text-[11px] leading-snug text-[#525D7A]">
                            {t.description}
                          </div>
                        )}
                      </div>
                    </label>
                  ))}
                </div>
                <div className="mt-5 flex flex-wrap justify-between gap-2 border-t border-[#E1E4EF] pt-4">
                  <button
                    type="button"
                    onClick={() => saveUserPermMutation.mutate(null)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#525D7A] hover:text-[#111936]"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Restaurar padrão do cargo</span>
                  </button>
                  <button
                    type="button"
                    disabled={saveUserPermMutation.isPending}
                    onClick={() => saveUserPermMutation.mutate(draftUserPerms)}
                    className="inline-flex items-center gap-1.5 rounded-[10px] bg-[#1E3A9F] px-4 py-2 text-sm font-bold text-white"
                  >
                    <Save className="h-4 w-4" />
                    <span>Salvar</span>
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Modal Nova Federação */}
      {newFedOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#111936]/50 p-4"
          onClick={() => setNewFedOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-[16px] bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold text-[#111936]">Nova Federação</h2>
              <button type="button" onClick={() => setNewFedOpen(false)}>
                <X className="h-5 w-5 text-[#525D7A]" />
              </button>
            </div>
            <form
              onSubmit={(e: FormEvent) => {
                e.preventDefault()
                if (!fedName.trim() || !fedPresName.trim() || !fedPresEmail.trim()) return
                createFedMutation.mutate()
              }}
              className="space-y-3.5"
            >
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#525D7A]">
                  Nome da Federação
                </label>
                <input
                  type="text"
                  value={fedName}
                  onChange={(e) => setFedName(e.target.value)}
                  className="w-full rounded-[10px] border border-[#7D88A8] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#525D7A]">Presbitério</label>
                <input
                  type="text"
                  value={fedPresbytery}
                  onChange={(e) => setFedPresbytery(e.target.value)}
                  className="w-full rounded-[10px] border border-[#7D88A8] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#525D7A]">
                  Nome do(a) Presidente
                </label>
                <input
                  type="text"
                  value={fedPresName}
                  onChange={(e) => setFedPresName(e.target.value)}
                  className="w-full rounded-[10px] border border-[#7D88A8] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#525D7A]">
                  E-mail do(a) Presidente
                </label>
                <input
                  type="email"
                  value={fedPresEmail}
                  onChange={(e) => setFedPresEmail(e.target.value)}
                  className="w-full rounded-[10px] border border-[#7D88A8] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#525D7A]">
                  Senha Inicial <span className="font-normal">(opcional)</span>
                </label>
                <input
                  type="text"
                  value={fedPresPassword}
                  onChange={(e) => setFedPresPassword(e.target.value)}
                  className="w-full rounded-[10px] border border-[#7D88A8] px-3 py-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setNewFedOpen(false)}
                  className="rounded-[10px] border border-[#E1E4EF] px-4 py-2 text-sm font-semibold text-[#525D7A]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={createFedMutation.isPending}
                  className="rounded-[10px] bg-[#1E3A9F] px-4 py-2 text-sm font-bold text-white"
                >
                  Criar Federação
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}

function RolePermissionCard({
  roleRow,
  tabs,
  saving,
  onSave,
}: {
  roleRow: RolePermRow
  tabs: TabMeta[]
  saving: boolean
  onSave: (allowed: string[]) => void
}) {
  const [selected, setSelected] = useState<string[]>(roleRow.allowed_pages)

  return (
    <div className="rounded-[16px] border border-[#E1E4EF] bg-white p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="font-bold text-[#111936]">{roleRow.role_label}</div>
        <button
          type="button"
          disabled={saving}
          onClick={() => onSave(selected)}
          className="inline-flex items-center gap-1 rounded-[10px] bg-[#1E3A9F] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#1B2A68]"
        >
          <Save className="h-3.5 w-3.5" />
          <span>Salvar Cargo</span>
        </button>
      </div>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {tabs.map((t) => {
          const checked = selected.includes(t.id)
          return (
            <label
              key={t.id}
              title={t.description || ''}
              className="flex cursor-pointer items-center gap-2 rounded-[10px] border border-[#E1E4EF] px-3 py-2 text-xs font-semibold text-[#111936] hover:bg-[#F5F6FA]"
            >
              <input
                type="checkbox"
                checked={checked}
                onChange={(e) =>
                  setSelected((prev) =>
                    e.target.checked ? [...prev, t.id] : prev.filter((id) => id !== t.id),
                  )
                }
                className="h-3.5 w-3.5 shrink-0 rounded accent-[#1E3A9F]"
              />
              <span className="truncate">{t.name || t.label || t.id}</span>
            </label>
          )
        })}
      </div>
    </div>
  )
}
