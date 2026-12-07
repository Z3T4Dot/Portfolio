// Dirección del hub de 2026-10-19 y Blueprint 09 §4.5 (store externo para useSyncExternalStore), §9 y
// G8 (solo localStorage, JSON versionado y validado a mano, todo en try/catch vía lib/storage): el
// estado compartido del hub. Sistema operativo instalado, instalación del servidor, servidor propio,
// puntos, misiones y reloj simulado. El reducer es puro; el store le suma suscripción y persistencia.
// - Una caída del servidor cuesta CRASH_PENALTY puntos (nunca bajo 0) y bloquea las misiones hasta
//   repararlo. El costo queda en lastPenalty mientras siga caído.
// - Terminar una misión suma sus puntos solo la primera vez.
// - Servidor del rack (dirección de 2026-10-19): un jugador nuevo empieza sin sistema en srv-01 (fase
//   'none'); se instala desde el portátil del rack (setup-start → setup-progress… → setup-done) y solo
//   entonces atiende. Mientras no esté listo: las misiones se bloquean (reason 'no-server'), las
//   acciones sobre el servidor se ignoran (las vistas explican por qué, sin evento nuevo en el motor) y
//   el tiempo sigue corriendo. Al terminar, srv-01 queda como un servidor nuevo y sano (initServer).
// - os.progress (avance del instalador del PC) es pasajero: no se guarda.
// - Para jugar hacen falta las dos máquinas y la red (dirección de 2026-10-19): el PC con sistema y
//   conectado al wifi, y srv-01 instalado y en pie. missingOf() dice qué falta, en ese orden, y
//   consequences() da el primer motivo y la lista entera.
// - Wifi: una clave por jugador (está escrita en el tablero de la sala). La genera load(), ya en el
//   cliente, con una semilla de crypto.getRandomValues (inyectable en tests): el prerender nunca la
//   tiene, así la hidratación coincide; desde ahí se guarda. Conectar exige el sistema del PC; reiniciar
//   el SO desconecta; `reset` conserva la clave (sigue en la nota) pero desconecta.
// - mission/started marca una misión empezada (sin puntos); completarla lo borra.
// - SSR: el snapshot del servidor es el inicial; lo guardado se lee en un efecto (load), así el HTML
//   prerenderizado y la primera pintura del cliente coinciden (09 §4.6).
// - Ronda 5: `sim` es srv-01 a nivel de sistema (server/sim/) y `server`, su resumen. Toda acción sobre
//   srv-01 pasa por el motor (`{ type: 'sim' }` de las consolas y del reloj; las `server` de siempre son
//   macros) y el resumen se vuelve a derivar; una caída nueva (crashes + 1) cuesta puntos. El tiempo y
//   la red del PC siguen aunque srv-01 no tenga sistema.
// - Persistencia: el reloj del hub escribe a menudo (cada 500 ms mientras algo corre): esas escrituras
//   se espacian (SAVE_EVERY_MS); lo demás se guarda al instante. Un estado sin `sim` o con uno inválido
//   no se descarta: srv-01 se reconstruye desde el resumen (server/engine.ts, nota 7).
import { createSafeStorage, safeLocal, type SafeStorage } from '../../../lib/storage'
import { MISSION_IDS, type MissionId } from '../../core/types'
import {
  DEFAULT_SEED,
  deriveStatus,
  EVENTS_MAX,
  initServer,
  reduceServer,
  summarize,
  SERVER_EVENT_IDS,
  SERVICE_IDS,
} from '../server/engine'
import { RELEASES_DIR, releaseOf, tarballOf } from '../server/sim/catalog'
import type { World } from '../server/sim/draft'
import { initSim, installedSim } from '../server/sim/boot'
import type { SimAction, SimStep } from '../server/sim/types'
import { toSim } from '../server/sim/parse'
import type { ServerSim } from '../server/sim/types'
import { createWifi, passwordMatches, randomSeed, toWifi } from '../net/wifi'
import { normalizeDnsRecord } from '../net/dns'
import { DEFAULT_PROFILE, isPlanStep, setupPlan, toProfile } from '../server/setup/plan'
import type {
  DnsRecord,
  HubAction,
  HubConsequences,
  HubSnapshot,
  HubStore,
  MissionRecord,
  Missing,
  ServerEventId,
  ServerProfile,
  ServerSetup,
  ServerSnapshot,
  ServiceId,
  SetupPhase,
} from './types'

