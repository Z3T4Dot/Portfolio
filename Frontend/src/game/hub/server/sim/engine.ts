// Contrato de la ronda 5 §1–§3: el motor de srv-01. Puro y determinista (09 G1, G5): recibe el estado,
// una acción y lo que necesita del resto del hub (World), y devuelve el estado nuevo y los eventos de
// resumen. Sin reloj (el tiempo entra como `advance`), sin Math.random (RNG con semilla) y sin DOM.
// El modelo completo está explicado en la cabecera de server/engine.ts.
import type { ServerAction } from '../../state/types'
import {
  DISK_BASE,
  IDLE_LEAK_MB_PER_S,
  LOAD_BASE,
  LOAD_DECAY_PER_S,
  MINER_LOAD,
  releaseOf,
  RELEASES_DIR,
  START_ORDER,
  tarballOf,
  UNIT_DEFS,
  VERSIONS,
} from './catalog'
import { emit, log, newPid, seal, setUnit, toDraft, traffic, type Draft, type World } from './draft'
import { exchange, logStalled, type ExchangeOptions } from './http'
import { fireThreats, stageThreat, threatDeadline } from './attacks'
import { cancelJob, createJob, fireJob, jobDeadline, passJobs, type JobSpec } from './jobs'
import { readJson } from './json'
import type { HttpOutcome, HttpRequestSpec, ServerSim } from './types'
import type { SimAction, SimStep } from './types'
import { addRule } from './ufw'
import {
  API_MEMORY_MAX,
  daemonReload,
  fireUnit,
  hang,
  oomKill,
  OVERRIDE_PATH,
  resetFailed,
  unitDeadline,
} from './units'

// Las constantes del modelo y el arranque (initSim/installedSim) viven en catalog.ts y boot.ts (la parte
// ligera); aquí está el motor pesado. Se re-exportan para quien ya los importaba desde este módulo.
export { DEFAULT_SEED, LOAD_BASE } from './catalog'
export { initSim, installedSim, simBusy } from './boot'
export type { SimAction, SimStep } from './types'

