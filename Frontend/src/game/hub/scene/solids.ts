// Dirección del hub de Cyber Ops (2026-10-19): la geometría del cuarto 3D, en unidades de la sala (u;
// space.ts). Cada objeto es un ortoedro (Cuboid) con su esquina mínima (x, y, z) y sus medidas (w, h, d);
// los que van dentro de un grupo (monitores, cabeza, brazos, torre, tapa del portátil) se miden desde el
// origen del grupo, que es su articulación. Son constantes: el CSS (Room.module.css) las repite por
// [data-solid] y [data-group], sin style inline (CSP), y un test comprueba que coincidan.
//
// Cada sólido dibuja solo las caras que alguna vez pueden verse desde donde se puede caminar (BOUNDS en
// camera.ts): así el cuarto entero queda en unos cientos de nodos.
import type { Vec3 } from './space'

export type Face = 'front' | 'back' | 'left' | 'right' | 'top' | 'bottom'

export interface SolidDef {
  readonly x: number
  readonly y: number
  readonly z: number
  readonly w: number
  readonly h: number
  readonly d: number
  readonly faces: readonly Face[]
}

const ALL: readonly Face[] = ['front', 'back', 'left', 'right', 'top', 'bottom']
/** Sobre el piso o la mesa, bajo los ojos: arriba y a los lados. */
const BOX: readonly Face[] = ['front', 'left', 'right', 'top']
/** Colgado sobre los ojos: abajo y a los lados. */
const HUNG: readonly Face[] = ['front', 'left', 'right', 'bottom']
const SIDES: readonly Face[] = ['front', 'left', 'right']
/** Libro de pie en la biblioteca: lomo al cuarto, tapas y el canto de las hojas. */
const BOOK: readonly Face[] = ['left', 'top', 'front', 'back']
/** El mismo libro sobre los ojos: su canto de arriba nunca se ve. */
const BOOK_HIGH: readonly Face[] = ['left', 'front', 'back']

const s = (x: number, y: number, z: number, w: number, h: number, d: number, faces: readonly Face[]): SolidDef => ({
  x,
  y,
  z,
  w,
  h,
  d,
  faces,
})

