// Dirección del hub de Cyber Ops (2026-10-19): lo que sigue siendo pixel art en el cuarto 3D es lo plano de
// la pared: la vista por la ventana (cielo, luna y ciudad), en las coordenadas de la ilustración de 320×180.
// Va como un SVG sobre la pared del fondo; el alféizar y la planta son sólidos (solids.ts). Los muebles, el
// PJ y las pantallas son 3D y texto de verdad (Room, Screens).
import { rect, sprite, type Px } from './pixels'

/** Caja de la ventana en la pared del fondo. */
export const WINDOW = { x: 12, y: 16, w: 88, h: 70 } as const

/** Grupos que el CSS anima; 'base' no lleva clase. */
export type WindowPart = 'base' | 'starA' | 'starB' | 'starC' | 'beacon'

export interface Layer {
  readonly part: WindowPart
  readonly px: readonly Px[]
}

/** Luna creciente de 8×8 (también la usa la vista de la noche, más grande). */
export const MOON_ROWS = [
  '...mWW..',
  '..mWW...',
  '.mWW....',
  '.mWW....',
  '.mWW....',
  '.mWW....',
  '..mWW...',
  '...mWW..',
]

// Edificios: [x, ancho, alto]; todos llegan al pie de la ventana (y = 83).
const BUILDINGS: ReadonlyArray<readonly [number, number, number]> = [
  [19, 8, 18],
  [27, 6, 24],
  [33, 9, 16],
  [42, 7, 21],
  [49, 6, 13],
  [55, 8, 27],
  [63, 6, 19],
  [69, 11, 23],
  [80, 5, 15],
  [85, 8, 20],
]

const LIGHTS: ReadonlyArray<readonly [number, number]> = [
  [21, 70],
  [24, 74],
  [29, 64],
  [30, 69],
  [36, 72],
  [39, 76],
  [44, 67],
  [46, 73],
  [58, 61],
  [60, 66],
  [65, 69],
  [71, 65],
  [76, 65],
  [77, 71],
  [81, 73],
  [88, 68],
  [90, 75],
]

/** La ventana, de atrás hacia adelante: cielo, estrellas (tres ritmos), luna y ciudad, baliza y marco. */
export const WINDOW_LAYERS: readonly Layer[] = [
  { part: 'base', px: [rect(16, 16, 80, 70, 'prussian'), rect(19, 19, 74, 64, 'night')] },
  { part: 'starA', px: [rect(24, 23, 1, 1, 'white'), rect(62, 25, 1, 1, 'white'), rect(40, 37, 1, 1, 'mist')] },
  {
    part: 'starB',
    px: [
      rect(33, 28, 1, 3, 'mist'),
      rect(32, 29, 3, 1, 'mist'),
      rect(33, 29, 1, 1, 'white'),
      rect(88, 36, 1, 1, 'white'),
      rect(27, 42, 1, 1, 'mist'),
    ],
  },
  {
    part: 'starC',
    px: [
      rect(47, 22, 1, 1, 'white'),
      rect(70, 40, 1, 1, 'mist'),
      rect(67, 31, 1, 3, 'mist'),
      rect(66, 32, 3, 1, 'mist'),
      rect(78, 44, 1, 1, 'white'),
    ],
  },
  {
    part: 'base',
    px: [
      ...sprite(MOON_ROWS, 79, 22),
      ...BUILDINGS.map(([x, w, h]) => rect(x, 83 - h, w, h, 'deep')),
      rect(73, 54, 1, 5, 'deep'),
      ...LIGHTS.map(([x, y]) => rect(x, y, 1, 1, 'lampSoft')),
    ],
  },
  { part: 'beacon', px: [rect(73, 53, 1, 1, 'threat')] },
  {
    part: 'base',
    px: [
      rect(55, 19, 2, 64, 'prussian'),
      rect(19, 49, 74, 2, 'prussian'),
      rect(16, 16, 80, 3, 'cobalt'),
      rect(16, 16, 3, 70, 'cobalt'),
      rect(93, 16, 3, 70, 'prussian'),
    ],
  },
]

/** Los puntos como los muestra el marcador: cuatro cifras, de 0000 a 9999. */
export const pointsLabel = (points: number) =>
  String(Number.isFinite(points) ? Math.min(9999, Math.max(0, Math.floor(points))) : 0).padStart(4, '0')
