import { useState, type FormEvent } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  UserCog,
  Plus,
  Pencil,
  KeyRound,
  Trash2,
  X,
  Loader2,
  Building2,
  Mail,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react'
import { api } from '../lib/api'
import { useAuth } from '../contexts/AuthContext'
import { Avatar } from '../components/Avatar'
import { getRoleLabel } from '../lib/format'

interface OrgUserItem {
  id: string
  full_name: string
  email: string
  organization_id: string
  organization_type: 'federation' | 'local_ump'
  is_active: boolean
  role?: string | null
}

interface LocalUmpOption {
  id: string
  name: string
  is_active?: boolean
}

interface CheckEmailResult {
  exists: boolean
  can_register: boolean
  error?: string
  org_name?: string
  full_name?: string
}

const FED_ROLES = [
  { value: 'presidente', label: 'Presidente' },
  { value: 'vice_presidente', label: 'Vice-Presidente' },
  { value: 'secretario_executivo', label: 'Secretário Executivo' },
  { value: '1_secretario', label: '1º Secretário' },
  { value: '2_secretario', label: '2º Secretário' },
  { value: 'tesoureiro', label: 'Tesoureiro' },
  { value: 'secretario_presbiterial', label: 'Secretário Presbiterial' },
]

const LOCAL_ROLES = [
  { value: 'presidente', label: 'Presidente' },
  { value: 'vice_presidente', label: 'Vice-Presidente' },
  { value: '1_secretario', label: '1º Secretário' },
  { value: '2_secretario', label: '2º Secretário' },
  { value: 'tesoureiro', label: 'Tesoureiro' },
  { value: 'conselheiro', label: 'Conselheiro' },
]

