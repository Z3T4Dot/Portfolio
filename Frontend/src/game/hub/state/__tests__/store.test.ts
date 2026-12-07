// Dirección del hub de 2026-10-19 y Blueprint 09 §9 (persistencia), §15.1 (sin DOM): el store del hub.
// Puntos por misión (una sola vez), el costo de una caída (nunca bajo 0), las consecuencias, el
// reloj simulado y la persistencia en localStorage: ida y vuelta, datos corruptos y storage que falla.
// Y la instalación del servidor del rack: un jugador nuevo empieza sin sistema en srv-01, que no
// atiende nada (y bloquea las misiones) hasta que la instalación termina. Y lo que falta para jugar (PC
// con sistema y wifi, srv-01 instalado y en pie), la clave del wifi (una por jugador, generada al leer
// lo guardado) y las misiones empezadas.
import { describe, expect, it, vi } from 'vitest'
import { createSafeStorage, type StorageLike } from '../../../../lib/storage'
import { missionById } from '../../missions'
import { createWifi, PASSWORD_PATTERN } from '../../net/wifi'
import { initServer, reduceServer } from '../../server/engine'
import { initSim } from '../../server/sim/engine'
import { DEFAULT_PROFILE, setupPlan } from '../../server/setup/plan'
import {
  consequences,
  CRASH_PENALTY,
  createHubStore,
  createMemoryHubStore,
  HUB_STORAGE_KEY,
  initHub,
  initPlayableHub,
  initReadyHub,
  isServerReady,
  missingOf,
  NO_SETUP,
  parseHub,
  reduceHub,
  serializeHub,
  setupOf,
  withPcOnline,
} from '../store'
import type { HubAction, HubSnapshot, ServerAction, ServerProfile } from '../types'

const server = (action: ServerAction): HubAction => ({ type: 'server', action })
const FLOOD = server({ type: 'send', payload: 'flood' })
const TICK = server({ type: 'tick' })
const RESTORE = server({ type: 'restore' })
const START: HubAction = { type: 'server/setup-start', profile: DEFAULT_PROFILE }
const DONE: HubAction = { type: 'server/setup-done' }
const complete = (mission: 'firewall' | 'detection' | 'recovery'): HubAction => ({
  type: 'mission/completed',
  mission,
  points: missionById(mission).reward,
})

const reduceAll = (state: HubSnapshot, ...actions: HubAction[]) => actions.reduce(reduceHub, state)

const PLAN = setupPlan(DEFAULT_PROFILE)
const stepText = (i: number): string => PLAN[i]?.text ?? ''
const progress = (value: number, i: number): HubAction => ({
  type: 'server/setup-progress',
  progress: value,
  step: stepText(i),
})

/** Storage de prueba sobre un Map; `broken` hace que todo lance (Safari privado, cuota llena). */
function fakeStorage(initial: Record<string, string> = {}, broken = false) {
  const map = new Map(Object.entries(initial))
  const writes = vi.fn()
  const raw: StorageLike = {
    getItem: (key) => {
      if (broken) throw new Error('bloqueado')
      return map.get(key) ?? null
    },
    setItem: (key, value) => {
      if (broken) throw new Error('bloqueado')
      writes(key)
      map.set(key, value)
    },
    removeItem: (key) => {
      map.delete(key)
    },
  }
  return { map, writes, storage: createSafeStorage(() => raw) }
}

