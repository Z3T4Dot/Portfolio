// Blueprint 09 §4.1 (platform/) y dirección del hub de 2026-10-19: disposición del escritorio de
// ventanas. Funciones puras, sin DOM ni React. El estado vive en píxeles del escritorio de referencia
// (1280×720) y la vista lo escala al tamaño real al escribir las variables CSS (G7): así el prerender
// es determinista, lo guardado sirve en cualquier tamaño y un cambio de tamaño solo vuelve a escalar.

export const REF_W = 1280
export const REF_H = 720
/** Ancho del contenedor por debajo del cual no hay arrastre libre (09 §13: táctil y estrecho). */
export const COMPACT_MAX = 760
/** Mínimo por defecto de una ventana, en píxeles CSS reales. */
export const DEFAULT_MIN: Size = { w: 240, h: 160 }

export type WinState = 'open' | 'minimized' | 'maximized' | 'closed'

export interface Rect {
  readonly x: number
  readonly y: number
  readonly w: number
  readonly h: number
}

export interface Size {
  readonly w: number
  readonly h: number
}

export interface Win extends Rect {
  /** Orden de apilado: 1 abajo, N arriba, sin repetidos. */
  readonly z: number
  readonly state: WinState
  /** Se minimizó estando maximizada: al restaurarla vuelve maximizada. */
  readonly wasMax: boolean
}

export type Layout = Readonly<Record<string, Win>>

export interface Seed {
  readonly id: string
  readonly initial: Rect
}

export type Action =
  | { type: 'open'; id: string; initial: Rect }
  /** Como `open`, pero no abre una ventana cerrada. */
  | { type: 'show'; id: string }
  | { type: 'close'; id: string }
  | { type: 'minimize'; id: string }
  | { type: 'toggleMax'; id: string }
  | { type: 'unmax'; id: string }
  | { type: 'raise'; id: string }
  /** Geometría nueva en unidades de referencia; una ventana maximizada vuelve a su tamaño. */
  | { type: 'place'; id: string; rect: Rect }
  | { type: 'reset'; seeds: readonly Seed[] }
  | { type: 'restore'; saved: Readonly<Partial<Record<string, Win>>> }

export const isVisible = (win: Win | undefined): boolean => win?.state === 'open' || win?.state === 'maximized'

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max)

/** Reasigna z = 1..N según el orden actual (empates: orden de inserción). */
function normalize(layout: Record<string, Win>): Layout {
  const ids = Object.keys(layout).sort((a, b) => (layout[a]?.z ?? 0) - (layout[b]?.z ?? 0))
  const out: Record<string, Win> = {}
  ids.forEach((id, index) => {
    const win = layout[id]
    if (win) out[id] = win.z === index + 1 ? win : { ...win, z: index + 1 }
  })
  return out
}

/** Las ventanas en el orden de las definiciones; las de `initiallyOpen` se abren en ese orden (la última queda arriba). */
export function initLayout(seeds: readonly Seed[], initiallyOpen: readonly string[]): Layout {
  let layout: Layout = Object.fromEntries(
    seeds.map(({ id, initial }, index): [string, Win] => [
      id,
      { ...pickRect(initial), z: index + 1, state: 'closed', wasMax: false },
    ]),
  )
  for (const id of initiallyOpen) {
    const seed = seeds.find((s) => s.id === id)
    if (seed) layout = reduce(layout, { type: 'open', id, initial: seed.initial })
  }
  return layout
}

const pickRect = ({ x, y, w, h }: Rect): Rect => ({ x, y, w, h })

function raise(layout: Layout, id: string): Layout {
  const win = layout[id]
  if (!win) return layout
  const top = Math.max(...Object.values(layout).map((w) => w.z))
  if (win.z === top) return layout
  return normalize({ ...layout, [id]: { ...win, z: top + 1 } })
}

function patch(layout: Layout, id: string, next: Partial<Win>): Layout {
  const win = layout[id]
  if (!win) return layout
  const changed = (Object.keys(next) as Array<keyof Win>).some((key) => next[key] !== win[key])
  return changed ? { ...layout, [id]: { ...win, ...next } } : layout
}

