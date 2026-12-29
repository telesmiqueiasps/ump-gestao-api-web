export const ROLE_LABELS: Record<string, string> = {
  presidente: 'Presidente',
  vice_presidente: 'Vice-Presidente',
  '1_secretario': '1º Secretário(a)',
  '2_secretario': '2º Secretário(a)',
  tesoureiro: 'Tesoureiro(a)',
  secretario_executivo: 'Secretário(a) Executivo(a)',
  secretario_presbiterial: 'Secretário(a) Presbiterial',
  conselheiro: 'Conselheiro(a)',
}

export function formatCurrency(value: number | string | null | undefined): string {
  const num = Number(value || 0)
  return num.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}

export function formatDate(dateStr: string | null | undefined): string {
  if (!dateStr) return '—'
  const clean = dateStr.length === 10 ? `${dateStr}T12:00:00` : dateStr
  const d = new Date(clean)
  if (Number.isNaN(d.getTime())) return dateStr
  return d.toLocaleDateString('pt-BR')
}

export function getInitials(name: string | null | undefined): string {
  if (!name) return '?'
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
}

export function getRoleLabel(role: string): string {
  return ROLE_LABELS[role] || role
}