describe('hub: reducer', () => {
  it('arranca sin SO, sin sistema en srv-01, sin puntos ni misiones, a las 23:47', () => {
    expect(initHub()).toEqual({
      os: { installed: false, user: null },
      serverSetup: { phase: 'none', progress: 0, step: null, profile: null },
      server: initServer(),
      sim: initSim(),
      points: 0,
      missions: {},
      clock: 0,
      lastPenalty: 0,
    })
    expect(isServerReady(initHub())).toBe(false)
    expect(consequences(initHub())).toEqual({
      missionsLocked: true,
      lastPenalty: 0,
      reason: 'no-os',
      missing: ['pc-os', 'wifi', 'server-os'],
    })
  })

  it('initReadyHub: srv-01 instalado (perfil por defecto), pero el PC sigue sin sistema ni red', () => {
    const ready = initReadyHub()
    expect(ready.serverSetup).toEqual({ phase: 'ready', progress: 1, step: null, profile: DEFAULT_PROFILE })
    expect(ready.server).toEqual(initServer())
    expect(consequences(ready)).toMatchObject({ missionsLocked: true, reason: 'no-os', missing: ['pc-os', 'wifi'] })
  })

  it('initPlayableHub: el PC con sistema y wifi, srv-01 listo: las misiones se pueden jugar', () => {
    const playable = initPlayableHub()
    expect(playable.os).toEqual({ installed: true, user: 'operator' })
    expect(playable.wifi).toEqual({ ...createWifi(0x2347), connected: true })
    expect(missingOf(playable)).toEqual([])
    expect(consequences(playable)).toEqual({ missionsLocked: false, lastPenalty: 0 })
  })

  it('terminar una misión suma su recompensa solo la primera vez', () => {
    const once = reduceHub(initHub(), complete('firewall'))
    expect(once.points).toBe(100)
    expect(once.missions.firewall).toEqual({ completed: true, points: 100 })

    const twice = reduceHub(once, complete('firewall'))
    expect(twice).toBe(once)

    const both = reduceHub(once, complete('detection'))
    expect(both.points).toBe(250)
    expect(Object.keys(both.missions)).toEqual(['firewall', 'detection'])
  })

  it('puntos raros en mission/completed no restan ni rompen: negativos o NaN cuentan 0, decimales se redondean', () => {
    const odd = reduceAll(
      initHub(),
      { type: 'mission/completed', mission: 'firewall', points: -40 },
      { type: 'mission/completed', mission: 'detection', points: Number.NaN },
      { type: 'mission/completed', mission: 'recovery', points: 10.6 },
    )
    expect(odd.points).toBe(11)
    expect(odd.missions.firewall).toEqual({ completed: true, points: 0 })
  })

  it(`una caída cuesta ${String(CRASH_PENALTY)} puntos y queda en lastPenalty mientras siga caído`, () => {
    const rich = reduceAll(initPlayableHub(), complete('firewall'), complete('detection')) // 250
    const down = reduceAll(rich, FLOOD, FLOOD)
    expect(down.points).toBe(250)
    const crashed = reduceHub(down, FLOOD)
    expect(crashed.server.status).toBe('down')
    expect(crashed.points).toBe(250 - CRASH_PENALTY)
    expect(crashed.lastPenalty).toBe(CRASH_PENALTY)
    expect(consequences(crashed)).toEqual({
      missionsLocked: true,
      lastPenalty: CRASH_PENALTY,
      reason: 'down',
      missing: ['server-down'],
    })

    // Seguir caído no cobra otra vez; repararlo borra el aviso.
    expect(reduceAll(crashed, TICK, FLOOD).points).toBe(250 - CRASH_PENALTY)
    const fixed = reduceHub(crashed, RESTORE)
    expect(fixed.points).toBe(250 - CRASH_PENALTY)
    expect(fixed.server.status).toBe('ok')
    expect(fixed.lastPenalty).toBe(0)
    expect(consequences(fixed)).toEqual({ missionsLocked: false, lastPenalty: 0 })
  })

  it('los puntos nunca quedan negativos: la caída cuesta lo que haya', () => {
    const poor = { ...initReadyHub(), points: 20 }
    const crashed = reduceAll(poor, FLOOD, FLOOD, FLOOD)
    expect(crashed.points).toBe(0)
    expect(crashed.lastPenalty).toBe(20)

    const broke = reduceAll(initPlayableHub(), FLOOD, FLOOD, FLOOD)
    expect(broke.points).toBe(0)
    expect(consequences(broke)).toEqual({
      missionsLocked: true,
      lastPenalty: 0,
      reason: 'down',
      missing: ['server-down'],
    })

    // Una segunda caída (reponer y volver a inundarlo) vuelve a cobrar.
    const again = reduceAll({ ...crashed, points: 100 }, RESTORE, FLOOD, FLOOD, FLOOD)
    expect(again.server.crashes).toBe(2)
    expect(again.points).toBe(100 - CRASH_PENALTY)
  })

  it('cada tick es un minuto simulado y los eventos del servidor se anotan con esa hora', () => {
    const state = reduceAll(initReadyHub(), TICK, TICK, server({ type: 'ping' }), TICK)
    expect(state.clock).toBe(3)
    expect(state.server.events).toEqual([{ id: 'pong', at: 2 }])
    const broken = reduceAll(initReadyHub(), server({ type: 'deploy', build: 'broken' }), TICK)
    expect(broken.server.events.map((event) => event.at)).toEqual([0, 0])
  })

  it('las acciones del servidor delegan en su motor', () => {
    const action: ServerAction = { type: 'stress', level: 3 }
    expect(reduceHub(initReadyHub(), server(action)).server).toEqual(reduceServer(initServer(), action).state)
  })

  it('os/installed guarda el usuario (recortado), os/reset lo olvida y reset vuelve al inicio', () => {
    const installed = reduceHub(initHub(), { type: 'os/installed', user: '  cesar  ' })
    expect(installed.os).toEqual({ installed: true, user: 'cesar' })
    expect(reduceHub(initHub(), { type: 'os/installed', user: '   ' }).os).toEqual({ installed: true, user: null })
    expect(reduceHub(installed, { type: 'os/installed', user: 'x'.repeat(80) }).os.user).toHaveLength(32)

    const played = reduceAll(installed, START, DONE, complete('firewall'), FLOOD)
    const osReset = reduceHub(played, { type: 'os/reset' })
    expect(osReset.os).toEqual({ installed: false, user: null })
    expect(osReset.points).toBe(played.points)
    expect(osReset.serverSetup).toBe(played.serverSetup)
    expect(reduceHub(osReset, { type: 'os/reset' })).toBe(osReset)

    expect(reduceHub(played, { type: 'reset' })).toEqual(initHub())
  })

  it('os/progress: guarda el avance del instalador del PC (0–1), null lo borra; con el SO instalado se ignora', () => {
    const half = reduceHub(initHub(), { type: 'os/progress', progress: 0.5 })
    expect(half.os).toEqual({ installed: false, user: null, progress: 0.5 })
    expect(reduceHub(half, { type: 'os/progress', progress: 0.5 })).toBe(half)
    expect(reduceHub(half, { type: 'os/progress', progress: 7 }).os.progress).toBe(1)
    expect(reduceHub(half, { type: 'os/progress', progress: -1 }).os.progress).toBe(0)
    expect(reduceHub(half, { type: 'os/progress', progress: Number.NaN })).toBe(half)

    const cleared = reduceHub(half, { type: 'os/progress', progress: null })
    expect(cleared.os).toEqual({ installed: false, user: null })
    expect('progress' in cleared.os).toBe(false)
    expect(reduceHub(cleared, { type: 'os/progress', progress: null })).toBe(cleared)

    // Terminar o reiniciar el SO también lo borra; instalado, no hay instalador que avance.
    const installed = reduceHub(half, { type: 'os/installed', user: 'cesar' })
    expect(installed.os).toEqual({ installed: true, user: 'cesar' })
    expect(reduceHub(installed, { type: 'os/progress', progress: 0.2 })).toBe(installed)
    expect(reduceHub(half, { type: 'os/reset' }).os).toEqual({ installed: false, user: null })
  })

  it('no muta el estado anterior', () => {
    const state = initReadyHub()
    const before = JSON.stringify(state)
    reduceAll(state, FLOOD, FLOOD, FLOOD, complete('firewall'), TICK, { type: 'os/installed', user: 'a' })
    reduceAll(state, { type: 'server/setup-reset' }, START, progress(0.2, 2), DONE)
    expect(JSON.stringify(state)).toBe(before)
  })
})

