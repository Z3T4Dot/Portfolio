// Contrato de la ronda 5 (2026-10-19) §1–§4 y Blueprint 09 §4.2 (G1, G5): srv-01, el servidor del rack
// del jugador, y su red. Todo SIMULADO: nada se ejecuta, se sube ni se inyecta de verdad.
//
// NOTA DE DISEÑO (el modelo)
// 1. Una máquina, dos vistas. `HubSnapshot.sim` (server/sim/) es srv-01 a nivel de sistema: unidades
//    systemd, trabajos con tiempo, journal, access.log, respaldos, versiones y tráfico. `HubSnapshot.server`
//    es el RESUMEN de siempre (status, health, load, services, version, events, crashes) que leen la sala,
//    el sonido y el mapa; se deriva del modelo después de cada paso (`summarize`), nunca al revés.
// 2. Unidades (sim/units.ts): nginx, reservas-api, postgresql y redis-server, con estados reales
//    (active/running, inactive/dead, failed, activating (auto-restart)…). Tres fallas distintas:
//    crash (el proceso sale: payload malformado en v1.4.2, OOM del hotfix), hang (vivo y "running" pero
//    sin contestar: ab con c ≥ 100 y n ≥ 2000) y dependencia (sin postgresql, la API responde 503).
//    Restart=/RestartSec= lo levantan solo; WatchdogSec= detecta el cuelgue (desde el próximo arranque);
//    StartLimitBurst/IntervalSec cortan un bucle. El drop-in se interpreta, nunca se ejecuta.
// 3. Tiempo real. `sim.now` son ms desde las 23:47:00 del turno; el HubProvider los avanza (`advance`,
//    cada 500 ms mientras algo corre o está programado; cada 5 s en reposo; la pestaña oculta pausa).
//    Lo que lleva tiempo es un trabajo (sim/jobs.ts) con fases: restart (2–4 s), reboot (~20 s), deploy
//    (~15 s, rollback automático si falla el health check), restore (~37 s, no se interrumpe desde el
//    esquema), scp (2–3 s), ping (1 s por paquete), ab (3–10 s) y curl cuando espera. Viven en el estado:
//    siguen con la consola cerrada, al salir de la sala y tras recargar.
// 4. Red (sim/net.ts): el PC solo tiene red con el wifi conectado; srv-01 va por cable. `reachSim` y
//    `portState` deciden cada error (Network is unreachable, No route to host, Connection refused,
//    timeouts por el firewall). HTTP (sim/http.ts): nginx → API, con los códigos y cuerpos reales; el
//    cuerpo se lee con un lector de JSON propio, nunca con eval.
// 5. Una sola fuente de logs: el journal (sim/journal.ts) alimenta journalctl, /var/log/syslog, la app
//    Logs (lo que el reenvío alcanzó a mandar al PC: `pc.shipped`) y el Monitor (`pc.lastContact`).
// 6. Puro y determinista: sin Date.now ni Math.random (RNG con semilla en el estado); las consolas
//    calculan lo que van a imprimir con las mismas funciones que aplica el store.
// 7. Persistencia: el modelo se guarda con el hub (con topes: 300 líneas de journal, 200 de access.log,
//    6 trabajos terminados). Un estado guardado sin `sim` (anterior a esta ronda) o con uno inválido se
//    reconstruye desde el resumen: nunca se pierde la partida por eso.
// 8. Las acciones de siempre (`ServerAction`: ping, send, deploy, stress, restart, restore, tick) quedan
//    como macros instantáneas sobre el modelo (las usan pruebas de la sala y del sonido); el juego actúa
//    solo desde las consolas.
import type { ServerAction, ServerEventId, ServerSnapshot, ServerStatus, ServiceId } from '../state/types'
import {
  LAB_PREFIX,
  releaseOf,
  ROUTER_IP,
  SERVER_HOST as HOST,
  SERVER_IP as IP,
  VERSIONS as RELEASE_VERSIONS,
  LOAD_BASE,
} from './sim/catalog'
import { isServing } from './sim/units'
import type { Job, ServerSim } from './sim/types'

/** Nombre y dirección del servidor del jugador (simulado, red privada de 09 §1.4). */
export const SERVER_HOST = HOST
export const SERVER_IP = IP
/** La red del laboratorio del PJ (10.0.9.0/24): puerta de enlace y prefijo (RFC 1918, 09 §1.4). */
export const SERVER_GATEWAY = ROUTER_IP
export const SERVER_PREFIX = LAB_PREFIX

