// Contrato de la ronda 5 §2–§3: el borrador mutable con el que trabaja el motor de srv-01 dentro de un
// paso. Se copia del estado (que nunca se muta), las funciones del motor lo modifican y `seal` devuelve
// el estado nuevo, con el journal, el access.log y el tráfico recortados a su tope. Además del estado
// guardado, el borrador sabe lo que el motor necesita del resto del hub en ese momento (el nombre del
// host y si el PC tiene red) y junta los eventos de resumen (los ids de siempre, para la sala y el
// sonido).
import { rngNext } from '../../../core/rng'
import type { ServerEventId } from '../../state/types'
import { UNIT_DEFS } from './catalog'
import type { NetWorld } from './net'
import type {
  AccessEntry,
  AttackKind,
  Damage,
  DbSchema,
  DumpFile,
  HostId,
  Job,
  JournalEntry,
  PcSide,
  Priority,
  ServerSim,
  Threats,
  TrafficEntry,
  Ufw,
  UnitId,
  UnitState,
} from './types'

/** Topes de lo que se guarda (el journal es la fuente de journalctl, Logs y el Monitor). */
export const JOURNAL_MAX = 300
export const ACCESS_MAX = 200
export const TRAFFIC_MAX = 40
/** Trabajos terminados que se conservan (la consola imprime su final al volver a mirarla). */
export const DONE_JOBS_MAX = 6

/**
 * Lo que el motor necesita saber del resto del hub (no se guarda dentro de la simulación): el nombre que
 * se eligió al instalar, si el PC tiene wifi (sin él, el PC no tiene red: contrato §1) y el firewall.
 */
export type World = NetWorld

export interface Draft {
  now: number
  host: ServerSim['host']
  boot: number
  bootAt: number
  units: Record<UnitId, UnitState>
  release: string
  previous: string | null
  releases: string[]
  db: { schema: DbSchema; reservations: number }
  dumps: DumpFile[]
  load: number
  journal: JournalEntry[]
  seq: number
  access: AccessEntry[]
  traffic: TrafficEntry[]
  jobs: Job[]
  nextJob: number
  nextPid: number
  rng: number
  pc: PcSide
  ufw: Ufw
  threats: Threats
  damage: Damage | null
  disk: number
  readonly world: World
  /** Eventos de resumen de este paso (la sala, el sonido y el registro de siempre). */
  readonly events: ServerEventId[]
  /** Algo cambió (si no, el motor devuelve el mismo estado). */
  dirty: boolean
}

export function toDraft(sim: ServerSim, world: World): Draft {
  return {
    now: sim.now,
    host: sim.host,
    boot: sim.boot,
    bootAt: sim.bootAt,
    units: { ...sim.units },
    release: sim.release,
    previous: sim.previous,
    releases: [...sim.releases],
    db: { ...sim.db },
    dumps: [...sim.dumps],
    load: sim.load,
    journal: [...sim.journal],
    seq: sim.seq,
    access: [...sim.access],
    traffic: [...sim.traffic],
    jobs: [...sim.jobs],
    nextJob: sim.nextJob,
    nextPid: sim.nextPid,
    rng: sim.rng,
    pc: { ...sim.pc },
    ufw: sim.ufw,
    threats: sim.threats,
    damage: sim.damage,
    disk: sim.disk,
    world,
    events: [],
    dirty: false,
  }
}

const tail = <T>(list: T[], max: number): T[] => (list.length > max ? list.slice(list.length - max) : list)