export const SOLIDS = {
  // Pared izquierda: el tablero de misiones (la cara que da al cuarto es la derecha).
  board: s(0, 24, 22, 3, 64, 90, ['right', 'front']),
  // Pared del fondo: alféizar y planta, reloj y marcador.
  sill: s(12, 82, 0, 88, 4, 7, BOX),
  pot: s(22, 74, 1, 8, 8, 5, BOX),
  plant: s(19, 62, 1, 14, 12, 5, BOX),
  clock: s(145, 16, 0, 30, 14, 3, HUNG),
  points: s(145, 32, 0, 30, 9, 2, HUNG),
  // Escritorio y lo que hay encima.
  'desk-top': s(84, 104, 6, 152, 4, 44, BOX),
  'desk-leg': s(86, 108, 8, 4, 38, 40, SIDES),
  'desk-drawers': s(196, 108, 10, 36, 38, 38, SIDES),
  keyboard: s(142, 102, 34, 36, 2, 11, BOX),
  mouse: s(186, 102.5, 37, 5, 1.5, 8, BOX),
  mug: s(222, 96, 32, 7, 8, 7, BOX),
  'mug-handle': s(229, 98, 34.5, 2, 4, 2, ['front', 'top', 'right']),
  'lamp-base': s(84, 102, 10, 12, 2, 10, BOX),
  'lamp-post': s(89, 70, 14, 2, 32, 2, SIDES),
  'lamp-arm': s(89, 68, 14, 2, 2, 18, BOX),
  'lamp-shade': s(84, 70, 24, 12, 7, 10, ['front', 'left', 'right', 'top', 'bottom']),
  // Monitor (los tres comparten estas medidas, desde el pie de su base).
  'mon-body': s(-20, -40, -1, 40, 26, 3, ['front', 'left', 'right', 'top']),
  'mon-neck': s(-2, -16, -4, 4, 14, 3, ['left', 'right']),
  'mon-base': s(-8, -2, -8, 16, 2, 12, BOX),
  // Torre negra tipo pecera: caja con frente e izquierda de vidrio; adentro, placa, GPU, disipador y ventiladores.
  case: s(0, 0, 0, 26, 46, 34, ALL),
  tray: s(17, 3, 3, 1, 40, 28, ['left']),
  gpu: s(3, 20, 6, 14, 4, 24, ['front', 'left', 'top', 'bottom']),
  cooler: s(5, 7, 10, 10, 9, 10, ['front', 'left', 'top']),
  fans: s(1, 43, 2, 16, 1, 30, ['top']),
  light: s(1, 1.5, 2, 16, 0.5, 30, ['bottom']),
  // Estación de sonido, bajo la ventana.
  'sound-cab': s(26, 118, 6, 52, 28, 28, BOX),
  'spk-l': s(28, 95, 12, 13, 23, 12, BOX),
  'spk-r': s(63, 95, 12, 13, 23, 12, BOX),
  mixer: s(44, 113, 14, 16, 5, 14, BOX),
  // El PJ, sentado de espaldas: piernas, torso con capucha, cuello; cabeza y brazos en sus grupos.
  'thigh-l': s(148, 108, 46, 11, 8, 30, BOX),
  'thigh-r': s(161, 108, 46, 11, 8, 30, BOX),
  'shin-l': s(149, 116, 46, 9, 25, 8, SIDES),
  'shin-r': s(162, 116, 46, 9, 25, 8, SIDES),
  'shoe-l': s(148, 141, 38, 11, 5, 16, BOX),
  'shoe-r': s(161, 141, 38, 11, 5, 16, BOX),
  torso: s(147, 78, 64, 26, 30, 14, ALL),
  hood: s(152, 79, 78, 16, 9, 3, BOX),
  neck: s(156, 74, 67, 8, 4, 8, SIDES),
  head: s(-9, -20, -9, 18, 20, 18, ALL),
  band: s(-12, -23, -2, 24, 3, 4, ['front', 'left', 'right', 'top', 'bottom']),
  'cup-l': s(-12, -20, -5, 3, 10, 10, ['front', 'left', 'top', 'bottom']),
  'cup-r': s(9, -20, -5, 3, 10, 10, ['front', 'right', 'top', 'bottom']),
  upper: s(-3, 0, -4, 6, 18, 8, ALL),
  fore: s(-3, 0, -3, 6, 22, 6, ALL),
  hand: s(-3, 22, -2.5, 6, 6, 5, ALL),
  // Silla.
  seat: s(138, 116, 50, 44, 5, 36, BOX),
  backrest: s(140, 90, 82, 40, 26, 5, ALL),
  post: s(158, 121, 66, 4, 20, 4, SIDES),
  'base-x': s(142, 141, 66, 36, 5, 4, BOX),
  'base-z': s(158, 141, 50, 4, 5, 36, BOX),
  // Rack de 42U (126 u de alto: 3 u por U), negro, con frente abierto: rieles con las U marcadas, patch
  // panel, switch, dos servidores de 1U, srv-01 (2U, sobresale) y un UPS de 2U. El portátil de consola va
  // en su carrito.
  rack: s(268, 20, 4, 48, 126, 40, ['front', 'left']),
  server: s(270, 74, 44, 44, 6, 3, ['front', 'left', 'right', 'top', 'bottom']),
  cable: s(268.5, 77, 44.5, 1.5, 69, 1.5, ['front', 'left']),
  // Baliza de alarma sobre el rack, como en una sala de servidores: zócalo negro y lente con su domo
  // escalonado. Apagada, la lente queda opaca; con srv-01 caído, roja y girando.
  'beacon-base': s(284, 16, 28, 12, 4, 12, SIDES),
  'beacon-lens': s(285.5, 9, 29.5, 9, 7, 9, SIDES),
  'beacon-dome': s(287, 6, 31, 6, 3, 6, SIDES),
  // El carrito del portátil, con sus cuatro patas.
  'cart-top': s(270, 102, 54, 36, 3, 26, BOX),
  'cart-leg-l': s(271, 105, 77, 2, 41, 2, SIDES),
  'cart-leg-r': s(303, 105, 77, 2, 41, 2, SIDES),
  'cart-leg-bl': s(271, 105, 55, 2, 41, 2, SIDES),
  'cart-leg-br': s(303, 105, 55, 2, 41, 2, SIDES),
  laptop: s(276, 100, 60, 24, 2, 16, BOX),
  lid: s(-12, -17, -1, 24, 17, 1, BOX),
  // Orden de cables: canaleta en el zócalo hacia el rack y bandeja bajo el escritorio.
  raceway: s(236, 140, 0, 32, 4, 2, ['front', 'top']),
  'cable-tray': s(112, 108, 8, 80, 4, 8, ['front', 'bottom']),
  // Soporte de audífonos (el par de estudio) en la esquina del escritorio.
  'hp-base': s(224, 102, 10, 9, 2, 8, BOX),
  'hp-post': s(227.5, 88, 13, 2, 14, 2, SIDES),
  'hp-band': s(221.5, 85, 12, 13, 3, 4, BOX),
  'hp-cup-l': s(220, 88, 11, 2.5, 7, 6, ['front', 'left']),
  'hp-cup-r': s(233, 88, 11, 2.5, 7, 6, ['front', 'right']),
  // Pared del fondo y rincón: póster del diagrama de red y una planta grande.
  'poster-net': s(184, 6, 0, 50, 46, 1, ['front']),
  'fplant-pot': s(4, 128, 6, 18, 18, 18, ['front', 'right', 'top']),
  'fplant-leaves': s(2, 96, 4, 22, 32, 22, ['front', 'right', 'top']),
  // Dormitorio: cama contra la pared izquierda (el edredón cubre el colchón desde la almohada y cae por el
  // costado y los pies) y mesa de noche con lámpara y libro.
  'bed-head': s(2, 104, 146, 84, 42, 4, ['front', 'back', 'top', 'right']),
  'bed-frame': s(2, 130, 150, 84, 16, 110, ['front', 'right', 'top']),
  mattress: s(4, 120, 150, 80, 10, 108, ['front', 'right', 'top']),
  pillow: s(12, 115, 152, 64, 5, 16, ['front', 'right', 'top']),
  blanket: s(3, 117, 172, 82, 8, 87, ['front', 'back', 'right', 'top']),
  nightstand: s(2, 122, 118, 24, 24, 24, ['front', 'back', 'right', 'top']),
  'night-lamp': s(8, 112, 124, 10, 10, 10, ['front', 'back', 'right', 'top']),
  book: s(18.5, 119.5, 126, 7, 2.5, 12, ['front', 'right', 'top']),
  // Pared derecha: biblioteca con libros técnicos, router con sus antenas y una planta; póster y perchero.
  // Los libros de la primera fila quedan sobre los ojos (su canto de arriba nunca se ve); todos muestran
  // lomo (izquierda) y tapas (adelante y atrás), así ninguno se ve como un plano suelto.
  'shelf-back': s(316, 40, 110, 2, 106, 60, ['left']),
  'shelf-side-a': s(296, 40, 108, 22, 106, 2, ['front', 'back', 'left']),
  'shelf-side-b': s(296, 40, 170, 22, 106, 2, ['front', 'back', 'left']),
  'shelf-0': s(296, 40, 110, 22, 2, 60, ['left', 'bottom']),
  'shelf-1': s(296, 64, 110, 20, 2, 60, ['left', 'top', 'bottom']),
  'shelf-2': s(296, 90, 110, 20, 2, 60, ['left', 'top']),
  'shelf-3': s(296, 116, 110, 20, 2, 60, ['left', 'top']),
  'shelf-4': s(296, 142, 110, 20, 4, 60, ['left', 'top']),
  'book-1': s(300, 46, 112, 15, 18, 6, BOOK_HIGH),
  'book-2': s(300, 48, 118, 15, 16, 5, BOOK_HIGH),
  'book-3': s(300, 45, 123, 15, 19, 7, BOOK_HIGH),
  'book-4': s(300, 49, 130, 15, 15, 4, BOOK_HIGH),
  'book-5': s(300, 68, 112, 15, 22, 6, BOOK),
  'book-6': s(300, 67, 118, 15, 23, 6, BOOK),
  'book-7': s(300, 76, 124, 15, 14, 4, BOOK),
  'book-8': s(300, 72, 128, 15, 18, 5, BOOK),
  'book-9': s(300, 100, 112, 15, 16, 6, BOOK),
  'book-10': s(300, 98, 118, 15, 18, 5, BOOK),
  router: s(300, 32, 126, 14, 8, 20, ['left', 'front', 'back']),
  'antenna-a': s(311, 18, 129, 1.5, 14, 1.5, ['left', 'front']),
  'antenna-b': s(311, 18, 142, 1.5, 14, 1.5, ['left', 'front']),
  // La planta, al fondo del estante y lejos del costado: se ve entera por la boca de la biblioteca.
  'splant-pot': s(305, 109, 140, 7, 7, 7, ['left', 'front', 'back']),
  'splant-leaves': s(303.5, 99, 138.5, 10, 10, 10, ['left', 'top', 'front', 'back']),
  // Entre el rack y la biblioteca: desde la vista inicial se lee entero.
  'poster-calm': s(317, 28, 46, 3, 40, 32, ['left']),
  // Perchero: un riel en la pared y una perilla de la que cuelga la chaqueta (capucha, cuerpo y mangas).
  hook: s(317, 36, 220, 3, 4, 32, ['left', 'bottom', 'front', 'back']),
  peg: s(312, 38, 234, 5, 2, 2, ['left', 'bottom', 'front', 'back']),
  'jacket-hood': s(313, 40, 229, 6, 7, 12, ['left', 'front', 'back']),
  jacket: s(312, 46, 225, 7, 38, 20, ['left', 'front', 'back']),
  'sleeve-a': s(312.5, 48, 222, 6, 32, 3, ['left', 'back']),
  'sleeve-b': s(312.5, 48, 245, 6, 32, 3, ['left', 'front']),
} as const satisfies Record<string, SolidDef>

