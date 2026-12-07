// Dirección del hub de Cyber Ops (2026-10-19): la matemática del cuarto 3D (proyección, cámara en primera
// persona, choques con paredes y muebles, vuelos), la geometría de los sólidos, que el CSS repita bien
// geometría, botones y vista inicial, y que la sala se prerenderice sin DOM, sin style inline (CSP) y en
// pocos nodos.
import { createElement } from 'react'
import { renderToString } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { ServerSetup, ServerSnapshot, ServerStatus } from '../../state/types'
import { pointsLabel, WINDOW, WINDOW_LAYERS } from '../art'
import {
  BOUNDS,
  blocked,
  CLEARANCE,
  HOME,
  inView,
  isHome,
  lookAt,
  moveTo,
  OBSTACLES,
  PITCH_MAX,
  turn,
  viewFrom,
  walk,
  WALK_STEP,
  YAW_MAX,
} from '../camera'
import { HubScene, type HubSceneProps } from '../HubScene'
import { digits, sprite, type Px } from '../pixels'
import { SKY, SKY_LAYERS } from '../sky'
import {
  FLIGHTS,
  GROUPS,
  SOLIDS,
  SPOT_FACE,
  SPOT_ORDER,
  SPOTS,
  spotCenter,
  type GroupId,
  type SolidDef,
  type SolidId,
} from '../solids'
import { FRAME, PERSPECTIVE, project, ROOM, toCamera, type Vec3 } from '../space'
import { alarmOn, completedCount, missionStatus, pct, pcPhase, READY_SETUP } from '../status'

// Vitest no entrega el texto de un CSS Module (ni con ?raw) y el proyecto no trae @types/node: el fs de
// Node se pide al runtime (Node ≥ 20.16), con el único tipo que hace falta.
interface NodeProcess {
  getBuiltinModule(id: 'node:fs'): { readFileSync(path: URL, encoding: 'utf8'): string }
}
const { process } = globalThis as unknown as { process: NodeProcess }
const css = (file: string) =>
  process.getBuiltinModule('node:fs').readFileSync(new URL(`../${file}`, import.meta.url), 'utf8')

/** Valores numéricos de las variables de los bloques `[data-<attr>='<id>'] { … }` de un CSS (todos). */
function vars(source: string, attr: string, id: string) {
  const blocks = [...source.matchAll(new RegExp(`\\[data-${attr}='${id}'\\] \\{([^}]*)\\}`, 'g'))]
  const body = blocks.map((match) => match[1] ?? '').join('\n')
  return (name: string) => Number(new RegExp(`--${name}: (-?[\\d.]+);`).exec(body)?.[1])
}

const inside = (px: Px, x: number, y: number, w: number, h: number) =>
  px.x >= x && px.y >= y && px.x + px.w <= x + w && px.y + px.h <= y + h

const server = (status: ServerStatus = 'ok', health = 100): ServerSnapshot => ({
  status,
  health,
  load: 20,
  services: [
    { id: 'web', up: status !== 'down' },
    { id: 'api', up: status !== 'down' },
    { id: 'db', up: true },
    { id: 'cache', up: status === 'ok' },
  ],
  version: 'v1.4.2',
  events: [],
  crashes: 0,
})

/** Sólidos que se miden desde su grupo (no desde el cuarto). */
const IN_GROUP: readonly SolidId[] = [
  'mon-body',
  'mon-neck',
  'mon-base',
  'case',
  'tray',
  'gpu',
  'cooler',
  'fans',
  'light',
  'head',
  'band',
  'cup-l',
  'cup-r',
  'upper',
  'fore',
  'hand',
  'lid',
]

interface Box {
  x0: number
  x1: number
  y0: number
  y1: number
  z0: number
  z1: number
}

/** La caja de un sólido del cuarto. */
const box = (solid: SolidDef): Box => ({
  x0: solid.x,
  x1: solid.x + solid.w,
  y0: solid.y,
  y1: solid.y + solid.h,
  z0: solid.z,
  z1: solid.z + solid.d,
})

/** ¿El segmento de a a b atraviesa la caja? (muestreo fino: basta para una línea de vista). */
function crosses(a: Vec3, b: Vec3, area: Box) {
  for (let i = 0; i <= 400; i++) {
    const t = i / 400
    const p = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t }
    if (p.x > area.x0 && p.x < area.x1 && p.y > area.y0 && p.y < area.y1 && p.z > area.z0 && p.z < area.z1) return true
  }
  return false
}