export const HUB_STORAGE_KEY = 'cyber-ops.hub'
export const HUB_STORAGE_VERSION = 1
/** Lo que cuesta cada caída del servidor (provisional, como las recompensas). */
export const CRASH_PENALTY = 50
const USER_MAX = 32
const VERSION_MAX = 32
/** Un paso de `clock` cada tanto tiempo de `sim.now`. */
export const CLOCK_STEP_MS = 5000

/** srv-01 sin sistema: el estado de un jugador nuevo (y de lo guardado antes de existir la instalación). */
export const NO_SETUP: ServerSetup = { phase: 'none', progress: 0, step: null, profile: null }

/** La instalación del servidor; si el estado no la trae (contrato opcional), todavía no hay sistema. */
export const setupOf = (snapshot: HubSnapshot): ServerSetup => snapshot.serverSetup ?? NO_SETUP

/** srv-01 instalado y atendiendo (puede estar sano, degradado o caído). */
export const isServerReady = (snapshot: HubSnapshot): boolean => setupOf(snapshot).phase === 'ready'

export function initHub(): HubSnapshot {
  return {
    os: { installed: false, user: null },
    serverSetup: NO_SETUP,
    server: initServer(),
    sim: initSim(),
    points: 0,
    missions: {},
    clock: 0,
    lastPenalty: 0,
  }
}

/** El hub inicial con srv-01 ya instalado (para tests y vistas sueltas). El PC sigue sin sistema ni red. */
export function initReadyHub(profile: ServerProfile = DEFAULT_PROFILE): HubSnapshot {
  const installing = reduceHub(initHub(), { type: 'server/setup-start', profile })
  return reduceHub(installing, { type: 'server/setup-done' })
}

/** El PC con sistema y conectado al wifi (la clave sale de `seed` si aún no hay una): tests y vistas sueltas. */
export function withPcOnline(snapshot: HubSnapshot, seed: number = DEFAULT_SEED): HubSnapshot {
  const wifi = snapshot.wifi ?? createWifi(seed)
  return {
    ...snapshot,
    os: { installed: true, user: snapshot.os.user ?? 'operator' },
    wifi: { ...wifi, connected: true, failures: 0 },
  }
}

/** Todo listo para jugar: el PC con sistema y red, srv-01 instalado y sano. */
export const initPlayableHub = (profile: ServerProfile = DEFAULT_PROFILE): HubSnapshot =>
  withPcOnline(initReadyHub(profile))

/** Lo que el motor de srv-01 necesita del resto del hub (server/sim/draft.ts). */
export function worldOf(snapshot: HubSnapshot): World {
  const profile = setupOf(snapshot).profile
  return {
    hostname: profile?.hostname ?? 'srv-01',
    // Sin sistema en el PC no hay red, aunque el wifi diga otra cosa.
    online: snapshot.os.installed && snapshot.wifi?.connected === true,
    firewall: profile?.firewall ?? true,
    sshKeys: profile?.sshKeys ?? true,
    dns: snapshot.dnsRecords ?? [],
  }
}

/** srv-01 sin sistema, conservando el tiempo, el RNG y lo que el PC tenía en curso. */
function offSim(sim: ServerSim): ServerSim {
  return {
    ...initSim(sim.now, sim.rng),
    jobs: sim.jobs.filter((job) => job.host === 'ops-pc'),
    nextJob: sim.nextJob,
    traffic: sim.traffic,
    seq: sim.seq,
  }
}

/**
 * Aplica un paso del motor: guarda el modelo, avanza `clock` con el tiempo y, con srv-01 instalado,
 * deriva el resumen. Una caída nueva (crashes + 1) cobra la penalización; en pie, se borra.
 */
/**
 * El motor pesado de srv-01 (reduceSim) NO se importa estáticamente aquí: tiraría del chunk de jobs,
 * http y ataques dentro del chunk principal de la ruta (04 §Presupuestos). Se inyecta (setSimReducer):
 * el HubProvider lo carga al montar (import dinámico) y los tests lo registran en su setup. Antes de que
 * cargue, una acción `sim` no cambia nada (la sala inicial no despacha ninguna; el reloj fino tampoco,
 * porque `busy` exige un trabajo que viene de la consola, que ya trae el motor).
 */