describe('hub: instalación del servidor del rack', () => {
  it('sin sistema, srv-01 no atiende nada: las acciones se ignoran (mismo estado) y el tiempo sigue', () => {
    const fresh = initHub()
    for (const action of [FLOOD, RESTORE, server({ type: 'ping' }), server({ type: 'deploy', build: 'broken' })]) {
      expect(reduceHub(fresh, action), JSON.stringify(action)).toBe(fresh)
    }
    const later = reduceAll(fresh, TICK, TICK)
    expect(later.clock).toBe(2)
    expect(later.server).toBe(fresh.server)

    // Instalándose, igual.
    const installing = reduceHub(withPcOnline(fresh), START)
    expect(reduceHub(installing, FLOOD)).toBe(installing)
    expect(consequences(installing)).toEqual({
      missionsLocked: true,
      lastPenalty: 0,
      reason: 'no-server',
      missing: ['server-os'],
    })
  })

  it('setup-start: instalando, avance 0, el primer paso del plan y el perfil (nombre normalizado)', () => {
    const profile: ServerProfile = { hostname: '  Web-01 ', role: 'web', raid: 'none', sshKeys: false, firewall: false }
    const started = reduceHub(initHub(), { type: 'server/setup-start', profile })
    const clean = { ...profile, hostname: 'web-01' }
    expect(started.serverSetup).toEqual({
      phase: 'installing',
      progress: 0,
      step: setupPlan(clean)[0]?.text,
      profile: clean,
    })
    expect(started.server).toEqual(initServer())
    // Ya instalándose (o listo), otro start no hace nada; reinstalar es setup-reset y después start.
    expect(reduceHub(started, START)).toBe(started)
    expect(reduceHub(initReadyHub(), START).serverSetup?.phase).toBe('ready')
  })

  it('setup-start con un perfil inválido no empieza nada', () => {
    const bad: ServerProfile[] = [
      { ...DEFAULT_PROFILE, hostname: '' },
      { ...DEFAULT_PROFILE, hostname: 'srv 01' },
      { ...DEFAULT_PROFILE, hostname: '1srv' },
      { ...DEFAULT_PROFILE, hostname: 'x'.repeat(40) },
      JSON.parse('{"hostname":"srv-01","role":"db","raid":"raid1","sshKeys":true,"firewall":true}') as ServerProfile,
    ]
    const fresh = initHub()
    for (const profile of bad) expect(reduceHub(fresh, { type: 'server/setup-start', profile })).toBe(fresh)
  })

  it('setup-progress: solo instalando, nunca retrocede y el paso tiene que ser del plan de ese perfil', () => {
    expect(reduceHub(initHub(), progress(0.3, 3))).toEqual(initHub())
    const started = reduceHub(initHub(), START)
    const moved = reduceHub(started, progress(0.3, 3))
    expect(moved.serverSetup).toEqual({
      phase: 'installing',
      progress: 0.3,
      step: stepText(3),
      profile: DEFAULT_PROFILE,
    })
    expect(reduceHub(moved, progress(0.3, 3))).toBe(moved)
    expect(reduceHub(moved, progress(0.1, 1))).toBe(moved)
    expect(reduceHub(moved, { type: 'server/setup-progress', progress: 0.5, step: 'rm -rf /' })).toBe(moved)
    expect(reduceHub(moved, { type: 'server/setup-progress', progress: Number.NaN, step: stepText(4) })).toBe(moved)
    // RAID 1 no es un paso del perfil sin RAID.
    const noRaid = reduceHub(initHub(), { type: 'server/setup-start', profile: { ...DEFAULT_PROFILE, raid: 'none' } })
    expect(reduceHub(noRaid, progress(0.1, 1))).toBe(noRaid)
    expect(reduceHub(moved, progress(9, 9)).serverSetup?.progress).toBe(1)
  })

  it('setup-done: listo, avance 1, sin paso y un servidor nuevo y sano; las misiones se desbloquean', () => {
    const installing = reduceAll(withPcOnline(initHub()), complete('firewall'), START, progress(0.9, 9))
    const done = reduceHub(installing, DONE)
    expect(done.serverSetup).toEqual({ phase: 'ready', progress: 1, step: null, profile: DEFAULT_PROFILE })
    expect(done.server).toEqual(initServer())
    expect(done.points).toBe(100)
    expect(consequences(done)).toEqual({ missionsLocked: false, lastPenalty: 0 })
    expect(reduceHub(done, DONE)).toBe(done)
    expect(reduceHub(initHub(), DONE)).toEqual(initHub())
    // Ya atiende.
    expect(reduceHub(done, server({ type: 'ping' })).server.events.map((event) => event.id)).toEqual(['pong'])
  })

  it('setup-reset: vuelve a sin sistema (servidor fuera de línea, sin penalización pendiente)', () => {
    const crashed = reduceAll({ ...initPlayableHub(), points: 200 }, FLOOD, FLOOD, FLOOD)
    expect(crashed.lastPenalty).toBe(CRASH_PENALTY)
    const reset = reduceHub(crashed, { type: 'server/setup-reset' })
    expect(reset.serverSetup).toEqual(NO_SETUP)
    expect(reset.server).toEqual(initServer())
    expect(reset.lastPenalty).toBe(0)
    expect(reset.points).toBe(200 - CRASH_PENALTY)
    expect(consequences(reset)).toEqual({
      missionsLocked: true,
      lastPenalty: 0,
      reason: 'no-server',
      missing: ['server-os'],
    })
    expect(reduceHub(reset, { type: 'server/setup-reset' })).toBe(reset)

    const midway = reduceAll(initHub(), START, progress(0.5, 5), { type: 'server/setup-reset' })
    expect(midway.serverSetup).toEqual(NO_SETUP)
  })

  it('un estado sin serverSetup (contrato opcional) se trata como sin sistema', () => {
    const legacy: HubSnapshot = { ...initPlayableHub() }
    delete legacy.serverSetup
    expect(setupOf(legacy)).toEqual(NO_SETUP)
    expect(isServerReady(legacy)).toBe(false)
    expect(consequences(legacy).reason).toBe('no-server')
    expect(reduceHub(legacy, FLOOD)).toBe(legacy)
    expect(reduceHub(legacy, START).serverSetup?.phase).toBe('installing')
  })
})