describe('proyección', () => {
  it('lo que está justo delante de la cámara se ve en el centro del marco; lo de atrás, no', () => {
    expect(toCamera(HOME, HOME)).toEqual({ x: 0, y: 0, z: 0 })
    const ahead = { x: HOME.x, y: HOME.y, z: HOME.z - 100 }
    const straight = { ...HOME, pitch: 0 }
    expect(project(ahead, straight)).toEqual({ x: FRAME.w / 2, y: FRAME.h / 2, depth: 100 })
    expect(project({ ...ahead, z: HOME.z + 50 }, straight)).toBeNull()
    // A la derecha de la cámara se ve a la derecha; más cerca, más grande.
    const right = project({ x: HOME.x + 10, y: HOME.y, z: HOME.z - 100 }, straight)
    expect(right?.x).toBeCloseTo(FRAME.w / 2 + (10 * PERSPECTIVE) / 100)
  })

  it('cada vuelo deja su objeto en el centro del marco', () => {
    for (const [name, flight] of Object.entries(FLIGHTS)) {
      const p = project(flight.to, viewFrom(flight.from, flight.to))
      expect(p?.x, name).toBeCloseTo(FRAME.w / 2, 1)
      expect(p?.y, name).toBeCloseTo(FRAME.h / 2, 1)
    }
  })

  it('al llegar al PC, la mirada pasa junto a la cabeza del PJ, no a través de ella', () => {
    const head = GROUPS.head
    const box = { x0: head.x - 12, x1: head.x + 12, y0: head.y - 23, y1: head.y, z0: head.z - 9, z1: head.z + 9 }
    expect(crosses(FLIGHTS.monitor.from, FLIGHTS.monitor.to, box)).toBe(false)
  })

  it('desde la vista inicial se ven todos los objetos operables, también el tablero de la pared izquierda', () => {
    for (const spot of SPOT_ORDER) {
      const p = project(spotCenter(spot), HOME)
      expect(p, spot).not.toBeNull()
      expect(p?.x, spot).toBeGreaterThan(0)
      expect(p?.x, spot).toBeLessThan(FRAME.w)
      expect(p?.y, spot).toBeGreaterThan(0)
      expect(p?.y, spot).toBeLessThan(FRAME.h)
    }
  })
})

describe('cámara en primera persona', () => {
  it('camina hacia donde mira y de costado', () => {
    expect(walk(HOME, WALK_STEP, 0)).toEqual({ ...HOME, z: HOME.z - WALK_STEP })
    expect(walk(HOME, -WALK_STEP, 0).z).toBe(Math.min(BOUNDS.z1, HOME.z + WALK_STEP))
    expect(walk(HOME, 0, WALK_STEP)).toEqual({ ...HOME, x: HOME.x + WALK_STEP })
    // Mirando a la derecha (yaw 90), adelante es +x y la derecha es +z.
    const east = { ...HOME, z: 200, yaw: 90 }
    expect(walk(east, 10, 0)).toMatchObject({ x: HOME.x + 10, z: 200 })
    expect(walk(east, 0, -10)).toMatchObject({ x: HOME.x, z: 190 })
  })

  it('no sale del cuarto ni atraviesa muebles: se desliza por el eje libre', () => {
    expect(moveTo(HOME, -500, 9999)).toMatchObject({ x: BOUNDS.x0, z: BOUNDS.z1 })
    // De frente hacia la silla: se detiene a CLEARANCE de ella.
    const toChair = moveTo({ ...HOME, x: 160, z: 140 }, 160, 0)
    expect(toChair.z).toBe(140)
    let view = { ...HOME, x: 160, z: 140 }
    for (let i = 0; i < 20; i++) view = walk(view, WALK_STEP, 0)
    expect(view.z).toBeGreaterThanOrEqual(OBSTACLES.chair?.z1 ?? 0)
    expect(blocked(view.x, view.z)).toBe(false)
    // En diagonal contra la silla, avanza por el costado libre.
    const slide = moveTo({ ...HOME, x: 160, z: 110 }, 175, 90)
    expect(slide).toMatchObject({ x: 175, z: 110 })
    // Si un vuelo la dejó dentro de un mueble, un paso la saca.
    expect(blocked(150, 80)).toBe(true)
    expect(moveTo({ ...HOME, x: 150, z: 80 }, 150, 130)).toMatchObject({ x: 150, z: 130 })
  })

  it('gira dentro de sus límites, mira hacia un punto y sabe si lo ve', () => {
    expect(turn(HOME, 999, 999)).toMatchObject({ yaw: YAW_MAX, pitch: PITCH_MAX })
    expect(turn(HOME, -999, -999)).toMatchObject({ yaw: -YAW_MAX, pitch: -PITCH_MAX })
    const board = spotCenter('board')
    expect(inView(HOME, board)).toBe(false)
    const looking = lookAt(HOME, board)
    expect(looking.yaw).toBeLessThan(-20)
    expect(inView(looking, board)).toBe(true)
    expect(isHome(HOME)).toBe(true)
    expect(isHome(turn(HOME, 1, 0))).toBe(false)
  })

  it('la vista inicial y la llegada de los vuelos que se quedan son lugares donde se puede estar', () => {
    expect(blocked(HOME.x, HOME.z)).toBe(false)
    for (const name of ['board', 'rack', 'window'] as const) {
      const { from } = FLIGHTS[name]
      expect(blocked(from.x, from.z), name).toBe(false)
    }
  })
})