export const SERVICE_IDS: readonly ServiceId[] = ['web', 'api', 'db', 'cache']

// Un Record obliga a listar todos los ids: si el contrato suma uno, esto no compila hasta agregarlo.
const EVENT_SET: Record<ServerEventId, true> = {
  pong: true,
  timeout: true,
  accepted: true,
  rejected: true,
  crashed: true,
  overloaded: true,
  deployed: true,
  'deploy-failed': true,
  restarted: true,
  restored: true,
  degraded: true,
  recovered: true,
  // Ids que otra rama agregó al contrato (ataques, técnico): este modelo no los emite.
  'attack-blocked': true,
  'attack-detected': true,
  irreparable: true,
  'technician-called': true,
  'technician-arrived': true,
  'restore-started': true,
  'defense-changed': true,
}
export const SERVER_EVENT_IDS = Object.keys(EVENT_SET) as readonly ServerEventId[]

/** Versiones simuladas: el respaldo y los tres builds que se pueden desplegar. */
export const VERSIONS = RELEASE_VERSIONS

// Las constantes salen del catálogo (liviano): importar sim/engine traería el motor pesado al chunk de la sala.
export { DEFAULT_SEED } from './sim/catalog'

export const EVENTS_MAX = 50

/** Constantes conservadas para que lectores del resumen antiguo no pierdan sus etiquetas. */
export const LOAD = {
  base: LOAD_BASE,
  saturated: 90,
  decayPerTick: 20,
  request: 5,
  flood: 40,
  stress: { 1: 15, 2: 35, 3: 80 },
} as const
export const DAMAGE = {
  malformed: 10,
  flood: 15,
  saturation: 10,
  sustained: 25,
  brokenPerTick: 8,
  spiral: 5,
  spiralBelow: 40,
  hotfixRegression: 5,
} as const

/** El resumen de un srv-01 nuevo y sano (también el marcador mientras no tiene sistema). */
export function initServer(): ServerSnapshot {
  return {
    status: 'ok',
    health: 100,
    load: 12,
    services: SERVICE_IDS.map((id) => ({ id, up: true })),
    version: VERSIONS.backup,
    events: [],
    crashes: 0,
  }
}

/** Lo que vería un health check desde afuera (GET /api/health a través de nginx). */
export type Probe = 'ok' | 'slow' | 'error'

export function probe(sim: ServerSim): Probe {
  if (sim.host !== 'up') return 'error'
  const { web, api, db, cache } = sim.units
  const release = releaseOf(sim.release)
  if (!isServing(web) || !isServing(api) || !isServing(db)) return 'error'
  if (!release || release.broken || release.schema !== sim.db.schema) return 'error'
  // Comprometido: contesta, pero con un minero ajeno comiéndose la CPU (y alguien adentro).
  if (!isServing(cache) || sim.load >= 90 || sim.damage?.kind === 'compromise') return 'slow'
  return 'ok'
}

/** Mantenimiento en curso (deploy, restore, reboot, systemctl): el monitor lo sabe y no lo cuenta como caída. */
export const maintenance = (jobs: readonly Job[]): boolean =>
  jobs.some(
    (job) =>
      !job.done && (job.kind === 'deploy' || job.kind === 'restore' || job.kind === 'reboot' || job.kind === 'unit'),
  )

const clamp = (value: number) => Math.min(100, Math.max(0, Math.round(value)))

/** Salud (0–100): qué parte del sistema funciona, como la pinta un panel de monitoreo. */
function healthOf(sim: ServerSim): number {
  if (sim.host !== 'up') return 0
  const { web, api, db, cache } = sim.units
  const release = releaseOf(sim.release)
  let health = 100
  if (!isServing(web)) health -= 25
  if (!isServing(api)) health -= 40
  else if (!release || release.broken || release.schema !== sim.db.schema) health -= 35
  if (!isServing(db)) health -= 25
  if (!isServing(cache)) health -= 10
  if (sim.load > 70) health -= (sim.load - 70) / 2
  return clamp(health)
}

/**
 * Deriva el resumen de siempre desde el modelo y agrega los eventos del paso. Cambios de estado: a
 * 'down' es una caída (crashed, crashes + 1; el store la cobra); a 'ok', recovered (salvo que el paso
 * ya diga restored o deployed); a 'degraded', degraded. Un trabajo de mantenimiento que deja la API
 * sin responder cuenta como degradado, salvo que ya estuviera caído antes.
 */