describe('hub: store', () => {
  it('notifica a los suscriptores solo cuando algo cambia, y deja de hacerlo al desuscribirse', () => {
    const store = createMemoryHubStore()
    const listener = vi.fn()
    const unsubscribe = store.subscribe(listener)
    store.dispatch(complete('firewall'))
    store.dispatch(complete('firewall')) // ya estaba: sin cambio
    store.dispatch(FLOOD) // sin sistema: sin cambio
    expect(listener).toHaveBeenCalledTimes(1)
    expect(store.getSnapshot().points).toBe(100)
    unsubscribe()
    store.dispatch(TICK)
    expect(listener).toHaveBeenCalledTimes(1)
  })

  it('el snapshot del servidor (prerender) es siempre el inicial', () => {
    const store = createMemoryHubStore()
    const initial = store.getServerSnapshot()
    store.dispatch(TICK)
    expect(store.getServerSnapshot()).toBe(initial)
    expect(initial).toEqual(initHub())
    expect(store.getSnapshot()).not.toBe(initial)
  })

  it('createMemoryHubStore(initial) arranca desde ese estado', () => {
    const store = createMemoryHubStore(initReadyHub())
    expect(store.getSnapshot()).toEqual(initReadyHub())
    store.dispatch(FLOOD)
    expect(store.getSnapshot().server.load).toBeGreaterThan(initServer().load)
  })
})

