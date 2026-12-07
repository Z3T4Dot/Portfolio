// Contrato de la ronda 5 §3 y 09 §9/G8: validar a mano lo guardado de srv-01. Tolerante por partes: si un
// trabajo o una línea del journal no cuadra, se pierde eso (los trabajos o el journal), no la partida.
// Lo que no se puede reparar devuelve null y el store reconstruye srv-01 desde el resumen.
import { RESTART_POLICIES, START_ORDER } from './catalog'
import { initialUfw, isSource } from './ufw'
import type {
  Attack,
  AttackKind,
  AccessEntry,
  Damage,
  DumpFile,
  Job,
  JournalEntry,
  PcSide,
  ServerSim,
  Threats,
  TrafficEntry,
  Ufw,
  UfwRule,
  UnitConfig,
  UnitId,
  UnitPhase,
  UnitResult,
  UnitState,
} from './types'

type Rec = Record<string, unknown>
const isRec = (value: unknown): value is Rec => typeof value === 'object' && value !== null && !Array.isArray(value)
const num = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value)
const int = (value: unknown): value is number => num(value) && Number.isSafeInteger(value)
const nat = (value: unknown): value is number => int(value) && value >= 0
const str = (value: unknown, max = 4000): value is string => typeof value === 'string' && value.length <= max
const bool = (value: unknown): value is boolean => typeof value === 'boolean'

const PHASES: readonly UnitPhase[] = ['running', 'dead', 'failed', 'auto-restart', 'start', 'stop']
const RESULTS: readonly UnitResult[] = [
  'success',
  'exit-code',
  'signal',
  'core-dump',
  'watchdog',
  'oom-kill',
  'start-limit-hit',
  'timeout',
]
const JOB_KINDS: ReadonlyArray<Job['kind']> = ['ping', 'curl', 'ab', 'scp', 'unit', 'reboot', 'deploy', 'restore']

function toConfig(value: unknown): UnitConfig | null {
  if (!isRec(value)) return null
  const { restart, restartSec, watchdogSec, startLimitBurst, startLimitIntervalSec } = value
  if (!RESTART_POLICIES.some((policy) => policy === restart)) return null
  if (!nat(restartSec) || !nat(watchdogSec) || !nat(startLimitBurst) || !nat(startLimitIntervalSec)) return null
  return { restart: restart as UnitConfig['restart'], restartSec, watchdogSec, startLimitBurst, startLimitIntervalSec }
}

function toUnit(value: unknown): UnitState | null {
  if (!isRec(value)) return null
  const v = value
  const config = toConfig(v.config)
  if (!config) return null
  if (!PHASES.some((phase) => phase === v.phase) || !RESULTS.some((result) => result === v.result)) return null
  if (!num(v.since) || !nat(v.pid) || !bool(v.hung) || !num(v.hungAt) || !nat(v.procWatchdog) || !bool(v.enabled))
    return null
  if (!nat(v.restarts) || !Array.isArray(v.starts) || !v.starts.every(num) || v.starts.length > 8) return null
  if (!num(v.leak) || !(v.dropIn === null || str(v.dropIn, 8000)) || !bool(v.stale)) return null
  let timer: UnitState['timer'] = null
  if (v.timer !== null) {
    if (!isRec(v.timer) || !['restart-wait', 'start', 'stop'].includes(String(v.timer.op)) || !num(v.timer.at))
      return null
    timer = { op: v.timer.op as NonNullable<UnitState['timer']>['op'], at: v.timer.at }
  }
  return {
    phase: v.phase as UnitPhase,
    result: v.result as UnitResult,
    since: v.since,
    pid: v.pid,
    hung: v.hung,
    hungAt: v.hungAt,
    procWatchdog: v.procWatchdog,
    enabled: v.enabled,
    restarts: v.restarts,
    starts: v.starts,
    timer,
    leak: v.leak,
    dropIn: v.dropIn,
    stale: v.stale,
    config,
  }
}

const toEntry = (value: unknown): JournalEntry | null =>
  isRec(value) &&
  nat(value.n) &&
  num(value.t) &&
  str(value.id, 64) &&
  nat(value.pid) &&
  int(value.p) &&
  value.p <= 7 &&
  value.p >= 0 &&
  (value.u === null || START_ORDER.some((u) => u === value.u)) &&
  str(value.m)
    ? {
        n: value.n,
        t: value.t,
        id: value.id,
        pid: value.pid,
        p: value.p as JournalEntry['p'],
        u: value.u as UnitId | null,
        m: value.m,
      }
    : null