/** Aplica una acción. Si nada cambia, devuelve el mismo estado. */
export function reduceSim(sim: ServerSim, action: SimAction, world: World): SimStep {
  if (
    sim.host === 'none' &&
    action.type !== 'advance' &&
    action.type !== 'job' &&
    action.type !== 'cancel' &&
    action.type !== 'http'
  ) {
    return { sim, events: [] }
  }
  const d = toDraft(sim, world)
  switch (action.type) {
    case 'advance':
      advance(d, action.ms)
      break
    case 'http': {
      const options: ExchangeOptions = {
        ...(action.ua === undefined ? {} : { ua: action.ua }),
        ...(action.clientIp === undefined ? {} : { clientIp: action.clientIp }),
      }
      const outcome = exchange(d, action.from, action.request, options)
      // Lo que espera a una API colgada (el navegador) termina en el 504 de nginx al vencer proxy_read_timeout:
      // queda en access.log como el de un curl que esperó (jobs.ts).
      if (outcome.kind === 'stall' && outcome.then?.kind === 'response')
        logStalled(d, action.from, action.request, outcome.then.response.status, action.ua, action.clientIp)
      break
    }
    case 'threat':
      stageThreat(d, action.kind, action.source)
      break
    case 'release':
      stageRelease(d, action.version, action.previous)
      break
    case 'job':
      createJob(d, action.spec)
      break
    case 'cancel':
      cancelJob(d, action.id)
      break
    case 'unit': {
      if (action.op === 'reset-failed') resetFailed(d, action.unit)
      else {
        const enabled = action.op === 'enable'
        if (d.units[action.unit].enabled !== enabled) {
          setUnit(d, action.unit, { enabled })
          log(
            d,
            { id: 'systemd', pid: 1, m: 'Reloading...' },
            { id: 'systemd', pid: 1, m: 'Reloading finished in 198 ms.' },
          )
        }
      }
      break
    }
    case 'daemon-reload':
      daemonReload(d)
      break
    case 'drop-in': {
      const text = action.text !== null && action.text.trim() === '' ? null : action.text
      setUnit(d, action.unit, { dropIn: text, stale: !action.reload })
      if (action.reload) daemonReload(d)
      break
    }
    case 'known-host':
      if (!d.pc.knownHost) {
        d.pc = { ...d.pc, knownHost: true }
        d.dirty = true
      }
      break
    case 'ssh': {
      const pid = newPid(d)
      traffic(d, 'ops-pc', 'srv-01', 'ssh')
      if (action.op === 'login') {
        log(
          d,
          {
            id: 'sshd',
            pid,
            m:
              action.method === 'publickey'
                ? `Accepted publickey for ops from 10.0.9.2 port ${String(50_000 + (pid % 9000))} ssh2: ED25519 SHA256:k3Yq0bW1sC8pV9xF2nL7mR4tH6jD5gA0eZ1uQ8iO3wE`
                : `Accepted password for ops from 10.0.9.2 port ${String(50_000 + (pid % 9000))} ssh2`,
          },
          { id: 'sshd', pid, m: 'pam_unix(sshd:session): session opened for user ops(uid=1000) by (uid=0)' },
          { id: 'systemd-logind', pid: 612, m: `New session ${String(d.boot + 2)} of user ops.` },
        )
      } else {
        log(d, { id: 'sshd', pid, m: 'pam_unix(sshd:session): session closed for user ops' })
      }
      break
    }
    case 'ufw': {
      switch (action.op) {
        case 'enable':
        case 'disable': {
          const enabled = action.op === 'enable'
          if (d.ufw.enabled !== enabled) {
            d.ufw = { ...d.ufw, enabled }
            log(d, {
              id: 'ufw',
              pid: newPid(d),
              p: 5,
              m: `firewall ${enabled ? 'enabled' : 'disabled'} (default incoming: deny)`,
            })
          }
          break
        }
        case 'add': {
          const next = addRule(d.ufw, action.rule)
          if (!next.existed) {
            d.ufw = next.ufw
            const { rule } = action
            log(d, {
              id: 'ufw',
              pid: newPid(d),
              p: 5,
              m: `rule added: ${rule.action} ${rule.port === null ? 'any' : `${String(rule.port)}/tcp`} from ${rule.from ?? 'any'}`,
            })
          }
          break
        }
        case 'delete': {
          const { index } = action
          if (index >= 1 && index <= d.ufw.rules.length) {
            d.ufw = { ...d.ufw, rules: d.ufw.rules.filter((_, i) => i !== index - 1) }
            log(d, { id: 'ufw', pid: newPid(d), p: 5, m: `rule ${String(index)} deleted` })
          }
          break
        }
      }
      break
    }
    case 'disk': {
      const before = d.disk
      switch (action.op) {
        case 'vacuum':
          d.disk = Math.max(DISK_BASE - 6, d.disk - 6)
          log(d, {
            id: 'systemd-journald',
            pid: 312,
            m: `Vacuuming done, freed ${String(Math.round((before - d.disk) * 200))}.0M of archived journals from /var/log/journal.`,
          })
          break
        case 'truncate-access':
          d.disk = Math.max(DISK_BASE - 6, d.disk - 3)
          d.access = []
          break
        case 'rm-dump': {
          const { name } = action
          if (d.dumps.some((dump) => dump.name === name)) {
            d.dumps = d.dumps.filter((dump) => dump.name !== name)
            d.disk = Math.max(DISK_BASE - 6, d.disk - 2)
          }
          break
        }
      }
      d.dirty = true
      break
    }
    case 'sudo':
      log(d, {
        id: 'sudo',
        pid: 0,
        p: 5,
        m: `${action.user} : TTY=${action.tty} ; PWD=${action.cwd} ; USER=root ; COMMAND=${action.command}`,
      })
      break
  }
  if (!d.dirty) return { sim, events: [] }
  return { sim: seal(d), events: d.events }
}

/**
 * Montaje de misiones: `version` queda viva como si se hubiera desplegado antes (symlink `current`, el
 * tarball en /srv/releases). La API sigue corriendo con ese código (una fuga empieza a contar desde ya).
 * Una versión que no existe no hace nada.
 */
function stageRelease(d: Draft, version: string, previous: string | null): void {
  if (!releaseOf(version) || (previous !== null && !releaseOf(previous))) return
  d.release = version
  d.previous = previous
  const tarball = `${RELEASES_DIR}/${tarballOf(version)}`
  if (!d.releases.includes(tarball)) d.releases = [...d.releases, tarball]
  // En un escenario montado como "release" la versión previa representa el artefacto disponible para
  // rollback, igual que un deploy real conserva el release anterior en /srv/releases.
  if (previous !== null) {
    const previousTarball = `${RELEASES_DIR}/${tarballOf(previous)}`
    if (!d.releases.includes(previousTarball)) d.releases = [...d.releases, previousTarball]
  }
  log(d, {
    id: 'ops-deploy',
    pid: newPid(d),
    m: `current -> ${RELEASES_DIR}/${version} (live; previous: ${previous ?? 'none'})`,
  })
  d.dirty = true
}