describe('hub: persistencia (09 §9, G8)', () => {
  it('no escribe antes de load(): no pisa el progreso guardado', () => {
    const { map, storage } = fakeStorage()
    const store = createHubStore(storage)
    store.dispatch(complete('firewall'))
    expect(map.size).toBe(0)
    store.load()
    // Sin nada guardado, lo hecho en memoria se guarda al leer.
    expect(parseHub(map.get(HUB_STORAGE_KEY) ?? '')?.points).toBe(100)
  })

  it('ida y vuelta: otro store sobre el mismo storage carga el mismo estado', () => {
    const { map, storage } = fakeStorage()
    const first = createHubStore(storage)
    first.load()
    first.dispatch({ type: 'os/installed', user: 'cesar' })
    first.dispatch({ type: 'wifi/connect', password: first.getSnapshot().wifi?.password ?? '' })
    first.dispatch(START)
    first.dispatch(DONE)
    first.dispatch(complete('recovery'))
    first.dispatch(server({ type: 'deploy', build: 'hotfix' }))
    first.dispatch(TICK)
    first.dispatch(FLOOD)
    first.dispatch(FLOOD)
    first.dispatch(FLOOD)

    const raw = map.get(HUB_STORAGE_KEY) ?? ''
    expect(JSON.parse(raw)).toMatchObject({ v: 1 })

    const second = createHubStore(storage)
    const listener = vi.fn()
    second.subscribe(listener)
    second.load()
    expect(listener).toHaveBeenCalledTimes(1)
    expect(second.getSnapshot()).toEqual(first.getSnapshot())
    expect(consequences(second.getSnapshot())).toEqual({
      missionsLocked: true,
      lastPenalty: CRASH_PENALTY,
      reason: 'down',
      missing: ['server-down'],
    })

    // load() es idempotente (StrictMode monta los efectos dos veces).
    second.load()
    expect(listener).toHaveBeenCalledTimes(1)
  })

  it('la instalación a medias se guarda y se retoma donde iba', () => {
    const { storage } = fakeStorage()
    const first = createHubStore(storage)
    first.load()
    first.dispatch({
      type: 'server/setup-start',
      profile: { hostname: 'web-01', role: 'web', raid: 'none', sshKeys: false, firewall: true },
    })
    const plan = setupPlan({ hostname: 'web-01', role: 'web', raid: 'none', sshKeys: false, firewall: true })
    first.dispatch({ type: 'server/setup-progress', progress: 0.45, step: plan[2]?.text ?? '' })

    const second = createHubStore(storage)
    second.load()
    expect(second.getSnapshot().serverSetup).toEqual(first.getSnapshot().serverSetup)
    expect(second.getSnapshot().serverSetup?.progress).toBe(0.45)
  })

  it('el avance del instalador del PC no se guarda ni gasta una escritura', () => {
    const { map, writes, storage } = fakeStorage()
    const store = createHubStore(storage)
    store.load()
    const before = writes.mock.calls.length
    store.dispatch({ type: 'os/progress', progress: 0.3 })
    expect(writes.mock.calls.length).toBe(before)
    expect(store.getSnapshot().os.progress).toBe(0.3)

    store.dispatch(complete('firewall'))
    const saved = JSON.parse(map.get(HUB_STORAGE_KEY) ?? '{}') as { hub: { os: Record<string, unknown> } }
    expect(saved.hub.os).toEqual({ installed: false, user: null })
    expect(parseHub(serializeHub(store.getSnapshot()))?.os).toEqual({ installed: false, user: null })
  })

  it('lo guardado antes de existir la instalación (sin serverSetup) carga sin sistema y conserva el resto', () => {
    const old = {
      ...initReadyHub(),
      points: 340,
      clock: 12,
      server: reduceServer(initServer(), { type: 'ping' }).state,
    }
    const raw = JSON.parse(serializeHub(old)) as { v: number; hub: Record<string, unknown> }
    delete raw.hub.serverSetup
    const parsed = parseHub(JSON.stringify(raw))
    expect(parsed?.serverSetup).toEqual(NO_SETUP)
    expect(parsed?.points).toBe(340)
    expect(parsed?.clock).toBe(12)
    // Sin sistema, el servidor guardado no significa nada: queda el marcador.
    expect(parsed?.server).toEqual(initServer())
  })

  it('datos corruptos o de otra versión: estado inicial, y se sobrescriben en la siguiente escritura', () => {
    const valid = JSON.parse(serializeHub(initHub())) as { v: number; hub: Record<string, unknown> }
    const withSetup = (serverSetup: unknown) => JSON.stringify({ ...valid, hub: { ...valid.hub, serverSetup } })
    const variants: string[] = [
      'no es JSON',
      'null',
      '[]',
      JSON.stringify({ v: 2, hub: valid.hub }),
      JSON.stringify({ v: 1 }),
      JSON.stringify({ ...valid, hub: { ...valid.hub, points: -5 } }),
      JSON.stringify({ ...valid, hub: { ...valid.hub, points: '100' } }),
      JSON.stringify({ ...valid, hub: { ...valid.hub, clock: 1.5 } }),
      JSON.stringify({ ...valid, hub: { ...valid.hub, os: { installed: 'yes', user: null } } }),
      JSON.stringify({ ...valid, hub: { ...valid.hub, missions: { hack: { completed: true, points: 9999 } } } }),
      JSON.stringify({ ...valid, hub: { ...valid.hub, missions: { firewall: { completed: true, points: -1 } } } }),
      JSON.stringify({ ...valid, hub: { ...valid.hub, server: { ...initServer(), health: 140 } } }),
      JSON.stringify({ ...valid, hub: { ...valid.hub, server: { ...initServer(), services: [] } } }),
      JSON.stringify({
        ...valid,
        hub: { ...valid.hub, server: { ...initServer(), events: [{ id: 'hacked', at: 0 }] } },
      }),
      JSON.stringify({ ...valid, hub: { ...valid.hub, server: { ...initServer(), version: 'x'.repeat(200) } } }),
      // Instalación del rack: cada fase con lo suyo.
      withSetup(null),
      withSetup('ready'),
      withSetup({ ...NO_SETUP, phase: 'done' }),
      withSetup({ ...NO_SETUP, progress: 0.5 }),
      withSetup({ ...NO_SETUP, progress: 2 }),
      withSetup({ ...NO_SETUP, step: stepText(0) }),
      withSetup({ ...NO_SETUP, profile: DEFAULT_PROFILE }),
      withSetup({ phase: 'installing', progress: 0.2, step: stepText(1), profile: null }),
      withSetup({ phase: 'installing', progress: 0.2, step: 'format c:', profile: DEFAULT_PROFILE }),
      withSetup({ phase: 'installing', progress: 0.2, step: null, profile: DEFAULT_PROFILE }),
      withSetup({ phase: 'ready', progress: 0.9, step: null, profile: DEFAULT_PROFILE }),
      withSetup({ phase: 'ready', progress: 1, step: stepText(9), profile: DEFAULT_PROFILE }),
      withSetup({ phase: 'ready', progress: 1, step: null, profile: null }),
      withSetup({ phase: 'ready', progress: 1, step: null, profile: { ...DEFAULT_PROFILE, hostname: 'no válido' } }),
      withSetup({ phase: 'ready', progress: 1, step: null, profile: { ...DEFAULT_PROFILE, raid: 'raid5' } }),
      withSetup({ phase: 'ready', progress: 1, step: null, profile: { ...DEFAULT_PROFILE, sshKeys: 'yes' } }),
      // Wifi y misiones empezadas.
      JSON.stringify({ ...valid, hub: { ...valid.hub, wifi: null } }),
      JSON.stringify({ ...valid, hub: { ...valid.hub, wifi: { ...createWifi(1), password: 'abc' } } }),
      JSON.stringify({ ...valid, hub: { ...valid.hub, wifi: { ...createWifi(1), ssid: '' } } }),
      JSON.stringify({ ...valid, hub: { ...valid.hub, wifi: { ...createWifi(1), connected: 'yes' } } }),
      JSON.stringify({ ...valid, hub: { ...valid.hub, wifi: { ...createWifi(1), failures: -1 } } }),
      JSON.stringify({
        ...valid,
        hub: { ...valid.hub, missions: { firewall: { completed: false, points: 0, started: 'yes' } } },
      }),
    ]
    for (const raw of variants) {
      expect(parseHub(raw), raw).toBeNull()
      const { map, storage } = fakeStorage({ [HUB_STORAGE_KEY]: raw })
      const store = createHubStore(storage)
      store.load()
      // Lo único nuevo es la clave del wifi, generada al leer.
      const { wifi, ...rest } = store.getSnapshot()
      expect(rest, raw).toEqual(initHub())
      expect(wifi?.password, raw).toMatch(PASSWORD_PATTERN)
      store.dispatch(complete('firewall'))
      expect(parseHub(map.get(HUB_STORAGE_KEY) ?? '')?.points, raw).toBe(100)
    }
  })

  it('no confía en el estado guardado: lo deriva otra vez de la salud y los servicios', () => {
    const tampered = { ...initServer(), health: 0, status: 'ok', load: 80 }
    const parsed = parseHub(JSON.stringify({ v: 1, hub: { ...initPlayableHub(), server: tampered, lastPenalty: 50 } }))
    expect(parsed?.server.status).toBe('down')
    expect(parsed?.server.load).toBe(0)
    expect(parsed && consequences(parsed)).toEqual({
      missionsLocked: true,
      lastPenalty: 50,
      reason: 'down',
      missing: ['server-down'],
    })

    // Un aviso de penalización con el servidor sano (o sin sistema) no sobrevive.
    const healthy = parseHub(JSON.stringify({ v: 1, hub: { ...initReadyHub(), lastPenalty: 50 } }))
    expect(healthy?.lastPenalty).toBe(0)
    const none = parseHub(JSON.stringify({ v: 1, hub: { ...initHub(), server: tampered, lastPenalty: 50 } }))
    expect(none?.lastPenalty).toBe(0)
    expect(none?.server).toEqual(initServer())
  })

  it('un resumen con campos de más (otra versión del contrato) se ignoran al cargar', () => {
    const legacy = { ...initServer(), rng: 123, firewall: true, attackIn: 7 }
    const parsed = parseHub(JSON.stringify({ v: 1, hub: { ...initReadyHub(), server: legacy } }))
    expect(parsed?.server).toEqual(initServer())
  })

  it('con el storage bloqueado, el hub funciona igual en memoria', () => {
    const { storage } = fakeStorage({}, true)
    const store = createHubStore(storage)
    store.load()
    store.dispatch(complete('detection'))
    store.dispatch(START)
    store.dispatch(DONE)
    store.dispatch(FLOOD)
    expect(store.getSnapshot().points).toBe(150)
    expect(store.getSnapshot().server.load).toBeGreaterThan(initServer().load)
  })
})