const toAccess = (value: unknown): AccessEntry | null =>
  isRec(value) &&
  num(value.t) &&
  str(value.ip, 64) &&
  str(value.method, 16) &&
  str(value.path, 2000) &&
  nat(value.status) &&
  nat(value.bytes) &&
  str(value.ua, 200) &&
  nat(value.count) &&
  value.count >= 1
    ? {
        t: value.t,
        ip: value.ip,
        method: value.method,
        path: value.path,
        status: value.status,
        bytes: value.bytes,
        ua: value.ua,
        count: value.count,
      }
    : null

const HOSTS = ['ops-pc', 'router', 'srv-01', 'internet']
const KINDS = ['icmp', 'http', 'ssh', 'scp', 'ab', 'logs']
const ATTACK_KINDS = ['port-scan', 'ssh-bruteforce', 'http-flood', 'exploit']
const toTraffic = (value: unknown): TrafficEntry | null => {
  if (
    !isRec(value) ||
    !nat(value.n) ||
    !num(value.t) ||
    !HOSTS.includes(String(value.from)) ||
    !HOSTS.includes(String(value.to)) ||
    !KINDS.includes(String(value.kind))
  )
    return null
  const entry: TrafficEntry = {
    n: value.n,
    t: value.t,
    from: value.from as TrafficEntry['from'],
    to: value.to as TrafficEntry['to'],
    kind: value.kind as TrafficEntry['kind'],
  }
  // Un ataque guardado conserva su marca (y si ufw lo descartó); cualquier otra cosa se ignora.
  return ATTACK_KINDS.includes(String(value.attack))
    ? { ...entry, attack: value.attack as AttackKind, blocked: value.blocked === true }
    : entry
}

const toDump = (value: unknown): DumpFile | null =>
  isRec(value) &&
  str(value.name, 120) &&
  /^[\w.-]+\.dump$/.test(value.name) &&
  (value.schema === 'v1' || value.schema === 'v2' || value.schema === 'none') &&
  nat(value.reservations) &&
  num(value.t)
    ? { name: value.name, schema: value.schema, reservations: value.reservations, t: value.t }
    : null

/**
 * Un trabajo guardado. La forma de `data` se revisa por tipo lo justo para que las consolas no fallen al
 * leerlo (los datos vienen de este mismo motor).
 */
function toJob(value: unknown): Job | null {
  if (!isRec(value)) return null
  const v = value
  if (!nat(v.id) || !JOB_KINDS.some((kind) => kind === v.kind) || !(v.owner === 'pc' || v.owner === 'tty1')) return null
  if (!(v.host === 'ops-pc' || v.host === 'srv-01') || !num(v.started) || !nat(v.phase) || !num(v.inPhase)) return null
  if (!bool(v.done) || !int(v.exit) || !Array.isArray(v.out) || !v.out.every((line) => str(line)) || v.out.length > 400)
    return null
  if (!Array.isArray(v.phases) || !v.phases.every((p) => isRec(p) && str(p.id, 40) && int(p.ms) && p.ms >= -1))
    return null
  if (!isRec(v.data) || v.data.kind !== v.kind) return null
  return value as unknown as Job
}

function toPc(value: unknown): PcSide | null {
  if (!isRec(value)) return null
  const { knownHost, lastContact, shipped, shippedAt } = value
  if (
    !bool(knownHost) ||
    !(lastContact === null || num(lastContact)) ||
    !nat(shipped) ||
    !(shippedAt === null || num(shippedAt))
  )
    return null
  return { knownHost, lastContact, shipped, shippedAt }
}

function toUfw(value: unknown): Ufw | null {
  if (!isRec(value) || !bool(value.enabled) || !Array.isArray(value.rules) || value.rules.length > 40) return null
  const rules: UfwRule[] = []
  for (const raw of value.rules as unknown[]) {
    if (!isRec(raw) || !['allow', 'deny', 'limit'].includes(String(raw.action))) return null
    if (!(raw.port === null || (nat(raw.port) && raw.port <= 65535))) return null
    if (!(raw.from === null || (str(raw.from, 40) && isSource(raw.from)))) return null
    rules.push({
      action: raw.action as UfwRule['action'],
      port: raw.port,
      from: raw.from,
    })
  }
  return { enabled: value.enabled, rules }
}