/** El próximo momento (ms absolutos) en que pasa algo programado, o null. */
export function nextDeadline(
  sim: Pick<ServerSim, 'now' | 'units' | 'jobs' | 'release' | 'host' | 'threats' | 'damage'>,
): number | null {
  let next: number | null = null
  const take = (t: number | null) => {
    if (t !== null && (next === null || t < next)) next = t
  }
  for (const u of START_ORDER) take(unitDeadline(sim.units[u]))
  for (const job of sim.jobs) take(jobDeadline(sim, job))
  take(leakDeadline(sim))
  take(threatDeadline(sim))
  return next
}

/** ¿Algo corre o está programado? (el reloj del hub va más rápido mientras tanto). */
export const isBusy = (sim: Pick<ServerSim, 'now' | 'units' | 'jobs' | 'release' | 'host' | 'threats'>): boolean =>
  sim.jobs.some((job) => !job.done) ||
  START_ORDER.some((u) => unitDeadline(sim.units[u]) !== null) ||
  (sim.host === 'up' && sim.threats.active !== null)

/** Cuándo la fuga del hotfix pasa MemoryMax sin tráfico (o null). */
function leakDeadline(sim: Pick<ServerSim, 'now' | 'units' | 'release' | 'host'>): number | null {
  const api = sim.units.api
  if (sim.host !== 'up' || api.phase !== 'running' || sim.release !== VERSIONS.hotfix) return null
  const room = API_MEMORY_MAX - UNIT_DEFS.api.memory - api.leak
  return sim.now + Math.max(0, Math.ceil((room / IDLE_LEAK_MB_PER_S) * 1000))
}

/** Pasa el tiempo: cumple, en orden, los temporizadores de las unidades y las fases de los trabajos. */
function advance(d: Draft, ms: number): void {
  if (!(ms > 0)) return
  const target = d.now + ms
  for (let guard = 0; guard < 2000; guard += 1) {
    const next = nextDeadline(d)
    if (next === null || next > target) break
    pass(d, Math.max(0, next - d.now))
    for (const u of START_ORDER) {
      const due = unitDeadline(d.units[u])
      if (due !== null && due <= d.now) fireUnit(d, u)
    }
    const api = d.units.api
    if (
      d.host === 'up' &&
      api.phase === 'running' &&
      d.release === VERSIONS.hotfix &&
      UNIT_DEFS.api.memory + api.leak >= API_MEMORY_MAX
    ) {
      // La fuga llegó a MemoryMax: el cgroup mata el proceso.
      oomKill(d, 'api')
    }
    for (const job of [...d.jobs]) {
      const due = jobDeadline(d, job)
      if (due !== null && due <= d.now) fireJob(d, job.id)
    }
    fireThreats(d)
  }
  pass(d, target - d.now)
  ship(d)
  d.dirty = true
}

/** El tiempo corre: la carga baja, la fuga crece y las fases avanzan. */
function pass(d: Draft, dt: number): void {
  if (dt <= 0) return
  d.now += dt
  const busyAb = d.jobs.some((job) => !job.done && job.kind === 'ab')
  const floor = d.damage?.kind === 'compromise' && d.host === 'up' ? MINER_LOAD : LOAD_BASE
  if (!busyAb && d.load > floor && !d.units.api.hung) {
    d.load = Math.max(floor, d.load - (LOAD_DECAY_PER_S * dt) / 1000)
  }
  if (d.host === 'up' && d.load < floor) d.load = floor
  const api = d.units.api
  if (d.host === 'up' && api.phase === 'running' && d.release === VERSIONS.hotfix) {
    setUnit(d, 'api', { leak: Math.min(API_MEMORY_MAX, api.leak + (IDLE_LEAK_MB_PER_S * dt) / 1000) })
  }
  passJobs(d, dt)
}

/** El reenvío de logs y el monitor del PC: solo con red y srv-01 encendido. */
function ship(d: Draft): void {
  if (!d.world.online || d.host !== 'up') return
  const fresh = d.seq > d.pc.shipped
  d.pc = { ...d.pc, lastContact: d.now, shipped: d.seq, shippedAt: fresh ? d.now : d.pc.shippedAt }
  if (fresh) traffic(d, 'srv-01', 'ops-pc', 'logs')
}