export type SolidId = keyof typeof SOLIDS

/** Articulaciones: origen de cada grupo (relativo a su grupo padre). Los giros van en el CSS. */
export const GROUPS = {
  'mon-c': { x: 160, y: 104, z: 16 },
  'mon-l': { x: 120, y: 104, z: 23 },
  'mon-r': { x: 200, y: 104, z: 23 },
  tower: { x: 240, y: 100, z: 10 },
  /** Torso, cabeza y brazos del PJ: respira y se echa atrás desde la cadera (el CSS pone el pivote). */
  upper: { x: 0, y: 0, z: 0 },
  head: { x: 160, y: 74, z: 71 },
  'shoulder-l': { x: 144, y: 80, z: 71 },
  'shoulder-r': { x: 176, y: 80, z: 71 },
  elbow: { x: 0, y: 18, z: 0 },
  lid: { x: 288, y: 100, z: 61 },
} as const satisfies Record<string, Vec3>

export type GroupId = keyof typeof GROUPS

/** Objetos operables de la sala. */
export type Spot = 'board' | 'window' | 'sound' | 'lamp' | 'monitor' | 'rack'

export interface SpotDef {
  /** Esquina del rectángulo del botón (la de arriba a la izquierda vista de frente) y su tamaño. */
  readonly x: number
  readonly y: number
  readonly z: number
  readonly w: number
  readonly h: number
  /** 'left-wall': va sobre la pared izquierda, mirando al cuarto (su ancho corre hacia el fondo). */
  readonly on?: 'left-wall'
}