describe('sólidos', () => {
  it('cada sólido tiene medidas positivas y al menos una cara; los del cuarto caben en él', () => {
    for (const [id, solid] of Object.entries(SOLIDS)) {
      expect(solid.w * solid.h * solid.d, id).toBeGreaterThan(0)
      expect(solid.faces.length, id).toBeGreaterThan(0)
      expect(new Set(solid.faces).size, id).toBe(solid.faces.length)
      if (IN_GROUP.includes(id as SolidId)) continue
      expect(solid.x, id).toBeGreaterThanOrEqual(0)
      expect(solid.x + solid.w, id).toBeLessThanOrEqual(ROOM.w)
      expect(solid.y, id).toBeGreaterThanOrEqual(ROOM.ceiling)
      expect(solid.y + solid.h, id).toBeLessThanOrEqual(ROOM.floor)
      expect(solid.z, id).toBeGreaterThanOrEqual(0)
      expect(solid.z + solid.d, id).toBeLessThanOrEqual(ROOM.depth)
    }
  })

  it('los muebles quedan dentro de sus huellas de choque', () => {
    const footprint = (id: SolidId) => {
      const s = SOLIDS[id]
      return { x0: s.x, x1: s.x + s.w, z0: s.z, z1: s.z + s.d }
    }
    const within = (id: SolidId, area: keyof typeof OBSTACLES) => {
      const f = footprint(id)
      const o = OBSTACLES[area]
      if (!o) throw new Error(area)
      return f.x0 >= o.x0 && f.x1 <= o.x1 && f.z0 >= o.z0 && f.z1 <= o.z1
    }
    expect(within('desk-top', 'desk')).toBe(true)
    expect(within('seat', 'chair')).toBe(true)
    expect(within('backrest', 'chair')).toBe(true)
    expect(within('shoe-l', 'chair')).toBe(true)
    expect(within('sound-cab', 'sound')).toBe(true)
    expect(within('rack', 'rack')).toBe(true)
    expect(within('cart-top', 'rack')).toBe(true)
    expect(within('bed-frame', 'bed')).toBe(true)
    expect(within('nightstand', 'nightstand')).toBe(true)
    expect(within('shelf-side-a', 'shelf')).toBe(true)
    expect(within('shelf-side-b', 'shelf')).toBe(true)
    expect(within('jacket', 'jacket')).toBe(true)
    expect(CLEARANCE).toBeGreaterThan(0)
  })

  it('la biblioteca: cada libro apoya en un estante, con lomo y tapas; la planta, al fondo y lejos de los costados', () => {
    const shelves = (['shelf-1', 'shelf-2', 'shelf-3'] as const).map((id) => SOLIDS[id].y)
    const books = Object.keys(SOLIDS).filter((id) => id.startsWith('book-')) as SolidId[]
    expect(books).toHaveLength(10)
    // La cámara nunca sube más que esto (vista inicial y llegadas de los vuelos).
    const eye = Math.min(HOME.y, ...Object.values(FLIGHTS).map((flight) => flight.from.y))
    for (const id of books) {
      const book = SOLIDS[id]
      // Apoya en un estante y cabe entre los costados y el fondo.
      expect(shelves, id).toContain(book.y + book.h)
      expect(book.x, id).toBeGreaterThanOrEqual(SOLIDS['shelf-1'].x)
      expect(book.x + book.w, id).toBeLessThanOrEqual(SOLIDS['shelf-back'].x)
      expect(book.z, id).toBeGreaterThanOrEqual(SOLIDS['shelf-side-a'].z + SOLIDS['shelf-side-a'].d)
      expect(book.z + book.d, id).toBeLessThanOrEqual(SOLIDS['shelf-side-b'].z)
      // Sin tapas, el canto de arriba se veía como una raya blanca en el aire.
      expect(book.faces, id).toEqual(expect.arrayContaining(['left', 'front', 'back']))
      // El canto de arriba, solo si alguna vez queda bajo los ojos.
      expect(book.faces.includes('top'), id).toBe(book.y > eye)
    }
    const pot = SOLIDS['splant-pot']
    const leaves = SOLIDS['splant-leaves']
    expect(pot.y + pot.h).toBe(SOLIDS['shelf-3'].y)
    expect(leaves.y + leaves.h).toBe(pot.y)
    expect(leaves.z - (SOLIDS['shelf-side-a'].z + SOLIDS['shelf-side-a'].d)).toBeGreaterThanOrEqual(10)
    expect(SOLIDS['shelf-side-b'].z - (leaves.z + leaves.d)).toBeGreaterThanOrEqual(10)
  })

  it('el póster de la calma se lee entero desde la vista inicial: ni la biblioteca ni el rack lo tapan', () => {
    const poster = SOLIDS['poster-calm']
    const blockers = Object.entries(SOLIDS)
      .filter(([id]) => /^(shelf-|book-|router|rack|server|cart-|laptop)/.test(id))
      .map(([id, solid]) => [id, box(solid)] as const)
    for (const y of [poster.y, poster.y + poster.h / 2, poster.y + poster.h]) {
      for (const z of [poster.z, poster.z + poster.d / 2, poster.z + poster.d]) {
        for (const [id, area] of blockers) {
          expect(crosses(HOME, { x: poster.x, y, z }, area), `${id} (${String(y)}, ${String(z)})`).toBe(false)
        }
      }
    }
    // Pegado a la pared derecha, entre el rack y la biblioteca.
    expect(poster.x + poster.w).toBe(ROOM.w)
    expect(poster.z).toBeGreaterThan(SOLIDS.rack.z + SOLIDS.rack.d)
    expect(poster.z + poster.d).toBeLessThan(SOLIDS['shelf-side-a'].z)
  })

  it('la baliza de alarma va sobre el rack, no suelta en la pared', () => {
    const rack = box(SOLIDS.rack)
    const base = SOLIDS['beacon-base']
    const lens = SOLIDS['beacon-lens']
    const dome = SOLIDS['beacon-dome']
    expect(base.y + base.h).toBe(rack.y0)
    expect(lens.y + lens.h).toBe(base.y)
    expect(dome.y + dome.h).toBe(lens.y)
    expect(dome.x).toBeGreaterThan(lens.x)
    expect(dome.x + dome.w).toBeLessThan(lens.x + lens.w)
    for (const part of [base, lens, dome]) {
      expect(part.x).toBeGreaterThanOrEqual(rack.x0)
      expect(part.x + part.w).toBeLessThanOrEqual(rack.x1)
      expect(part.z).toBeGreaterThanOrEqual(rack.z0)
      expect(part.z + part.d).toBeLessThanOrEqual(rack.z1)
    }
    // La lente cabe en el zócalo y, desde la vista inicial, asoma sobre el canto del rack.
    expect(lens.x).toBeGreaterThan(base.x)
    expect(lens.x + lens.w).toBeLessThan(base.x + base.w)
    const top = project({ x: lens.x + lens.w / 2, y: lens.y + lens.h / 2, z: lens.z + lens.d }, HOME)
    const edge = project({ x: lens.x + lens.w / 2, y: rack.y0, z: rack.z1 }, HOME)
    expect(top && edge && top.y < edge.y).toBe(true)
    expect('alarm' in SOLIDS).toBe(false)
  })

  it('la chaqueta cuelga del perchero (riel, perilla, capucha, cuerpo y mangas), no es un panel suelto', () => {
    const hook = box(SOLIDS.hook)
    const peg = box(SOLIDS.peg)
    const hood = box(SOLIDS['jacket-hood'])
    const body = box(SOLIDS.jacket)
    expect(hook.x1).toBe(ROOM.w)
    // La perilla sale del riel; la capucha cuelga de la perilla y el cuerpo, de la capucha.
    expect(peg.x1).toBe(hook.x0)
    expect(peg.y0).toBeGreaterThanOrEqual(hook.y0)
    expect(peg.y1).toBeLessThanOrEqual(hook.y1)
    expect(hood.y0).toBe(peg.y1)
    expect(peg.z0).toBeGreaterThan(hood.z0)
    expect(peg.z1).toBeLessThan(hood.z1)
    expect(body.y0).toBeLessThan(hood.y1)
    // Una manga a cada lado del cuerpo, más cortas que él.
    const a = box(SOLIDS['sleeve-a'])
    const b = box(SOLIDS['sleeve-b'])
    expect(a.z1).toBe(body.z0)
    expect(b.z0).toBe(body.z1)
    for (const sleeve of [a, b]) {
      expect(sleeve.y0).toBeGreaterThan(body.y0)
      expect(sleeve.y1).toBeLessThan(body.y1)
    }
    const area = OBSTACLES.jacket
    if (!area) throw new Error('jacket')
    for (const part of [hook, peg, hood, body, a, b]) {
      expect(part.x0).toBeGreaterThanOrEqual(area.x0)
      expect(part.z0).toBeGreaterThanOrEqual(area.z0)
      expect(part.z1).toBeLessThanOrEqual(area.z1)
    }
  })

  it('el carrito del portátil tiene cuatro patas que llegan al piso; el edredón cubre el colchón', () => {
    const top = box(SOLIDS['cart-top'])
    const legs = (['cart-leg-l', 'cart-leg-r', 'cart-leg-bl', 'cart-leg-br'] as const).map((id) => box(SOLIDS[id]))
    for (const leg of legs) {
      expect(leg.y0).toBe(top.y1)
      expect(leg.y1).toBe(ROOM.floor)
      expect(leg.x0).toBeGreaterThanOrEqual(top.x0)
      expect(leg.x1).toBeLessThanOrEqual(top.x1)
      expect(leg.z0).toBeGreaterThanOrEqual(top.z0)
      expect(leg.z1).toBeLessThanOrEqual(top.z1)
    }
    expect(new Set(legs.map((leg) => `${String(leg.x0)},${String(leg.z0)}`)).size).toBe(4)
    const mattress = box(SOLIDS.mattress)
    const blanket = box(SOLIDS.blanket)
    const pillow = box(SOLIDS.pillow)
    // Sobre el colchón, desde la almohada hasta pasar los pies, y cae por el costado.
    expect(blanket.y0).toBeLessThan(mattress.y0)
    expect(blanket.y1).toBeGreaterThan(mattress.y0)
    expect(blanket.z0).toBeGreaterThanOrEqual(pillow.z1)
    expect(blanket.z1).toBeGreaterThan(mattress.z1)
    expect(blanket.x1).toBeGreaterThan(mattress.x1)
    expect(blanket.z1 - blanket.z0).toBeGreaterThan((mattress.z1 - mattress.z0) / 2)
  })

  it('cada botón va sobre la cara de su objeto: sus marcas de esquina no flotan en el aire', () => {
    for (const [spot, id] of Object.entries(SPOT_FACE)) {
      const def = SPOTS[spot as keyof typeof SPOT_FACE]
      const solid = SOLIDS[id]
      // A menos de 1 u delante del frente de su objeto.
      expect(def.z - (solid.z + solid.d), spot).toBeGreaterThan(0)
      expect(def.z - (solid.z + solid.d), spot).toBeLessThanOrEqual(1)
      // Y su rectángulo cubre la mayor parte de ese frente (el del PC deja la punta de la lámpara).
      const overlap = Math.min(def.x + def.w, solid.x + solid.w) - Math.max(def.x, solid.x)
      expect(overlap, spot).toBeGreaterThan(solid.w / 2)
    }
    // La ventana, sobre el vidrio (la pared del fondo) hasta el alféizar; el tablero, sobre su cara.
    expect(SPOTS.window.z).toBeLessThanOrEqual(1)
    expect(SPOTS.window.y + SPOTS.window.h).toBe(SOLIDS.sill.y)
    expect(SPOTS.board.x - (SOLIDS.board.x + SOLIDS.board.w)).toBeLessThanOrEqual(1)
    // El del rack enmarca el rack (sus esquinas son las del rack); los botones vecinos no se pisan.
    expect(SPOTS.rack).toMatchObject({ x: SOLIDS.rack.x, y: SOLIDS.rack.y, w: SOLIDS.rack.w, h: SOLIDS.rack.h })
    expect(SPOTS.monitor.x + SPOTS.monitor.w).toBeLessThanOrEqual(SPOTS.rack.x)
    expect(SPOTS.lamp.x + SPOTS.lamp.w).toBeLessThanOrEqual(SPOTS.monitor.x)
  })

  it('hay tres monitores, la torre tipo pecera con su interior y el PJ hecho de bloques', () => {
    const monitors = (['mon-l', 'mon-c', 'mon-r'] as GroupId[]).map((id) => GROUPS[id])
    expect(monitors).toHaveLength(3)
    expect(SOLIDS.case.faces).toHaveLength(6)
    for (const part of ['tray', 'gpu', 'cooler', 'fans', 'light'] as const) expect(SOLIDS[part]).toBeDefined()
    for (const part of ['head', 'torso', 'upper', 'fore', 'hand', 'shin-l', 'shoe-r'] as const) {
      expect(SOLIDS[part].faces.length, part).toBeGreaterThanOrEqual(3)
    }
  })
})