export function reduce(layout: Layout, action: Action): Layout {
  switch (action.type) {
    case 'open': {
      const win = layout[action.id]
      const base: Layout = win
        ? layout
        : normalize({
            ...layout,
            [action.id]: { ...pickRect(action.initial), z: 0, state: 'closed', wasMax: false },
          })
      const current = base[action.id]
      if (!current) return layout
      const opened = current.state === 'closed' ? patch(base, action.id, { state: 'open' }) : base
      return reduce(opened, { type: 'show', id: action.id })
    }
    case 'show': {
      const win = layout[action.id]
      if (!win || win.state === 'closed') return layout
      const state: WinState = win.state === 'minimized' ? (win.wasMax ? 'maximized' : 'open') : win.state
      return raise(patch(layout, action.id, { state, wasMax: false }), action.id)
    }
    case 'close':
      return patch(layout, action.id, { state: 'closed', wasMax: false })
    case 'minimize': {
      const win = layout[action.id]
      if (!isVisible(win)) return layout
      return patch(layout, action.id, { state: 'minimized', wasMax: win?.state === 'maximized' })
    }
    case 'toggleMax': {
      const win = layout[action.id]
      if (!isVisible(win)) return layout
      const state: WinState = win?.state === 'maximized' ? 'open' : 'maximized'
      return raise(patch(layout, action.id, { state }), action.id)
    }
    case 'unmax':
      return layout[action.id]?.state === 'maximized' ? patch(layout, action.id, { state: 'open' }) : layout
    case 'raise':
      return raise(layout, action.id)
    case 'place': {
      const win = layout[action.id]
      if (!win || win.state === 'closed' || win.state === 'minimized') return layout
      return patch(layout, action.id, { ...pickRect(action.rect), state: 'open' })
    }
    case 'reset': {
      // "Ordenar ventanas": vuelve la geometría y el apilado iniciales; no abre ni cierra nada.
      const next: Record<string, Win> = {}
      action.seeds.forEach(({ id, initial }, index) => {
        const win = layout[id]
        if (!win) return
        next[id] = {
          ...pickRect(initial),
          z: index + 1,
          state: win.state === 'maximized' ? 'open' : win.state,
          wasMax: false,
        }
      })
      for (const [id, win] of Object.entries(layout)) next[id] ??= win
      return normalize(next)
    }
    case 'restore': {
      const next: Record<string, Win> = {}
      let changed = false
      for (const [id, win] of Object.entries(layout)) {
        const saved = action.saved[id]
        next[id] = saved ?? win
        changed ||= saved !== undefined
      }
      return changed ? normalize(next) : layout
    }
  }
}

/** La ventana activa: la de más arriba entre las visibles. */
export function activeId(layout: Layout): string | null {
  let best: string | null = null
  let bestZ = -Infinity
  for (const [id, win] of Object.entries(layout)) {
    if (isVisible(win) && win.z > bestZ) {
      best = id
      bestZ = win.z
    }
  }
  return best
}

// ---------------------------------------------------------------------------------------------
// Geometría en píxeles reales. Las ventanas quedan enteras dentro del escritorio.

/** Un contenedor sin medir (prerender, oculto, jsdom) usa el tamaño de referencia. */
export const measured = (w: number, h: number): Size => (w > 0 && h > 0 ? { w, h } : { w: REF_W, h: REF_H })

const minFor = (size: Size, min: Size): Size => ({ w: Math.min(min.w, size.w), h: Math.min(min.h, size.h) })

/** Recorta un rectángulo en píxeles al escritorio: primero el tamaño, después la posición. */
export function clampPx(rect: Rect, size: Size, min: Size): Rect {
  const floor = minFor(size, min)
  const w = Math.round(clamp(rect.w, floor.w, size.w))
  const h = Math.round(clamp(rect.h, floor.h, size.h))
  return {
    x: Math.round(clamp(rect.x, 0, size.w - w)),
    y: Math.round(clamp(rect.y, 0, size.h - h)),
    w,
    h,
  }
}

/** Referencia → píxeles del escritorio real, ya recortado. */
export function toPx(rect: Rect, size: Size, min: Size): Rect {
  const sx = size.w / REF_W
  const sy = size.h / REF_H
  return clampPx({ x: rect.x * sx, y: rect.y * sy, w: rect.w * sx, h: rect.h * sy }, size, min)
}

/** Píxeles del escritorio real → referencia (para guardar en el estado). */
export function fromPx(rect: Rect, size: Size): Rect {
  const sx = REF_W / size.w
  const sy = REF_H / size.h
  return { x: rect.x * sx, y: rect.y * sy, w: rect.w * sx, h: rect.h * sy }
}

export function movePx(rect: Rect, dx: number, dy: number, size: Size, min: Size): Rect {
  return clampPx({ ...rect, x: rect.x + dx, y: rect.y + dy }, size, min)
}

/** Redimensiona desde la esquina inferior derecha: la esquina superior izquierda no se mueve. */
export function resizePx(rect: Rect, dw: number, dh: number, size: Size, min: Size): Rect {
  const floor = minFor(size, min)
  return clampPx(
    {
      ...rect,
      w: clamp(rect.w + dw, floor.w, Math.max(floor.w, size.w - rect.x)),
      h: clamp(rect.h + dh, floor.h, Math.max(floor.h, size.h - rect.y)),
    },
    size,
    min,
  )
}