export function UsersPage() {
  const { user, org, isFederation, hasRole } = useAuth()
  const queryClient = useQueryClient()
  const currentYear = new Date().getFullYear()

  // Para Federação: '' = própria Federação, ou ID de uma Sociedade Local
  const [selectedLocalId, setSelectedLocalId] = useState('')
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null)

  // Modal Criar Usuário
  const [createOpen, setCreateOpen] = useState(false)
  const [newName, setNewName] = useState('')
  const [newEmail, setNewEmail] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [newRole, setNewRole] = useState('presidente')
  const [emailCheck, setEmailCheck] = useState<CheckEmailResult | null>(null)
  const [checkingEmail, setCheckingEmail] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  // Modal Editar Usuário
  const [editingUser, setEditingUser] = useState<OrgUserItem | null>(null)
  const [editName, setEditName] = useState('')
  const [editEmail, setEditEmail] = useState('')

  const targetOrgId = isFederation && selectedLocalId ? selectedLocalId : user?.organization_id || ''
  const targetOrgType: 'federation' | 'local_ump' =
    isFederation && !selectedLocalId ? 'federation' : 'local_ump'
  const canEditOrReset =
    isFederation && hasRole('presidente', 'vice_presidente', 'secretario_presbiterial')

  const { data: locals = [] } = useQuery<LocalUmpOption[]>({
    queryKey: ['federation-locals', user?.organization_id],
    queryFn: () => api.get<LocalUmpOption[]>('/api/federations/me/local-umps'),
    enabled: isFederation,
  })

  const { data: orgUsers = [], isLoading } = useQuery<OrgUserItem[]>({
    queryKey: ['org-users', targetOrgId],
    queryFn: () => api.get<OrgUserItem[]>(`/api/users/by-org/${targetOrgId}`),
    enabled: !!targetOrgId,
  })

  const createMutation = useMutation({
    mutationFn: () =>
      api.post('/api/users/', {
        full_name: newName.trim(),
        email: newEmail.trim().toLowerCase(),
        password: emailCheck?.exists ? undefined : newPassword,
        organization_id: targetOrgId,
        organization_type: targetOrgType,
        role: newRole,
        fiscal_year: currentYear,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['org-users', targetOrgId] })
      setCreateOpen(false)
      setMsg({ type: 'ok', text: 'Usuário cadastrado com sucesso!' })
    },
    onError: (err: Error) => setFormError(err.message),
  })

  const updateMutation = useMutation({
    mutationFn: () =>
      api.put(`/api/users/${editingUser!.id}`, {
        full_name: editName.trim(),
        email: editEmail.trim().toLowerCase(),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['org-users', targetOrgId] })
      setEditingUser(null)
      setMsg({ type: 'ok', text: 'Dados do usuário atualizados!' })
    },
    onError: (err: Error) => setFormError(err.message),
  })

  const resetPassMutation = useMutation({
    mutationFn: (id: string) =>
      api.post<{ detail?: string }>(`/api/users/${id}/reset-password-default`, {}),
    onSuccess: (res) => {
      setMsg({ type: 'ok', text: res.detail || 'Senha redefinida para 123456.' })
    },
    onError: (err: Error) => setMsg({ type: 'err', text: err.message }),
  })

  const deactivateMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/api/users/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['org-users', targetOrgId] })
      setMsg({ type: 'ok', text: 'Usuário desativado com sucesso.' })
    },
    onError: (err: Error) => setMsg({ type: 'err', text: err.message }),
  })

  const openCreateModal = () => {
    setNewName('')
    setNewEmail('')
    setNewPassword('')
    setNewRole('presidente')
    setEmailCheck(null)
    setFormError(null)
    setCreateOpen(true)
  }

  const handleCheckEmail = async () => {
    const trimmed = newEmail.trim()
    if (!trimmed || !trimmed.includes('@') || !targetOrgId) return
    setCheckingEmail(true)
    setFormError(null)
    try {
      const qs = new URLSearchParams({
        email: trimmed,
        organization_id: targetOrgId,
        organization_type: targetOrgType,
      })
      const res = await api.get<CheckEmailResult>(`/api/users/check-email?${qs.toString()}`)
      setEmailCheck(res)
      if (res.exists && res.can_register && res.full_name && !newName.trim()) {
        setNewName(res.full_name)
      }
      if (!res.can_register && res.error) {
        setFormError(res.error)
      }
    } catch {
      // ignore check error
    } finally {
      setCheckingEmail(false)
    }
  }

  const handleCreateSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (!newName.trim() || !newEmail.trim()) {
      setFormError('Informe o nome completo e o e-mail.')
      return
    }
    if (emailCheck && !emailCheck.can_register) {
      setFormError(emailCheck.error || 'Este e-mail não pode ser cadastrado aqui.')
      return
    }
    if (!emailCheck?.exists && newPassword.length < 6) {
      setFormError('A senha deve ter no mínimo 6 caracteres.')
      return
    }
    setFormError(null)
    createMutation.mutate()
  }

  const roleOptions = targetOrgType === 'federation' ? FED_ROLES : LOCAL_ROLES
  const selectedLocalName = locals.find((l) => l.id === selectedLocalId)?.name

  if (!isFederation) {
    return (
      <div className="rounded-[16px] border border-[#E1E4EF] bg-white p-10 text-center">
        <UserCog className="mx-auto mb-3 h-10 w-10 text-[#7D88A8]" />
        <h1 className="font-title text-2xl font-bold text-[#111936]">Acesso Restrito</h1>
        <p className="mt-1 text-sm text-[#525D7A]">
          A gestão de usuários está disponível apenas no acesso da Federação.
        </p>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-title text-[30px] leading-tight font-bold text-[#111936] sm:text-[34px]">
            Gestão de Usuários
          </h1>
          <p className="mt-1 text-sm text-[#525D7A]">
            {isFederation
              ? 'Gerencie os acessos da diretoria da Federação e das Sociedades Locais.'
              : 'Gerencie os usuários com acesso ao sistema da sua sociedade.'}
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex h-[44px] items-center gap-1.5 rounded-[10px] bg-[#1E3A9F] px-4 text-sm font-bold text-white transition hover:bg-[#1B2A68]"
        >
          <Plus className="h-4 w-4" />
          <span>Novo Usuário</span>
        </button>
      </div>

      {/* Seletor de Organização (Federação vs Locais) */}
      {isFederation && (
        <div className="rounded-[16px] border border-[#E1E4EF] bg-white p-4">
          <label className="mb-1.5 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-[#525D7A]">
            <Building2 className="h-3.5 w-3.5 text-[#1E3A9F]" />
            <span>Visualizar e cadastrar usuários em:</span>
          </label>
          <select
            value={selectedLocalId}
            onChange={(e) => {
              setSelectedLocalId(e.target.value)
              setMsg(null)
            }}
            className="h-[44px] w-full max-w-md rounded-[10px] border border-[#7D88A8] bg-white px-3 text-sm font-semibold text-[#111936]"
          >
            <option value="">Diretoria da Federação ({org?.name || 'Federação'})</option>
            {locals
              .filter((l) => l.is_active !== false)
              .map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
          </select>
        </div>
      )}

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

      {/* Lista de Usuários */}
      {isLoading ? (
        <div className="flex justify-center py-12">
          <Loader2 className="h-6 w-6 animate-spin text-[#1E3A9F]" />
        </div>
      ) : orgUsers.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-[16px] border border-dashed border-[#E1E4EF] bg-white py-14 text-center">
          <UserCog className="mb-2 h-8 w-8 text-[#7D88A8]" />
          <p className="text-sm text-[#525D7A]">
            Nenhum usuário ativo cadastrado em{' '}
            <strong>{selectedLocalName || org?.name || 'esta organização'}</strong>.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {orgUsers.map((u) => (
            <div
              key={u.id}
              className="flex min-w-0 flex-col justify-between overflow-hidden rounded-[16px] border border-[#E1E4EF] bg-white p-5"
            >
              <div className="min-w-0">
                <div className="flex min-w-0 items-center gap-3">
                  <Avatar name={u.full_name} size="md" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-bold text-[#111936]">{u.full_name}</div>
                    {u.role && (
                      <span className="mt-0.5 inline-block max-w-full truncate rounded-full bg-[#101C4E]/10 px-2.5 py-0.5 text-xs font-semibold text-[#101C4E]">
                        {getRoleLabel(u.role)}
                      </span>
                    )}
                  </div>
                </div>

                <div className="mt-3 flex min-w-0 items-center gap-1.5 text-xs text-[#525D7A]">
                  <Mail className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{u.email}</span>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-end gap-1.5 border-t border-[#E1E4EF] pt-3">
                {canEditOrReset && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingUser(u)
                        setEditName(u.full_name)
                        setEditEmail(u.email)
                        setFormError(null)
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#E1E4EF] px-2.5 py-1 text-xs font-semibold text-[#111936] hover:bg-[#F5F6FA]"
                    >
                      <Pencil className="h-3 w-3 text-[#1E3A9F]" />
                      <span>Editar</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (
                          window.confirm(
                            `Redefinir a senha de "${u.full_name}" para a senha padrão 123456?`,
                          )
                        ) {
                          resetPassMutation.mutate(u.id)
                        }
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#E1E4EF] px-2.5 py-1 text-xs font-semibold text-[#111936] hover:bg-[#F5F6FA]"
                      title="Redefinir senha para 123456"
                    >
                      <KeyRound className="h-3 w-3 text-[#8A5200]" />
                      <span>Resetar</span>
                    </button>
                  </>
                )}

                {isFederation && u.id !== user?.id && (
                  <button
                    type="button"
                    onClick={() => {
                      if (window.confirm(`Desativar o acesso de "${u.full_name}"?`)) {
                        deactivateMutation.mutate(u.id)
                      }
                    }}
                    className="rounded-lg border border-[#E1E4EF] p-1.5 text-[#525D7A] hover:border-[#A81C43]/40 hover:bg-[#A81C43]/5 hover:text-[#A81C43]"
                    title="Desativar usuário"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Modal Novo Usuário */}
      {createOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#111936]/50 p-4"
          onClick={() => setCreateOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-[16px] bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-[#111936]">Novo Usuário</h2>
                <p className="text-xs text-[#525D7A]">
                  {selectedLocalName || org?.name || 'Organização'}
                </p>
              </div>
              <button type="button" onClick={() => setCreateOpen(false)}>
                <X className="h-5 w-5 text-[#525D7A]" />
              </button>
            </div>

            {formError && (
              <div className="mb-4 flex items-center gap-2 rounded-[10px] border border-[#A81C43]/30 bg-[#A81C43]/5 px-3 py-2 text-xs font-medium text-[#A81C43]">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            {emailCheck?.exists && emailCheck.can_register && (
              <div className="mb-4 flex items-center gap-2 rounded-[10px] border border-[#0B6E4C]/30 bg-[#0B6E4C]/5 px-3 py-2 text-xs font-medium text-[#0B6E4C]">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>
                  E-mail já cadastrado em <strong>{emailCheck.org_name}</strong>. A senha existente
                  será mantida automaticamente.
                </span>
              </div>
            )}

            <form onSubmit={handleCreateSubmit} className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#525D7A]">E-mail</label>
                <div className="relative">
                  <input
                    type="email"
                    required
                    value={newEmail}
                    onChange={(e) => {
                      setNewEmail(e.target.value)
                      setEmailCheck(null)
                    }}
                    onBlur={handleCheckEmail}
                    placeholder="usuario@email.com"
                    className="w-full rounded-[10px] border border-[#7D88A8] px-3 py-2 pr-8 text-sm text-[#111936]"
                  />
                  {checkingEmail && (
                    <Loader2 className="absolute top-1/2 right-2.5 h-3.5 w-3.5 -translate-y-1/2 animate-spin text-[#1E3A9F]" />
                  )}
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[#525D7A]">
                  Nome Completo
                </label>
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  className="w-full rounded-[10px] border border-[#7D88A8] px-3 py-2 text-sm text-[#111936]"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[#525D7A]">Cargo</label>
                <select
                  value={newRole}
                  onChange={(e) => setNewRole(e.target.value)}
                  className="w-full rounded-[10px] border border-[#7D88A8] bg-white px-3 py-2 text-sm text-[#111936]"
                >
                  {roleOptions.map((r) => (
                    <option key={r.value} value={r.value}>
                      {r.label}
                    </option>
                  ))}
                </select>
              </div>

              {!emailCheck?.exists && (
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#525D7A]">
                    Senha Inicial
                  </label>
                  <input
                    type="password"
                    required
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Mínimo 6 caracteres"
                    className="w-full rounded-[10px] border border-[#7D88A8] px-3 py-2 text-sm text-[#111936]"
                  />
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="rounded-[10px] border border-[#E1E4EF] px-4 py-2 text-sm font-semibold text-[#525D7A]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={createMutation.isPending || (emailCheck ? !emailCheck.can_register : false)}
                  className="inline-flex items-center gap-1.5 rounded-[10px] bg-[#1E3A9F] px-4 py-2 text-sm font-bold text-white disabled:opacity-50"
                >
                  {createMutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                  <span>Cadastrar</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Editar Usuário */}
      {editingUser && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#111936]/50 p-4"
          onClick={() => setEditingUser(null)}
        >
          <div
            className="w-full max-w-md rounded-[16px] bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold text-[#111936]">Editar Usuário</h2>
              <button type="button" onClick={() => setEditingUser(null)}>
                <X className="h-5 w-5 text-[#525D7A]" />
              </button>
            </div>

            {formError && (
              <div className="mb-4 rounded-[10px] border border-[#A81C43]/30 bg-[#A81C43]/5 px-3 py-2 text-xs font-medium text-[#A81C43]">
                {formError}
              </div>
            )}

            <form
              onSubmit={(e: FormEvent) => {
                e.preventDefault()
                if (!editName.trim() || !editEmail.trim()) return
                setFormError(null)
                updateMutation.mutate()
              }}
              className="space-y-4"
            >
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#525D7A]">
                  Nome Completo
                </label>
                <input
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full rounded-[10px] border border-[#7D88A8] px-3 py-2 text-sm text-[#111936]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#525D7A]">E-mail</label>
                <input
                  type="email"
                  required
                  value={editEmail}
                  onChange={(e) => setEditEmail(e.target.value)}
                  className="w-full rounded-[10px] border border-[#7D88A8] px-3 py-2 text-sm text-[#111936]"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingUser(null)}
                  className="rounded-[10px] border border-[#E1E4EF] px-4 py-2 text-sm font-semibold text-[#525D7A]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={updateMutation.isPending}
                  className="inline-flex items-center gap-1.5 rounded-[10px] bg-[#1E3A9F] px-4 py-2 text-sm font-bold text-white"
                >
                  {updateMutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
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