type SimReducer = (sim: ServerSim, action: SimAction, world: World) => SimStep
let simReduce: SimReducer = (sim) => ({ sim, events: [] })
export function setSimReducer(fn: SimReducer): void {
  simReduce = fn
}

function applySim(state: HubSnapshot, step: SimStep): HubSnapshot {
  const clock = Math.max(state.clock, Math.floor(step.sim.now / CLOCK_STEP_MS))
  if (step.sim === state.sim && step.events.length === 0 && clock === state.clock) return state
  if (!isServerReady(state)) return { ...state, sim: step.sim, clock }
  const server = summarize(step.sim, state.server, step.events, clock)
  let points = state.points
  let lastPenalty = state.lastPenalty ?? 0
  if (server.crashes > state.server.crashes) {
    lastPenalty = Math.min(CRASH_PENALTY, points)
    points -= lastPenalty
  } else if (server.status !== 'down') {
    lastPenalty = 0
  }
  return { ...state, sim: step.sim, server, clock, points, lastPenalty }
}

const clamp01 = (value: number): number => Math.min(1, Math.max(0, value))

/** Reducer puro del hub. Si la acción no cambia nada devuelve el mismo objeto. */
export function reduceHub(state: HubSnapshot, action: HubAction): HubSnapshot {
  switch (action.type) {
    case 'os/installed': {
      const user = action.user.trim().slice(0, USER_MAX)
      return { ...state, os: { installed: true, user: user === '' ? null : user } }
    }
    case 'os/progress': {
      const current = state.os.progress ?? null
      if (action.progress === null) {
        return current === null ? state : { ...state, os: { installed: state.os.installed, user: state.os.user } }
      }
      // Con el SO ya instalado no hay instalador corriendo; un valor raro no se guarda.
      if (state.os.installed || !Number.isFinite(action.progress)) return state
      const progress = clamp01(action.progress)
      return progress === current ? state : { ...state, os: { ...state.os, progress } }
    }
    case 'os/reset': {
      const hasOs = state.os.installed || state.os.user !== null || (state.os.progress ?? null) !== null
      // Sin sistema no hay red: reiniciar el SO también desconecta el wifi (la clave se conserva).
      if (!hasOs && state.wifi?.connected !== true) return state
      return {
        ...state,
        os: { installed: false, user: null },
        ...(state.wifi ? { wifi: { ...state.wifi, connected: false } } : {}),
      }
    }
    case 'wifi/connect': {
      const wifi = state.wifi
      // Sin sistema en el PC no hay con qué conectarse; sin clave todavía (antes de load), tampoco.
      if (!wifi || !state.os.installed) return state
      if (passwordMatches(wifi, action.password)) {
        return wifi.connected && wifi.failures === 0
          ? state
          : { ...state, wifi: { ...wifi, connected: true, failures: 0 } }
      }
      return { ...state, wifi: { ...wifi, failures: wifi.failures + 1 } }
    }
    case 'wifi/forget':
      return state.wifi?.connected ? { ...state, wifi: { ...state.wifi, connected: false } } : state
    case 'dns/upsert': {
      const record = normalizeDnsRecord(action.record)
      if (!record) return state
      const records = state.dnsRecords ?? []
      const exists = records.some((item) => item.host === record.host)
      if (!exists && records.length >= 32) return state
      const next = [...records.filter((item) => item.host !== record.host), record].sort((a, b) =>
        a.host.localeCompare(b.host),
      )
      return { ...state, dnsRecords: next }
    }
    case 'dns/remove': {
      const records = state.dnsRecords ?? []
      const next = records.filter((record) => record.host !== action.host)
      return next.length === records.length ? state : { ...state, dnsRecords: next }
    }
    case 'server/setup-start': {
      // Solo sobre un servidor sin sistema: reinstalar es setup-reset y después setup-start.
      if (setupOf(state).phase !== 'none') return state
      const profile = toProfile(action.profile)
      const [first] = profile ? setupPlan(profile) : []
      if (!profile || !first) return state
      return {
        ...state,
        serverSetup: { phase: 'installing', progress: 0, step: first.text, profile },
        server: initServer(),
        sim: offSim(state.sim),
        lastPenalty: 0,
      }
    }
    case 'server/setup-progress': {
      const setup = setupOf(state)
      if (setup.phase !== 'installing' || setup.profile === null || !Number.isFinite(action.progress)) return state
      // El avance nunca retrocede y el paso tiene que ser uno del plan de este perfil.
      const progress = clamp01(action.progress)
      if (progress < setup.progress || !isPlanStep(setup.profile, action.step)) return state
      if (progress === setup.progress && action.step === setup.step) return state
      return { ...state, serverSetup: { ...setup, progress, step: action.step } }
    }
    case 'server/setup-done': {
      const setup = setupOf(state)
      if (setup.phase !== 'installing') return state
      return {
        ...state,
        serverSetup: { phase: 'ready', progress: 1, step: null, profile: setup.profile },
        sim: installedSim(state.sim, setup.profile?.hostname ?? 'srv-01', setup.profile?.firewall ?? true),
        server: initServer(),
        lastPenalty: 0,
      }
    }
    case 'server/setup-reset':
      return setupOf(state).phase === 'none'
        ? state
        : { ...state, serverSetup: NO_SETUP, server: initServer(), sim: offSim(state.sim), lastPenalty: 0 }
    case 'server': {
      // La acción de siempre: modelo a nivel de resumen (sala, sonido), sin tocar `sim`. `tick` es un
      // minuto de reloj. El juego real actúa sobre srv-01 con `{ type: 'sim' }`.
      const clock = action.action.type === 'tick' ? state.clock + 1 : state.clock
      if (!isServerReady(state)) return clock === state.clock ? state : { ...state, clock }
      const step = reduceServer(state.server, action.action, clock)
      if (step.state === state.server && clock === state.clock) return state
      let points = state.points
      let lastPenalty = state.lastPenalty ?? 0
      if (step.events.includes('crashed')) {
        lastPenalty = Math.min(CRASH_PENALTY, points)
        points -= lastPenalty
      } else if (step.state.status !== 'down') {
        lastPenalty = 0
      }
      return { ...state, server: step.state, clock, points, lastPenalty }
    }
    case 'sim':
      return applySim(state, simReduce(state.sim, action.action, worldOf(state)))
    case 'mission/started': {
      // Empezada y sin terminar (el tablero la pinta en amarillo). Una terminada no vuelve atrás.
      const record = state.missions[action.mission]
      if (record?.completed || record?.started) return state
      const started: MissionRecord = { completed: false, points: record?.points ?? 0, started: true }
      return { ...state, missions: { ...state.missions, [action.mission]: started } }
    }
    case 'mission/completed': {
      if (state.missions[action.mission]?.completed) return state
      const earned = Number.isFinite(action.points) ? Math.max(0, Math.round(action.points)) : 0
      // Sin `started`: terminada ya no está "empezada".
      const record: MissionRecord = { completed: true, points: earned }
      return { ...state, points: state.points + earned, missions: { ...state.missions, [action.mission]: record } }
    }
    case 'reset': {
      // Se empieza de nuevo (partida nueva), pero la clave del wifi es la del jugador (sigue en el tablero).
      const fresh = initHub()
      return state.wifi ? { ...fresh, wifi: { ...state.wifi, connected: false, failures: 0 } } : fresh
    }
  }
}

