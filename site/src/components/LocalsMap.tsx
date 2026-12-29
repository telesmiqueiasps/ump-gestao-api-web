import { useEffect, useRef } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'

export interface PublicLocalPin {
  id: string
  name: string
  church_name?: string | null
  pastor_name?: string | null
  logradouro?: string | null
  numero?: string | null
  bairro?: string | null
  cidade?: string | null
  estado?: string | null
  latitude?: number | null
  longitude?: number | null
  logo_url?: string | null
}

function esc(s: string) {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

export function LocalsMap({ locals }: { locals: PublicLocalPin[] }) {
  const ref = useRef<HTMLDivElement | null>(null)
  const pinned = locals.filter((l) => l.latitude != null && l.longitude != null)

  useEffect(() => {
    const el = ref.current
    if (!el) return

    const map = L.map(el, { scrollWheelZoom: false }).setView([-6.88, -38.23], 8)
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '© OpenStreetMap',
      maxZoom: 19,
    }).addTo(map)

    const bounds: [number, number][] = []

    pinned.forEach((l) => {
      const lat = l.latitude as number
      const lng = l.longitude as number
      bounds.push([lat, lng])

      const icon = L.divIcon({
        className: 'custom-site-pin',
        html: `
          <div style="display:flex;align-items:center;justify-content:center;width:34px;height:34px;filter:drop-shadow(0 2px 4px rgba(16,28,78,0.35));">
            <svg width="32" height="32" viewBox="0 0 24 24" fill="#101C4E" stroke="#E8A33D" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
              <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path>
              <circle cx="12" cy="10" r="3" fill="#ffffff" stroke="none"></circle>
            </svg>
          </div>
        `,
        iconSize: [34, 34],
        iconAnchor: [17, 32],
      })

      const addr = [
        l.logradouro ? `${l.logradouro}${l.numero ? `, ${l.numero}` : ''}` : null,
        l.bairro,
        l.cidade ? `${l.cidade}${l.estado ? ` - ${l.estado}` : ''}` : null,
      ]
        .filter(Boolean)
        .join(' • ')

      L.marker([lat, lng], { icon })
        .addTo(map)
        .bindPopup(`
          <div style="font-family:inherit;min-width:170px;">
            <strong style="font-size:13px;color:#101C4E;display:block;">${esc(l.name)}</strong>
            ${l.church_name ? `<div style="font-size:11px;color:#525D7A;margin-top:2px;">${esc(l.church_name)}</div>` : ''}
            ${addr ? `<div style="font-size:11px;color:#525D7A;margin-top:4px;">${esc(addr)}</div>` : ''}
            <a href="https://www.google.com/maps?q=${lat},${lng}" target="_blank" rel="noopener noreferrer"
               style="display:inline-block;margin-top:6px;font-size:11px;font-weight:700;color:#1E3A9F;text-decoration:underline;">
              Abrir no Google Maps
            </a>
          </div>
        `)
    })

    const timer = window.setTimeout(() => {
      map.invalidateSize()
      if (bounds.length > 0) {
        map.fitBounds(bounds, { padding: [45, 45], maxZoom: 14 })
      }
    }, 200)

    return () => {
      window.clearTimeout(timer)
      map.remove()
    }
  }, [pinned])

  return (
    <div className="relative overflow-hidden rounded-[16px] border border-[#E1E4EF] bg-white">
      <div ref={ref} className="z-0 h-[420px] w-full" />
      {pinned.length === 0 && (
        <div className="pointer-events-none absolute inset-x-0 top-4 z-[400] flex justify-center px-4">
          <div className="rounded-[10px] border border-[#E1E4EF] bg-white/95 px-4 py-2 text-xs font-semibold text-[#525D7A] shadow-xs">
            Nenhuma sociedade local possui coordenadas cadastradas no mapa ainda.
          </div>
        </div>
      )}
    </div>
  )
}