describe('hub: lo que falta para jugar (dirección de 2026-10-19)', () => {
  it('missingOf: el sistema del PC, su wifi, el sistema de srv-01 y que esté en pie, en ese orden', () => {
    expect(missingOf(initHub())).toEqual(['pc-os', 'wifi', 'server-os'])
    const withOs = reduceHub(initHub(), { type: 'os/installed', user: 'cesar' })
    expect(missingOf(withOs)).toEqual(['wifi', 'server-os'])
    expect(missingOf(withPcOnline(initHub()))).toEqual(['server-os'])
    expect(missingOf(reduceHub(withPcOnline(initHub()), START))).toEqual(['server-os'])
    expect(missingOf(initPlayableHub())).toEqual([])
    const down = reduceAll(initPlayableHub(), FLOOD, FLOOD, FLOOD)
    expect(missingOf(down)).toEqual(['server-down'])
    expect(missingOf({ ...down, os: { installed: false, user: null } })).toEqual(['pc-os', 'server-down'])
  })

  it('consequences: el primer motivo, la lista entera y la penalización solo si srv-01 está caído', () => {
    const cases: ReadonlyArray<readonly [HubSnapshot, string]> = [
      [initHub(), 'no-os'],
      [reduceHub(initHub(), { type: 'os/installed', user: 'a' }), 'no-wifi'],
      [withPcOnline(initHub()), 'no-server'],
      [reduceAll(initPlayableHub(), FLOOD, FLOOD, FLOOD), 'down'],
    ]
    for (const [snapshot, reason] of cases) {
      const derived = consequences(snapshot)
      expect(derived.missionsLocked).toBe(true)
      expect(derived.reason).toBe(reason)
      expect(derived.missing).toEqual(missingOf(snapshot))
    }
    const crashed = reduceAll({ ...initPlayableHub(), points: 90 }, FLOOD, FLOOD, FLOOD)
    const offline = reduceHub(crashed, { type: 'wifi/forget' })
    expect(consequences(offline)).toEqual({
      missionsLocked: true,
      lastPenalty: CRASH_PENALTY,
      reason: 'no-wifi',
      missing: ['wifi', 'server-down'],
    })
  })
})

