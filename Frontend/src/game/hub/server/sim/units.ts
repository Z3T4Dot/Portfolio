// Contrato de la ronda 5 §2: las unidades systemd de srv-01, como en la vida real (systemd 255).
// - Estados: running, dead, failed, auto-restart (esperando RestartSec), start, stop. Arrancar y parar
//   toman tiempo (startMs/stopMs del catálogo); el motor los cumple con temporizadores.
// - Falla por caída (crash: exit-code, oom-kill) o por cuelgue (hang: vivo y active (running), pero no
//   contesta). Solo un watchdog (WatchdogSec=, que el proceso recibe AL ARRANCAR) detecta el cuelgue.
// - Restart= decide si systemd lo vuelve a levantar después de RestartSec (tabla de systemd.service);
//   StartLimitBurst/StartLimitIntervalSec cortan un bucle de reinicios: start-limit-hit.
// - El drop-in (override.conf) se interpreta línea por línea, nunca se ejecuta: claves desconocidas o
//   valores inválidos se ignoran con la advertencia real de systemd en el journal. Las claves distinguen
//   mayúsculas. Restart= rige al instante tras daemon-reload; WatchdogSec= desde el próximo arranque.
import { SYSTEMD_DEFAULTS, UNIT_DEFS, RESTART_POLICIES, spanText } from './catalog'
import { log, newPid, proc, sd, setUnit, type Draft } from './draft'
import type { RestartPolicy, UnitConfig, UnitId, UnitResult, UnitState } from './types'

export const OVERRIDE_DIR = (u: UnitId) => `/etc/systemd/system/${UNIT_DEFS[u].unit}.d`
export const OVERRIDE_PATH = (u: UnitId) => `${OVERRIDE_DIR(u)}/override.conf`
export const UNIT_PATH = (u: UnitId) =>
  u === 'api' ? `/etc/systemd/system/${UNIT_DEFS[u].unit}` : `/usr/lib/systemd/system/${UNIT_DEFS[u].unit}`

/** Memoria (MB) a partir de la cual el cgroup de la API la mata (MemoryMax=1G en su unidad). */
export const API_MEMORY_MAX = 1024

// --- Tiempos de systemd ("5s", "500ms", "1min 30s", "2m", "infinity") ---

const UNITS_MS: ReadonlyArray<readonly [RegExp, number]> = [
  [/^(?:ms|msec)$/, 1],
  [/^(?:s|sec|second|seconds)?$/, 1000],
  [/^(?:m|min|minute|minutes)$/, 60_000],
  [/^(?:h|hr|hour|hours)$/, 3_600_000],
]

/** Un lapso de systemd en ms; `Infinity` para "infinity"; null si no se entiende. */
export function parseTimespan(raw: string): number | null {
  const text = raw.trim()
  if (text === 'infinity') return Number.POSITIVE_INFINITY
  if (text === '') return null
  const parts = text.match(/\d+(?:\.\d+)?\s*[a-z]*/g)
  if (!parts) return null
  if (parts.join('').replace(/\s/g, '') !== text.replace(/\s/g, '')) return null
  let total = 0
  for (const part of parts) {
    const match = /^(\d+(?:\.\d+)?)\s*([a-z]*)$/.exec(part)
    if (!match) return null
    const unit = UNITS_MS.find(([pattern]) => pattern.test(match[2] ?? ''))
    if (!unit) return null
    total += Number(match[1]) * unit[1]
  }
  return Math.round(total)
}

// --- Drop-ins ---

/** Claves que systemd conoce y aquí no cambian nada (no se advierte por ellas). */
const KNOWN_KEYS: Readonly<Record<string, readonly string[]>> = {
  Unit: ['Description', 'Documentation', 'After', 'Before', 'Wants', 'Requires', 'BindsTo', 'PartOf', 'Conflicts'],
  Service: [
    'Type',
    'User',
    'Group',
    'WorkingDirectory',
    'Environment',
    'EnvironmentFile',
    'ExecStart',
    'ExecStartPre',
    'ExecReload',
    'ExecStop',
    'TimeoutStartSec',
    'TimeoutStopSec',
    'TimeoutSec',
    'MemoryMax',
    'LimitNOFILE',
    'NotifyAccess',
    'KillMode',
    'KillSignal',
    'SuccessExitStatus',
  ],
  Install: ['WantedBy', 'RequiredBy', 'Alias'],
}

/** Lo que un drop-in cambia de la configuración, con las advertencias de systemd (archivo:línea: …). */
export interface DropInParse {
  readonly patch: Partial<UnitConfig>
  readonly warnings: readonly string[]
}