// ---------------------------------------------------------------------------------------------
// Las acciones de siempre (ServerAction), como macros instantáneas sobre el modelo nuevo. El juego ya
// no las usa (todo pasa por las consolas); las conservan las pruebas de la sala y del sonido.

const POST = (body: string): HttpRequestSpec => ({
  method: 'POST',
  url: 'http://127.0.0.1/api/reservations',
  headers: [['Content-Type', 'application/json']],
  body,
  maxTime: null,
})

/** Carga de las acciones de siempre: ≥ 90 la satura; saturada otra vez, la API se cuelga. */
function addLoad(d: Draft, delta: number): void {
  const was = d.load >= 90
  d.load = Math.min(100, d.load + delta)
  d.dirty = true
  if (d.load >= 90) emit(d, 'overloaded')
  if (was && d.load >= 90)
    hang(d, 'api', ['WARN db connection pool exhausted (64/64 in use)', 'WARN event loop blocked for 5012ms'])
}

/** Corre un trabajo hasta el final, al instante (las macros de siempre). */
function runToEnd(d: Draft, spec: JobSpec): void {
  const job = createJob(d, spec)
  for (let guard = 0; guard < 200; guard += 1) {
    const current = d.jobs.find((candidate) => candidate.id === job.id)
    if (!current || current.done) break
    const next = nextDeadline(d)
    if (next === null) break
    advance(d, Math.max(1, next - d.now))
  }
}

export function reduceLegacy(sim: ServerSim, action: ServerAction, world: World): SimStep {
  if (action.type === 'tick') return reduceSim(sim, { type: 'advance', ms: 5000 }, world)
  if (sim.host === 'none') return { sim, events: [] }
  const d = toDraft(sim, world)
  const options: ExchangeOptions = { ua: 'curl/7.81.0' }
  switch (action.type) {
    case 'ping': {
      // El ping de antes sale del PC: sin wifi no sale nada (ni tráfico en el mapa) y no hay respuesta.
      const reached = d.host === 'up' && d.world.online
      emit(d, reached ? 'pong' : 'timeout')
      if (reached) traffic(d, 'ops-pc', 'srv-01', 'icmp')
      break
    }
    case 'send':
      if (action.payload === 'request')
        exchange(d, 'srv-01', POST('{"room":12,"nights":2,"guest":"A. Pérez"}'), options)
      else if (action.payload === 'malformed') exchange(d, 'srv-01', POST('{"room":12,"nights":2,}'), options)
      else addLoad(d, 40)
      break
    case 'stress':
      addLoad(d, { 1: 15, 2: 35, 3: 80 }[action.level])
      break
    case 'deploy': {
      const version = VERSIONS[action.build]
      const path = `${RELEASES_DIR}/${tarballOf(version)}`
      if (!d.releases.includes(path)) d.releases = [...d.releases, path]
      if (d.release !== version) runToEnd(d, { kind: 'deploy', owner: 'tty1', version })
      else emit(d, 'deployed')
      break
    }
    case 'restart':
      d.load = LOAD_BASE
      runToEnd(d, { kind: 'unit', owner: 'tty1', verb: 'restart', unit: 'api' })
      break
    case 'restore': {
      const dump = [...d.dumps].reverse().find((candidate) => candidate.schema === 'v1') ?? d.dumps.at(-1)
      if (dump) runToEnd(d, { kind: 'restore', owner: 'tty1', dump: dump.name })
      break
    }
    case 'technician':
    case 'firewall':
      // De otra rama del contrato: en este modelo no hay técnico ni interruptor de firewall (el firewall
      // es el del perfil de instalación).
      break
  }
  if (!d.dirty) return { sim, events: [] }
  return { sim: seal(d), events: d.events }
}

/** Una petición previa sin efectos (para saber qué va a pasar antes de despacharla). */
export function previewHttp(
  sim: ServerSim,
  world: World,
  from: 'ops-pc' | 'srv-01',
  request: HttpRequestSpec,
): HttpOutcome {
  return exchange(toDraft(sim, world), from, request)
}

/** ¿El cuerpo es JSON válido? (para los avisos de la consola, sin efectos). */
export const isJson = (text: string): boolean => readJson(text).ok

export { OVERRIDE_PATH }