describe('hub: wifi', () => {
  const online = reduceHub(initHub(), { type: 'os/installed', user: 'cesar' })
  const withWifi = (snapshot: HubSnapshot, seed = 7): HubSnapshot => ({ ...snapshot, wifi: createWifi(seed) })
  const password = createWifi(7).password

  it('la clave: dos palabras cortas y cuatro dígitos, solo ASCII; la misma semilla da la misma', () => {
    expect(password).toMatch(PASSWORD_PATTERN)
    expect(createWifi(7)).toEqual(createWifi(7))
    expect(createWifi(7)).toMatchObject({ ssid: 'casa-lab', connected: false, failures: 0 })
  })

  it('wifi/connect: la clave exacta (sin espacios de los bordes) conecta; otra suma un fallo', () => {
    const start = withWifi(online)
    const wrong = reduceAll(
      start,
      { type: 'wifi/connect', password: 'nope' },
      { type: 'wifi/connect', password: password.toUpperCase() },
    )
    expect(wrong.wifi).toMatchObject({ connected: false, failures: 2 })
    const right = reduceHub(wrong, { type: 'wifi/connect', password: `  ${password} ` })
    expect(right.wifi).toMatchObject({ connected: true, failures: 0 })
    expect(reduceHub(right, { type: 'wifi/connect', password })).toBe(right)
    // Una equivocación conectado suma el fallo, pero no desconecta.
    expect(reduceHub(right, { type: 'wifi/connect', password: 'x' }).wifi).toMatchObject({
      connected: true,
      failures: 1,
    })
  })

  it('sin sistema en el PC o sin clave todavía, conectar no hace nada', () => {
    const noOs = withWifi(initHub())
    expect(reduceHub(noOs, { type: 'wifi/connect', password })).toBe(noOs)
    expect(reduceHub(online, { type: 'wifi/connect', password })).toBe(online)
  })

  it('wifi/forget desconecta; os/reset también (la clave se conserva); reset la conserva desconectada', () => {
    const connected = reduceHub(withWifi(online), { type: 'wifi/connect', password })
    const forgotten = reduceHub(connected, { type: 'wifi/forget' })
    expect(forgotten.wifi).toMatchObject({ connected: false, password })
    expect(reduceHub(forgotten, { type: 'wifi/forget' })).toBe(forgotten)

    const osReset = reduceHub(connected, { type: 'os/reset' })
    expect(osReset.os).toEqual({ installed: false, user: null })
    expect(osReset.wifi).toMatchObject({ connected: false, password })

    const failed = reduceHub(connected, { type: 'wifi/connect', password: 'x' })
    const fresh = reduceHub(failed, { type: 'reset' })
    expect(fresh.wifi).toEqual({ ...createWifi(7), connected: false, failures: 0 })
    expect({ ...fresh, wifi: undefined }).toEqual({ ...initHub(), wifi: undefined })
  })

  it('la clave se genera solo en load(), ya en el cliente: el prerender nunca la tiene', () => {
    const { map, storage } = fakeStorage()
    const seed = vi.fn(() => 7)
    const store = createHubStore(storage, initHub(), { wifiSeed: seed })
    expect(store.getSnapshot().wifi).toBeUndefined()
    expect(store.getServerSnapshot().wifi).toBeUndefined()
    expect(seed).not.toHaveBeenCalled()

    const listener = vi.fn()
    store.subscribe(listener)
    store.load()
    expect(store.getSnapshot().wifi).toEqual(createWifi(7))
    expect(store.getServerSnapshot().wifi).toBeUndefined()
    expect(listener).toHaveBeenCalledTimes(1)
    expect(seed).toHaveBeenCalledTimes(1)
    // Se guarda de una vez: otro store (con otra semilla) carga la misma clave y no genera otra.
    expect(parseHub(map.get(HUB_STORAGE_KEY) ?? '')?.wifi).toEqual(createWifi(7))
    const other = vi.fn(() => 99)
    const second = createHubStore(storage, initHub(), { wifiSeed: other })
    second.load()
    expect(second.getSnapshot().wifi?.password).toBe(password)
    expect(other).not.toHaveBeenCalled()
  })

  it('lo guardado sin wifi (estado anterior) recibe su clave al leerlo, y se guarda', () => {
    const old = JSON.parse(serializeHub({ ...initHub(), points: 120 })) as { v: number; hub: Record<string, unknown> }
    const { map, storage } = fakeStorage({ [HUB_STORAGE_KEY]: JSON.stringify(old) })
    const store = createHubStore(storage, initHub(), { wifiSeed: () => 7 })
    store.load()
    expect(store.getSnapshot().points).toBe(120)
    expect(store.getSnapshot().wifi).toEqual(createWifi(7))
    expect(parseHub(map.get(HUB_STORAGE_KEY) ?? '')?.wifi).toEqual(createWifi(7))
  })

  it('persistencia: la conexión y los fallos se guardan; conectado sin sistema en el PC no sobrevive', () => {
    const connected = reduceHub(withWifi(online), { type: 'wifi/connect', password })
    expect(parseHub(serializeHub(connected))?.wifi).toEqual(connected.wifi)
    const tampered = { ...withWifi(initHub()), wifi: { ...createWifi(7), connected: true } }
    expect(parseHub(serializeHub(tampered))?.wifi).toEqual(createWifi(7))
  })
})

describe('hub: misiones empezadas', () => {
  it('mission/started la marca (sin puntos); completarla lo borra; una terminada no vuelve a empezada', () => {
    const started = reduceHub(initHub(), { type: 'mission/started', mission: 'firewall' })
    expect(started.missions.firewall).toEqual({ completed: false, points: 0, started: true })
    expect(started.points).toBe(0)
    expect(reduceHub(started, { type: 'mission/started', mission: 'firewall' })).toBe(started)

    const done = reduceHub(started, complete('firewall'))
    expect(done.missions.firewall).toEqual({ completed: true, points: 100 })
    expect(reduceHub(done, { type: 'mission/started', mission: 'firewall' })).toBe(done)
  })

  it('se guarda y se valida; "empezada" en una terminada no sobrevive', () => {
    const started = reduceHub(initHub(), { type: 'mission/started', mission: 'recovery' })
    expect(parseHub(serializeHub(started))?.missions.recovery).toEqual({ completed: false, points: 0, started: true })
    const odd = { ...initHub(), missions: { detection: { completed: true, points: 150, started: true } } }
    expect(parseHub(serializeHub(odd))?.missions.detection).toEqual({ completed: true, points: 150 })
  })
})