export function parseDropIn(text: string, path: string): DropInParse {
  const patch: { -readonly [K in keyof UnitConfig]?: UnitConfig[K] } = {}
  const warnings: string[] = []
  let section: string | null = null
  const warn = (line: number, message: string) => {
    warnings.push(`${path}:${String(line)}: ${message}`)
  }
  for (const [index, rawLine] of text.split('\n').entries()) {
    const lineNo = index + 1
    const line = rawLine.trim()
    if (line === '' || line.startsWith('#') || line.startsWith(';')) continue
    const header = /^\[([^\]]*)\]$/.exec(line)
    if (header) {
      section = header[1] ?? ''
      if (!['Unit', 'Service', 'Install'].includes(section)) warn(lineNo, `Unknown section '${section}'. Ignoring.`)
      continue
    }
    const eq = line.indexOf('=')
    if (eq === -1) {
      warn(lineNo, "Missing '=', ignoring line.")
      continue
    }
    if (section === null) {
      warn(lineNo, 'Assignment outside of section. Ignoring.')
      continue
    }
    if (!['Unit', 'Service', 'Install'].includes(section)) continue
    const key = line.slice(0, eq).trim()
    const value = line.slice(eq + 1).trim()
    const inUnitOrService = section === 'Unit' || section === 'Service'
    if (section === 'Service' && key === 'Restart') {
      if (value === '') delete patch.restart
      else if (RESTART_POLICIES.includes(value as RestartPolicy)) patch.restart = value as RestartPolicy
      else warn(lineNo, `Failed to parse service restart specifier, ignoring: ${value}`)
    } else if (section === 'Service' && (key === 'RestartSec' || key === 'WatchdogSec')) {
      const ms = value === '' ? (key === 'RestartSec' ? SYSTEMD_DEFAULTS.restartSec : 0) : parseTimespan(value)
      if (ms === null) warn(lineNo, `Failed to parse sec value, ignoring: ${value}`)
      else if (key === 'RestartSec') patch.restartSec = Number.isFinite(ms) ? ms : SYSTEMD_DEFAULTS.restartSec
      else patch.watchdogSec = Number.isFinite(ms) ? ms : 0
    } else if (inUnitOrService && (key === 'StartLimitBurst' || key === 'StartLimitIntervalSec')) {
      if (key === 'StartLimitBurst') {
        if (/^\d+$/.test(value)) patch.startLimitBurst = Number(value)
        else warn(lineNo, `Failed to parse StartLimitBurst= value, ignoring: ${value}`)
      } else {
        const ms = parseTimespan(value)
        if (ms === null) warn(lineNo, `Failed to parse sec value, ignoring: ${value}`)
        else patch.startLimitIntervalSec = Number.isFinite(ms) ? ms : 0
      }
    } else if (!(KNOWN_KEYS[section] ?? []).includes(key)) {
      warn(lineNo, `Unknown key name '${key}' in section '${section}', ignoring.`)
    }
  }
  return { patch, warnings }
}

/** La configuración en vigor: la de la unidad más el drop-in. */
export function configOf(u: UnitId, dropIn: string | null): UnitConfig {
  const base = UNIT_DEFS[u].base
  if (dropIn === null) return base
  return { ...base, ...parseDropIn(dropIn, OVERRIDE_PATH(u)).patch }
}

/** El texto de la unidad (systemctl cat, /etc/systemd/system/…). */
export function unitFileText(u: UnitId): string {
  const def = UNIT_DEFS[u]
  const lines = ['[Unit]', `Description=${def.description}`]
  if (u === 'api') {
    lines.push(
      'Documentation=file:///usr/share/doc/opsos/index.html',
      `After=${def.after.join(' ')}`,
      'StartLimitIntervalSec=10min',
      'StartLimitBurst=5',
      '',
      '[Service]',
      'Type=notify',
      '# Supports the systemd watchdog: sends WATCHDOG=1 (sd_notify) while healthy.',
      'NotifyAccess=main',
      `User=${def.user}`,
      'WorkingDirectory=/srv/reservas/current',
      `ExecStart=${def.execStart}`,
      'Restart=no',
      'TimeoutStartSec=30',
      'MemoryMax=1G',
    )
  } else {
    lines.push(`After=${def.after.join(' ')}`, '', '[Service]', `Type=${def.type}`, `ExecStart=${def.execStart}`)
    if (def.base.restart !== 'no') lines.push(`Restart=${def.base.restart}`)
  }
  lines.push('', '[Install]', 'WantedBy=multi-user.target')
  return lines.join('\n')
}

