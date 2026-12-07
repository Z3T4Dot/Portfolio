// Contrato de la ronda 5 §4.4: el Monitor del PC es de SOLO LECTURA, alimentado por la red (un agente que
// consulta srv-01). Este helper deriva lo que muestra desde `snapshot.sim` (server/sim/): firewall (ufw),
// daño irreparable, la operación larga en curso (restore o técnico) con su avance, la política de
// reinicio de cada unidad y el ataque en curso. Sin acciones: para actuar, la terminal.
import type { HubSnapshot } from '../state/types'
import { setupOf } from '../state/store'
import { UNIT_DEFS } from './sim/catalog'
import type { Attack, RestartPolicy, ServerSim, UnitId } from './sim/types'

export interface MonitorWork {
  readonly kind: 'restore' | 'technician' | 'deploy' | 'reboot'
  readonly elapsedMs: number
  readonly durationMs: number
}

export interface MonitorView {
  /** El PC no tiene red: no hay datos (el Monitor lo dice). */
  readonly online: boolean
  /** Hace cuántos ms se recibió el último dato (null si nunca). */
  readonly lastContact: number | null
  /** srv-01 responde a la red (encendido). */
  readonly reachable: boolean
  readonly firewall: boolean
  readonly irreparable: boolean
  readonly damageKind: 'database' | 'compromise' | null
  readonly work: MonitorWork | null
  /** Política de reinicio por unidad (lo que enseña la autocuración). */
  readonly restart: Readonly<Record<UnitId, { policy: RestartPolicy; watchdog: boolean }>>
  readonly attack: Attack | null
  readonly disk: number
}

/** El trabajo largo en curso de srv-01 (restore, técnico, deploy o reinicio) y su avance. */
function workOf(sim: ServerSim): MonitorWork | null {
  const kinds: ReadonlyArray<readonly [ServerSim['jobs'][number]['kind'], MonitorWork['kind']]> = [
    ['ticket', 'technician'],
    ['restore', 'restore'],
    ['deploy', 'deploy'],
    ['reboot', 'reboot'],
  ]
  for (const [jobKind, workKind] of kinds) {
    const job = sim.jobs.find((candidate) => !candidate.done && candidate.kind === jobKind)
    if (!job) continue
    const total = job.phases.reduce((sum, phase) => sum + Math.max(0, phase.ms), 0)
    const elapsed = job.phases.slice(0, job.phase).reduce((sum, phase) => sum + Math.max(0, phase.ms), 0) + job.inPhase
    if (total <= 0) continue
    return { kind: workKind, elapsedMs: Math.round(Math.min(elapsed, total)), durationMs: total }
  }
  return null
}

export function monitorView(snapshot: HubSnapshot): MonitorView {
  const sim = snapshot.sim
  const online = snapshot.os.installed && snapshot.wifi?.connected === true
  const restart = Object.fromEntries(
    (Object.keys(UNIT_DEFS) as UnitId[]).map((id) => [
      id,
      { policy: sim.units[id].config.restart, watchdog: sim.units[id].config.watchdogSec > 0 },
    ]),
  ) as MonitorView['restart']
  return {
    online,
    lastContact: sim.pc.lastContact,
    reachable: sim.host === 'up',
    firewall: sim.ufw.enabled,
    irreparable: sim.damage !== null,
    damageKind: sim.damage?.kind ?? null,
    work: workOf(sim),
    restart,
    attack: sim.threats.active,
    disk: sim.disk,
  }
}

/** Hace cuántos minutos se recibió el último dato (para "último dato hace N min"). */
export const minutesSince = (snapshot: HubSnapshot, now: number): number => {
  const last = snapshot.sim.pc.lastContact
  return last === null ? 0 : Math.max(0, Math.floor((now - last) / 60_000))
}

export { setupOf }