export function summarize(
  sim: ServerSim,
  prev: ServerSnapshot,
  events: readonly ServerEventId[],
  at: number,
): ServerSnapshot {
  const seen = probe(sim)
  let status: ServerStatus = seen === 'ok' ? 'ok' : seen === 'slow' ? 'degraded' : 'down'
  if (status === 'down' && maintenance(sim.jobs) && prev.status !== 'down') status = 'degraded'
  const added = [...events]
  let crashes = prev.crashes
  if (status !== prev.status) {
    if (status === 'down') {
      added.push('crashed')
      crashes += 1
    } else if (status === 'ok') {
      if (!added.includes('restored') && !added.includes('deployed')) added.push('recovered')
    } else {
      added.push('degraded')
    }
  }
  const { web, api, db, cache } = sim.units
  const up = sim.host === 'up'
  const services = SERVICE_IDS.map((id) => ({
    id,
    up: up && isServing(id === 'web' ? web : id === 'api' ? api : id === 'db' ? db : cache),
  }))
  const health = healthOf(sim)
  const load = up ? clamp(sim.load) : 0
  const same =
    added.length === 0 &&
    status === prev.status &&
    health === prev.health &&
    load === prev.load &&
    sim.release === prev.version &&
    services.every((service, i) => prev.services[i]?.id === service.id && prev.services[i].up === service.up)
  if (same) return prev
  const logged = added.length === 0 ? prev.events : [...prev.events, ...added.map((id) => ({ id, at }))]
  return {
    status,
    health,
    load,
    services,
    version: sim.release,
    events: logged.length > EVENTS_MAX ? logged.slice(logged.length - EVENTS_MAX) : logged,
    crashes,
  }
}

/** El estado se deriva de la salud y los servicios (resúmenes guardados antes de esta ronda). */
export function deriveStatus(health: number, services: ServerSnapshot['services']): ServerStatus {
  const up = (id: ServiceId) => services.some((service) => service.id === id && service.up)
  if (health <= 0 || (!up('api') && !up('db'))) return 'down'
  if (SERVICE_IDS.some((id) => !up(id)) || health < 60) return 'degraded'
  return 'ok'
}

export const isServiceUp = (state: ServerSnapshot, id: ServiceId): boolean =>
  state.services.some((service) => service.id === id && service.up)

export const isBroken = (state: Pick<ServerSnapshot, 'version'>): boolean => state.version === VERSIONS.broken

export const DEGRADED_BELOW = 60

// ---------------------------------------------------------------------------------------------
// Puente de compatibilidad (`reduceServer`): un modelo de daño a nivel de RESUMEN, autocontenido y sin
// `sim`. Es el que corre la acción de siempre `{ type: 'server' }` (la sala y el sonido, y algunas
// pruebas). El juego real actúa sobre srv-01 desde las consolas con `{ type: 'sim' }` (server/sim/).
// Mantiene el modelo abstracto anterior (carga/salud) para que esas piezas no cambien.

export interface ServerStep {
  readonly state: ServerSnapshot
  readonly events: readonly ServerEventId[]
}

type Services = Record<ServiceId, boolean>
interface Draft {
  health: number
  load: number
  services: Services
  version: string
}
const ALL_UP: Services = { web: true, api: true, db: true, cache: true }
const ALL_DOWN: Services = { web: false, api: false, db: false, cache: false }
const clampN = (value: number): number => Math.min(100, Math.max(0, Math.round(value)))
const toList = (services: Services): ServerSnapshot['services'] => SERVICE_IDS.map((id) => ({ id, up: services[id] }))
const toRecord = (services: ServerSnapshot['services']): Services => {
  const record: Services = { ...ALL_DOWN }
  for (const service of services) record[service.id] = service.up
  return record
}
function statusOf(health: number, up: Services): ServerStatus {
  if (health <= 0 || (!up.api && !up.db)) return 'down'
  if (SERVICE_IDS.some((id) => !up[id]) || health < DEGRADED_BELOW) return 'degraded'
  return 'ok'
}

/** Sube la carga y aplica la saturación (desde 90, se caen caché y api; otra vez, también la base). */
function addLoad(draft: Draft, delta: number, events: ServerEventId[]): void {
  const wasSaturated = draft.load >= LOAD.saturated
  draft.load = clampN(draft.load + delta)
  if (draft.load < LOAD.saturated) return
  if (!events.includes('overloaded')) events.push('overloaded')
  draft.services.cache = false
  draft.services.api = false
  if (wasSaturated) {
    draft.services.db = false
    draft.health -= DAMAGE.sustained
  } else {
    draft.health -= DAMAGE.saturation
  }
}

