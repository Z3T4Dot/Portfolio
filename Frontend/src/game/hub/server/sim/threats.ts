// Contrato de la ronda 5 (owner, 2026-10-19): el calendario de ataques de srv-01, la parte LIGERA (sin
// HTTP ni jobs) para que `installedSim` (boot.ts) y los plazos del reloj no tiren del motor de ataques
// completo (attacks.ts, que sí usa el modelo HTTP). Seeded RNG del hub (09 G5).
import type { AttackKind, ServerSim, Threats } from './types'

export const ATTACK_TICK_MS = 2000
export const FIRST_ATTACK_MS: readonly [number, number] = [150_000, 300_000]
export const ATTACK_GAP_MS: readonly [number, number] = [240_000, 480_000]
export const ATTACK_DURATION: Readonly<Record<AttackKind, number>> = {
  'port-scan': 8000,
  'ssh-bruteforce': 60_000,
  'http-flood': 40_000,
  exploit: 4000,
}
/** Intentos de contraseña que necesita la fuerza bruta para acertar (login por contraseña, sin defensa). */
export const BRUTEFORCE_SUCCESS = 24

/** El primer ataque, desde que srv-01 queda en pie. `roll` en [0,1) del RNG con semilla. */
export const initialThreats = (now: number, roll: number): Threats => ({
  next: now + Math.round(FIRST_ATTACK_MS[0] + roll * (FIRST_ATTACK_MS[1] - FIRST_ATTACK_MS[0])),
  active: null,
  count: 0,
  last: null,
})

/** Cuándo pasa lo próximo del lado de los ataques, o null (srv-01 apagado o ya comprometido). */
export function threatDeadline(sim: Pick<ServerSim, 'host' | 'threats' | 'damage'>): number | null {
  if (sim.host !== 'up' || sim.damage?.kind === 'compromise') return null
  const active = sim.threats.active
  if (active) return Math.min(active.ends, active.started + (active.steps + 1) * ATTACK_TICK_MS)
  return sim.threats.next
}