const REASON: Readonly<Record<Missing, NonNullable<HubConsequences['reason']>>> = {
  'pc-os': 'no-os',
  wifi: 'no-wifi',
  'server-os': 'no-server',
  'server-down': 'down',
}

/**
 * Lo que le falta al jugador para jugar las misiones, en el orden en que conviene hacerlo: el sistema
 * del PC, su wifi, el sistema de srv-01 (o que termine de instalarse) y que srv-01 esté en pie.
 */
export function missingOf(snapshot: HubSnapshot): readonly Missing[] {
  const missing: Missing[] = []
  if (!snapshot.os.installed) missing.push('pc-os')
  if (snapshot.wifi?.connected !== true) missing.push('wifi')
  if (!isServerReady(snapshot)) missing.push('server-os')
  else if (snapshot.server.status === 'down') missing.push('server-down')
  return missing
}

/** Consecuencias, derivadas (las usan la escena, las apps y la terminal). */
export function consequences(snapshot: HubSnapshot): HubConsequences {
  const missing = missingOf(snapshot)
  const [first] = missing
  if (first === undefined) return { missionsLocked: false, lastPenalty: 0 }
  return {
    missionsLocked: true,
    lastPenalty: missing.includes('server-down') ? (snapshot.lastPenalty ?? 0) : 0,
    reason: REASON[first],
    missing,
  }
}