/** El estado nuevo (recortado). */
export function seal(d: Draft): ServerSim {
  const running = d.jobs.filter((job) => !job.done)
  const done = d.jobs.filter((job) => job.done)
  return {
    now: d.now,
    host: d.host,
    boot: d.boot,
    bootAt: d.bootAt,
    units: d.units,
    release: d.release,
    previous: d.previous,
    releases: d.releases,
    db: d.db,
    dumps: d.dumps,
    load: d.load,
    journal: tail(d.journal, JOURNAL_MAX),
    seq: d.seq,
    access: tail(d.access, ACCESS_MAX),
    traffic: tail(d.traffic, TRAFFIC_MAX),
    jobs: [...running, ...tail(done, DONE_JOBS_MAX)].sort((a, b) => a.id - b.id),
    nextJob: d.nextJob,
    nextPid: d.nextPid,
    rng: d.rng,
    pc: d.pc,
    ufw: d.ufw,
    threats: d.threats,
    damage: d.damage,
    disk: Math.round(Math.min(100, Math.max(0, d.disk)) * 10) / 10,
  }
}

export interface LogLine {
  readonly id: string
  readonly pid?: number
  readonly p?: Priority
  readonly u?: UnitId | null
  readonly m: string
}

/** Agrega líneas al journal a la hora del borrador. */
export function log(d: Draft, ...lines: readonly LogLine[]): void {
  for (const line of lines) {
    d.seq += 1
    d.journal.push({
      n: d.seq,
      t: d.now,
      id: line.id,
      pid: line.pid ?? 0,
      p: line.p ?? 6,
      u: line.u ?? null,
      m: line.m,
    })
  }
  if (lines.length > 0) d.dirty = true
}

/** Línea de systemd (PID 1) sobre una unidad. */
export const sd = (u: UnitId, m: string, p: Priority = 6): LogLine => ({ id: 'systemd', pid: 1, p, u, m })

/** Línea del propio proceso de una unidad. */
export function proc(d: Draft, u: UnitId, m: string, p: Priority = 6): LogLine {
  return { id: UNIT_DEFS[u].ident, pid: d.units[u].pid, p, u, m }
}

/** Un PID nuevo (crece como en un sistema real). */
export function newPid(d: Draft): number {
  d.nextPid += 1 + (d.nextPid % 7)
  return d.nextPid
}

/** Un número en [0, 1) del RNG con semilla (09 G5). */
export function rand(d: Draft): number {
  const [value, next] = rngNext(d.rng)
  d.rng = next
  return value
}

export function access(d: Draft, entry: Omit<AccessEntry, 't'>): void {
  const last = d.access.at(-1)
  // Varias iguales en el mismo segundo se juntan (el archivo las expande).
  if (
    last &&
    Math.floor(last.t / 1000) === Math.floor(d.now / 1000) &&
    last.ip === entry.ip &&
    last.method === entry.method &&
    last.path === entry.path &&
    last.status === entry.status &&
    last.ua === entry.ua
  ) {
    d.access[d.access.length - 1] = { ...last, count: last.count + entry.count }
  } else {
    d.access.push({ t: d.now, ...entry })
  }
  d.dirty = true
}

/**
 * Tráfico que de verdad pasó (para el mapa de red). El número sigue al último (nunca se recorta el final).
 * `hostile`: un ataque (y si ufw lo descartó).
 */
export function traffic(
  d: Draft,
  from: HostId,
  to: HostId,
  kind: TrafficEntry['kind'],
  hostile?: { readonly attack: AttackKind; readonly blocked: boolean },
): void {
  const n = (d.traffic.at(-1)?.n ?? 0) + 1
  d.traffic.push(
    hostile
      ? { n, t: d.now, from, to, kind, attack: hostile.attack, blocked: hostile.blocked }
      : { n, t: d.now, from, to, kind },
  )
  d.dirty = true
}

export function emit(d: Draft, ...events: readonly ServerEventId[]): void {
  d.events.push(...events)
  if (events.length > 0) d.dirty = true
}

export function setUnit(d: Draft, u: UnitId, patch: Partial<UnitState>): void {
  d.units[u] = { ...d.units[u], ...patch }
  d.dirty = true
}

export function updateJob(d: Draft, job: Job): void {
  const index = d.jobs.findIndex((candidate) => candidate.id === job.id)
  if (index === -1) d.jobs.push(job)
  else d.jobs[index] = job
  d.dirty = true
}