// --- Estado de una unidad ---

export function initUnit(u: UnitId, now: number, pid: number, dropIn: string | null = null): UnitState {
  return {
    phase: 'running',
    result: 'success',
    since: now,
    pid,
    hung: false,
    hungAt: 0,
    procWatchdog: configOf(u, dropIn).watchdogSec,
    enabled: true,
    restarts: 0,
    starts: [],
    timer: null,
    leak: 0,
    dropIn,
    stale: false,
    config: configOf(u, dropIn),
  }
}

/** Corre y contesta (vivo y sin cuelgue). */
export const isServing = (unit: UnitState): boolean => unit.phase === 'running' && !unit.hung

/** `ActiveState` y `SubState` de systemd. */
export function activeState(unit: UnitState): { active: string; sub: string } {
  switch (unit.phase) {
    case 'running':
      return { active: 'active', sub: 'running' }
    case 'dead':
      return { active: 'inactive', sub: 'dead' }
    case 'failed':
      return { active: 'failed', sub: 'failed' }
    case 'auto-restart':
      return { active: 'activating', sub: 'auto-restart' }
    case 'start':
      return { active: 'activating', sub: 'start' }
    case 'stop':
      return { active: 'deactivating', sub: 'stop' }
  }
}

/** ¿Restart= reinicia después de esta falla? (tabla de systemd.service). */
export function restartsAfter(policy: RestartPolicy, result: UnitResult): boolean {
  switch (policy) {
    case 'no':
    case 'on-success':
      return false
    case 'always':
    case 'on-failure':
      return result !== 'success' && result !== 'start-limit-hit'
    case 'on-abnormal':
      return (
        result === 'signal' ||
        result === 'core-dump' ||
        result === 'watchdog' ||
        result === 'oom-kill' ||
        result === 'timeout'
      )
    case 'on-abort':
      return result === 'signal' || result === 'core-dump' || result === 'oom-kill'
    case 'on-watchdog':
      return result === 'watchdog'
  }
}

const unitName = (u: UnitId) => UNIT_DEFS[u].unit
const fullName = (u: UnitId) => `${UNIT_DEFS[u].unit} - ${UNIT_DEFS[u].description}`

// --- Transiciones (sobre el borrador) ---

/**
 * Empieza a arrancar una unidad. Respeta el límite de arranques: si ya hubo StartLimitBurst arranques
 * dentro de StartLimitIntervalSec, falla con start-limit-hit. Devuelve si empezó.
 */
export function beginStart(d: Draft, u: UnitId): boolean {
  const unit = d.units[u]
  const { startLimitBurst: burst, startLimitIntervalSec: interval } = unit.config
  const recent = unit.starts.filter((t) => interval > 0 && d.now - t < interval)
  if (burst > 0 && recent.length >= burst) {
    log(
      d,
      sd(u, `${unitName(u)}: Start request repeated too quickly.`, 4),
      sd(u, `${unitName(u)}: Failed with result 'start-limit-hit'.`, 4),
      sd(u, `Failed to start ${fullName(u)}.`, 3),
    )
    setUnit(d, u, { phase: 'failed', result: 'start-limit-hit', since: d.now, pid: 0, hung: false, timer: null })
    return false
  }
  log(d, sd(u, `Starting ${fullName(u)}...`))
  setUnit(d, u, {
    phase: 'start',
    since: d.now,
    starts: [...recent, d.now].slice(-8),
    timer: { op: 'start', at: d.now + UNIT_DEFS[u].startMs },
  })
  return true
}