/** La acción de siempre, a nivel de resumen. `at` anota la hora de los eventos (minutos del turno). */
export function reduceServer(state: ServerSnapshot, action: ServerAction, at = 0): ServerStep {
  const before = state.status
  const draft: Draft = {
    health: state.health,
    load: state.load,
    services: toRecord(state.services),
    version: state.version,
  }
  const events: ServerEventId[] = []
  const down = before === 'down'

  switch (action.type) {
    case 'ping':
      events.push(down ? 'timeout' : 'pong')
      break
    case 'send':
      if (down || (action.payload !== 'flood' && !draft.services.api)) {
        events.push('timeout')
        break
      }
      if (action.payload === 'request') {
        events.push('accepted')
        addLoad(draft, LOAD.request, events)
      } else if (action.payload === 'malformed') {
        events.push('rejected')
        draft.health -= DAMAGE.malformed
      } else {
        events.push('overloaded')
        draft.health -= DAMAGE.flood
        addLoad(draft, LOAD.flood, events)
      }
      break
    case 'deploy':
      if (down) {
        events.push('timeout')
        break
      }
      draft.version = VERSIONS[action.build]
      draft.services.web = true
      if (action.build === 'broken') {
        draft.services.api = false
        events.push('deploy-failed')
        break
      }
      draft.services.api = true
      events.push('deployed')
      break
    case 'stress':
      if (down) {
        events.push('timeout')
        break
      }
      addLoad(draft, LOAD.stress[action.level], events)
      if (!events.includes('overloaded')) events.push('accepted')
      break
    case 'restart':
      draft.load = 0
      events.push('restarted')
      if (draft.health <= 0) break
      draft.services = { ...ALL_UP }
      if (isBroken(draft)) {
        draft.services.api = false
        events.push('deploy-failed')
      }
      break
    case 'restore':
      draft.health = 100
      draft.version = VERSIONS.backup
      draft.services = { ...ALL_UP }
      draft.load = LOAD.base
      events.push('restored')
      break
    case 'technician':
    case 'firewall':
      // Pedidos del owner: se operan desde la consola (ufw, ops-ticket), no desde esta macro. No-op.
      break
    case 'tick':
      if (down) {
        draft.load = 0
        break
      }
      draft.load = draft.load > LOAD.base ? Math.max(LOAD.base, draft.load - LOAD.decayPerTick) : LOAD.base
      if (isBroken(draft)) draft.health -= DAMAGE.brokenPerTick
      if (before === 'degraded' && state.health < DAMAGE.spiralBelow) draft.health -= DAMAGE.spiral
      break
  }

  const health = clampN(draft.health)
  const services = health === 0 ? { ...ALL_DOWN } : draft.services
  const status = statusOf(health, services)
  const load = status === 'down' ? 0 : clampN(draft.load)
  let crashes = state.crashes
  if (status !== before) {
    if (status === 'down') {
      events.push('crashed')
      crashes += 1
    } else if (status === 'ok') {
      if (!events.includes('restored')) events.push('recovered')
    } else {
      events.push('degraded')
    }
  }
  const list = toList(services)
  const unchanged =
    events.length === 0 &&
    health === state.health &&
    load === state.load &&
    draft.version === state.version &&
    list.every((service, i) => state.services[i]?.id === service.id && state.services[i].up === service.up)
  if (unchanged) return { state, events: [] }
  const logged = [...state.events, ...events.map((id) => ({ id, at }))]
  return {
    state: {
      status,
      health,
      load,
      services: list,
      version: draft.version,
      events: logged.length > EVENTS_MAX ? logged.slice(logged.length - EVENTS_MAX) : logged,
      crashes,
    },
    events,
  }
}

/** Invariantes del resumen (09 §4.2): corren en los tests. */
export function serverInvariants(state: ServerSnapshot): string[] {
  const problems: string[] = []
  const inRange = (value: number) => Number.isInteger(value) && value >= 0 && value <= 100
  if (!inRange(state.health)) problems.push(`health fuera de rango: ${String(state.health)}`)
  if (!inRange(state.load)) problems.push(`load fuera de rango: ${String(state.load)}`)
  if (state.services.map((service) => service.id).join() !== SERVICE_IDS.join())
    problems.push('servicios fuera de orden')
  if (state.events.length > EVENTS_MAX) problems.push('demasiados eventos')
  if (!Number.isInteger(state.crashes) || state.crashes < 0) problems.push('crashes inválido')
  return problems
}
