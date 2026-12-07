// Blueprint 09 §15.1: la disposición del escritorio es pura y se prueba sin DOM.
import { describe, expect, it } from 'vitest'
import {
  REF_H,
  REF_W,
  activeId,
  clampPx,
  fromPx,
  initLayout,
  movePx,
  reduce,
  resizePx,
  toPx,
  type Layout,
} from '../layout'
import { parseLayout, serializeLayout } from '../persist'

const A = { x: 40, y: 40, w: 400, h: 300 }
const C = { x: 600, y: 80, w: 420, h: 320 }
const seeds = [
  { id: 'a', initial: A },
  { id: 'b', initial: { x: 200, y: 120, w: 500, h: 360 } },
  { id: 'c', initial: C },
]
const min = { w: 240, h: 160 }
const ref = { w: REF_W, h: REF_H }

const zOrder = (layout: Layout) =>
  Object.entries(layout)
    .sort(([, x], [, y]) => x.z - y.z)
    .map(([id]) => id)

describe('initLayout', () => {
  it('abre en orden: la última de initiallyOpen queda arriba', () => {
    const layout = initLayout(seeds, ['b', 'a'])
    expect(layout.a?.state).toBe('open')
    expect(layout.b?.state).toBe('open')
    expect(layout.c?.state).toBe('closed')
    expect(activeId(layout)).toBe('a')
    expect(new Set(Object.values(layout).map((w) => w.z)).size).toBe(3)
  })
})

describe('reduce', () => {
  it('minimizar una maximizada y restaurarla la deja maximizada', () => {
    let layout = initLayout(seeds, ['a'])
    layout = reduce(layout, { type: 'toggleMax', id: 'a' })
    layout = reduce(layout, { type: 'minimize', id: 'a' })
    expect(layout.a?.state).toBe('minimized')
    expect(activeId(layout)).toBeNull()
    layout = reduce(layout, { type: 'show', id: 'a' })
    expect(layout.a?.state).toBe('maximized')
  })

  it('show no abre una ventana cerrada; open sí, y la sube', () => {
    const layout = initLayout(seeds, ['a', 'b'])
    expect(reduce(layout, { type: 'show', id: 'c' })).toBe(layout)
    const opened = reduce(layout, { type: 'open', id: 'c', initial: C })
    expect(opened.c?.state).toBe('open')
    expect(activeId(opened)).toBe('c')
  })

  it('raise devuelve el mismo objeto si ya está arriba (React no vuelve a renderizar)', () => {
    const layout = initLayout(seeds, ['a', 'b'])
    expect(reduce(layout, { type: 'raise', id: 'b' })).toBe(layout)
    expect(zOrder(reduce(layout, { type: 'raise', id: 'a' })).at(-1)).toBe('a')
  })

  it('place saca de maximizada; reset vuelve la geometría y el apilado iniciales sin abrir ni cerrar', () => {
    let layout = initLayout(seeds, ['a', 'b'])
    layout = reduce(layout, { type: 'toggleMax', id: 'a' })
    layout = reduce(layout, { type: 'place', id: 'a', rect: { x: 1, y: 2, w: 300, h: 200 } })
    expect(layout.a).toMatchObject({ x: 1, y: 2, state: 'open' })
    layout = reduce(layout, { type: 'reset', seeds })
    expect(layout.a).toMatchObject({ ...A, state: 'open' })
    expect(layout.c?.state).toBe('closed')
    expect(zOrder(layout)).toEqual(['a', 'b', 'c'])
  })
})

describe('geometría', () => {
  it('escala de la referencia al tamaño real y de vuelta', () => {
    const size = { w: 640, h: 360 }
    const px = toPx({ x: 40, y: 40, w: 600, h: 400 }, size, min)
    expect(px).toEqual({ x: 20, y: 20, w: 300, h: 200 })
    expect(fromPx(px, size)).toEqual({ x: 40, y: 40, w: 600, h: 400 })
  })

  it('las ventanas quedan enteras dentro del escritorio y respetan el mínimo', () => {
    expect(clampPx({ x: 1200, y: 700, w: 400, h: 300 }, ref, min)).toEqual({ x: 880, y: 420, w: 400, h: 300 })
    expect(clampPx({ x: -50, y: -50, w: 10, h: 10 }, ref, min)).toEqual({ x: 0, y: 0, w: 240, h: 160 })
    // Un escritorio más chico que el mínimo: la ventana lo ocupa entero.
    expect(clampPx({ x: 0, y: 0, w: 400, h: 300 }, { w: 200, h: 100 }, min)).toEqual({ x: 0, y: 0, w: 200, h: 100 })
  })

  it('mover no cambia el tamaño; redimensionar no mueve la esquina superior izquierda', () => {
    const rect = { x: 100, y: 100, w: 400, h: 300 }
    expect(movePx(rect, 2000, 0, ref, min)).toEqual({ ...rect, x: 880 })
    expect(resizePx(rect, 2000, -1000, ref, min)).toEqual({ x: 100, y: 100, w: 1180, h: 160 })
  })
})

describe('persistencia', () => {
  it('ida y vuelta, y valida cada ventana por separado', () => {
    const layout = reduce(initLayout(seeds, ['a', 'b']), { type: 'minimize', id: 'b' })
    const parsed = parseLayout(serializeLayout(layout), ['a', 'b', 'c'])
    expect(parsed?.a).toEqual(layout.a)
    expect(parsed?.b?.state).toBe('minimized')

    const raw = JSON.stringify({
      v: 1,
      windows: { a: { x: 1, y: 2, w: 3, h: 4, z: 1, state: 'open' }, b: { x: 'no' }, c: { ...layout.c, state: 'x' } },
    })
    expect(parseLayout(raw, ['a', 'b', 'c'])).toEqual({
      a: { x: 1, y: 2, w: 3, h: 4, z: 1, state: 'open', wasMax: false },
    })
  })

  it('datos corruptos o de otra versión se ignoran', () => {
    expect(parseLayout('{nope', ['a'])).toBeNull()
    expect(parseLayout('[]', ['a'])).toBeNull()
    expect(parseLayout(JSON.stringify({ v: 2, windows: {} }), ['a'])).toBeNull()
    expect(parseLayout(JSON.stringify({ v: 1, windows: { z: {} } }), ['a'])).toBeNull()
  })
})
