import maplibregl, { type Map as MLMap } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { Building, Quartier } from '../data/types'
import { cn } from './kit'

/**
 * Maquette 3D de Monaco à partir des données OpenStreetMap (© contributeurs OSM),
 * embarquées dans l'application : aucun serveur de tuiles, aucune carte Google.
 */

export interface Marker {
  value: string
  tone: 'brand' | 'ok' | 'warn' | 'crit' | 'neutral' | 'prospect'
  pulse?: boolean
}
const toneColor = { brand: '#1f6bff', ok: '#1f6bff', warn: '#f59e0b', crit: '#ef4444', neutral: '#7f9ee0', prospect: '#8b5cf6' }

type Geo = { managed: Record<string, { c: [number, number]; poly: [number, number][]; h: number }>; streets: Record<string, [number, number][]>; centers: Record<string, [number, number]>; sea: [number, number][] }
let G: Geo = { managed: {}, streets: {}, centers: {}, sea: [] }
let CITY: { buildings: unknown; roads: unknown; parks: unknown } | null = null
let loading: Promise<void> | null = null
/** Données géographiques chargées une seule fois, à la première ouverture de la carte. */
export function loadGeo() {
  if (!loading)
    loading = Promise.all([fetch('./geo/geo.json').then((r) => r.json()), fetch('./geo/monaco.json').then((r) => r.json())]).then(([g, c]) => {
      G = g
      CITY = c
    })
  return loading
}

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[’'-]/g, ' ').replace(/\s+/g, ' ').trim()

/** Position d'un immeuble : donnée réelle si connue, sinon déduite de sa rue, sinon de son quartier. */
export function locate(b: Building): { c: [number, number]; poly: [number, number][]; h: number } {
  const known = G.managed[b.id]
  if (known) return known
  const street = norm(b.address.replace(/^\d+\s+/, ''))
  const key = Object.keys(G.streets).find((k) => k === street || k.includes(street) || street.includes(k))
  const num = parseInt(b.address) || 1
  let c: [number, number] = (G.centers[b.quartier] as [number, number]) ?? [7.4246, 43.7384]
  if (key) {
    const pts = G.streets[key]
    c = pts[Math.min(pts.length - 1, Math.floor((pts.length * Math.min(num, 60)) / 62))]
  }
  const dx = 0.00009
  const dy = 0.00007
  return { c, poly: [[c[0] - dx, c[1] - dy], [c[0] + dx, c[1] - dy], [c[0] + dx, c[1] + dy], [c[0] - dx, c[1] + dy], [c[0] - dx, c[1] - dy]], h: Math.max(12, b.floors * 3.3) }
}

const HOME = { center: [7.4262, 43.7392] as [number, number], zoom: 14.15, pitch: 55, bearing: -32 }

export function Map3D({
  buildings,
  lotCount,
  quartier,
  selected,
  onQuartier,
  onSelect,
  marker,
  quartierStat,
  padLeft = 0,
  compact = false,
  padBottom = 0,
  peek = null,
}: {
  buildings: Building[]
  lotCount: (b: Building) => number
  quartier: Quartier | null
  selected: string | null
  onQuartier: (q: Quartier | null) => void
  onSelect: (id: string | null) => void
  marker: (b: Building) => Marker | null
  quartierStat: (q: Quartier) => Marker | null
  padLeft?: number
  /** Téléphone : cadrage plus large, repères plus petits, place pour le panneau du bas. */
  compact?: boolean
  padBottom?: number
  /** Aperçu au survol d'une tâche : la caméra s'approche de l'immeuble sans ouvrir son panneau. */
  peek?: string | null
}) {
  const home = compact ? { center: [7.4212, 43.7408] as [number, number], zoom: 13.1, pitch: 45, bearing: -38 } : HOME
  const homePad = { left: padLeft, right: 0, top: compact ? 110 : 60, bottom: 60 + padBottom }
  const el = useRef<HTMLDivElement>(null)
  const map = useRef<MLMap | null>(null)
  const [ready, setReady] = useState(false)
  const [frame, setFrame] = useState(0)
  const [zoom, setZoom] = useState(HOME.zoom)

  const [geoReady, setGeoReady] = useState(!!CITY)
  useEffect(() => {
    loadGeo().then(() => setGeoReady(true))
  }, [])
  const placed = useMemo(() => (geoReady ? buildings.map((b) => ({ b, ...locate(b) })) : []), [buildings, geoReady])
  const quartiers = useMemo(() => [...new Set(buildings.map((b) => b.quartier))] as Quartier[], [buildings])

  // Création de la carte
  useEffect(() => {
    if (!el.current || !geoReady || !CITY) return
    const taken = new Set(Object.values(G.managed).map((m) => JSON.stringify(m.poly[0])))
    const city = { ...CITY, buildings: { type: 'FeatureCollection', features: ((CITY.buildings as { features: { geometry: { coordinates: [number, number][][] } }[] }).features).filter((f) => !taken.has(JSON.stringify(f.geometry.coordinates[0][0]))) } }
    const sea = { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [[...G.sea, G.sea[0]]] } }
    const m = new maplibregl.Map({
      container: el.current,
      attributionControl: false,
      center: [7.4236, 43.7345],
      zoom: 13.6,
      pitch: 30,
      bearing: -10,
      maxBounds: [
        [7.36, 43.69],
        [7.5, 43.775],
      ],
      style: {
        version: 8,
        sources: {
          sea: { type: 'geojson', data: sea as never },
          parks: { type: 'geojson', data: (city as never as { parks: unknown }).parks as never },
          roads: { type: 'geojson', data: (city as never as { roads: unknown }).roads as never },
          city: { type: 'geojson', data: (city as never as { buildings: unknown }).buildings as never },
          managed: { type: 'geojson', data: { type: 'FeatureCollection', features: [] } },
        },
        layers: [
          { id: 'land', type: 'background', paint: { 'background-color': '#eef3fb' } },
          { id: 'parks', type: 'fill', source: 'parks', paint: { 'fill-color': '#d4eedf', 'fill-opacity': 0.9 } },
          { id: 'sea', type: 'fill', source: 'sea', paint: { 'fill-color': '#2f74ff' } },
          { id: 'shore-glow', type: 'line', source: 'sea', paint: { 'line-color': '#a9dcff', 'line-width': ['interpolate', ['linear'], ['zoom'], 13, 4, 17, 18], 'line-blur': ['interpolate', ['linear'], ['zoom'], 13, 4, 17, 14], 'line-opacity': 0.75 } },
          { id: 'shore', type: 'line', source: 'sea', paint: { 'line-color': '#ffffff', 'line-width': 1.4, 'line-opacity': 0.9 } },
          { id: 'roads-minor', type: 'line', source: 'roads', filter: ['==', ['get', 'c'], 'minor'], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#ffffff', 'line-width': ['interpolate', ['exponential', 1.6], ['zoom'], 13, 0.4, 16, 2.6, 18, 9] } },
          { id: 'roads-major-case', type: 'line', source: 'roads', filter: ['==', ['get', 'c'], 'major'], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#c9d7f0', 'line-width': ['interpolate', ['exponential', 1.6], ['zoom'], 13, 1.6, 16, 6, 18, 18] } },
          { id: 'roads-major', type: 'line', source: 'roads', filter: ['==', ['get', 'c'], 'major'], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#ffffff', 'line-width': ['interpolate', ['exponential', 1.6], ['zoom'], 13, 1, 16, 4.2, 18, 14] } },
          {
            id: 'city',
            type: 'fill-extrusion',
            source: 'city',
            paint: {
              'fill-extrusion-color': ['interpolate', ['linear'], ['get', 'h'], 0, '#f4f7fd', 30, '#e2eaf8', 80, '#cfdcf4', 160, '#b9cbee'],
              'fill-extrusion-height': ['get', 'h'],
              'fill-extrusion-opacity': 0.94,
              'fill-extrusion-vertical-gradient': true,
            },
          },
          {
            id: 'managed',
            type: 'fill-extrusion',
            source: 'managed',
            paint: {
              'fill-extrusion-color': ['case', ['get', 'sel'], '#0a3fd0', ['match', ['get', 'tone'], 'crit', '#ef4444', 'warn', '#f59e0b', 'prospect', '#8b5cf6', 'dim', '#9db6ea', '#1f6bff']],
              'fill-extrusion-height': ['+', ['get', 'h'], 1.5],
              'fill-extrusion-opacity': 0.97,
              'fill-extrusion-vertical-gradient': true,
            },
          },
        ],
      },
    })
    m.on('load', () => {
      m.setLight({ anchor: 'viewport', color: '#ffffff', intensity: 0.32, position: [1.4, 210, 35] })
      setReady(true)
      m.flyTo({ ...home, duration: 2600, essential: true, padding: homePad })
    })
    const tick = () => setFrame((f) => f + 1)
    m.on('move', tick)
    m.on('zoom', () => setZoom(m.getZoom()))
    m.on('click', 'managed', (e) => {
      const id = e.features?.[0]?.properties?.id as string | undefined
      if (id) onSelectRef.current(id)
    })
    m.on('mouseenter', 'managed', () => (m.getCanvas().style.cursor = 'pointer'))
    m.on('mouseleave', 'managed', () => (m.getCanvas().style.cursor = ''))
    map.current = m
    if ((window as unknown as { __VIDEO__?: boolean }).__VIDEO__) (window as unknown as { __map: MLMap }).__map = m
    return () => m.remove()
  }, [geoReady])

  const onSelectRef = useRef(onSelect)
  onSelectRef.current = onSelect

  // Volumes des immeubles gérés, colorés selon le filtre
  useEffect(() => {
    const m = map.current
    if (!m || !ready) return
    const features = placed.map(({ b, poly, h }) => {
      const mk = marker(b)
      const tone = selected === b.id || peek === b.id ? 'sel' : mk ? (mk.tone === 'crit' ? 'crit' : mk.tone === 'warn' ? 'warn' : mk.tone === 'prospect' ? 'prospect' : 'brand') : 'dim'
      return { type: 'Feature', properties: { id: b.id, h, tone, sel: selected === b.id }, geometry: { type: 'Polygon', coordinates: [poly] } }
    })
    ;(m.getSource('managed') as maplibregl.GeoJSONSource)?.setData({ type: 'FeatureCollection', features } as never)
  }, [placed, marker, selected, ready, peek])

  // Caméra
  useEffect(() => {
    const m = map.current
    if (!m || !ready) return
    const sel = placed.find((p) => p.b.id === selected)
    if (sel) {
      m.flyTo({ center: sel.c, zoom: compact ? 16.6 : 17.2, pitch: 62, bearing: m.getBearing(), duration: 1800, padding: compact ? { left: 0, right: 0, top: 90, bottom: padBottom } : { left: padLeft, right: 460, top: 80, bottom: 80 }, essential: true })
      return
    }
    const pk = peek ? placed.find((p) => p.b.id === peek) : undefined
    if (pk && !quartier) {
      m.flyTo({ center: pk.c, zoom: 16.2, pitch: 58, bearing: m.getBearing(), duration: 1100, padding: { left: padLeft, right: 80, top: 80, bottom: 80 }, essential: true })
      return
    }
    if (quartier) {
      const pts = placed.filter((p) => p.b.quartier === quartier).map((p) => p.c)
      if (pts.length) {
        const bounds = pts.reduce((bb, c) => bb.extend(c), new maplibregl.LngLatBounds(pts[0], pts[0]))
        if (compact) {
          m.flyTo({ center: bounds.getCenter(), zoom: 15.4, pitch: 56, bearing: m.getBearing(), duration: 1800, padding: { left: 0, right: 0, top: 80, bottom: padBottom } })
          return
        }
        m.fitBounds(bounds, { padding: compact ? { left: 40, right: 40, top: 130, bottom: padBottom + 40 } : { left: padLeft + 60, right: 80, top: 160, bottom: 140 }, pitch: 58, bearing: m.getBearing(), maxZoom: compact ? 16.2 : 16.6, duration: 1800 })
      }
      return
    }
    m.flyTo({ ...home, duration: 1800, padding: homePad })
  }, [quartier, selected, ready, padBottom, peek])

  // Repères projetés à l'écran
  const showBuildings = !!quartier || zoom >= 15.7
  const project = (c: [number, number]) => {
    const m = map.current
    if (!m) return null
    const p = m.project(c)
    return { x: p.x, y: p.y }
  }
  void frame

  return (
    <div className="absolute inset-0">
      <div ref={el} style={{ position: "absolute", inset: 0 }} />
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(130%_70%_at_50%_-10%,rgba(246,248,253,0.9)_0%,rgba(246,248,253,0)_45%)]" />
      {ready && (
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          <AnimatePresence>
            {!showBuildings &&
              quartiers.map((q) => {
                const c = G.centers[q] as [number, number] | undefined
                if (!c) return null
                const p = project(c)
                if (!p) return null
                const n = buildings.filter((b) => b.quartier === q).reduce((a, b) => a + lotCount(b), 0)
                const st = quartierStat(q)
                return (
                  <motion.button
                    key={q}
                    initial={{ opacity: 0, scale: 0.8 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.8 }}
                    onClick={() => onQuartier(q)}
                    className={cn('pointer-events-auto absolute flex -translate-x-1/2 -translate-y-full items-center rounded-full bg-white/95 whitespace-nowrap shadow-[0_14px_34px_-12px_rgba(10,63,208,0.55)] ring-1 ring-white backdrop-blur hover:scale-105', compact ? 'gap-1.5 py-1 pr-2 pl-1' : 'gap-2.5 py-1.5 pr-3 pl-1.5')}
                    style={{ left: p.x, top: p.y - 6 }}
                  >
                    <span className={cn('flex items-center justify-center rounded-full bg-gradient-to-br from-[#5b9bff] to-[#0a3fd0] font-bold text-white', compact ? 'h-6 min-w-6 px-1.5 text-[11px]' : 'h-9 min-w-9 px-2 text-[14px]')}>{n}</span>
                    <span className="flex flex-col items-start leading-tight">
                      <span className={cn('font-bold text-[#0b1530]', compact ? 'text-[11px]' : 'text-[14px]')}>{q}</span>
                      {st && !compact && (
                        <span className="text-[11.5px] font-bold" style={{ color: toneColor[st.tone] }}>
                          {st.value}
                        </span>
                      )}
                    </span>
                    {st?.pulse && <span className="absolute -top-1 -right-1 h-3 w-3 animate-ping rounded-full bg-[#ef4444]" />}
                  </motion.button>
                )
              })}
            {showBuildings &&
              placed
                .filter((p) => !quartier || p.b.quartier === quartier || selected === p.b.id)
                .map(({ b, c, h }) => {
                  const m = map.current!
                  const base = project(c)
                  if (!base) return null
                  // décalage vertical approximatif pour se poser au-dessus du volume
                  const lift = Math.min(160, (h * Math.pow(2, m.getZoom() - 15.5) * 0.9 * m.getPitch()) / 60)
                  const mk = marker(b)
                  const active = selected === b.id
                  return (
                    <motion.button
                      key={b.id}
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: selected && !active ? 0.55 : 1, y: 0 }}
                      exit={{ opacity: 0 }}
                      onClick={() => onSelect(b.id)}
                      className={cn('pointer-events-auto absolute flex -translate-x-1/2 -translate-y-full items-center gap-1.5 rounded-full py-1 pr-2.5 pl-1 whitespace-nowrap shadow-[0_10px_24px_-10px_rgba(10,63,208,0.6)] transition-colors', active ? 'bg-navy text-white' : 'bg-white/95 text-[#0b1530] hover:bg-white')}
                      style={{ left: base.x, top: base.y - lift - 8 }}
                    >
                      <span className={cn('flex h-6 min-w-6 items-center justify-center rounded-full px-1.5 text-[11.5px] font-bold text-white', active ? 'bg-white/20' : '')} style={{ background: active ? undefined : mk ? toneColor[mk.tone] : '#1f6bff' }}>
                        {lotCount(b)}
                      </span>
                      <span className="text-[12px] font-bold">{b.name}</span>
                    </motion.button>
                  )
                })}
          </AnimatePresence>
        </div>
      )}
      <div className="pointer-events-none absolute right-3 bottom-2 text-[10px] text-[#0b1530]/40">© contributeurs OpenStreetMap</div>
    </div>
  )
}