/** El proceso terminó de arrancar: corre y contesta (salvo la base con el cluster corrupto). */
export function completeStart(d: Draft, u: UnitId): void {
  const pid = newPid(d)
  if (u === 'db' && d.damage?.kind === 'database') {
    // Ningún comando la arregla: cada intento falla igual y deja el cluster peor (hace falta el técnico).
    const attempts = d.damage.attempts + 1
    const level = Math.min(3, d.damage.level + (attempts >= 2 ? 1 : 0)) as 1 | 2 | 3
    d.damage = { ...d.damage, attempts, level }
    log(
      d,
      {
        id: 'postgres',
        pid,
        p: 2,
        u,
        m: 'LOG:  database system was interrupted; last known up at 2026-10-19 23:58:41 UTC',
      },
      { id: 'postgres', pid, p: 0, u, m: 'PANIC:  could not locate a valid checkpoint record' },
      {
        id: 'postgres',
        pid,
        p: 2,
        u,
        m: 'LOG:  startup process (PID ' + String(pid + 1) + ') was terminated by signal 6: Aborted',
      },
      sd(u, `${UNIT_DEFS[u].unit}: Main process exited, code=dumped, status=6/ABRT`, 5),
      sd(u, `${UNIT_DEFS[u].unit}: Failed with result 'core-dump'.`, 4),
      sd(u, `Failed to start ${fullName(u)}.`, 3),
    )
    setUnit(d, u, { phase: 'failed', result: 'core-dump', since: d.now, pid: 0, timer: null })
    return
  }
  const config = d.units[u].config
  setUnit(d, u, {
    phase: 'running',
    result: 'success',
    since: d.now,
    pid,
    hung: false,
    hungAt: 0,
    procWatchdog: config.watchdogSec,
    timer: null,
    leak: 0,
  })
  const lines = [sd(u, `Started ${fullName(u)}.`)]
  if (u === 'api') {
    lines.unshift(
      proc(d, u, `release ${d.release} starting (node 20.11.1, pid ${String(pid)})`),
      proc(d, u, `connected to postgresql://127.0.0.1:5432/reservas`),
      proc(d, u, `listening on 127.0.0.1:8080`),
    )
    if (config.watchdogSec > 0) {
      lines.push(proc(d, u, `watchdog enabled: sending WATCHDOG=1 every ${spanText(config.watchdogSec / 2)}`))
    }
  } else if (u === 'db') {
    lines.unshift(proc(d, u, 'database system is ready to accept connections'))
  } else if (u === 'cache') {
    lines.unshift(proc(d, u, 'Ready to accept connections tcp'))
  }
  log(d, ...lines)
}

/** Empieza a parar una unidad (systemctl stop/restart, apagado). */
export function beginStop(d: Draft, u: UnitId): void {
  const unit = d.units[u]
  if (unit.phase === 'dead' || unit.phase === 'failed') return
  log(d, sd(u, `Stopping ${fullName(u)}...`))
  setUnit(d, u, { phase: 'stop', since: d.now, timer: { op: 'stop', at: d.now + UNIT_DEFS[u].stopMs } })
}

/** Paró: limpio (un stop nunca dispara Restart=). */
export function completeStop(d: Draft, u: UnitId): void {
  log(d, sd(u, `${unitName(u)}: Deactivated successfully.`), sd(u, `Stopped ${fullName(u)}.`))
  setUnit(d, u, { phase: 'dead', result: 'success', since: d.now, pid: 0, hung: false, hungAt: 0, timer: null })
}

/** Para al instante (apagado brusco, o una unidad que ya estaba arrancando). */
export function stopNow(d: Draft, u: UnitId): void {
  setUnit(d, u, { phase: 'dead', result: 'success', since: d.now, pid: 0, hung: false, hungAt: 0, timer: null })
}

/**
 * Después de una falla: con Restart= que aplique, espera RestartSec y reintenta (auto-restart); si no,
 * queda failed.
 */
function afterFailure(d: Draft, u: UnitId, result: UnitResult): void {
  const unit = d.units[u]
  if (restartsAfter(unit.config.restart, result)) {
    setUnit(d, u, {
      phase: 'auto-restart',
      result,
      since: d.now,
      pid: 0,
      hung: false,
      hungAt: 0,
      timer: { op: 'restart-wait', at: d.now + unit.config.restartSec },
    })
  } else {
    setUnit(d, u, { phase: 'failed', result, since: d.now, pid: 0, hung: false, hungAt: 0, timer: null })
  }
}

/** El proceso se cae por una excepción no atrapada (exit 1). `lines` son las del propio proceso. */
export function crash(d: Draft, u: UnitId, lines: readonly string[]): void {
  const unit = d.units[u]
  if (unit.phase !== 'running') return
  log(
    d,
    ...lines.map((line) => proc(d, u, line, 3)),
    sd(u, `${unitName(u)}: Main process exited, code=exited, status=1/FAILURE`, 5),
    sd(u, `${unitName(u)}: Failed with result 'exit-code'.`, 4),
  )
  afterFailure(d, u, 'exit-code')
}