describe('dibujo plano y estado', () => {
  it('la vista por la ventana cabe en la ventana; el cielo de la noche, en el suyo', () => {
    for (const px of WINDOW_LAYERS.flatMap((layer) => layer.px)) {
      expect(inside(px, WINDOW.x, WINDOW.y, WINDOW.w, WINDOW.h), JSON.stringify(px)).toBe(true)
    }
    for (const px of SKY_LAYERS.flatMap((layer) => layer.px)) {
      expect(inside(px, 0, 0, SKY.w, SKY.h), JSON.stringify(px)).toBe(true)
    }
  })

  it('sprites: tramos fundidos, tintas conocidas y glifos de 3×5', () => {
    expect(sprite(['kk.p', 'kk.p', '.kkp'], 10, 20)).toEqual([
      { x: 10, y: 20, w: 2, h: 2, ink: 'sky' },
      { x: 13, y: 20, w: 1, h: 3, ink: 'prussian' },
      { x: 11, y: 22, w: 2, h: 1, ink: 'sky' },
    ])
    expect(() => sprite(['x'], 0, 0)).toThrow(/Tinta desconocida/)
    expect(() => sprite(['pp', 'p'], 0, 0)).toThrow(/distinto ancho/)
    expect(() => digits('PTS 0123456789:', 0, 0, 'sky')).not.toThrow()
  })

  it('cada misión tiene su estado: terminada, empezada, sin terminar o próximamente', () => {
    expect(missionStatus('firewall', { completed: true, points: 100 })).toBe('done')
    expect(missionStatus('firewall', { completed: false, points: 0, started: true })).toBe('started')
    expect(missionStatus('detection', undefined)).toBe('todo')
    expect(missionStatus('backup', undefined)).toBe('soon')
    expect(missionStatus('backup', { completed: true, points: 200 })).toBe('done')
    expect(completedCount({ firewall: { completed: true, points: 100 }, load: { completed: false, points: 0 } })).toBe(
      1,
    )
  })

  it('el marcador usa cuatro cifras y el estado se deriva bien', () => {
    expect(pointsLabel(350)).toBe('0350')
    expect(pointsLabel(-5)).toBe('0000')
    expect(pointsLabel(123456)).toBe('9999')
    expect(pointsLabel(Number.NaN)).toBe('0000')
    expect(pcPhase({ installed: false, user: null, progress: null })).toBe('none')
    expect(pcPhase({ installed: false, user: null, progress: 0.45 })).toBe('installing')
    expect(pcPhase({ installed: true, user: 'ana', progress: 0.5 })).toBe('ready')
    expect(pct(0.454)).toBe(45)
    expect(pct(7)).toBe(100)
    const installing: ServerSetup = { phase: 'installing', progress: 0.3, step: 'disks', profile: null }
    expect(alarmOn(installing, server('down', 0))).toBe(false)
    expect(alarmOn(READY_SETUP, server('down', 0))).toBe(true)
  })
})

