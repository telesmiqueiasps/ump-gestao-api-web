import { useEffect, useRef } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'

interface LocationPickerMapProps {
  latitude: number | null
  longitude: number | null
  onChange: (lat: number, lng: number) => void
  height?: string
}

const DEFAULT_LAT = -7.12
const DEFAULT_LNG = -34.86

const pinIcon = L.divIcon({
  className: 'custom-location-pin',
  html: `
    <div style="display:flex;align-items:center;justify-content:center;width:32px;height:32px;filter:drop-shadow(0 2px 4px rgba(15,23,42,0.35));">
      <svg width="30" height="30" viewBox="0 0 24 24" fill="#1a2a6c" stroke="#ffffff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
        <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path>
        <circle cx="12" cy="10" r="3.2" fill="#ffffff"></circle>
      </svg>
    </div>
  `,
  iconSize: [32, 32],
  iconAnchor: [16, 30],
})

export function LocationPickerMap({
  latitude,
  longitude,
  onChange,
  height = '210px',
}: LocationPickerMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const mapRef = useRef<L.Map | null>(null)
  const markerRef = useRef<L.Marker | null>(null)
  const onChangeRef = useRef(onChange)
  onChangeRef.current = onChange

  useEffect(() => {
    const el = containerRef.current
    if (!el || mapRef.current) return

    const hasInitial = latitude !== null && longitude !== null
    const map = L.map(el, {
      center: [hasInitial ? latitude : DEFAULT_LAT, hasInitial ? longitude : DEFAULT_LNG],
      zoom: hasInitial ? 16 : 12,
    })

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '© OpenStreetMap',
      maxZoom: 19,
    }).addTo(map)

    map.on('click', (e: L.LeafletMouseEvent) => {
      onChangeRef.current(e.latlng.lat, e.latlng.lng)
    })

    mapRef.current = map

    const timer = window.setTimeout(() => {
      map.invalidateSize()
    }, 180)

    return () => {
      window.clearTimeout(timer)
      map.remove()
      mapRef.current = null
      markerRef.current = null
    }
  }, [])

  useEffect(() => {
    const map = mapRef.current
    if (!map) return

    if (latitude !== null && longitude !== null) {
      if (markerRef.current) {
        markerRef.current.setLatLng([latitude, longitude])
      } else {
        const marker = L.marker([latitude, longitude], {
          draggable: true,
          icon: pinIcon,
        }).addTo(map)

        marker.on('dragend', () => {
          const pos = marker.getLatLng()
          onChangeRef.current(pos.lat, pos.lng)
        })
        markerRef.current = marker
      }
      const targetZoom = Math.max(map.getZoom(), 15)
      map.setView([latitude, longitude], targetZoom, { animate: true })
    } else if (markerRef.current) {
      map.removeLayer(markerRef.current)
      markerRef.current = null
    }
  }, [latitude, longitude])

  return (
    <div
      ref={containerRef}
      style={{ height }}
      className="relative z-0 w-full overflow-hidden rounded-xl border border-slate-200"
    />
  )
}
