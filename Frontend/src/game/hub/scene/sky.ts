// Dirección del hub de Cyber Ops (2026-10-19): el cielo de la vista de la noche (al tocar la ventana), en
// pixel art de 192×108. Las estrellas y las ventanas encendidas salen de un RNG con semilla (G5), así el
// dibujo es el mismo en el servidor y en el cliente. Las capas con `part` las anima NightView.module.css.
import { rngInt } from '../../core/rng'
import { MOON_ROWS } from './art'
import { rect, sprite, type Ink, type Px } from './pixels'

export const SKY = { w: 192, h: 108 } as const

export type SkyPart = 'base' | 'twinkleA' | 'twinkleB' | 'twinkleC' | 'glow' | 'winA' | 'winB' | 'beacon' | 'shoot'

export interface SkyLayer {
  readonly part: SkyPart
  readonly px: readonly Px[]
}

const SEED = 0x2347

/** Una secuencia de enteros en [0, max) desde la semilla. */
function draws(seed: number) {
  let state = seed
  return (max: number) => {
    const [value, next] = rngInt(state, max)
    state = next
    return value
  }
}

// Bandas del horizonte: la ciudad ilumina el cielo de abajo, con una fila tramada en cada borde.
const bands = [
  rect(0, 0, SKY.w, SKY.h, 'night'),
  rect(0, 70, SKY.w, 38, 'wall'),
  ...Array.from({ length: SKY.w / 4 }, (_, i) => rect(i * 4, 68, 2, 1, 'wall')),
  ...Array.from({ length: SKY.w / 4 }, (_, i) => rect(i * 4 + 2, 66, 1, 1, 'wall')),
  rect(0, 84, SKY.w, 24, 'deep'),
  ...Array.from({ length: SKY.w / 4 }, (_, i) => rect(i * 4, 82, 2, 2, 'deep')),
]

// Estrellas: puntos y algunas cruces, repartidas en tres ritmos de parpadeo y un grupo fijo.
const STAR_GROUPS: readonly SkyPart[] = ['base', 'twinkleA', 'twinkleB', 'twinkleC']
const stars = (() => {
  const next = draws(SEED)
  const groups = new Map<SkyPart, Px[]>(STAR_GROUPS.map((part) => [part, []]))
  for (let i = 0; i < 64; i++) {
    const x = 2 + next(SKY.w - 4)
    const y = 2 + next(60)
    // Lejos de la luna (arriba a la derecha).
    if (x > 138 && x < 180 && y < 40) continue
    const ink: Ink = next(3) === 0 ? 'white' : 'mist'
    const group = groups.get(STAR_GROUPS[i % STAR_GROUPS.length] ?? 'base')
    if (!group) continue
    if (i % 9 === 0) group.push(rect(x, y - 1, 1, 3, 'mist'), rect(x - 1, y, 3, 1, 'mist'), rect(x, y, 1, 1, 'white'))
    else group.push(rect(x, y, 1, 1, ink))
  }
  return groups
})()

const moon = sprite(MOON_ROWS, 150, 10, 3)
const moonGlow = [rect(144, 8, 36, 28, 'prussian'), rect(140, 12, 44, 20, 'prussian'), rect(148, 4, 28, 36, 'prussian')]

// Ciudad: edificios de alturas distintas con ventanas encendidas; dos grupos se apagan y se encienden.
const city = (() => {
  const next = draws(SEED + 1)
  const base: Px[] = []
  const winA: Px[] = []
  const winB: Px[] = []
  const lit: Px[] = []
  let x = 0
  let i = 0
  // Techo del edificio que queda bajo la antena (x = 96).
  let mast = SKY.h - 12
  while (x < SKY.w) {
    const w = 8 + next(12)
    const h = 12 + next(26)
    const top = SKY.h - h
    if (x <= 96 && 96 < x + w) mast = top
    base.push(rect(x, top, w, h, i % 2 === 0 ? 'night' : 'deep'), rect(x, top, w, 1, 'prussian'))
    for (let wy = top + 3; wy < SKY.h - 2; wy += 3) {
      for (let wx = x + 2; wx < x + w - 2; wx += 3) {
        const roll = next(10)
        if (roll < 3) lit.push(rect(wx, wy, 1, 1, 'lampSoft'))
        else if (roll === 3) winA.push(rect(wx, wy, 1, 1, 'lampSoft'))
        else if (roll === 4) winB.push(rect(wx, wy, 1, 1, 'lamp'))
      }
    }
    x += w + next(2)
    i++
  }
  return { base, lit, winA, winB, mast }
})()

// Antena con baliza sobre el edificio del centro.
const antenna = [rect(96, city.mast - 14, 1, 14, 'deep'), rect(95, city.mast - 2, 3, 2, 'deep')]
const beacon = [rect(96, city.mast - 15, 1, 1, 'threat')]

// Estrella fugaz: una estela en diagonal (dos a uno) con la cabeza brillante abajo a la derecha.
const shooting = Array.from({ length: 12 }, (_, i) =>
  rect(24 + i, 10 + Math.floor(i / 2), 1, 1, i < 8 ? 'mist' : 'white'),
)

export const SKY_LAYERS: readonly SkyLayer[] = [
  { part: 'base', px: bands },
  { part: 'glow', px: moonGlow },
  { part: 'base', px: [...moon, ...(stars.get('base') ?? [])] },
  { part: 'twinkleA', px: stars.get('twinkleA') ?? [] },
  { part: 'twinkleB', px: stars.get('twinkleB') ?? [] },
  { part: 'twinkleC', px: stars.get('twinkleC') ?? [] },
  { part: 'shoot', px: shooting },
  { part: 'base', px: [...antenna, ...city.base, ...city.lit] },
  { part: 'winA', px: city.winA },
  { part: 'winB', px: city.winB },
  { part: 'beacon', px: beacon },
]