describe('CSS de la sala', () => {
  const room = css('Room.module.css')
  const scene = css('HubScene.module.css')

  it('cada sólido y cada grupo está donde solids.ts dice', () => {
    for (const [id, solid] of Object.entries(SOLIDS)) {
      const value = vars(room, 'solid', id)
      expect(['x', 'y', 'z', 'w', 'h', 'd'].map(value), id).toEqual([
        solid.x,
        solid.y,
        solid.z,
        solid.w,
        solid.h,
        solid.d,
      ])
    }
    for (const [id, group] of Object.entries(GROUPS)) {
      const value = vars(room, 'group', id)
      expect(['gx', 'gy', 'gz'].map(value), id).toEqual([group.x, group.y, group.z])
    }
  })

  it('cada botón está donde solids.ts dice, y el del tablero va sobre la pared izquierda', () => {
    for (const spot of SPOT_ORDER) {
      const value = vars(scene, 'spot', spot)
      const def = SPOTS[spot]
      expect(['sx', 'sy', 'sz', 'sw', 'sh'].map(value), spot).toEqual([def.x, def.y, def.z, def.w, def.h])
    }
    expect(SPOTS.board.on).toBe('left-wall')
    expect(/\[data-spot='board'\] \{[^}]*rotate: y 90deg;/.exec(scene)).not.toBeNull()
  })

  it('las marcas de esquina de los botones solo se ven con el puntero encima o el foco (o el rack caído)', () => {
    const base = /\.spot::before,\n\.spot::after \{([^}]*)\}/.exec(scene)?.[1] ?? ''
    expect(base).toContain('opacity: 0;')
    expect(scene).toMatch(/\.spot:focus-visible::before,\n\.spot:focus-visible::after,[^{]*\{\s*opacity: 1;/)
    expect(scene).toMatch(/@media \(hover: hover\) \{\s*\.spot:hover::before,/)
    expect(scene).toMatch(/\.spot\[data-state='down'\]::before,\n\.spot\[data-state='down'\]::after \{[^}]*opacity: 1;/)
  })

  it('la cámara por defecto es la vista inicial, con la perspectiva de space.ts', () => {
    const block = /\.stage \{([^}]*)\}/.exec(scene)?.[1] ?? ''
    const value = (name: string) => Number(new RegExp(`--cam-${name}: (-?[\\d.]+);`).exec(block)?.[1])
    expect({ x: value('x'), y: value('y'), z: value('z'), yaw: value('yaw'), pitch: value('pitch') }).toEqual(HOME)
    expect(scene).toContain(`perspective: calc(${String(PERSPECTIVE)} * var(--u))`)
    expect(scene).toContain(
      `translate3d(calc(160 * var(--u)), calc(90 * var(--u)), calc(${String(PERSPECTIVE)} * var(--u)))`,
    )
    expect(scene).toContain('--u: calc(100cqw / 320)')
  })

  it('el PJ se mueve fluido: transforms con ease-in-out, sin steps(), y quieto con "reducir movimiento"', () => {
    const motion = room.slice(room.indexOf('@media (prefers-reduced-motion: no-preference)'))
    const rules = [
      "[data-group='shoulder-l'] [data-group='elbow']",
      "[data-group='shoulder-r'] [data-group='elbow']",
      "[data-group='shoulder-r'] {",
      "[data-solid='mouse']",
      "[data-group='head']",
      "[data-group='upper']",
    ]
    for (const rule of rules) {
      const at = motion.indexOf(`.room[data-pose='typing'] ${rule}`)
      expect(at, rule).toBeGreaterThan(-1)
      const body = motion.slice(motion.indexOf('{', at), motion.indexOf('}', at))
      expect(body, rule).toMatch(/animation:/)
      expect(body, rule).toContain('ease-in-out')
      expect(body, rule).not.toContain('steps(')
    }
    for (const name of ['type', 'reach', 'nudge', 'look', 'breathe', 'lean']) {
      expect(room, name).toContain(`@keyframes ${name} {`)
    }
    // Las dos manos: misma animación, desfasadas medio ciclo.
    expect(motion).toContain('animation: type 640ms ease-in-out infinite;')
    expect(motion).toContain('animation: type 640ms ease-in-out -320ms infinite;')
  })

  it('con el servidor caído, las manos van a los audífonos sin atravesar la cabeza', () => {
    const deg = (selector: string) => {
      const at = room.indexOf(`.room[data-pose='panic'] ${selector} {`)
      return Number(/rotate: z (-?[\d.]+)deg;/.exec(room.slice(at))?.[1])
    }
    const rad = (value: number) => (value * Math.PI) / 180
    const head = GROUPS.head
    // Cabeza con sus audífonos, de frente (x, y): lo que las manos no deben atravesar.
    const x0 = head.x + SOLIDS['cup-l'].x
    const x1 = head.x + SOLIDS['cup-r'].x + SOLIDS['cup-r'].w
    const y0 = head.y + SOLIDS.head.y
    const y1 = head.y + SOLIDS.head.y + SOLIDS.head.h
    for (const side of ['shoulder-l', 'shoulder-r'] as const) {
      const shoulder = deg(`[data-group='${side}']`)
      const elbow = deg(`[data-group='${side}'] [data-group='elbow']`)
      expect(Number.isFinite(shoulder) && Number.isFinite(elbow), side).toBe(true)
      // rotate: z θ lleva el eje y del grupo (el brazo cuelga en +y) a (−sen θ, cos θ).
      const s = GROUPS[side]
      const e = { x: s.x - GROUPS.elbow.y * Math.sin(rad(shoulder)), y: s.y + GROUPS.elbow.y * Math.cos(rad(shoulder)) }
      const total = rad(shoulder + elbow)
      const along = { x: -Math.sin(total), y: Math.cos(total) }
      const across = { x: Math.cos(total), y: Math.sin(total) }
      const corners = (['fore', 'hand'] as const).flatMap((id) => {
        const part = SOLIDS[id]
        return [part.y, part.y + part.h].flatMap((t) =>
          [part.x, part.x + part.w].map((w) => ({
            x: e.x + along.x * t + across.x * w,
            y: e.y + along.y * t + across.y * w,
          })),
        )
      })
      for (const c of corners) {
        expect(c.x > x0 + 0.5 && c.x < x1 - 0.5 && c.y > y0 && c.y < y1, `${side} ${JSON.stringify(c)}`).toBe(false)
      }
      // Y la mano llega a la altura de la cabeza, junto a su audífono.
      const hand = SOLIDS.hand
      const middle = { x: e.x + along.x * (hand.y + hand.h / 2), y: e.y + along.y * (hand.y + hand.h / 2) }
      expect(middle.y, side).toBeGreaterThan(y0)
      expect(middle.y, side).toBeLessThan(y1)
      expect(Math.min(Math.abs(middle.x - x0), Math.abs(middle.x - x1)), side).toBeLessThan(6)
    }
  })

  it('el rack no tiene luces sueltas: solo LEDs de los equipos (switch, servidores, srv-01, UPS)', () => {
    for (const gone of ['.leds', '.ledsA', '.srvLeds', '.cables']) expect(room, gone).not.toContain(`${gone} {`)
    for (const led of [
      '.switchLeds',
      '.serverLeds',
      '.driveLeds',
      '.healthLed',
      '.powerLed',
      '.upsLed',
      '.routerLed',
    ]) {
      expect(room, led).toContain(led)
    }
  })

  it('will-change solo en el escenario de la cámara, y sin hex: solo tokens', () => {
    const files = [
      'HubScene.module.css',
      'Room.module.css',
      'Cuboid.module.css',
      'Screens.module.css',
      'NightView.module.css',
      'BoardView.module.css',
      'SpeechBubble.module.css',
    ]
    const changes = files.flatMap((file) => [...css(file).matchAll(/will-change/g)].map(() => file))
    expect(changes).toEqual(['HubScene.module.css'])
    for (const file of files) expect(css(file), file).not.toMatch(/#[0-9a-f]{3,8}\b/i)
  })
})

describe('prerender', () => {
  const props = (over: Partial<HubSceneProps> = {}): HubSceneProps => ({
    locale: 'es',
    pc: { installed: true, user: 'ana', progress: null },
    server: server(),
    serverSetup: undefined,
    missions: { firewall: { completed: true, points: 100 } },
    missing: [],
    wifi: { ssid: 'casa-lab', password: 'k3y-1234', connected: true },
    points: 350,
    sound: true,
    onToggleSound: () => undefined,
    speech: null,
    onActivate: () => undefined,
    ...over,
  })

  it('sin DOM, el HTML ya trae el cuarto en 3D, los objetos con su estado y la pista, sin style inline', () => {
    const html = renderToString(createElement(HubScene, props()))
    expect(html).toContain('data-face="front"')
    expect(html).toContain('PC: entrar al escritorio')
    expect(html).toContain('Tu servidor: en línea (100 %)')
    expect(html).toContain('Estación de sonido: sonido activado')
    expect(html).toContain('Arrastra para mirar')
    expect(html).toContain('data-points="0350"')
    expect(html).toContain('ana@ops-pc:~$')
    // La consola local de srv-01, en el portátil del rack.
    expect(html).toContain('OpsServer 1.0 srv-01 tty1')
    expect(html).not.toMatch(/\sstyle=/)
  })

  it('el cuarto entero, aun con humo, alarma y el globo del PJ, cabe en unos cientos de nodos', () => {
    for (const status of ['ok', 'down'] as const) {
      const speech = { line: 'server-down' as const, text: 'Se cayó el servidor… tengo que repararlo.' }
      const html = renderToString(
        createElement(HubScene, props({ server: server(status, status === 'ok' ? 100 : 0), speech })),
      )
      const nodes = html.match(/<[a-z][^>]*>/g)?.length ?? 0
      expect(nodes, status).toBeLessThan(800)
      expect(html).not.toMatch(/\sstyle=/)
    }
  })
})
