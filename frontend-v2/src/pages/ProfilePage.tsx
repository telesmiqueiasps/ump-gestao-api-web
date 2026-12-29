import { useState, useEffect, type ChangeEvent, type FormEvent } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  KeyRound,
  Building2,
  CheckCircle2,
  ArrowRightLeft,
  Loader2,
  Camera,
  Palette,
  Save,
  MapPin,
  X,
} from 'lucide-react'
import { api } from '../lib/api'
import { useAuth } from '../contexts/AuthContext'
import { Avatar } from '../components/Avatar'
import { LocationPickerMap } from '../components/LocationPickerMap'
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

const SOCIETY_TYPES = [
  { value: 'UMP', label: 'UMP — União de Mocidade Presbiteriana' },
  { value: 'UPH', label: 'UPH — União Presbiteriana de Homens' },
  { value: 'SAF', label: 'SAF — Sociedade Auxiliadora Feminina' },
  { value: 'UPA', label: 'UPA — União Presbiteriana de Adolescentes' },
  { value: 'UCP', label: 'UCP — União de Crianças Presbiterianas' },
]

const THEME_PRESETS = [
  '#101C4E',
  '#1a2a6c',
  '#1E3A9F',
  '#0B6E4C',
  '#7C2D12',
  '#881337',
  '#4C1D95',
  '#1F2937',
]

function maskCep(value: string): string {
  const digits = value.replace(/\D/g, '').slice(0, 8)
  if (digits.length > 5) return `${digits.slice(0, 5)}-${digits.slice(5)}`
  return digits
}