// --- Persistencia (09 §9): { v, hub } en JSON; cualquier cosa rara se descarta entera. ---

export function serializeHub(snapshot: HubSnapshot): string {
  // El avance del instalador del PC no se guarda: al volver, ese instalador empieza de nuevo.
  const hub: HubSnapshot = { ...snapshot, os: { installed: snapshot.os.installed, user: snapshot.os.user } }
  return JSON.stringify({ v: HUB_STORAGE_VERSION, hub })
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
const isCount = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
const isPercent = (value: unknown): value is number => isCount(value) && value <= 100
const isString = (value: unknown): value is string => typeof value === 'string'
const isServiceId = (value: unknown): value is ServiceId => SERVICE_IDS.some((id) => id === value)
const isEventId = (value: unknown): value is ServerEventId => SERVER_EVENT_IDS.some((id) => id === value)
const isMissionId = (value: string): value is MissionId => MISSION_IDS.some((id) => id === value)
const SETUP_PHASES: readonly SetupPhase[] = ['none', 'installing', 'ready']
const isPhase = (value: unknown): value is SetupPhase => SETUP_PHASES.some((phase) => phase === value)

/**
 * El resumen guardado. Tolera campos de más (otras versiones del contrato los agregaron) pero no un id
 * de evento desconocido (es corrupción). El estado NO se confía: se vuelve a derivar de la salud y los
 * servicios (nunca se cree un `status` guardado).
 */
function parseServer(value: unknown): ServerSnapshot | null {
  if (!isRecord(value)) return null
  const { health, load, services, version, events, crashes } = value
  if (!isPercent(health) || !isPercent(load) || !isCount(crashes)) return null
  if (!isString(version) || version === '' || version.length > VERSION_MAX) return null
  if (!Array.isArray(services) || services.length !== SERVICE_IDS.length) return null
  if (!Array.isArray(events) || events.length > EVENTS_MAX) return null

  const up = new Map<ServiceId, boolean>()
  for (const service of services as unknown[]) {
    if (!isRecord(service) || !isServiceId(service.id) || typeof service.up !== 'boolean') return null
    up.set(service.id, service.up)
  }
  if (up.size !== SERVICE_IDS.length) return null
  const list = SERVICE_IDS.map((id) => ({ id, up: up.get(id) === true }))

  const log: Array<{ id: ServerEventId; at: number }> = []
  for (const event of events as unknown[]) {
    if (!isRecord(event) || !isEventId(event.id) || !isCount(event.at)) return null
    log.push({ id: event.id, at: event.at })
  }

  const status = deriveStatus(health, list)
  return { status, health, load: status === 'down' ? 0 : load, services: list, version, events: log, crashes }
}

/**
 * srv-01 desde un estado guardado sin modelo (anterior a la ronda 5) o con uno que no cuadra: instalado
 * con la versión del resumen; si el resumen decía caído, la API queda caída (failed), como estaba.
 */
function rebuildSim(
  ready: boolean,
  hostname: string,
  firewall: boolean,
  server: ServerSnapshot,
  clock: number,
): ServerSim {
  const base = initSim(clock * CLOCK_STEP_MS)
  if (!ready) return base
  const sim = installedSim(base, hostname, firewall)
  const version = releaseOf(server.version) ? server.version : sim.release
  const releases = version === sim.release ? sim.releases : [...sim.releases, `${RELEASES_DIR}/${tarballOf(version)}`]
  const api =
    server.status === 'down'
      ? { ...sim.units.api, phase: 'failed' as const, result: 'exit-code' as const, pid: 0 }
      : sim.units.api
  return { ...sim, release: version, releases, units: { ...sim.units, api } }
}

/**
 * La instalación guardada. Cada fase con lo suyo: 'none' sin perfil ni paso; 'installing' con perfil y
 * un paso de SU plan; 'ready' con perfil, avance 1 y sin paso. Lo que no cuadre: null.
 */
function parseSetup(value: unknown): ServerSetup | null {
  if (!isRecord(value)) return null
  const { phase, progress, step, profile: rawProfile } = value
  if (!isPhase(phase) || typeof progress !== 'number' || !(progress >= 0 && progress <= 1)) return null
  if (!(step === null || isString(step))) return null
  const profile = rawProfile === null ? null : toProfile(rawProfile)
  if (rawProfile !== null && profile === null) return null
  switch (phase) {
    case 'none':
      return progress === 0 && step === null && profile === null ? NO_SETUP : null
    case 'installing':
      return profile !== null && step !== null && isPlanStep(profile, step) ? { phase, progress, step, profile } : null
    case 'ready':
      return profile !== null && progress === 1 && step === null ? { phase, progress, step, profile } : null
  }
}

/** Valida lo guardado. `null` si no es JSON, es de otra versión o algún campo no cumple. */
export function parseHub(raw: string): HubSnapshot | null {
  let data: unknown
  try {
    data = JSON.parse(raw)
  } catch {
    return null
  }
  if (!isRecord(data) || data.v !== HUB_STORAGE_VERSION || !isRecord(data.hub)) return null
  const {
    os,
    serverSetup: rawSetup,
    wifi: rawWifi,
    server: rawServer,
    sim: rawSim,
    dnsRecords: rawDnsRecords,
    points,
    missions: rawMissions,
    clock,
    lastPenalty,
  } = data.hub

  if (!isRecord(os) || typeof os.installed !== 'boolean') return null
  if (!(os.user === null || (isString(os.user) && os.user.length <= USER_MAX))) return null
  if (!isCount(points) || !isCount(clock)) return null
  if (lastPenalty !== undefined && !isCount(lastPenalty)) return null

  // Lo guardado antes de existir la instalación del rack no la trae: srv-01 queda sin sistema.
  const serverSetup = rawSetup === undefined ? NO_SETUP : parseSetup(rawSetup)
  if (!serverSetup) return null

  // Sin wifi guardado (estado anterior, o aún no generado), load() genera la clave.
  const wifi = rawWifi === undefined ? undefined : toWifi(rawWifi)
  if (wifi === null) return null

  const server = parseServer(rawServer)
  if (!server) return null
  let dnsRecords: DnsRecord[] | undefined
  if (rawDnsRecords !== undefined) {
    if (!Array.isArray(rawDnsRecords) || rawDnsRecords.length > 32) return null
    dnsRecords = []
    for (const rawRecord of rawDnsRecords) {
      if (!isRecord(rawRecord) || !isString(rawRecord.host) || !isString(rawRecord.address) || !isCount(rawRecord.ttl))
        return null
      const normalized = normalizeDnsRecord({ host: rawRecord.host, address: rawRecord.address, ttl: rawRecord.ttl })
      if (!normalized || dnsRecords.some((record) => record.host === normalized.host)) return null
      dnsRecords.push(normalized)
    }
  }

  if (!isRecord(rawMissions)) return null
  const missions: Partial<Record<MissionId, MissionRecord>> = {}
  for (const [id, record] of Object.entries(rawMissions)) {
    if (!isMissionId(id) || !isRecord(record)) return null
    if (typeof record.completed !== 'boolean' || !isCount(record.points)) return null
    if (record.started !== undefined && typeof record.started !== 'boolean') return null
    // "Empezada" solo cuenta si no está terminada.
    missions[id] =
      record.started === true && !record.completed
        ? { completed: false, points: record.points, started: true }
        : { completed: record.completed, points: record.points }
  }

  // Sin sistema, el servidor guardado no significa nada: queda el marcador, como en el reducer.
  const ready = serverSetup.phase === 'ready'
  const hostname = serverSetup.profile?.hostname ?? 'srv-01'
  // El modelo de srv-01: el guardado si cuadra con la instalación; si no, se reconstruye (nunca se pierde
  // la partida por esto).
  const saved = rawSim === undefined ? null : toSim(rawSim)
  const fits = saved !== null && (ready ? saved.host !== 'none' : saved.host === 'none')
  const sim =
    saved !== null && fits ? saved : rebuildSim(ready, hostname, serverSetup.profile?.firewall ?? true, server, clock)
  // El resumen y el modelo se guardan por separado (la macro `server` puede moverlos distinto que la
  // consola): se cargan tal cual. Sin sistema, el resumen no significa nada: queda el marcador.
  const summary = ready ? server : initServer()
  return {
    os: { installed: os.installed, user: os.user },
    serverSetup,
    // Sin sistema en el PC no hay red, aunque lo guardado diga otra cosa.
    ...(wifi ? { wifi: os.installed ? wifi : { ...wifi, connected: false } } : {}),
    server: summary,
    sim,
    ...(dnsRecords !== undefined ? { dnsRecords } : {}),
    points,
    missions,
    clock: Math.max(clock, Math.floor(sim.now / CLOCK_STEP_MS)),
    lastPenalty: ready && summary.status === 'down' ? (lastPenalty ?? 0) : 0,
  }
}

// --- Store ---

/** HubStore con funciones sueltas (se pasan tal cual a useSyncExternalStore: no usan `this`). */
export interface HubStoreHandle extends HubStore {
  getSnapshot: () => HubSnapshot
  subscribe: (listener: () => void) => () => void
  dispatch: (action: HubAction) => void
  /** Para useSyncExternalStore en el prerender y la hidratación: siempre el estado inicial. */
  getServerSnapshot: () => HubSnapshot
  /** Lee lo guardado una sola vez (en un efecto, ya en el cliente). Desde ahí, cada cambio se guarda. */
  load: () => void
}

export interface HubStoreOptions {
  /** Semilla de la clave del wifi al generarla en load() (por defecto, crypto.getRandomValues). */
  wifiSeed?: () => number
  /** Reloj para espaciar las escrituras del reloj del hub (por defecto Date.now; inyectable en tests). */
  now?: () => number
}

/** Las escrituras que dispara el reloj del hub (avance del tiempo) se espacian a una cada tanto. */
export const SAVE_EVERY_MS = 2000

const isClockAction = (action: HubAction): boolean =>
  (action.type === 'sim' && action.action.type === 'advance') ||
  (action.type === 'server' && action.action.type === 'tick')

/**
 * Store del hub sobre `storage` (por defecto localStorage seguro de lib/storage). `initial` es el
 * estado de partida y el del prerender (por defecto initHub(), sin clave de wifi).
 */
export function createHubStore(
  storage: SafeStorage = safeLocal,
  initial: HubSnapshot = initHub(),
  options: HubStoreOptions = {},
): HubStoreHandle {
  const seed = options.wifiSeed ?? randomSeed
  const clock = options.now ?? Date.now
  let snapshot = initial
  let loaded = false
  let savedAt = Number.NEGATIVE_INFINITY
  const listeners = new Set<() => void>()

  const emit = () => {
    for (const listener of [...listeners]) listener()
  }
  const save = () => {
    savedAt = clock()
    storage.write(HUB_STORAGE_KEY, serializeHub(snapshot))
  }

  return {
    getSnapshot: () => snapshot,
    getServerSnapshot: () => initial,
    subscribe(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    dispatch(action) {
      const next = reduceHub(snapshot, action)
      if (next === snapshot) return
      snapshot = next
      // Antes de leer lo guardado no se escribe: pisaría el progreso del visitante. El avance del
      // instalador del PC no se guarda (serializeHub lo quita): no vale una escritura. El reloj del hub
      // escribe como mucho cada SAVE_EVERY_MS.
      const due = !isClockAction(action) || clock() - savedAt >= SAVE_EVERY_MS
      if (loaded && action.type !== 'os/progress' && due) save()
      emit()
    },
    load() {
      if (loaded) return
      loaded = true
      const raw = storage.read(HUB_STORAGE_KEY, isString)
      const saved = raw === null ? null : parseHub(raw)
      let next = saved ?? snapshot
      // Una clave por jugador, generada aquí (ya en el cliente): el prerender nunca la tiene.
      if (!next.wifi) next = { ...next, wifi: createWifi(seed()) }
      const changed = next !== snapshot
      snapshot = next
      // Lo guardado tal cual no se reescribe; lo nuevo (o la clave recién generada), sí.
      if (next !== saved) save()
      if (changed) emit()
    },
  }
}

/** Store sin persistencia (tests y vistas sueltas), desde `initial` (por defecto initHub()). */
export const createMemoryHubStore = (initial?: HubSnapshot, options?: HubStoreOptions): HubStoreHandle =>
  createHubStore(
    createSafeStorage(() => undefined),
    initial,
    options,
  )