/**
 * Botones de los objetos, en 3D sobre el frente de su objeto (se mueven con él): su plano queda a medio
 * u de esa cara, así las marcas de esquina (con el puntero encima o el foco) enmarcan el objeto y no flotan
 * en el aire. Orden del DOM y del foco: de izquierda a derecha como se ve el cuarto.
 * - el tablero, sobre su cara (pared izquierda); la ventana, sobre el vidrio hasta el alféizar;
 * - la estación de sonido y la lámpara, en el frente del mueble y de la pantalla de la lámpara;
 * - el PC, en el canto del escritorio: cubre monitores, torre, PJ y silla (la sala no recibe el puntero,
 *   así que lo que está delante no le quita el clic);
 * - el rack, en el frente de srv-01, que es lo que más sobresale del rack.
 */
export const SPOTS: Readonly<Record<Spot, SpotDef>> = {
  board: { x: 4, y: 24, z: 112, w: 90, h: 64, on: 'left-wall' },
  window: { x: 12, y: 16, z: 0.5, w: 88, h: 66 },
  sound: { x: 26, y: 95, z: 34.5, w: 52, h: 51 },
  lamp: { x: 84, y: 68, z: 34.5, w: 12, h: 36 },
  monitor: { x: 100, y: 46, z: 50.5, w: 166, h: 100 },
  rack: { x: 268, y: 20, z: 47.5, w: 48, h: 126 },
}

/** La cara de cada objeto sobre la que va su botón (un test comprueba que el botón quede pegado a ella). */
export const SPOT_FACE: Readonly<Record<Exclude<Spot, 'board' | 'window'>, SolidId>> = {
  sound: 'sound-cab',
  lamp: 'lamp-shade',
  monitor: 'desk-top',
  rack: 'server',
}

export const SPOT_ORDER: readonly Spot[] = ['board', 'window', 'sound', 'lamp', 'monitor', 'rack']

/** Centro del objeto de cada botón (para traerlo a la vista al recibir el foco). */
export function spotCenter(spot: Spot): Vec3 {
  const def = SPOTS[spot]
  return def.on === 'left-wall'
    ? { x: def.x, y: def.y + def.h / 2, z: def.z - def.w / 2 }
    : { x: def.x + def.w / 2, y: def.y + def.h / 2, z: def.z }
}

/** Vuelos: desde dónde mira la cámara al llegar y hacia qué punto. */
export const FLIGHTS = {
  // Por encima del hombro derecho del PJ: la línea de vista pasa junto a la cabeza, no a través de ella.
  monitor: { from: { x: 210, y: 56, z: 114 }, to: { x: 160, y: 77, z: 18 } },
  board: { from: { x: 96, y: 64, z: 76 }, to: { x: 3, y: 56, z: 67 } },
  // Desde el pasillo entre la biblioteca y el escritorio, mirando el portátil y el rack.
  rack: { from: { x: 252, y: 62, z: 128 }, to: { x: 288, y: 84, z: 52 } },
  window: { from: { x: 58, y: 62, z: 128 }, to: { x: 56, y: 50, z: 0 } },
} as const satisfies Record<string, { from: Vec3; to: Vec3 }>

export type FlightSpot = keyof typeof FLIGHTS
