import { useEffect, useRef } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { X, MapPin } from 'lucide-react'

export interface MapMemberPin {
  id: string
  full_name: string
  member_type: 'ativo' | 'cooperador'
  phone?: string | null
  logradouro?: string | null
  numero?: string | null
  bairro?: string | null
  avatar_url?: string | null
  latitude?: number | null
  longitude?: number | null
  is_active: boolean
}

interface MembersMapModalProps {
  members: MapMemberPin[]
  onClose: () => void
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

export function MembersMapModal({ members, onClose }: MembersMapModalProps) {
  const containerRef = useRef<HTMLDivElement | null>(null)

  const pinnedMembers = members.filter(
    (m) => m.is_active !== false && m.latitude != null && m.longitude != null,
  )

  useEffect(() => {
    const el = containerRef.current
    if (!el) return

    const map = L.map(el).setView([-7.12, -34.86], 12)
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '© OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map)

    const bounds: [number, number][] = []

    pinnedMembers.forEach((m) => {
      const lat = m.latitude as number
      const lng = m.longitude as number
      bounds.push([lat, lng])

      const initials = (m.full_name || '?')
        .split(' ')
        .filter(Boolean)
        .map((n) => n[0])
        .slice(0, 2)
        .join('')
        .toUpperCase()

      const inner = m.avatar_url
        ? `<img src="${escapeHtml(m.avatar_url)}" style="width:100%;height:100%;object-fit:cover;" />`
        : escapeHtml(initials)

      const icon = L.divIcon({
        className: 'custom-member-map-marker',
        html: `
          <div style="position:relative;width:40px;height:40px;">
            <div style="width:36px;height:36px;border-radius:50%;border:3px solid #1a2a6c;overflow:hidden;background:#1a2a6c;color:#fff;display:flex;align-items:center;justify-content:center;font-size:12px;font-weight:700;box-shadow:0 2px 6px rgba(15,23,42,0.3);">
              ${inner}
            </div>
            <div style="position:absolute;bottom:-2px;left:14px;width:0;height:0;border-left:6px solid transparent;border-right:6px solid transparent;border-top:8px solid #1a2a6c;"></div>
          </div>
        `,
        iconSize: [40, 40],
        iconAnchor: [20, 40],
      })

      const addr = m.logradouro
        ? `<div style="font-size:11px;color:#64748b;margin-top:4px;">${escapeHtml(m.logradouro)}${m.numero ? `, ${escapeHtml(m.numero)}` : ''}${m.bairro ? ` - ${escapeHtml(m.bairro)}` : ''}</div>`
        : ''
      const phone = m.phone
        ? `<div style="font-size:11px;color:#1e293b;margin-top:2px;">${escapeHtml(m.phone)}</div>`
        : ''

      L.marker([lat, lng], { icon })
        .addTo(map)
        .bindPopup(`
          <div style="font-family:inherit;min-width:150px;">
            <strong style="font-size:13px;color:#1a2a6c;display:block;">${escapeHtml(m.full_name)}</strong>
            <span style="display:inline-block;margin-top:2px;font-size:10px;font-weight:600;padding:1px 6px;border-radius:999px;background:#eff6ff;color:#1d4ed8;">
              ${m.member_type === 'ativo' ? 'Ativo' : 'Cooperador'}
            </span>
            ${phone}
            ${addr}
          </div>
        `)
    })

    const timer = window.setTimeout(() => {
      map.invalidateSize()
      if (bounds.length > 0) {
        map.fitBounds(bounds, { padding: [48, 48], maxZoom: 16 })
      }
    }, 180)

    return () => {
      window.clearTimeout(timer)
      map.remove()
    }
  }, [pinnedMembers])

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]"
      onClick={onClose}
    >
      <div
        className="flex h-[82vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
              <MapPin className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">Mapa dos Sócios</h2>
              <p className="text-xs text-slate-500">
                {pinnedMembers.length} {pinnedMembers.length === 1 ? 'sócio localizado' : 'sócios localizados'} no mapa
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="relative flex-1">
          <div ref={containerRef} className="h-full w-full" />
          {pinnedMembers.length === 0 && (
            <div className="pointer-events-none absolute inset-x-0 top-4 z-[400] flex justify-center px-4">
              <div className="rounded-xl border border-amber-200 bg-amber-50/95 px-4 py-2 text-xs font-medium text-amber-800 shadow-xs">
                Nenhum sócio ativo possui coordenadas cadastradas no mapa ainda.
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