const ATTACKS = ['port-scan', 'ssh-bruteforce', 'http-flood', 'exploit']
function toAttack(value: unknown): Attack | null {
  if (!isRec(value)) return null
  const v = value
  if (!ATTACKS.includes(String(v.kind)) || !str(v.source, 40) || !num(v.started) || !num(v.ends)) return null
  if (
    !nat(v.hits) ||
    !nat(v.blocked) ||
    !nat(v.steps) ||
    !(v.effect === null || v.effect === 'hang' || v.effect === 'crash' || v.effect === 'compromise')
  )
    return null
  const attack: Attack = {
    kind: v.kind as AttackKind,
    source: v.source,
    started: v.started,
    ends: v.ends,
    hits: v.hits,
    blocked: v.blocked,
    effect: v.effect,
    steps: v.steps,
  }
  return v.staged === true ? { ...attack, staged: true } : attack
}

function toThreats(value: unknown, now: number): Threats {
  const fallback: Threats = { next: now + 300_000, active: null, count: 0, last: null }
  if (!isRec(value) || !num(value.next) || !nat(value.count)) return fallback
  const active = value.active === null ? null : toAttack(value.active)
  const last = value.last === null ? null : toAttack(value.last)
  if ((value.active !== null && !active) || (value.last !== null && !last)) return fallback
  return { next: value.next, active, count: value.count, last }
}

function toDamage(value: unknown): Damage | null {
  if (!isRec(value) || !(value.kind === 'database' || value.kind === 'compromise')) return null
  if (!(value.level === 1 || value.level === 2 || value.level === 3) || !str(value.cause, 200) || !num(value.at))
    return null
  return {
    kind: value.kind,
    level: value.level,
    cause: value.cause,
    at: value.at,
    attempts: nat(value.attempts) ? value.attempts : 0,
  }
}

/** Lo guardado de srv-01, limpio; null si lo esencial no cuadra. */
export function toSim(value: unknown): ServerSim | null {
  if (!isRec(value)) return null
  const v = value
  if (!num(v.now) || v.now < 0 || !(v.host === 'none' || v.host === 'up' || v.host === 'down')) return null
  if (!nat(v.boot) || !num(v.bootAt) || !str(v.release, 32) || !(v.previous === null || str(v.previous, 32)))
    return null
  if (!isRec(v.units)) return null
  const unitEntries: Array<[UnitId, UnitState]> = []
  for (const u of START_ORDER) {
    const unit = toUnit(v.units[u])
    if (!unit) return null
    unitEntries.push([u, unit])
  }
  const units = Object.fromEntries(unitEntries) as Record<UnitId, UnitState>
  if (!Array.isArray(v.releases) || !v.releases.every((path) => str(path, 200))) return null
  if (
    !isRec(v.db) ||
    !(v.db.schema === 'v1' || v.db.schema === 'v2' || v.db.schema === 'none') ||
    !nat(v.db.reservations)
  )
    return null
  const pc = toPc(v.pc)
  if (!pc || !num(v.load) || !nat(v.seq) || !nat(v.nextJob) || !nat(v.nextPid) || !int(v.rng)) return null
  const list = <T>(raw: unknown, read: (item: unknown) => T | null): T[] => {
    if (!Array.isArray(raw)) return []
    const out: T[] = []
    for (const item of raw) {
      const parsed = read(item)
      // Una línea rara: se pierde esa lista entera (es un registro, no la partida).
      if (parsed === null) return []
      out.push(parsed)
    }
    return out
  }
  return {
    now: v.now,
    host: v.host,
    boot: v.boot,
    bootAt: v.bootAt,
    units,
    release: v.release,
    previous: v.previous,
    releases: v.releases,
    db: { schema: v.db.schema, reservations: v.db.reservations },
    dumps: list(v.dumps, toDump),
    load: Math.min(100, Math.max(0, v.load)),
    journal: list(v.journal, toEntry),
    seq: v.seq,
    access: list(v.access, toAccess),
    traffic: list(v.traffic, toTraffic),
    jobs: list(v.jobs, toJob),
    nextJob: v.nextJob,
    nextPid: v.nextPid,
    rng: v.rng | 0,
    pc,
    // Agregados en esta misma ronda: si faltan (o no cuadran), los de un srv-01 recién instalado.
    ufw: toUfw(v.ufw) ?? initialUfw(true),
    threats: toThreats(v.threats, v.now),
    damage: v.damage === null || v.damage === undefined ? null : toDamage(v.damage),
    disk: num(v.disk) ? Math.min(100, Math.max(0, v.disk)) : 63,
  }
}
