import { useState, useMemo, type ChangeEvent, type FormEvent } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  Users,
  Search,
  Plus,
  Pencil,
  Trash2,
  Phone,
  Camera,
  X,
  Loader2,
  Building2,
  MapPin,
  Mail,
  Calendar,
  ExternalLink,
  ShieldCheck,
  Map as MapIcon,
  Crosshair,
} from 'lucide-react'
import { api } from '../lib/api'
import { useAuth } from '../contexts/AuthContext'
import { Avatar } from '../components/Avatar'
import { LocationPickerMap } from '../components/LocationPickerMap'
import { MembersMapModal } from '../components/MembersMapModal'
import { formatCurrency, formatDate } from '../lib/format'

interface MemberItem {
  id: string
  full_name: string
  member_type: 'ativo' | 'cooperador'
  email?: string | null
  phone?: string | null
  birth_date?: string | null
  join_date?: string | null
  local_society?: string | null
  is_board_member?: boolean
  is_active: boolean
  avatar_url?: string | null
  cep?: string | null
  logradouro?: string | null
  numero?: string | null
  bairro?: string | null
  cidade?: string | null
  estado?: string | null
  latitude?: number | null
  longitude?: number | null
}

interface LocalUmpOption {
  id: string
  name: string
  is_active?: boolean
}

interface MemberAciStatus {
  aci_year_value: number
  total_paid: number
  remaining: number
  progress_percent: number
}

interface MonthlyFeeMonth {
  month_num: number
  month_label: string
  is_paid: boolean
  amount?: number | null
}

type GeoPrecision = 'manual' | 'exato' | 'aproximado_rua' | 'bairro' | 'cidade' | 'nenhum'

function calcAge(birthDate?: string | null): number | null {
  if (!birthDate) return null
  const b = new Date(`${birthDate}T12:00:00`)
  if (Number.isNaN(b.getTime())) return null
  const today = new Date()
  let age = today.getFullYear() - b.getFullYear()
  const mDiff = today.getMonth() - b.getMonth()
  if (mDiff < 0 || (mDiff === 0 && today.getDate() < b.getDate())) age--
  return age
}

function maskCep(value: string): string {
  const digits = value.replace(/\D/g, '').slice(0, 8)
  if (digits.length > 5) return `${digits.slice(0, 5)}-${digits.slice(5)}`
  return digits
}

function maskPhone(value: string): string {
  const digits = value.replace(/\D/g, '').slice(0, 11)
  if (digits.length <= 2) return digits
  if (digits.length <= 6) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`
  if (digits.length <= 10) return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`
}

