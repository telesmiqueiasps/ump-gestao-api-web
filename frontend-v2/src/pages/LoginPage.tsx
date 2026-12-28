import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowRight, Building2, Loader2, ArrowLeft, Eye, EyeOff } from 'lucide-react'
import { api } from '../lib/api'
import { useAuth } from '../contexts/AuthContext'
import type { LoginOrgOption, LoginResponse } from '../types/auth'
import { getRoleLabel } from '../lib/format'

export function LoginPage() {
  const { completeLogin } = useAuth()
  const navigate = useNavigate()

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [orgOptions, setOrgOptions] = useState<LoginOrgOption[] | null>(null)

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!email.trim() || !password) {
      setError('Preencha e-mail e senha.')
      return
    }

    setError(null)
    setLoading(true)
    try {
      const data = await api.post<LoginResponse>('/api/auth/login', {
        email: email.trim(),
        password,
      })

      if (data.requires_org_selection && data.organizations?.length) {
        setOrgOptions(data.organizations)
        return
      }

      completeLogin(data)
      navigate('/', { replace: true })
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao realizar login.')
    } finally {
      setLoading(false)
    }
  }

  const handleSelectOrg = async (userId: string) => {
    setError(null)
    setLoading(true)
    try {
      const data = await api.post<LoginResponse>('/api/auth/login/select-org', {
        user_id: userId,
      })
      completeLogin(data)
      navigate('/', { replace: true })
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao selecionar organização.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <main className="flex min-h-[100dvh] flex-col bg-white md:flex-row">
      {/* Painel Institucional Azul-Marinho (chapado, sem degradê) */}
      <section className="safe-top flex flex-none flex-col justify-center gap-5 bg-[#101C4E] px-7 py-9 text-white md:flex-[1_1_520px] md:gap-6 md:px-16 md:py-14">
        <div className="flex items-center gap-4">
          <img
            src="/logo/simbolo.svg"
            alt="SIGES POPB"
            className="h-20 w-20 shrink-0 md:h-[72px] md:w-[72px]"
          />
          <strong className="text-xl font-bold tracking-wide text-white md:text-2xl">
            SIGES POPB
          </strong>
        </div>

        <h1 className="font-title m-0 max-w-[520px] text-[28px] leading-[1.15] font-semibold text-white md:text-[48px] md:leading-[1.12]">
          Sistema de Gestão do Presbitério Oeste da Paraíba
        </h1>

        <p className="m-0 max-w-[480px] text-base leading-relaxed text-[#C9D2F2]">
          Finanças, sócios, secretaria e eleições em um só lugar.
        </p>
      </section>

      {/* Área do Formulário */}
      <section className="safe-bottom flex flex-1 items-center justify-center bg-white px-6 py-10 md:flex-[1_1_480px] md:py-12">
        <div className="w-full max-w-[400px]">
          <h2 className="font-title text-2xl font-bold text-[#111936]">
            {orgOptions ? 'Selecione sua organização' : 'Acesse sua conta'}
          </h2>
          <p className="mt-1 text-sm text-[#525D7A]">
            {orgOptions
              ? 'Escolha com qual organização deseja entrar agora.'
              : 'Informe seu e-mail e senha cadastrados.'}
          </p>

          {error && (
            <div
              role="alert"
              className="mt-4 rounded-[10px] border border-[#A81C43]/30 bg-[#A81C43]/5 px-3.5 py-2.5 text-sm font-medium text-[#A81C43]"
            >
              {error}
            </div>
          )}

          {orgOptions ? (
            <div className="mt-6 space-y-2.5">
              {orgOptions.map((opt) => (
                <button
                  key={opt.user_id}
                  type="button"
                  disabled={loading}
                  onClick={() => handleSelectOrg(opt.user_id)}
                  className="flex w-full items-center gap-3 rounded-[10px] border border-[#E1E4EF] bg-[#F5F6FA] p-3.5 text-left transition hover:border-[#1E3A9F] hover:bg-white disabled:opacity-60"
                >
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-[#101C4E] text-white">
                    <Building2 className="h-5 w-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-semibold text-[#111936]">
                      {opt.org_name || opt.organization_name || 'Organização'}
                    </div>
                    <div className="truncate text-xs text-[#525D7A]">
                      {opt.organization_type === 'federation' ? 'Federação' : 'Sociedade Local'} •{' '}
                      {opt.roles?.length
                        ? opt.roles.map(getRoleLabel).join(', ')
                        : opt.role
                          ? getRoleLabel(opt.role)
                          : 'Membro'}
                    </div>
                  </div>
                  <ArrowRight className="h-4 w-4 shrink-0 text-[#525D7A]" />
                </button>
              ))}

              <button
                type="button"
                onClick={() => {
                  setOrgOptions(null)
                  setError(null)
                }}
                className="mt-3 inline-flex h-[44px] w-full items-center justify-center gap-1.5 rounded-[10px] border border-[#1E3A9F] bg-white text-sm font-bold text-[#1E3A9F] transition hover:bg-[#F5F6FA]"
              >
                <ArrowLeft className="h-4 w-4" />
                <span>Voltar ao login</span>
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="mt-6 flex flex-col gap-5">
              <label className="flex flex-col gap-2 text-sm font-semibold text-[#111936]">
                <span>E-mail</span>
                <input
                  type="email"
                  name="email"
                  autoComplete="username"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="seu@email.com"
                  className="h-[52px] w-full rounded-[10px] border border-[#7D88A8] bg-white px-4 text-[17px] font-normal text-[#111936] placeholder:text-[#7D88A8]"
                />
              </label>

              <label className="flex flex-col gap-2 text-sm font-semibold text-[#111936]">
                <span>Senha</span>
                <input
                  type={showPassword ? 'text' : 'password'}
                  name="senha"
                  id="senha"
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="h-[52px] w-full rounded-[10px] border border-[#7D88A8] bg-white px-4 text-[17px] font-normal text-[#111936] placeholder:text-[#7D88A8]"
                />
              </label>

              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="inline-flex h-[44px] w-full items-center justify-center gap-2 rounded-[10px] border border-[#1E3A9F] bg-white px-4 text-base font-bold text-[#1E3A9F] transition hover:bg-[#F5F6FA]"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                <span>{showPassword ? 'Ocultar senha' : 'Mostrar senha'}</span>
              </button>

              <button
                type="submit"
                disabled={loading}
                className="inline-flex h-[48px] w-full items-center justify-center gap-2 rounded-[10px] border border-[#1E3A9F] bg-[#1E3A9F] px-4 text-base font-bold text-white transition hover:bg-[#1B2A68] disabled:opacity-70"
              >
                {loading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Entrando...</span>
                  </>
                ) : (
                  <>
                    <span>Entrar</span>
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>
            </form>
          )}
        </div>
      </section>
    </main>
  )
}