export function ProfilePage() {
  const { user, org, isFederation, completeLogin } = useAuth()
  const queryClient = useQueryClient()

  // Form da Organização
  const [orgName, setOrgName] = useState('')
  const [societyType, setSocietyType] = useState('UMP')
  const [themeColor, setThemeColor] = useState('#101C4E')
  const [presbyteryName, setPresbyteryName] = useState('')
  const [synodalName, setSynodalName] = useState('')
  const [churchName, setChurchName] = useState('')
  const [pastorName, setPastorName] = useState('')
  const [pastorContact, setPastorContact] = useState('')
  const [organizationDate, setOrganizationDate] = useState('')
  const [address, setAddress] = useState('')
  const [cep, setCep] = useState('')
  const [logradouro, setLogradouro] = useState('')
  const [numero, setNumero] = useState('')
  const [bairro, setBairro] = useState('')
  const [cidade, setCidade] = useState('')
  const [estado, setEstado] = useState('')
  const [latitude, setLatitude] = useState<number | null>(null)
  const [longitude, setLongitude] = useState<number | null>(null)
  const [cepLoading, setCepLoading] = useState(false)
  const [orgMsg, setOrgMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null)

  // Form de Senha
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [passMsg, setPassMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null)

  useEffect(() => {
    if (!org) return
    setOrgName(org.name || '')
    setSocietyType(org.society_type || 'UMP')
    setThemeColor(org.theme_color || '#101C4E')
    setPresbyteryName(org.presbytery_name || '')
    setSynodalName(org.synodal_name || '')
    setChurchName(org.church_name || '')
    setPastorName(org.pastor_name || '')
    setPastorContact(org.pastor_contact || '')
    setOrganizationDate(org.organization_date || '')
    setAddress(org.address || '')
    setCep(org.cep || '')
    setLogradouro(org.logradouro || '')
    setNumero(org.numero || '')
    setBairro(org.bairro || '')
    setCidade(org.cidade || '')
    setEstado(org.estado || '')
    setLatitude(org.latitude != null ? Number(org.latitude) : null)
    setLongitude(org.longitude != null ? Number(org.longitude) : null)
  }, [org])

  const { data: myOrgs = [] } = useQuery<MyOrgItem[]>({
    queryKey: ['my-organizations', user?.id],
    queryFn: () => api.get<MyOrgItem[]>('/api/users/my-organizations'),
  })

  const saveOrgMutation = useMutation({
    mutationFn: () => {
      if (isFederation) {
        return api.put('/api/federations/me', {
          name: orgName.trim(),
          presbytery_name: presbyteryName.trim() || null,
          synodal_name: synodalName.trim() || null,
          address: address.trim() || null,
          theme_color: themeColor,
          society_type: societyType,
        })
      }
      return api.put('/api/local-umps/me/update', {
        name: orgName.trim(),
        church_name: churchName.trim() || null,
        pastor_name: pastorName.trim() || null,
        pastor_contact: pastorContact.trim() || null,
        organization_date: organizationDate || null,
        presbytery_name: presbyteryName.trim() || null,
        address: address.trim() || null,
        theme_color: themeColor,
        society_type: societyType,
        cep: cep.trim() || null,
        logradouro: logradouro.trim() || null,
        numero: numero.trim() || null,
        bairro: bairro.trim() || null,
        cidade: cidade.trim() || null,
        estado: estado.trim().toUpperCase() || null,
        latitude,
        longitude,
      })
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['org-profile'] })
      setOrgMsg({ type: 'ok', text: 'Dados da organização atualizados com sucesso!' })
    },
    onError: (err: Error) => {
      setOrgMsg({ type: 'err', text: err.message })
    },
  })

  const uploadLogoMutation = useMutation({
    mutationFn: async (file: File) => {
      const fd = new FormData()
      fd.append('file', file)
      const endpoint = isFederation ? '/api/federations/me/logo' : '/api/local-umps/me/logo'
      return api.upload(endpoint, fd)
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['org-profile'] })
      setOrgMsg({ type: 'ok', text: 'Logo atualizada com sucesso!' })
    },
    onError: (err: Error) => {
      setOrgMsg({ type: 'err', text: err.message })
    },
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

  const handleLogoChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setOrgMsg(null)
    uploadLogoMutation.mutate(file)
  }

  const handleCepLookup = async () => {
    const digits = cep.replace(/\D/g, '')
    if (digits.length !== 8) return
    setCepLoading(true)
    try {
      const res = await fetch(`https://viacep.com.br/ws/${digits}/json/`)
      if (!res.ok) return
      const data = await res.json()
      if (data.erro) return
      if (data.logradouro) setLogradouro(data.logradouro)
      if (data.bairro) setBairro(data.bairro)
      if (data.localidade) setCidade(data.localidade)
      if (data.uf) setEstado(data.uf)
    } catch {
      // ignore ViaCEP error
    } finally {
      setCepLoading(false)
    }
  }

  const handleOrgSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (!orgName.trim()) {
      setOrgMsg({ type: 'err', text: 'Informe o nome da organização.' })
      return
    }
    setOrgMsg(null)
    saveOrgMutation.mutate()
  }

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
        <h1 className="font-title text-[30px] leading-tight font-bold text-[#111936] sm:text-[34px]">
          Perfil e Configurações
        </h1>
        <p className="mt-1 text-sm text-[#525D7A]">
          Dados da organização, identidade visual dos relatórios, troca de conta e senha.
        </p>
      </div>

      {/* Card 1: Dados da Organização (Federação ou Sociedade Local) */}
      <div className="rounded-[16px] border border-[#E1E4EF] bg-white p-6">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-4 border-b border-[#E1E4EF] pb-5">
          <div className="flex items-center gap-4">
            <div className="relative flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-[#E1E4EF] bg-[#F5F6FA]">
              {org?.logo_url ? (
                <img src={org.logo_url} alt={org.name} className="h-full w-full object-contain p-1" />
              ) : (
                <Building2 className="h-7 w-7 text-[#525D7A]" />
              )}
            </div>
            <div>
              <h2 className="text-base font-bold text-[#111936]">
                {isFederation ? 'Dados da Federação' : 'Dados da Sociedade Local'}
              </h2>
              <p className="text-xs text-[#525D7A]">
                Logo, tipo de sociedade e cor tema aplicados nos cabeçalhos e PDFs.
              </p>
              <label className="mt-2 inline-flex cursor-pointer items-center gap-1.5 rounded-[10px] border border-[#E1E4EF] bg-white px-3 py-1.5 text-xs font-semibold text-[#111936] hover:bg-[#F5F6FA]">
                {uploadLogoMutation.isPending ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#1E3A9F]" />
                ) : (
                  <Camera className="h-3.5 w-3.5 text-[#1E3A9F]" />
                )}
                <span>{uploadLogoMutation.isPending ? 'Enviando...' : 'Alterar Logo'}</span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={handleLogoChange}
                />
              </label>
            </div>
          </div>
        </div>

        {orgMsg && (
          <div
            className={`mb-4 flex items-center justify-between rounded-[10px] border px-3.5 py-2.5 text-sm ${
              orgMsg.type === 'ok'
                ? 'border-[#0B6E4C]/30 bg-[#0B6E4C]/5 text-[#0B6E4C]'
                : 'border-[#A81C43]/30 bg-[#A81C43]/5 text-[#A81C43]'
            }`}
          >
            <span>{orgMsg.text}</span>
            <button type="button" onClick={() => setOrgMsg(null)}>
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        <form onSubmit={handleOrgSubmit} className="space-y-5">
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#525D7A]">
                {isFederation ? 'Nome da Federação' : 'Nome da Sociedade Local'}
              </label>
              <input
                type="text"
                value={orgName}
                onChange={(e) => setOrgName(e.target.value)}
                className="w-full rounded-[10px] border border-[#7D88A8] px-3 py-2 text-sm text-[#111936]"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#525D7A]">
                Tipo de Sociedade
              </label>
              <select
                value={societyType}
                onChange={(e) => setSocietyType(e.target.value)}
                className="w-full rounded-[10px] border border-[#7D88A8] bg-white px-3 py-2 text-sm text-[#111936]"
              >
                {SOCIETY_TYPES.map((st) => (
                  <option key={st.value} value={st.value}>
                    {st.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#525D7A]">Presbitério</label>
              <input
                type="text"
                value={presbyteryName}
                onChange={(e) => setPresbyteryName(e.target.value)}
                placeholder="Ex: Presbitério Oeste da Paraíba"
                className="w-full rounded-[10px] border border-[#7D88A8] px-3 py-2 text-sm text-[#111936]"
              />
            </div>

            {isFederation ? (
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#525D7A]">Sinodal</label>
                <input
                  type="text"
                  value={synodalName}
                  onChange={(e) => setSynodalName(e.target.value)}
                  placeholder="Ex: Sinodal Paraíba"
                  className="w-full rounded-[10px] border border-[#7D88A8] px-3 py-2 text-sm text-[#111936]"
                />
              </div>
            ) : (
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#525D7A]">
                  Igreja Local
                </label>
                <input
                  type="text"
                  value={churchName}
                  onChange={(e) => setChurchName(e.target.value)}
                  placeholder="Ex: IPB de Sousa"
                  className="w-full rounded-[10px] border border-[#7D88A8] px-3 py-2 text-sm text-[#111936]"
                />
              </div>
            )}

            {!isFederation && (
              <>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#525D7A]">
                    Nome do Pastor
                  </label>
                  <input
                    type="text"
                    value={pastorName}
                    onChange={(e) => setPastorName(e.target.value)}
                    placeholder="Rev. ..."
                    className="w-full rounded-[10px] border border-[#7D88A8] px-3 py-2 text-sm text-[#111936]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#525D7A]">
                    Contato do Pastor
                  </label>
                  <input
                    type="text"
                    value={pastorContact}
                    onChange={(e) => setPastorContact(e.target.value)}
                    placeholder="(83) 99999-9999"
                    className="w-full rounded-[10px] border border-[#7D88A8] px-3 py-2 text-sm text-[#111936]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#525D7A]">
                    Data de Organização / Fundação
                  </label>
                  <input
                    type="date"
                    value={organizationDate}
                    onChange={(e) => setOrganizationDate(e.target.value)}
                    className="w-full rounded-[10px] border border-[#7D88A8] px-3 py-2 text-sm text-[#111936]"
                  />
                </div>
              </>
            )}

            {/* Cor Tema dos Relatórios */}
            <div className={isFederation ? 'md:col-span-2' : ''}>
              <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-[#525D7A]">
                <Palette className="h-3.5 w-3.5 text-[#1E3A9F]" />
                <span>Cor Tema dos Relatórios (PDF)</span>
              </label>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="color"
                  value={themeColor}
                  onChange={(e) => setThemeColor(e.target.value)}
                  className="h-9 w-12 cursor-pointer rounded-lg border border-[#7D88A8] bg-white p-0.5"
                />
                <span className="font-mono text-xs font-semibold text-[#525D7A]">
                  {themeColor.toUpperCase()}
                </span>
                <div className="flex flex-wrap items-center gap-1.5 pl-1">
                  {THEME_PRESETS.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => setThemeColor(hex)}
                      style={{ backgroundColor: hex }}
                      className={`h-6 w-6 rounded-full border-2 transition ${
                        themeColor.toLowerCase() === hex.toLowerCase()
                          ? 'scale-110 border-[#E8A33D]'
                          : 'border-white ring-1 ring-slate-300'
                      }`}
                      title={hex}
                    />
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Endereço */}
          {isFederation ? (
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#525D7A]">Endereço</label>
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Endereço da sede ou igreja anfitriã"
                className="w-full rounded-[10px] border border-[#7D88A8] px-3 py-2 text-sm text-[#111936]"
              />
            </div>
          ) : (
            <div className="space-y-3 border-t border-[#E1E4EF] pt-4">
              <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-[#525D7A]">
                <MapPin className="h-3.5 w-3.5 text-[#1E3A9F]" />
                <span>Endereço e Localização da Igreja</span>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#525D7A]">CEP</label>
                  <div className="relative">
                    <input
                      type="text"
                      value={cep}
                      onChange={(e) => setCep(maskCep(e.target.value))}
                      onBlur={handleCepLookup}
                      placeholder="00000-000"
                      maxLength={9}
                      className="w-full rounded-[10px] border border-[#7D88A8] px-3 py-2 pr-8 text-sm text-[#111936]"
                    />
                    {cepLoading && (
                      <Loader2 className="absolute top-1/2 right-2.5 h-3.5 w-3.5 -translate-y-1/2 animate-spin text-[#1E3A9F]" />
                    )}
                  </div>
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-semibold text-[#525D7A]">
                    Logradouro
                  </label>
                  <input
                    type="text"
                    value={logradouro}
                    onChange={(e) => setLogradouro(e.target.value)}
                    className="w-full rounded-[10px] border border-[#7D88A8] px-3 py-2 text-sm text-[#111936]"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-4">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#525D7A]">Número</label>
                  <input
                    type="text"
                    value={numero}
                    onChange={(e) => setNumero(e.target.value)}
                    className="w-full rounded-[10px] border border-[#7D88A8] px-3 py-2 text-sm text-[#111936]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#525D7A]">Bairro</label>
                  <input
                    type="text"
                    value={bairro}
                    onChange={(e) => setBairro(e.target.value)}
                    className="w-full rounded-[10px] border border-[#7D88A8] px-3 py-2 text-sm text-[#111936]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#525D7A]">Cidade</label>
                  <input
                    type="text"
                    value={cidade}
                    onChange={(e) => setCidade(e.target.value)}
                    className="w-full rounded-[10px] border border-[#7D88A8] px-3 py-2 text-sm text-[#111936]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#525D7A]">UF</label>
                  <input
                    type="text"
                    value={estado}
                    onChange={(e) => setEstado(e.target.value.toUpperCase().slice(0, 2))}
                    maxLength={2}
                    className="w-full rounded-[10px] border border-[#7D88A8] px-3 py-2 text-sm uppercase text-[#111936]"
                  />
                </div>
              </div>

              <LocationPickerMap
                latitude={latitude}
                longitude={longitude}
                height="200px"
                onChange={(lat, lng) => {
                  setLatitude(lat)
                  setLongitude(lng)
                }}
              />
            </div>
          )}

          <div className="flex justify-end border-t border-[#E1E4EF] pt-4">
            <button
              type="submit"
              disabled={saveOrgMutation.isPending}
              className="inline-flex h-[44px] items-center gap-2 rounded-[10px] bg-[#1E3A9F] px-5 text-sm font-bold text-white transition hover:bg-[#1B2A68] disabled:opacity-60"
            >
              {saveOrgMutation.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Save className="h-4 w-4" />
              )}
              <span>Salvar Dados da Organização</span>
            </button>
          </div>
        </form>
      </div>

      {/* Cards de Conta do Usuário e Senha */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-[16px] border border-[#E1E4EF] bg-white p-6">
          <div className="flex items-center gap-4">
            <Avatar name={user?.full_name || 'U'} size="lg" />
            <div className="min-w-0">
              <h2 className="truncate text-lg font-bold text-[#111936]">{user?.full_name}</h2>
              <p className="truncate text-sm text-[#525D7A]">{org?.name}</p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {(user?.roles || []).map((r) => (
                  <span
                    key={r}
                    className="rounded-full bg-[#101C4E]/10 px-2.5 py-0.5 text-xs font-semibold text-[#101C4E]"
                  >
                    {getRoleLabel(r)}
                  </span>
                ))}
              </div>
            </div>
          </div>

          {myOrgs.length > 1 && (
            <div className="mt-6 border-t border-[#E1E4EF] pt-5">
              <div className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-[#525D7A]">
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
                      className={`flex w-full items-center justify-between rounded-[10px] border px-3.5 py-2.5 text-left text-sm transition ${
                        isCurrent
                          ? 'border-[#1E3A9F] bg-[#1E3A9F]/5 font-semibold text-[#101C4E]'
                          : 'border-[#E1E4EF] bg-white text-[#111936] hover:border-[#1E3A9F]'
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <Building2 className="h-4 w-4 shrink-0 text-[#525D7A]" />
                        <div className="min-w-0">
                          <div className="truncate">{o.org_name}</div>
                          <div className="text-xs text-[#525D7A]">{getRoleLabel(o.role)}</div>
                        </div>
                      </div>
                      {isCurrent && (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#1E3A9F]">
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

        <div className="rounded-[16px] border border-[#E1E4EF] bg-white p-6">
          <div className="mb-4 flex items-center gap-2">
            <KeyRound className="h-5 w-5 text-[#1E3A9F]" />
            <h2 className="text-base font-bold text-[#111936]">Alterar Senha</h2>
          </div>

          {passMsg && (
            <div
              className={`mb-4 rounded-[10px] border px-3.5 py-2.5 text-sm ${
                passMsg.type === 'ok'
                  ? 'border-[#0B6E4C]/30 bg-[#0B6E4C]/5 text-[#0B6E4C]'
                  : 'border-[#A81C43]/30 bg-[#A81C43]/5 text-[#A81C43]'
              }`}
            >
              {passMsg.text}
            </div>
          )}

          <form onSubmit={handlePasswordSubmit} className="space-y-3.5">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#525D7A]">Senha Atual</label>
              <input
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="w-full rounded-[10px] border border-[#7D88A8] px-3 py-2 text-sm text-[#111936]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#525D7A]">Nova Senha</label>
              <input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Mínimo 6 caracteres"
                className="w-full rounded-[10px] border border-[#7D88A8] px-3 py-2 text-sm text-[#111936]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#525D7A]">
                Confirmar Nova Senha
              </label>
              <input
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full rounded-[10px] border border-[#7D88A8] px-3 py-2 text-sm text-[#111936]"
              />
            </div>

            <button
              type="submit"
              disabled={passwordMutation.isPending}
              className="inline-flex h-[44px] items-center gap-1.5 rounded-[10px] bg-[#1E3A9F] px-4 text-sm font-bold text-white transition hover:bg-[#1B2A68] disabled:opacity-60"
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
