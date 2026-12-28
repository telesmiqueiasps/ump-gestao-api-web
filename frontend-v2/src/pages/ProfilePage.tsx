import { useState, type FormEvent } from 'react'
import { useQuery, useMutation } from '@tanstack/react-query'
import { KeyRound, Building2, CheckCircle2, ArrowRightLeft, Loader2 } from 'lucide-react'
import { api } from '../lib/api'
import { useAuth } from '../contexts/AuthContext'
import { Avatar } from '../components/Avatar'
import { getRoleLabel } from '../lib/format'
import type { LoginResponse, OrgType } from '../types/auth'

interface MyOrgItem {
  user_id: string
  organization_id: string
  org_name: string
  organization_type: OrgType
  role: string
  is_current?: boolean
}

export function ProfilePage() {
  const { user, org, completeLogin } = useAuth()

  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [passMsg, setPassMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null)

  const { data: myOrgs = [] } = useQuery<MyOrgItem[]>({
    queryKey: ['my-organizations', user?.id],
    queryFn: () => api.get<MyOrgItem[]>('/api/users/my-organizations'),
  })

  const passwordMutation = useMutation({
    mutationFn: () =>
      api.post('/api/users/me/change-password', {
        current_password: currentPassword,
        new_password: newPassword,
      }),
    onSuccess: () => {
      setPassMsg({ type: 'ok', text: 'Senha alterada com sucesso!' })
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
    },
    onError: (err: Error) => {
      setPassMsg({ type: 'err', text: err.message })
    },
  })

  const switchOrgMutation = useMutation({
    mutationFn: (targetUserId: string) =>
      api.post<LoginResponse>('/api/auth/login/select-org', { user_id: targetUserId }),
    onSuccess: (data) => {
      completeLogin(data)
    },
  })

  const handlePasswordSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (!currentPassword || !newPassword) {
      setPassMsg({ type: 'err', text: 'Preencha a senha atual e a nova senha.' })
      return
    }
    if (newPassword.length < 6) {
      setPassMsg({ type: 'err', text: 'A nova senha deve ter no mínimo 6 caracteres.' })
      return
    }
    if (newPassword !== confirmPassword) {
      setPassMsg({ type: 'err', text: 'A confirmação da nova senha não confere.' })
      return
    }
    setPassMsg(null)
    passwordMutation.mutate()
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Meu Perfil</h1>
        <p className="text-sm text-slate-500">Informações da sua conta e segurança</p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Card Dados do Usuário */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="flex items-center gap-4">
            <Avatar name={user?.full_name || 'U'} size="lg" />
            <div className="min-w-0">
              <h2 className="truncate text-lg font-bold text-slate-900">{user?.full_name}</h2>
              <p className="truncate text-sm text-slate-500">{org?.name}</p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {(user?.roles || []).map((r) => (
                  <span
                    key={r}
                    className="rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-700"
                  >
                    {getRoleLabel(r)}
                  </span>
                ))}
              </div>
            </div>
          </div>

          {myOrgs.length > 1 && (
            <div className="mt-6 border-t border-slate-100 pt-5">
              <div className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-slate-500">
                <ArrowRightLeft className="h-3.5 w-3.5" />
                <span>Trocar de Organização</span>
              </div>
              <div className="space-y-2">
                {myOrgs.map((o) => {
                  const isCurrent = o.organization_id === user?.organization_id
                  return (
                    <button
                      key={o.user_id}
                      type="button"
                      disabled={isCurrent || switchOrgMutation.isPending}
                      onClick={() => switchOrgMutation.mutate(o.user_id)}
                      className={`flex w-full items-center justify-between rounded-xl border px-3.5 py-2.5 text-left text-sm transition ${
                        isCurrent
                          ? 'border-blue-200 bg-blue-50/70 font-semibold text-blue-900'
                          : 'border-slate-200 bg-white text-slate-700 hover:border-blue-300 hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Building2 className="h-4 w-4 shrink-0 text-slate-400" />
                        <div className="min-w-0">
                          <div className="truncate">{o.org_name}</div>
                          <div className="text-xs text-slate-500">{getRoleLabel(o.role)}</div>
                        </div>
                      </div>
                      {isCurrent && (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Atual
                        </span>
                      )}
                    </button>
                  )
                })}
              </div>
            </div>
          )}
        </div>

        {/* Card Alterar Senha */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="mb-4 flex items-center gap-2">
            <KeyRound className="h-5 w-5 text-[#1a2a6c]" />
            <h2 className="text-base font-bold text-slate-900">Alterar Senha</h2>
          </div>

          {passMsg && (
            <div
              className={`mb-4 rounded-xl border px-3.5 py-2.5 text-sm ${
                passMsg.type === 'ok'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                  : 'border-red-200 bg-red-50 text-red-700'
              }`}
            >
              {passMsg.text}
            </div>
          )}

          <form onSubmit={handlePasswordSubmit} className="space-y-3.5">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">Senha Atual</label>
              <input
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">Nova Senha</label>
              <input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500"
                placeholder="Mínimo 6 caracteres"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Confirmar Nova Senha
              </label>
              <input
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500"
              />
            </div>

            <button
              type="submit"
              disabled={passwordMutation.isPending}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#1a2a6c] px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:opacity-95 disabled:opacity-60"
            >
              {passwordMutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>Atualizar Senha</span>
            </button>
          </form>
        </div>
      </div>
    </div>
  )
}
