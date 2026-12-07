// Blueprint 09 §15.1 (puro, sin DOM) y contrato de la ronda 5: `server/engine.ts` ahora es la fachada
// que deriva el RESUMEN (ServerSnapshot) del modelo a nivel de sistema (server/sim/). El modelo en sí se
// prueba en server/sim/__tests__/sim.test.ts; aquí, que el resumen refleje el modelo y que el puente de
// compatibilidad (reduceServer, para la sala y el sonido) siga dando los eventos de siempre.
import { describe, expect, it } from 'vitest'
import { installedSim, initSim, reduceSim, type SimAction } from '../sim/engine'
import type { World } from '../sim/draft'
import type { ServerSim } from '../sim/types'
import {
  deriveStatus,
  EVENTS_MAX,
  initServer,
  isServiceUp,
  probe,
  reduceServer,
  SERVICE_IDS,
  serverInvariants,
  summarize,
  VERSIONS,
} from '../engine'
import type { ServerAction } from '../../state/types'

const WORLD: World = { hostname: 'srv-01', online: true, firewall: true, sshKeys: true }
const fresh = (): ServerSim => installedSim(initSim(0), 'srv-01')
const wait = (sim: ServerSim, ms: number): ServerSim => {
  let current = sim
  for (let t = 0; t < ms; t += 500) current = reduceSim(current, { type: 'advance', ms: 500 }, WORLD).sim
  return current
}
const run = (sim: ServerSim, ...actions: SimAction[]) => actions.reduce((s, a) => reduceSim(s, a, WORLD).sim, sim)

describe('resumen de srv-01 (server/engine.ts)', () => {
  it('initServer: ok, salud 100, carga 12, todo arriba, v1.4.2, sin eventos ni caídas', () => {
    expect(initServer()).toEqual({
      status: 'ok',
      health: 100,
      load: 12,
      services: SERVICE_IDS.map((id) => ({ id, up: true })),
      version: VERSIONS.backup,
      events: [],
      crashes: 0,
    })
    expect(serverInvariants(initServer())).toEqual([])
  })

  it('summarize deriva el estado del modelo: sano → ok; una unidad caída → degradado', () => {
    const ok = summarize(fresh(), initServer(), [], 0)
    expect(ok).toEqual(initServer())
    const noCache = run(fresh(), { type: 'job', spec: { kind: 'unit', owner: 'tty1', verb: 'stop', unit: 'cache' } })
    const degraded = summarize(wait(noCache, 1000), ok, [], 1)
    expect(degraded.status).toBe('degraded')
    expect(isServiceUp(degraded, 'cache')).toBe(false)
  })

  it('una caída cuenta crashes + 1 y agrega el evento crashed', () => {
    // La API colgada por un flood deja al servidor sin responder.
    const hung = wait(
      run(fresh(), {
        type: 'job',
        spec: {
          kind: 'ab',
          owner: 'pc',
          host: 'ops-pc',
          url: 'http://10.0.9.10/api/health',
          n: 3000,
          c: 150,
          method: 'GET',
          body: null,
          contentType: null,
          timeout: 30,
        },
      }),
      12_000,
    )
    const summary = summarize(hung, initServer(), [], 5)
    expect(summary.status).toBe('down')
    expect(summary.crashes).toBe(1)
    expect(summary.events.at(-1)).toEqual({ id: 'crashed', at: 5 })
  })

  it('probe: ok sano, error sin API, slow saturado', () => {
    expect(probe(fresh())).toBe('ok')
    expect(probe({ ...fresh(), host: 'none' })).toBe('error')
    expect(probe({ ...fresh(), load: 95 })).toBe('slow')
  })

  it('deriveStatus (resúmenes antiguos): salud 0 o api+db caídas → down', () => {
    expect(deriveStatus(100, initServer().services)).toBe('ok')
    expect(deriveStatus(0, initServer().services)).toBe('down')
    expect(deriveStatus(50, initServer().services)).toBe('degraded')
  })

  it('el resumen nunca guarda más de EVENTS_MAX eventos', () => {
    let summary = initServer()
    let sim = fresh()
    for (let i = 0; i < EVENTS_MAX + 10; i += 1) {
      sim = run(sim, { type: 'job', spec: { kind: 'ping', owner: 'pc', host: 'ops-pc', target: 'srv-01', count: 1 } })
      summary = summarize(sim, summary, ['pong'], i)
    }
    expect(summary.events.length).toBe(EVENTS_MAX)
  })
})

describe('reduceServer (puente para la sala y el sonido)', () => {
  const after = (...actions: ServerAction[]) =>
    actions.reduce((state, action) => reduceServer(state, action).state, initServer())

  it('ping: pong arriba, timeout caído; no inventa nada más', () => {
    expect(reduceServer(initServer(), { type: 'ping' }).events).toEqual(['pong'])
    const down = after(
      { type: 'send', payload: 'flood' },
      { type: 'send', payload: 'flood' },
      { type: 'send', payload: 'flood' },
    )
    expect(down.status).toBe('down')
    expect(reduceServer(down, { type: 'ping' }).events).toEqual(['timeout'])
  })

  it('send malformed rechaza y resta salud; cinco seguidos lo degradan; deploy stable repone', () => {
    const one = reduceServer(initServer(), { type: 'send', payload: 'malformed' })
    expect(one.events).toEqual(['rejected'])
    expect(one.state.health).toBe(90)
    expect(one.state.status).toBe('ok')
    const degraded = after(...Array.from({ length: 5 }, () => ({ type: 'send', payload: 'malformed' }) as const))
    expect(degraded.status).toBe('degraded')
    const fixed = reduceServer(
      {
        ...degraded,
        version: VERSIONS.broken,
        services: degraded.services.map((s) => (s.id === 'api' ? { ...s, up: false } : s)),
      },
      { type: 'deploy', build: 'stable' },
    )
    expect(fixed.state.version).toBe(VERSIONS.stable)
    expect(fixed.events).toContain('deployed')
  })

  it('restore repone el respaldo y deja todo sano', () => {
    const down = after(
      { type: 'send', payload: 'flood' },
      { type: 'send', payload: 'flood' },
      { type: 'send', payload: 'flood' },
    )
    expect(down.status).toBe('down')
    const restored = reduceServer(down, { type: 'restore' })
    expect(restored.state.status).toBe('ok')
    expect(restored.state.version).toBe(VERSIONS.backup)
    expect(restored.events).toContain('restored')
  })

  it('deploy broken: la API no arranca (deploy-failed) y el servidor queda degradado', () => {
    const broken = reduceServer(initServer(), { type: 'deploy', build: 'broken' })
    expect(broken.state.version).toBe(VERSIONS.broken)
    expect(broken.events).toContain('deploy-failed')
    expect(broken.state.status).toBe('degraded')
  })
})
