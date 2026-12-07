// Dirección del hub de Cyber Ops (2026-10-19): la sala es un cuarto 3D de verdad (CSS 3D) que se recorre
// en primera persona. Todo se mide en unidades de la sala (u): el marco mide 320×180 u y el CSS convierte
// con --u (1/320 del ancho del marco). Ejes del CSS: x a la derecha, y hacia abajo, z hacia quien mira.
// La pared del fondo está en z = 0, el piso en y = FLOOR_Y y la boca del cuarto (abierta) en z = ROOM.depth.
//
// La cámara está en (x, y, z) y mira con yaw (giro; > 0 a la derecha) y pitch (> 0 hacia arriba). El CSS
// la aplica a la sala como una sola transformación del escenario (HubScene.module.css):
//   translate3d(centro del marco, PERSPECTIVE) rotateX(pitch) rotateY(yaw) translate3d(−cámara)
// y la `perspective` del marco hace el resto. project() repite exactamente esa cuenta.

/** El marco, en u. */
export const FRAME = { w: 320, h: 180 } as const
/** Distancia focal, en u (la `perspective` del marco: 62,5cqw): unos 77° de campo horizontal. */
export const PERSPECTIVE = 200
/** El cuarto: ancho, fondo, piso y techo. */
export const ROOM = { w: 320, depth: 300, floor: 146, ceiling: -30 } as const
export const FLOOR_Y = ROOM.floor

export interface Vec3 {
  readonly x: number
  readonly y: number
  readonly z: number
}

/** Dónde está la cámara y hacia dónde mira (grados). */
export interface Pose extends Vec3 {
  readonly yaw: number
  readonly pitch: number
}

const RAD = Math.PI / 180

/** El punto p en el espacio de la cámara: x a la derecha, y abajo, z hacia atrás (delante es z < 0). */
export function toCamera(p: Vec3, cam: Pose): Vec3 {
  const a = cam.yaw * RAD
  const b = cam.pitch * RAD
  const dx = p.x - cam.x
  const dy = p.y - cam.y
  const dz = p.z - cam.z
  // rotateY(yaw)
  const x1 = dx * Math.cos(a) + dz * Math.sin(a)
  const z1 = -dx * Math.sin(a) + dz * Math.cos(a)
  // rotateX(pitch)
  const y2 = dy * Math.cos(b) - z1 * Math.sin(b)
  const z2 = dy * Math.sin(b) + z1 * Math.cos(b)
  return { x: x1, y: y2, z: z2 }
}

/** Dónde se ve p en el marco (u) y a qué distancia, o null si queda detrás de la cámara. */
export function project(p: Vec3, cam: Pose): { x: number; y: number; depth: number } | null {
  const q = toCamera(p, cam)
  const depth = -q.z
  if (depth < 1) return null
  const k = PERSPECTIVE / depth
  return { x: FRAME.w / 2 + q.x * k, y: FRAME.h / 2 + q.y * k, depth }
}

const DEG = 180 / Math.PI

/** Giro (yaw, pitch) para mirar desde `from` hacia `to`. */
export function aim(from: Vec3, to: Vec3): { yaw: number; pitch: number } {
  const dx = to.x - from.x
  const dy = to.y - from.y
  const dz = to.z - from.z
  return { yaw: Math.atan2(dx, -dz) * DEG, pitch: Math.atan2(-dy, Math.hypot(dx, dz)) * DEG }
}
