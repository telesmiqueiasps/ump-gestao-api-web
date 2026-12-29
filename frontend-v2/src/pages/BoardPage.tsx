import { useState, type ChangeEvent, type FormEvent } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Plus, Pencil, Trash2, Phone, Camera, X, Loader2 } from 'lucide-react'
import { api } from '../lib/api'
import { useAuth } from '../contexts/AuthContext'
import { Avatar } from '../components/Avatar'
import { getRoleLabel } from '../lib/format'

interface BoardMember {
  id: string
  member_name: string
  role: string
  fiscal_year: number
  contact?: string | null
  avatar_url?: string | null
}

const ALL_ROLES = [
  { value: 'presidente', label: 'Presidente' },
  { value: 'vice_presidente', label: 'Vice-Presidente' },
  { value: 'secretario_executivo', label: 'Secretário Executivo', fedOnly: true },
  { value: '1_secretario', label: '1º Secretário' },
  { value: '2_secretario', label: '2º Secretário' },
  { value: 'tesoureiro', label: 'Tesoureiro' },
  { value: 'secretario_presbiterial', label: 'Secretário Presbiterial', fedOnly: true },
  { value: 'conselheiro', label: 'Conselheiro', localOnly: true },
]

export function BoardPage() {
  const { user, isFederation, isLocalUmp } = useAuth()
  const queryClient = useQueryClient()
  const [year, setYear] = useState(new Date().getFullYear())

  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<BoardMember | null>(null)
  const [memberName, setMemberName] = useState('')
  const [role, setRole] = useState('presidente')
  const [contact, setContact] = useState('')
  const [photoFile, setPhotoFile] = useState<File | null>(null)
  const [photoPreview, setPhotoPreview] = useState<string | null>(null)
  const [removeAvatar, setRemoveAvatar] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  const availableRoles = ALL_ROLES.filter((r) => {
    if (r.fedOnly && !isFederation) return false
    if (r.localOnly && !isLocalUmp) return false
    return true
  })

  const { data: board = [], isLoading } = useQuery<BoardMember[]>({
    queryKey: ['board', user?.organization_id, year],
    queryFn: () => api.get<BoardMember[]>(`/api/board/?fiscal_year=${year}`),
  })

  const saveMutation = useMutation({
    mutationFn: async () => {
      const payload: Record<string, unknown> = {
        member_name: memberName.trim(),
        role,
        fiscal_year: year,
        contact: contact.trim() || null,
      }
      if (editing && removeAvatar && !photoFile) {
        payload.remove_avatar = true
      }

      const saved = editing
        ? await api.put<BoardMember>(`/api/board/${editing.id}`, payload)
        : await api.post<BoardMember>('/api/board/', payload)

      if (isFederation && photoFile && saved?.id) {
        const fd = new FormData()
        fd.append('file', photoFile)
        await api.upload(`/api/board/${saved.id}/avatar`, fd)
      }
      return saved
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['board', user?.organization_id, year] })
      setModalOpen(false)
    },
    onError: (err: Error) => setFormError(err.message),
  })

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/api/board/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['board', user?.organization_id, year] })
    },
  })

  const openNew = () => {
    setEditing(null)
    setMemberName('')
    setRole(availableRoles[0]?.value || 'presidente')
    setContact('')
    setPhotoFile(null)
    setPhotoPreview(null)
    setRemoveAvatar(false)
    setFormError(null)
    setModalOpen(true)
  }

  const openEdit = (m: BoardMember) => {
    setEditing(m)
    setMemberName(m.member_name)
    setRole(m.role)
    setContact(m.contact || '')
    setPhotoFile(null)
    setPhotoPreview(m.avatar_url || null)
    setRemoveAvatar(false)
    setFormError(null)
    setModalOpen(true)
  }

  const handlePhotoChange = (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]
    if (!f) return
    setPhotoFile(f)
    setRemoveAvatar(false)
    const reader = new FileReader()
    reader.onload = (ev) => setPhotoPreview((ev.target?.result as string) || null)
    reader.readAsDataURL(f)
  }

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (!memberName.trim()) {
      setFormError('Informe o nome do membro.')
      return
    }
    setFormError(null)
    saveMutation.mutate()
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Diretoria</h1>
          <p className="text-sm text-slate-500">Composição da diretoria por ano de mandato</p>
        </div>

        <div className="flex items-center gap-2.5">
          <select
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700 outline-none focus:border-blue-500"
          >
            {[2023, 2024, 2025, 2026, 2027].map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={openNew}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#1a2a6c] px-4 py-2 text-sm font-semibold text-white shadow-xs transition hover:opacity-95"
          >
            <Plus className="h-4 w-4" />
            <span>Adicionar</span>
          </button>
        </div>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-12">
          <Loader2 className="h-6 w-6 animate-spin text-blue-600" />
        </div>
      ) : board.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white py-14 text-center text-sm text-slate-500">
          Nenhum membro da diretoria cadastrado para {year}.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {board.map((m) => (
            <div
              key={m.id}
              className="flex min-w-0 flex-col justify-between overflow-hidden rounded-2xl border border-slate-200 bg-white p-4 shadow-xs transition hover:border-slate-300 sm:p-5"
            >
              <div className="min-w-0">
                <div className="flex min-w-0 items-center gap-3">
                  <Avatar name={m.member_name} avatarUrl={m.avatar_url} size="lg" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-bold text-slate-900">{m.member_name}</div>
                    <span className="mt-1 inline-block max-w-full truncate rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-700">
                      {getRoleLabel(m.role)}
                    </span>
                  </div>
                </div>

                {m.contact && (
                  <div className="mt-3 flex min-w-0 items-center gap-1.5 text-xs text-slate-500">
                    <Phone className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{m.contact}</span>
                  </div>
                )}
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
                <span className="text-xs font-medium text-slate-400">Mandato {m.fiscal_year}</span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => openEdit(m)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <Pencil className="h-3 w-3" />
                    <span>Editar</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (window.confirm(`Remover ${m.member_name} da diretoria?`)) {
                        deleteMutation.mutate(m.id)
                      }
                    }}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                    title="Excluir"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">
                {editing ? 'Editar Membro' : 'Adicionar Membro'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {formError && (
              <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                {formError}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              {isFederation && (
                <div className="flex items-center gap-3.5 rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <Avatar name={memberName || '?'} avatarUrl={photoPreview} size="lg" />
                  <div className="flex-1">
                    <div className="text-xs font-semibold text-slate-700">Foto do Membro</div>
                    <div className="mt-1.5 flex items-center gap-2">
                      <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50">
                        <Camera className="h-3.5 w-3.5" />
                        <span>Escolher</span>
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          className="hidden"
                          onChange={handlePhotoChange}
                        />
                      </label>
                      {photoPreview && (
                        <button
                          type="button"
                          onClick={() => {
                            setPhotoFile(null)
                            setPhotoPreview(null)
                            setRemoveAvatar(true)
                          }}
                          className="text-xs font-semibold text-red-600 hover:underline"
                        >
                          Remover
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Nome completo</label>
                <input
                  type="text"
                  value={memberName}
                  onChange={(e) => setMemberName(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500"
                  placeholder="Nome do membro"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Cargo</label>
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500"
                >
                  {availableRoles.map((r) => (
                    <option key={r.value} value={r.value}>
                      {r.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Contato (opcional)
                </label>
                <input
                  type="tel"
                  value={contact}
                  onChange={(e) => setContact(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500"
                  placeholder="(83) 99999-9999"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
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
