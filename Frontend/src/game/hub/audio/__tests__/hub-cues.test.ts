// Dirección del hub de 2026-10-19 (sonido; reemplaza a 09 G12): qué suena con cada cambio del hub.
// Puro: snapshots reales del reducer (09 §4.2), sin audio. srv-01 solo atiende ya instalado
// (initReadyHub).
import { describe, expect, it } from 'vitest'
import { DEFAULT_PROFILE } from '../../server/setup/plan'
import { initHub, initReadyHub, parseHub, reduceHub, serializeHub } from '../../state/store'
import type { HubAction, HubSnapshot, ServerAction } from '../../state/types'
import { freshEvents, hubSoundStep, MAX_STEP_EVENTS } from '../hub-cues'

const server = (action: ServerAction): HubAction => ({ type: 'server', action })
const run = (state: HubSnapshot, ...actions: HubAction[]): HubSnapshot =>
  actions.reduce((current, action) => reduceHub(current, action), state)

const STRESS = server({ type: 'stress', level: 3 })
const PING = server({ type: 'ping' })
/** Dos picos de carga seguidos tiran el servidor (saturación sobre saturación). */
const crash = (state: HubSnapshot) => run(state, STRESS, STRESS)

describe('hubSoundStep', () => {
  it('servidor caído: error y alarma; reparado: logro y vuelve la sala', () => {
    const ok = initReadyHub()
    const degraded = run(ok, STRESS)
    expect(degraded.server.status).toBe('degraded')
    expect(hubSoundStep(ok, degraded)).toEqual({ cue: null, ambient: null })

    const down = run(degraded, STRESS)
    expect(down.server.status).toBe('down')
    expect(hubSoundStep(degraded, down)).toEqual({ cue: 'error', ambient: 'alarm' })

    const back = run(down, server({ type: 'restore' }))
    expect(hubSoundStep(down, back)).toEqual({ cue: 'success', ambient: 'room' })
  })

  it('rechazo y deploy roto: error', () => {
    const ok = initReadyHub()
    expect(hubSoundStep(ok, run(ok, server({ type: 'send', payload: 'malformed' }))).cue).toBe('error')
    expect(hubSoundStep(ok, run(ok, server({ type: 'deploy', build: 'broken' }))).cue).toBe('error')
  })

  it('deploy estable: logro; hotfix, ping o pedido normal: nada', () => {
    const ok = initReadyHub()
    expect(hubSoundStep(ok, run(ok, server({ type: 'deploy', build: 'stable' }))).cue).toBe('success')
    expect(hubSoundStep(ok, run(ok, server({ type: 'deploy', build: 'hotfix' }))).cue).toBeNull()
    expect(hubSoundStep(ok, run(ok, PING)).cue).toBeNull()
    expect(hubSoundStep(ok, run(ok, server({ type: 'send', payload: 'request' }))).cue).toBeNull()
  })

  it('misión terminada, SO del PC instalado o srv-01 instalado: logro (una sola vez)', () => {
    const ok = initReadyHub()
    const done = run(ok, { type: 'mission/completed', mission: 'firewall', points: 100 })
    expect(hubSoundStep(ok, done)).toEqual({ cue: 'success', ambient: null })
    expect(
      hubSoundStep(done, run(done, { type: 'mission/completed', mission: 'firewall', points: 100 })).cue,
    ).toBeNull()

    const installed = run(ok, { type: 'os/installed', user: 'ana' })
    expect(hubSoundStep(ok, installed)).toEqual({ cue: 'success', ambient: null })
    expect(hubSoundStep(installed, run(installed, { type: 'os/reset' })).cue).toBeNull()

    const installing = run(initHub(), { type: 'server/setup-start', profile: DEFAULT_PROFILE })
    expect(hubSoundStep(initHub(), installing).cue).toBeNull()
    expect(hubSoundStep(installing, run(installing, { type: 'server/setup-done' })).cue).toBe('success')
  })

  it('error y logro en el mismo paso: gana el error', () => {
    const down = crash(initReadyHub())
    const next: HubSnapshot = {
      ...down,
      server: {
        ...down.server,
        status: 'ok',
        events: [...down.server.events, { id: 'restored', at: 0 }, { id: 'rejected', at: 0 }],
      },
    }
    expect(hubSoundStep(down, next)).toEqual({ cue: 'error', ambient: 'room' })
  })

  it('registro reemplazado (lo guardado, reset): sin señales, solo el ambiente', () => {
    const pinged = run(initReadyHub(), PING)
    const down = crash(pinged)
    expect(down.server.status).toBe('down')
    const loaded = parseHub(serializeHub(down))
    expect(loaded).not.toBeNull()
    if (!loaded) return
    expect(hubSoundStep(pinged, loaded)).toEqual({ cue: null, ambient: 'alarm' })
    expect(hubSoundStep(down, run(down, { type: 'reset' }))).toEqual({ cue: null, ambient: 'room' })
    expect(hubSoundStep(down, run(down, { type: 'server/setup-reset' }))).toEqual({ cue: null, ambient: 'room' })
  })
})

describe('freshEvents', () => {
  it('lo nuevo es lo que viene después de la última entrada vista, aunque se repita el valor', () => {
    const once = run(initReadyHub(), server({ type: 'send', payload: 'malformed' }))
    const twice = run(once, server({ type: 'send', payload: 'malformed' }))
    expect(freshEvents(once.server.events, twice.server.events)).toEqual([{ id: 'rejected', at: 0 }])
    expect(freshEvents(twice.server.events, twice.server.events)).toEqual([])
  })

  it('un registro sin entradas en común, o con demasiadas nuevas, es un reemplazo', () => {
    const many = run(initReadyHub(), ...Array.from({ length: MAX_STEP_EVENTS + 1 }, () => PING))
    expect(many.server.events.length).toBeGreaterThan(MAX_STEP_EVENTS)
    expect(freshEvents([], many.server.events)).toBeNull()
    const copy = many.server.events.map((event) => ({ ...event }))
    expect(freshEvents(many.server.events, copy)).toBeNull()
  })
})