export function MembersPage() {
  const { user, isFederation, isLocalUmp } = useAuth()
  const queryClient = useQueryClient()
  const currentYear = new Date().getFullYear()

  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<'active' | 'inactive' | 'all'>('active')
  const [mapOverviewOpen, setMapOverviewOpen] = useState(false)

  // Ficha do sócio
  const [viewingMember, setViewingMember] = useState<MemberItem | null>(null)

  // Modal cadastro/edição
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<MemberItem | null>(null)
  const [fullName, setFullName] = useState('')
  const [memberType, setMemberType] = useState<'ativo' | 'cooperador'>('ativo')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [birthDate, setBirthDate] = useState('')
  const [joinDate, setJoinDate] = useState('')
  const [localSociety, setLocalSociety] = useState('')
  const [isBoardMember, setIsBoardMember] = useState(false)
  const [cep, setCep] = useState('')
  const [logradouro, setLogradouro] = useState('')
  const [numero, setNumero] = useState('')
  const [bairro, setBairro] = useState('')
  const [cidade, setCidade] = useState('')
  const [estado, setEstado] = useState('')
  const [latitude, setLatitude] = useState<number | null>(null)
  const [longitude, setLongitude] = useState<number | null>(null)
  const [geoPrecision, setGeoPrecision] = useState<GeoPrecision>('nenhum')
  const [cepLoading, setCepLoading] = useState(false)
  const [geoLoading, setGeoLoading] = useState(false)
  const [photoFile, setPhotoFile] = useState<File | null>(null)
  const [photoPreview, setPhotoPreview] = useState<string | null>(null)
  const [formError, setFormError] = useState<string | null>(null)

  // Sempre busca ativos e inativos (active_only=false) para filtrar instantaneamente no cliente sem latência
  const { data: allMembers = [], isLoading } = useQuery<MemberItem[]>({
    queryKey: ['members-all', user?.organization_id],
    queryFn: () => api.get<MemberItem[]>('/api/members/?active_only=false&include_board=true'),
  })

  const { data: locals = [] } = useQuery<LocalUmpOption[]>({
    queryKey: ['federation-locals', user?.organization_id],
    queryFn: () => api.get<LocalUmpOption[]>('/api/federations/me/local-umps'),
    enabled: isFederation,
  })

  const { data: memberAci } = useQuery<MemberAciStatus>({
    queryKey: ['member-aci', viewingMember?.id, currentYear],
    queryFn: () => api.get<MemberAciStatus>(`/api/member-fees/aci/${viewingMember!.id}?year=${currentYear}`),
    enabled: !!viewingMember && isLocalUmp,
  })

  const { data: memberMonthly = [] } = useQuery<MonthlyFeeMonth[]>({
    queryKey: ['member-monthly', viewingMember?.id, currentYear],
    queryFn: () => api.get<MonthlyFeeMonth[]>(`/api/member-fees/monthly/${viewingMember!.id}?year=${currentYear}`),
    enabled: !!viewingMember && isLocalUmp,
  })

  const saveMutation = useMutation({
    mutationFn: async () => {
      const payload: Record<string, unknown> = {
        full_name: fullName.trim(),
        member_type: memberType,
        email: email.trim() || null,
        phone: phone.trim() || null,
        birth_date: birthDate || null,
        join_date: joinDate || null,
        is_board_member: isBoardMember,
      }
      if (isFederation) {
        payload.local_society = localSociety || null
      } else {
        payload.cep = cep.trim() || null
        payload.logradouro = logradouro.trim() || null
        payload.numero = numero.trim() || null
        payload.bairro = bairro.trim() || null
        payload.cidade = cidade.trim() || null
        payload.estado = estado.trim().toUpperCase() || null
        payload.latitude = latitude
        payload.longitude = longitude
      }

      const saved = editing
        ? await api.put<MemberItem>(`/api/members/${editing.id}`, payload)
        : await api.post<MemberItem>('/api/members/', payload)

      if (photoFile && saved?.id) {
        const fd = new FormData()
        fd.append('file', photoFile)
        await api.upload(`/api/members/${saved.id}/avatar`, fd)
      }
      return saved
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['members-all', user?.organization_id] })
      setModalOpen(false)
    },
    onError: (err: Error) => setFormError(err.message),
  })

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/api/members/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['members-all', user?.organization_id] })
      if (viewingMember) setViewingMember(null)
    },
  })

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return allMembers
      .filter((m) => {
        if (statusFilter === 'active') return m.is_active !== false
        if (statusFilter === 'inactive') return m.is_active === false
        return true
      })
      .filter((m) => {
        if (!q) return true
        return (
          (m.full_name || '').toLowerCase().includes(q) ||
          (m.local_society || '').toLowerCase().includes(q) ||
          (m.phone || '').toLowerCase().includes(q) ||
          (m.cidade || '').toLowerCase().includes(q)
        )
      })
      .sort((a, b) => (a.full_name || '').localeCompare(b.full_name || '', 'pt-BR'))
  }, [allMembers, search, statusFilter])

  const totalActives = allMembers.filter((m) => m.is_active !== false)
  const totalInactivesCount = allMembers.length - totalActives.length
  const activeTypeCount = totalActives.filter((m) => m.member_type === 'ativo').length
  const coopTypeCount = totalActives.filter((m) => m.member_type === 'cooperador').length

  const openNew = () => {
    setEditing(null)
    setFullName('')
    setMemberType('ativo')
    setEmail('')
    setPhone('')
    setBirthDate('')
    setJoinDate('')
    setLocalSociety('')
    setIsBoardMember(false)
    setCep('')
    setLogradouro('')
    setNumero('')
    setBairro('')
    setCidade('')
    setEstado('')
    setLatitude(null)
    setLongitude(null)
    setGeoPrecision('nenhum')
    setPhotoFile(null)
    setPhotoPreview(null)
    setFormError(null)
    setModalOpen(true)
  }

  const openEdit = (m: MemberItem) => {
    setViewingMember(null)
    setEditing(m)
    setFullName(m.full_name)
    setMemberType(m.member_type || 'ativo')
    setEmail(m.email || '')
    setPhone(m.phone || '')
    setBirthDate(m.birth_date || '')
    setJoinDate(m.join_date || '')
    setLocalSociety(m.local_society || '')
    setIsBoardMember(!!m.is_board_member)
    setCep(m.cep || '')
    setLogradouro(m.logradouro || '')
    setNumero(m.numero || '')
    setBairro(m.bairro || '')
    setCidade(m.cidade || '')
    setEstado(m.estado || '')
    const hasCoords = m.latitude != null && m.longitude != null
    setLatitude(hasCoords ? Number(m.latitude) : null)
    setLongitude(hasCoords ? Number(m.longitude) : null)
    setGeoPrecision(hasCoords ? 'manual' : 'nenhum')
    setPhotoFile(null)
    setPhotoPreview(m.avatar_url || null)
    setFormError(null)
    setModalOpen(true)
  }

  const handlePhotoChange = (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]
    if (!f) return
    setPhotoFile(f)
    const reader = new FileReader()
    reader.onload = (ev) => setPhotoPreview((ev.target?.result as string) || null)
    reader.readAsDataURL(f)
  }

  const handleLocateOnMap = async (override?: {
    logradouro?: string
    numero?: string
    bairro?: string
    cidade?: string
    estado?: string
    cep?: string
  }) => {
    const l = (override?.logradouro ?? logradouro).trim()
    const n = (override?.numero ?? numero).trim()
    const b = (override?.bairro ?? bairro).trim()
    const c = (override?.cidade ?? cidade).trim()
    const u = (override?.estado ?? estado).trim()
    const z = (override?.cep ?? cep).trim()

    if (!l || !c || !u) {
      setFormError('Preencha Logradouro, Cidade e UF para localizar automaticamente no mapa.')
      return
    }
    setFormError(null)
    setGeoLoading(true)
    try {
      const qs = new URLSearchParams({
        logradouro: l,
        numero: n,
        bairro: b,
        cidade: c,
        estado: u,
        cep: z,
      })
      const res = await api.get<{
        latitude?: number | null
        longitude?: number | null
        precision?: GeoPrecision
      }>(`/api/members/geocode-search?${qs.toString()}`)

      if (res.latitude != null && res.longitude != null) {
        setLatitude(Number(res.latitude))
        setLongitude(Number(res.longitude))
        setGeoPrecision(res.precision || 'aproximado_rua')
      } else {
        setGeoPrecision('nenhum')
        setFormError('Endereço não encontrado automaticamente. Clique diretamente no mapa para marcar a casa.')
      }
    } catch (err) {
      setFormError((err as Error).message || 'Erro ao buscar coordenadas.')
    } finally {
      setGeoLoading(false)
    }
  }

  const handleCepLookup = async () => {
    const digits = cep.replace(/\D/g, '')
    if (digits.length !== 8) return
    setCepLoading(true)
    setFormError(null)
    try {
      const res = await fetch(`https://viacep.com.br/ws/${digits}/json/`)
      if (!res.ok) return
      const data = await res.json()
      if (data.erro) {
        setFormError('CEP não encontrado.')
        return
      }
      const nextLogradouro = data.logradouro || logradouro
      const nextBairro = data.bairro || bairro
      const nextCidade = data.localidade || cidade
      const nextEstado = data.uf || estado
      if (data.logradouro) setLogradouro(data.logradouro)
      if (data.bairro) setBairro(data.bairro)
      if (data.localidade) setCidade(data.localidade)
      if (data.uf) setEstado(data.uf)

      if (nextLogradouro && nextCidade && nextEstado) {
        await handleLocateOnMap({
          logradouro: nextLogradouro,
          numero,
          bairro: nextBairro,
          cidade: nextCidade,
          estado: nextEstado,
          cep: digits,
        })
      }
    } catch {
      setFormError('Erro ao consultar o CEP. Preencha o endereço manualmente.')
    } finally {
      setCepLoading(false)
    }
  }

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (!fullName.trim()) {
      setFormError('Informe o nome completo.')
      return
    }
    setFormError(null)
    saveMutation.mutate()
  }

  const formatAddress = (m: MemberItem) => {
    const parts = [
      m.logradouro ? `${m.logradouro}${m.numero ? `, ${m.numero}` : ''}` : null,
      m.bairro,
      m.cidade ? `${m.cidade}${m.estado ? ` - ${m.estado}` : ''}` : null,
      m.cep ? `CEP ${m.cep}` : null,
    ].filter(Boolean)
    return parts.length ? parts.join(' • ') : null
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            {isFederation ? 'Delegados' : 'Sócios'}
          </h1>
          <p className="text-sm text-slate-500">
            {isFederation
              ? `${totalActives.length} ativos • ${totalInactivesCount} inativos`
              : `${activeTypeCount} ativos • ${coopTypeCount} cooperadores • ${totalInactivesCount} inativos`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={isFederation ? 'Buscar delegado ou local...' : 'Buscar sócio...'}
              className="w-56 rounded-xl border border-slate-200 bg-white py-2 pr-3 pl-9 text-sm outline-none focus:border-blue-500"
            />
          </div>

          <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 text-xs font-semibold">
            {(['active', 'inactive', 'all'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`rounded-lg px-2.5 py-1 transition ${
                  statusFilter === st
                    ? 'bg-[#1a2a6c] text-white'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {st === 'active'
                  ? `Ativos (${totalActives.length})`
                  : st === 'inactive'
                    ? `Inativos (${totalInactivesCount})`
                    : 'Todos'}
              </button>
            ))}
          </div>

          {!isFederation && (
            <button
              type="button"
              onClick={() => setMapOverviewOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 shadow-xs transition hover:bg-slate-50"
            >
              <MapIcon className="h-4 w-4 text-blue-600" />
              <span>Ver Mapa</span>
            </button>
          )}

          <button
            type="button"
            onClick={openNew}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#1a2a6c] px-4 py-2 text-sm font-semibold text-white shadow-xs transition hover:opacity-95"
          >
            <Plus className="h-4 w-4" />
            <span>{isFederation ? 'Novo Delegado' : 'Novo Sócio'}</span>
          </button>
        </div>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-12">
          <Loader2 className="h-6 w-6 animate-spin text-blue-600" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white py-14 text-center">
          <Users className="mb-2 h-8 w-8 text-slate-300" />
          <p className="text-sm text-slate-500">Nenhum registro encontrado nesta visualização.</p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-100 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3">Nome</th>
                  {isFederation ? (
                    <th className="px-4 py-3">Sociedade Local</th>
                  ) : (
                    <th className="px-4 py-3">Tipo</th>
                  )}
                  <th className="px-4 py-3">Contato</th>
                  {!isFederation && <th className="px-4 py-3">Nascimento</th>}
                  <th className="px-4 py-3 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((m) => (
                  <tr
                    key={m.id}
                    onClick={() => setViewingMember(m)}
                    className="cursor-pointer transition hover:bg-blue-50/40"
                  >
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <Avatar name={m.full_name} avatarUrl={m.avatar_url} size="sm" />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate font-semibold text-slate-900">
                              {m.full_name}
                            </span>
                            {m.latitude != null && m.longitude != null && (
                              <MapPin
                                className="h-3.5 w-3.5 shrink-0 text-blue-500"
                                aria-label="Localização no mapa"
                              />
                            )}
                          </div>
                          {!m.is_active && (
                            <span className="text-[11px] font-semibold text-red-500">Inativo</span>
                          )}
                        </div>
                      </div>
                    </td>
                    {isFederation ? (
                      <td className="px-4 py-3 text-slate-600">
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium">
                          <Building2 className="h-3.5 w-3.5 text-slate-400" />
                          {m.local_society || '—'}
                        </span>
                      </td>
                    ) : (
                      <td className="px-4 py-3">
                        <span
                          className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                            m.member_type === 'ativo'
                              ? 'bg-blue-50 text-blue-700'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {m.member_type === 'ativo' ? 'Ativo' : 'Cooperador'}
                        </span>
                      </td>
                    )}
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {m.phone ? (
                        <span className="inline-flex items-center gap-1">
                          <Phone className="h-3.5 w-3.5 text-slate-400" />
                          {m.phone}
                        </span>
                      ) : (
                        '—'
                      )}
                    </td>
                    {!isFederation && (
                      <td className="px-4 py-3 text-xs text-slate-600">
                        {formatDate(m.birth_date)}
                      </td>
                    )}
                    <td className="px-4 py-3 text-right" onClick={(e) => e.stopPropagation()}>
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEdit(m)}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                          title="Editar"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (window.confirm(`Excluir/desativar "${m.full_name}"?`)) {
                              deleteMutation.mutate(m.id)
                            }
                          }}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                          title="Excluir"
                        >
                          <Trash2 className="h-4 w-4" />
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

      {/* Modal Mapa Geral dos Sócios */}
      {mapOverviewOpen && (
        <MembersMapModal members={allMembers} onClose={() => setMapOverviewOpen(false)} />
      )}

      {/* Modal Ficha do Sócio (com Mapa + Mensalidades/ACI) */}
      {viewingMember && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]"
          onClick={() => setViewingMember(null)}
        >
          <div
            className="flex max-h-[90vh] w-full max-w-2xl flex-col rounded-2xl bg-white shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
              <div className="flex min-w-0 items-center gap-3.5">
                <Avatar
                  name={viewingMember.full_name}
                  avatarUrl={viewingMember.avatar_url}
                  size="lg"
                />
                <div className="min-w-0">
                  <h2 className="truncate text-lg font-bold text-slate-900">
                    {viewingMember.full_name}
                  </h2>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        viewingMember.is_active
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-red-50 text-red-700'
                      }`}
                    >
                      {viewingMember.is_active ? 'Ativo no sistema' : 'Inativo'}
                    </span>
                    {!isFederation && (
                      <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-blue-700">
                        Sócio {viewingMember.member_type === 'ativo' ? 'Ativo' : 'Cooperador'}
                      </span>
                    )}
                    {viewingMember.is_board_member && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700">
                        <ShieldCheck className="h-3 w-3" />
                        Diretoria
                      </span>
                    )}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setViewingMember(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto p-6">
              {/* Dados pessoais e contato */}
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                  <div className="text-[11px] font-semibold uppercase text-slate-400">Contato</div>
                  <div className="mt-1.5 space-y-1 text-sm text-slate-700">
                    <div className="flex items-center gap-2">
                      <Phone className="h-3.5 w-3.5 text-slate-400" />
                      <span>{viewingMember.phone || 'Não informado'}</span>
                    </div>
                    {viewingMember.email && (
                      <div className="flex items-center gap-2">
                        <Mail className="h-3.5 w-3.5 text-slate-400" />
                        <span className="truncate">{viewingMember.email}</span>
                      </div>
                    )}
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                  <div className="text-[11px] font-semibold uppercase text-slate-400">
                    {isFederation ? 'Sociedade Local' : 'Datas'}
                  </div>
                  <div className="mt-1.5 space-y-1 text-sm text-slate-700">
                    {isFederation ? (
                      <div className="flex items-center gap-2">
                        <Building2 className="h-3.5 w-3.5 text-slate-400" />
                        <span>{viewingMember.local_society || 'Não informada'}</span>
                      </div>
                    ) : (
                      <>
                        <div className="flex items-center gap-2">
                          <Calendar className="h-3.5 w-3.5 text-slate-400" />
                          <span>
                            Nasc.: {formatDate(viewingMember.birth_date)}
                            {calcAge(viewingMember.birth_date) !== null
                              ? ` (${calcAge(viewingMember.birth_date)} anos)`
                              : ''}
                          </span>
                        </div>
                        {viewingMember.join_date && (
                          <div className="text-xs text-slate-500">
                            Ingresso: {formatDate(viewingMember.join_date)}
                          </div>
                        )}
                      </>
                    )}
                  </div>
                </div>
              </div>

              {/* Endereço e Mapa */}
              {!isFederation && (
                <div className="rounded-xl border border-slate-200 bg-white p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-500">
                      <MapPin className="h-4 w-4 text-blue-600" />
                      <span>Endereço e Localização</span>
                    </div>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => openEdit(viewingMember)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 hover:text-[#1a2a6c]"
                      >
                        <Pencil className="h-3 w-3" />
                        <span>Editar endereço / mapa</span>
                      </button>
                      {viewingMember.latitude != null && viewingMember.longitude != null && (
                        <a
                          href={`https://www.google.com/maps?q=${viewingMember.latitude},${viewingMember.longitude}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:underline"
                        >
                          <span>Abrir no Google Maps</span>
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </div>
                  </div>

                  <p className="mt-2 text-sm text-slate-700">
                    {formatAddress(viewingMember) || 'Endereço não cadastrado.'}
                  </p>

                  {viewingMember.latitude != null && viewingMember.longitude != null ? (
                    <div className="mt-3 overflow-hidden rounded-xl border border-slate-200">
                      <iframe
                        title={`Mapa de ${viewingMember.full_name}`}
                        src={`https://www.openstreetmap.org/export/embed.html?bbox=${viewingMember.longitude - 0.008},${viewingMember.latitude - 0.006},${viewingMember.longitude + 0.008},${viewingMember.latitude + 0.006}&layer=mapnik&marker=${viewingMember.latitude},${viewingMember.longitude}`}
                        className="h-52 w-full border-0"
                        loading="lazy"
                      />
                    </div>
                  ) : (
                    <div className="mt-3 flex items-center justify-between rounded-xl border border-dashed border-slate-200 bg-slate-50 px-3.5 py-3 text-xs text-slate-500">
                      <span>Nenhuma posição marcada no mapa ainda.</span>
                      <button
                        type="button"
                        onClick={() => openEdit(viewingMember)}
                        className="font-semibold text-blue-600 hover:underline"
                      >
                        Marcar no mapa
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Resumo Mensalidades & ACI (UMP Local) */}
              {isLocalUmp && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                    <div className="text-xs font-bold text-slate-700">
                      Mensalidades {currentYear}
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1">
                      {memberMonthly.map((m) => (
                        <span
                          key={m.month_num}
                          className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                            m.is_paid
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-white text-slate-400 ring-1 ring-slate-200'
                          }`}
                        >
                          {m.month_label.slice(0, 3)}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                    <div className="text-xs font-bold text-slate-700">ACI {currentYear}</div>
                    {memberAci ? (
                      <div className="mt-2 space-y-1.5">
                        <div className="flex justify-between text-xs">
                          <span className="text-slate-500">Pago / Meta</span>
                          <span className="font-bold text-slate-800">
                            {formatCurrency(memberAci.total_paid)} /{' '}
                            {formatCurrency(memberAci.aci_year_value)}
                          </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
                          <div
                            className="h-full rounded-full bg-emerald-600"
                            style={{ width: `${Math.min(100, memberAci.progress_percent)}%` }}
                          />
                        </div>
                      </div>
                    ) : (
                      <div className="mt-2 text-xs text-slate-400">Carregando...</div>
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-slate-100 px-6 py-3.5">
              <button
                type="button"
                onClick={() => openEdit(viewingMember)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#1a2a6c] px-4 py-2 text-sm font-semibold text-white hover:opacity-95"
              >
                <Pencil className="h-4 w-4" />
                <span>Editar Cadastro</span>
              </button>
              <button
                type="button"
                onClick={() => setViewingMember(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Cadastro/Edição (com Endereço + Mapa Interativo) */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="flex max-h-[92vh] w-full max-w-2xl flex-col rounded-2xl bg-white shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
              <h2 className="text-lg font-bold text-slate-900">
                {editing
                  ? isFederation
                    ? 'Editar Delegado'
                    : 'Editar Sócio'
                  : isFederation
                    ? 'Novo Delegado'
                    : 'Novo Sócio'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="flex flex-1 flex-col overflow-hidden">
              <div className="flex-1 space-y-4 overflow-y-auto px-6 py-5">
                {formError && (
                  <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                    {formError}
                  </div>
                )}

                {!isFederation && (
                  <div className="flex items-center gap-3.5 rounded-xl border border-slate-200 bg-slate-50 p-3">
                    <Avatar name={fullName || '?'} avatarUrl={photoPreview} size="lg" />
                    <div className="flex-1">
                      <div className="text-xs font-semibold text-slate-700">Foto do Sócio</div>
                      <label className="mt-1.5 inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50">
                        <Camera className="h-3.5 w-3.5" />
                        <span>Escolher Foto</span>
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          className="hidden"
                          onChange={handlePhotoChange}
                        />
                      </label>
                    </div>
                  </div>
                )}

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Nome Completo
                  </label>
                  <input
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500"
                    placeholder="Nome completo"
                  />
                </div>

                {isFederation ? (
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">
                      Sociedade Local
                    </label>
                    <select
                      value={localSociety}
                      onChange={(e) => setLocalSociety(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500"
                    >
                      <option value="">Selecione...</option>
                      <option value="Diretoria">Diretoria</option>
                      {locals
                        .filter((l) => l.is_active !== false)
                        .map((l) => (
                          <option key={l.id} value={l.name}>
                            {l.name}
                          </option>
                        ))}
                    </select>
                  </div>
                ) : (
                  <>
                    <div className="grid gap-3 sm:grid-cols-3">
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-600">
                          Tipo
                        </label>
                        <select
                          value={memberType}
                          onChange={(e) => setMemberType(e.target.value as 'ativo' | 'cooperador')}
                          className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500"
                        >
                          <option value="ativo">Ativo</option>
                          <option value="cooperador">Cooperador</option>
                        </select>
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-600">
                          Nascimento
                        </label>
                        <input
                          type="date"
                          value={birthDate}
                          onChange={(e) => setBirthDate(e.target.value)}
                          className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-600">
                          Data de Entrada
                        </label>
                        <input
                          type="date"
                          value={joinDate}
                          onChange={(e) => setJoinDate(e.target.value)}
                          className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500"
                        />
                      </div>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-600">
                          E-mail <span className="font-normal text-slate-400">(opcional)</span>
                        </label>
                        <input
                          type="email"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500"
                          placeholder="socio@email.com"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-600">
                          Telefone / WhatsApp
                        </label>
                        <input
                          type="tel"
                          value={phone}
                          onChange={(e) => setPhone(maskPhone(e.target.value))}
                          className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500"
                          placeholder="(83) 99999-9999"
                        />
                      </div>
                    </div>
                  </>
                )}

                {isFederation && (
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">
                      Telefone / WhatsApp
                    </label>
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(maskPhone(e.target.value))}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500"
                      placeholder="(83) 99999-9999"
                    />
                  </div>
                )}

                {!isFederation && (
                  <>
                    <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-700">
                      <input
                        type="checkbox"
                        checked={isBoardMember}
                        onChange={(e) => setIsBoardMember(e.target.checked)}
                        className="h-4 w-4 rounded border-slate-300 text-blue-600"
                      />
                      <span>Membro da Diretoria</span>
                    </label>

                    {/* Endereço Residencial */}
                    <div className="border-t border-slate-100 pt-4">
                      <div className="mb-3 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-500">
                        <MapPin className="h-3.5 w-3.5 text-blue-600" />
                        <span>Endereço Residencial</span>
                      </div>

                      <div className="grid gap-3 sm:grid-cols-3">
                        <div>
                          <label className="mb-1 block text-xs font-semibold text-slate-600">
                            CEP
                          </label>
                          <div className="relative">
                            <input
                              type="text"
                              value={cep}
                              onChange={(e) => setCep(maskCep(e.target.value))}
                              onBlur={handleCepLookup}
                              placeholder="00000-000"
                              maxLength={9}
                              className="w-full rounded-xl border border-slate-200 px-3 py-2 pr-8 text-sm outline-none focus:border-blue-500"
                            />
                            {cepLoading && (
                              <Loader2 className="absolute top-1/2 right-2.5 h-3.5 w-3.5 -translate-y-1/2 animate-spin text-blue-600" />
                            )}
                          </div>
                        </div>
                        <div className="sm:col-span-2">
                          <label className="mb-1 block text-xs font-semibold text-slate-600">
                            Logradouro (Rua / Av.)
                          </label>
                          <input
                            type="text"
                            value={logradouro}
                            onChange={(e) => setLogradouro(e.target.value)}
                            placeholder="Nome da rua"
                            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500"
                          />
                        </div>
                      </div>

                      <div className="mt-3 grid gap-3 sm:grid-cols-4">
                        <div>
                          <label className="mb-1 block text-xs font-semibold text-slate-600">
                            Número
                          </label>
                          <input
                            type="text"
                            value={numero}
                            onChange={(e) => setNumero(e.target.value)}
                            placeholder="Nº"
                            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-xs font-semibold text-slate-600">
                            Bairro
                          </label>
                          <input
                            type="text"
                            value={bairro}
                            onChange={(e) => setBairro(e.target.value)}
                            placeholder="Bairro"
                            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-xs font-semibold text-slate-600">
                            Cidade
                          </label>
                          <input
                            type="text"
                            value={cidade}
                            onChange={(e) => setCidade(e.target.value)}
                            placeholder="Cidade"
                            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-xs font-semibold text-slate-600">
                            UF
                          </label>
                          <input
                            type="text"
                            value={estado}
                            onChange={(e) => setEstado(e.target.value.toUpperCase().slice(0, 2))}
                            placeholder="PB"
                            maxLength={2}
                            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm uppercase outline-none focus:border-blue-500"
                          />
                        </div>
                      </div>
                    </div>

                    {/* Localização interativa no Mapa */}
                    <div className="space-y-2.5 pt-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-500">
                          <MapIcon className="h-3.5 w-3.5 text-blue-600" />
                          <span>Localização no Mapa</span>
                        </div>
                        <div className="flex items-center gap-2">
                          {latitude !== null && longitude !== null && (
                            <button
                              type="button"
                              onClick={() => {
                                setLatitude(null)
                                setLongitude(null)
                                setGeoPrecision('nenhum')
                              }}
                              className="rounded-lg px-2 py-1 text-xs font-semibold text-slate-500 hover:bg-slate-100 hover:text-red-600"
                            >
                              Limpar pino
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleLocateOnMap()}
                            disabled={geoLoading}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
                          >
                            {geoLoading ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-600" />
                            ) : (
                              <Crosshair className="h-3.5 w-3.5 text-blue-600" />
                            )}
                            <span>{geoLoading ? 'Buscando...' : 'Localizar no Mapa'}</span>
                          </button>
                        </div>
                      </div>

                      <div
                        className={`rounded-xl border px-3 py-2 text-xs ${
                          geoPrecision === 'manual' || geoPrecision === 'exato'
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                            : geoPrecision === 'aproximado_rua' ||
                                geoPrecision === 'bairro' ||
                                geoPrecision === 'cidade'
                              ? 'border-amber-200 bg-amber-50 text-amber-800'
                              : 'border-slate-200 bg-slate-50 text-slate-600'
                        }`}
                      >
                        {geoPrecision === 'manual' || geoPrecision === 'exato' ? (
                          <span>
                            <strong>Localização Exata:</strong> Posição confirmada no mapa.
                          </span>
                        ) : geoPrecision === 'aproximado_rua' ? (
                          <span>
                            <strong>Localização Aproximada (Rua):</strong> Arraste o pino ou clique
                            no mapa para marcar o ponto exato.
                          </span>
                        ) : geoPrecision === 'bairro' || geoPrecision === 'cidade' ? (
                          <span>
                            <strong>Localização Aproximada (Bairro/Cidade):</strong> Clique no mapa
                            para marcar a residência.
                          </span>
                        ) : (
                          <span>
                            <strong>Sem coordenadas:</strong> Preencha o endereço e clique em
                            &ldquo;Localizar no Mapa&rdquo; ou clique diretamente no mapa abaixo.
                          </span>
                        )}
                      </div>

                      <LocationPickerMap
                        latitude={latitude}
                        longitude={longitude}
                        onChange={(lat, lng) => {
                          setLatitude(lat)
                          setLongitude(lng)
                          setGeoPrecision('manual')
                        }}
                      />

                      <p className="text-[11px] text-slate-400">
                        Clique no mapa ou arraste o pino para ajustar a posição exata da residência.
                      </p>
                    </div>
                  </>
                )}
              </div>

              <div className="flex justify-end gap-2 border-t border-slate-100 px-6 py-3.5">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saveMutation.isPending}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#1a2a6c] px-4 py-2 text-sm font-semibold text-white hover:opacity-95 disabled:opacity-60"
                >
                  {saveMutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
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
