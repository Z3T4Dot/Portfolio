// Dirección del hub de Cyber Ops (2026-10-19): la cámara en primera persona, como matemática pura. Se
// camina sobre el piso (x, z) a la altura de los ojos (y) y se mira con yaw y pitch (space.ts). Caminar
// nunca saca la cámara del cuarto ni la mete en los muebles: se mantiene a CLEARANCE de paredes y
// obstáculos y, si un paso choca, se desliza por el eje que sí puede.
import { aim, FRAME, project, type Pose, type Vec3 } from './space'

export type View = Pose

/** La vista inicial: el cuarto entero, un poco a la izquierda para que se vea la pared del tablero. */
export const HOME: View = { x: 150, y: 68, z: 280, yaw: 0, pitch: -6 }

export const YAW_MAX = 110
export const PITCH_MAX = 35
/** Un paso (tecla o botón), en u; con Mayús, el doble. */
export const WALK_STEP = 12
/** Un giro de tecla, en grados. */
export const TURN_STEP = 6
export const LOOK_STEP = 4
/** Distancia mínima a paredes y muebles. */
export const CLEARANCE = 10

/** Rectángulo del piso (x0–x1, z0–z1). */
export interface Area {
  readonly x0: number
  readonly x1: number
  readonly z0: number
  readonly z1: number
}

/** Donde se puede estar: dentro del cuarto, a CLEARANCE de las paredes y delante del escritorio. */
export const BOUNDS: Area = { x0: 14, x1: 306, z0: 60, z1: 282 }

/** Huellas de los muebles en el piso (sin la holgura). */
export const OBSTACLES: Readonly<Record<string, Area>> = {
  desk: { x0: 84, x1: 236, z0: 6, z1: 50 },
  chair: { x0: 138, x1: 182, z0: 38, z1: 95 },
  sound: { x0: 26, x1: 78, z0: 6, z1: 34 },
  tower: { x0: 240, x1: 266, z0: 10, z1: 44 },
  rack: { x0: 266, x1: 316, z0: 4, z1: 80 },
  bed: { x0: 2, x1: 86, z0: 146, z1: 260 },
  nightstand: { x0: 2, x1: 26, z0: 118, z1: 142 },
  shelf: { x0: 296, x1: 318, z0: 108, z1: 172 },
  jacket: { x0: 311, x1: 320, z0: 220, z1: 252 },
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))
// Tres decimales bastan para un transform y evitan arrastrar ruido de coma flotante.
const round = (value: number) => Math.round(value * 1000) / 1000 || 0

/** ¿La cámara en (x, z) choca con algún mueble? */
export function blocked(x: number, z: number): boolean {
  return Object.values(OBSTACLES).some(
    (o) => x > o.x0 - CLEARANCE && x < o.x1 + CLEARANCE && z > o.z0 - CLEARANCE && z < o.z1 + CLEARANCE,
  )
}

/** La vista con el giro en sus límites y los números redondeados. */
export function tidy(view: View): View {
  return {
    x: round(view.x),
    y: round(view.y),
    z: round(view.z),
    yaw: round(clamp(view.yaw, -YAW_MAX, YAW_MAX)),
    pitch: round(clamp(view.pitch, -PITCH_MAX, PITCH_MAX)),
  }
}

/** Mueve la cámara a (x, z) sin salir del cuarto ni atravesar muebles: si choca, se desliza. */
export function moveTo(view: View, x: number, z: number): View {
  const nx = clamp(x, BOUNDS.x0, BOUNDS.x1)
  const nz = clamp(z, BOUNDS.z0, BOUNDS.z1)
  // Si un vuelo la dejó dentro de un mueble, cualquier paso la saca.
  const options: ReadonlyArray<readonly [number, number]> = blocked(view.x, view.z)
    ? [[nx, nz]]
    : [
        [nx, nz],
        [nx, view.z],
        [view.x, nz],
      ]
  const free = options.find(([cx, cz]) => !blocked(cx, cz))
  return free ? tidy({ ...view, x: free[0], z: free[1] }) : view
}

/** Camina `forward` u hacia donde mira y `strafe` u a su derecha (negativos: atrás, izquierda). */
export function walk(view: View, forward: number, strafe: number): View {
  const a = (view.yaw * Math.PI) / 180
  const dx = Math.sin(a) * forward + Math.cos(a) * strafe
  const dz = -Math.cos(a) * forward + Math.sin(a) * strafe
  return moveTo(view, view.x + dx, view.z + dz)
}

/** Gira la mirada: yaw > 0 a la derecha, pitch > 0 hacia arriba. */
export const turn = (view: View, dYaw: number, dPitch: number): View =>
  tidy({ ...view, yaw: view.yaw + dYaw, pitch: view.pitch + dPitch })

/** Desde donde está, mira hacia el punto. */
export const lookAt = (view: View, point: Vec3): View => tidy({ ...view, ...aim(view, point) })

/** Vista desde `from` mirando hacia `to` (para los vuelos). */
export const viewFrom = (from: Vec3, to: Vec3): View => tidy({ ...from, ...aim(from, to) })

/** ¿El punto se ve dentro del marco, con `margin` (fracción) de holgura? */
export function inView(view: View, point: Vec3, margin = 0.12): boolean {
  const p = project(point, view)
  if (!p) return false
  const mx = FRAME.w * margin
  const my = FRAME.h * margin
  return p.x >= mx && p.x <= FRAME.w - mx && p.y >= my && p.y <= FRAME.h - my
}

export const isHome = (view: View) =>
  view.x === HOME.x && view.y === HOME.y && view.z === HOME.z && view.yaw === HOME.yaw && view.pitch === HOME.pitch