/** El cgroup se quedó sin memoria (MemoryMax): el kernel mata el proceso. */
export function oomKill(d: Draft, u: UnitId): void {
  const unit = d.units[u]
  if (unit.phase !== 'running') return
  const rss = (UNIT_DEFS[u].memory + Math.round(unit.leak)) * 1024
  log(
    d,
    {
      id: 'kernel',
      p: 3,
      u,
      m: `Memory cgroup out of memory: Killed process ${String(unit.pid)} (${UNIT_DEFS[u].process}) total-vm:${String(rss + 704_512)}kB, anon-rss:${String(rss)}kB, file-rss:0kB, shmem-rss:0kB, UID:998 pgtables:2412kB oom_score_adj:0`,
    },
    sd(u, `${unitName(u)}: A process of this unit has been killed by the OOM killer.`, 5),
    sd(u, `${unitName(u)}: Main process exited, code=killed, status=9/KILL`, 5),
    sd(u, `${unitName(u)}: Failed with result 'oom-kill'.`, 4),
  )
  afterFailure(d, u, 'oom-kill')
}

/** Se cuelga: vivo (active (running)) pero sin contestar. */
export function hang(d: Draft, u: UnitId, lines: readonly string[]): void {
  const unit = d.units[u]
  if (unit.phase !== 'running' || unit.hung) return
  log(d, ...lines.map((line) => proc(d, u, line, 4)))
  setUnit(d, u, { hung: true, hungAt: d.now })
}

/** Watchdog vencido: systemd aborta el proceso (SIGABRT, core) y aplica Restart=. */
function watchdogKill(d: Draft, u: UnitId): void {
  const unit = d.units[u]
  log(
    d,
    sd(u, `${unitName(u)}: Watchdog timeout (limit ${spanText(unit.procWatchdog)})!`, 2),
    sd(u, `${unitName(u)}: Killing process ${String(unit.pid)} (${UNIT_DEFS[u].process}) with signal SIGABRT.`, 5),
    sd(u, `${unitName(u)}: Main process exited, code=dumped, status=6/ABRT`, 5),
    sd(u, `${unitName(u)}: Failed with result 'watchdog'.`, 4),
  )
  afterFailure(d, u, 'watchdog')
}

/** Cuándo pasa lo próximo en una unidad (temporizador o watchdog), o null. */
export function unitDeadline(unit: UnitState): number | null {
  const timer = unit.timer?.at ?? null
  const watchdog =
    unit.hung && unit.phase === 'running' && unit.procWatchdog > 0 ? unit.hungAt + unit.procWatchdog : null
  if (timer === null) return watchdog
  if (watchdog === null) return timer
  return Math.min(timer, watchdog)
}

/** Cumple lo que toque en la unidad a la hora del borrador. */
export function fireUnit(d: Draft, u: UnitId): void {
  const unit = d.units[u]
  if (unit.hung && unit.phase === 'running' && unit.procWatchdog > 0 && d.now >= unit.hungAt + unit.procWatchdog) {
    watchdogKill(d, u)
    return
  }
  const timer = unit.timer
  if (!timer || d.now < timer.at) return
  switch (timer.op) {
    case 'restart-wait': {
      const restarts = unit.restarts + 1
      log(
        d,
        sd(u, `${unitName(u)}: Scheduled restart job, restart counter is at ${String(restarts)}.`),
        sd(u, `Stopped ${fullName(u)}.`),
      )
      setUnit(d, u, { restarts, timer: null })
      beginStart(d, u)
      return
    }
    case 'start':
      completeStart(d, u)
      return
    case 'stop':
      completeStop(d, u)
      return
  }
}

/** systemctl reset-failed: borra el estado failed y la cuenta del límite de arranques. */
export function resetFailed(d: Draft, u: UnitId): void {
  const unit = d.units[u]
  const patch: Partial<UnitState> = { starts: [], restarts: 0 }
  if (unit.phase === 'failed') Object.assign(patch, { phase: 'dead', result: 'success' })
  setUnit(d, u, patch)
}

/**
 * daemon-reload: systemd vuelve a leer las unidades y sus drop-ins. Las advertencias del drop-in van al
 * journal (systemd[1], warning). Devuelve cuántas hubo.
 */
export function daemonReload(d: Draft): number {
  log(d, { id: 'systemd', pid: 1, m: 'Reloading requested from client PID 1 (unit session-3.scope)...' })
  log(d, { id: 'systemd', pid: 1, m: 'Reloading...' })
  let warnings = 0
  for (const u of Object.keys(d.units) as UnitId[]) {
    const unit = d.units[u]
    if (unit.dropIn !== null) {
      const parsed = parseDropIn(unit.dropIn, OVERRIDE_PATH(u))
      warnings += parsed.warnings.length
      log(d, ...parsed.warnings.map((m) => ({ id: 'systemd', pid: 1, p: 4 as const, u, m })))
    }
    setUnit(d, u, { config: configOf(u, unit.dropIn), stale: false })
  }
  log(d, { id: 'systemd', pid: 1, m: 'Reloading finished in 212 ms.' })
  return warnings
}
