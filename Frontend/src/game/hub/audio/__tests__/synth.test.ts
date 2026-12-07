// Dirección del hub de 2026-10-19 (sonido de la página; reemplaza a 09 G12): el motor de síntesis.
// Sin Web Audio es un no-op; nada suena antes de unlock (autoplay); apagado calla; las señales tienen
// límite; la alarma tiene tope; con la pestaña oculta se suspende; dispose cierra el contexto.
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  ALARM_EVERY_MS,
  ALARM_MAX_BEEPS,
  createAudioEngine,
  MASTER_GAIN,
  type AudioEngineOptions,
  type Cue,
} from '../synth'
import { asAudioContext, FakeAudioContext, FakeVisibility } from './fake-audio'

function setup(options: AudioEngineOptions = {}) {
  const fake = new FakeAudioContext()
  const createContext = vi.fn(() => asAudioContext(fake))
  const engine = createAudioEngine({ createContext, visibility: null, random: () => 0.5, ...options })
  /** Fuentes arrancadas desde ahora. */
  const count = () => {
    const before = fake.started.length
    return () => fake.started.length - before
  }
  return { fake, createContext, engine, count }
}

const CUES: readonly Cue[] = ['key', 'ui', 'success', 'error', 'boot', 'toggle']

afterEach(() => {
  vi.useRealTimers()
})

describe('createAudioEngine', () => {
  it('sin Web Audio es un no-op: nada lanza y unlock resuelve', async () => {
    expect(typeof globalThis.AudioContext).toBe('undefined')
    const engine = createAudioEngine()
    expect(() => {
      engine.setEnabled(false)
      engine.setEnabled(true)
      engine.setAmbient('alarm')
      engine.play('key')
    }).not.toThrow()
    await expect(engine.unlock()).resolves.toBeUndefined()
    expect(engine.isUnlocked()).toBe(false)
    expect(() => {
      engine.dispose()
    }).not.toThrow()
  })

  it('una fábrica que devuelve null o lanza también es un no-op', async () => {
    const factories = [
      () => null,
      () => {
        throw new Error('sin audio')
      },
    ]
    for (const createContext of factories) {
      const engine = createAudioEngine({ createContext, visibility: null })
      await expect(engine.unlock()).resolves.toBeUndefined()
      expect(() => {
        engine.play('success')
      }).not.toThrow()
      expect(engine.isUnlocked()).toBe(false)
    }
  })

  it('no crea el contexto antes de unlock (autoplay); unlock lo crea una vez y entra la sala', async () => {
    const { fake, createContext, engine } = setup()
    engine.play('ui')
    engine.setAmbient('alarm')
    engine.setAmbient('room')
    expect(createContext).not.toHaveBeenCalled()

    await engine.unlock()
    expect(createContext).toHaveBeenCalledTimes(1)
    expect(fake.state).toBe('running')
    expect(engine.isUnlocked()).toBe(true)
    expect(fake.gains[0]?.gain.value).toBe(MASTER_GAIN)
    // Bus del ambiente: parte de 0 y sube con un fundido.
    expect(fake.gains[1]?.gain.targets.at(-1)).toBe(1)
    expect(fake.looping).toHaveLength(1)

    await engine.unlock()
    expect(createContext).toHaveBeenCalledTimes(1)
    expect(fake.looping).toHaveLength(1)
  })

  it('cada señal arranca sus fuentes después de unlock', async () => {
    for (const cue of CUES) {
      const { engine, count } = setup()
      await engine.unlock()
      const started = count()
      engine.play(cue)
      expect(started(), cue).toBeGreaterThan(0)
    }
  })

  it('setEnabled(false) silencia: las señales no suenan, el ambiente sale y el contexto se suspende', async () => {
    vi.useFakeTimers()
    const { fake, engine, count } = setup()
    await engine.unlock()

    engine.setEnabled(false)
    const started = count()
    fake.currentTime = 5
    for (const cue of CUES) engine.play(cue)
    expect(started()).toBe(0)
    expect(fake.gains[1]?.gain.targets.at(-1)).toBe(0)

    vi.advanceTimersByTime(2000)
    expect(fake.state).toBe('suspended')
    expect(fake.looping).toHaveLength(0)

    engine.setEnabled(true)
    await Promise.resolve()
    expect(fake.state).toBe('running')
    expect(fake.looping).toHaveLength(1)
    engine.play('ui')
    expect(started()).toBeGreaterThan(0)
  })

  it('apagado antes del gesto: unlock crea el contexto pero no suena nada', async () => {
    const { fake, engine, count } = setup()
    engine.setEnabled(false)
    await engine.unlock()
    expect(fake.state).toBe('suspended')
    expect(fake.looping).toHaveLength(0)
    const started = count()
    engine.play('toggle')
    expect(started()).toBe(0)
  })

  it('limita las señales: key a 20 por segundo como mucho', async () => {
    const { fake, engine, count } = setup()
    await engine.unlock()
    fake.currentTime = 1
    let started = count()
    for (let i = 0; i < 30; i++) engine.play('key')
    const perKey = started()
    expect(perKey).toBe(2) // clic de ruido + golpe grave

    fake.currentTime = 1.03
    engine.play('key')
    expect(started()).toBe(perKey)
    fake.currentTime = 1.06
    engine.play('key')
    expect(started()).toBe(perKey * 2)

    // Un segundo de teclas cada 1 ms.
    started = count()
    for (let i = 0; i < 1000; i++) {
      fake.currentTime = 2 + i / 1000
      engine.play('key')
    }
    const keys = started() / perKey
    expect(keys).toBeLessThanOrEqual(20)
    expect(keys).toBeGreaterThanOrEqual(15)
  })

  it('limita las señales: success y error suenan de a una', async () => {
    const { fake, engine, count } = setup()
    await engine.unlock()
    fake.currentTime = 10
    const started = count()
    engine.play('success')
    const perSuccess = started()
    engine.play('success')
    engine.play('success')
    expect(started()).toBe(perSuccess)

    fake.currentTime = 10.4
    engine.play('success')
    expect(started()).toBe(perSuccess)
    engine.play('error')
    const perError = started() - perSuccess
    expect(perError).toBeGreaterThan(0)
    engine.play('error')
    expect(started()).toBe(perSuccess + perError)

    fake.currentTime = 10.9
    engine.play('success')
    expect(started()).toBe(perSuccess * 2 + perError)
  })

  it('alarma: un bip doble cada 2,5 s, con tope; una caída nueva vuelve a avisar', async () => {
    vi.useFakeTimers()
    const { engine, fake, count } = setup()
    await engine.unlock()
    engine.setAmbient('alarm')
    let started = count()

    vi.advanceTimersByTime(ALARM_EVERY_MS - 1)
    expect(started()).toBe(0)
    vi.advanceTimersByTime(1)
    expect(started()).toBe(2)
    vi.advanceTimersByTime(ALARM_EVERY_MS * 40)
    expect(started()).toBe(ALARM_MAX_BEEPS * 2)
    // La sala sigue sonando debajo.
    expect(fake.looping).toHaveLength(1)

    engine.setAmbient('room')
    engine.setAmbient('alarm')
    started = count()
    vi.advanceTimersByTime(ALARM_EVERY_MS)
    expect(started()).toBe(2)

    engine.setEnabled(false)
    vi.advanceTimersByTime(ALARM_EVERY_MS * 3)
    expect(started()).toBe(2)
  })

  it('ambiente off: la sala sale y las señales siguen sonando', async () => {
    vi.useFakeTimers()
    const { engine, fake, count } = setup()
    await engine.unlock()
    engine.setAmbient('off')
    expect(fake.gains[1]?.gain.targets.at(-1)).toBe(0)
    vi.advanceTimersByTime(2000)
    expect(fake.looping).toHaveLength(0)
    expect(fake.state).toBe('running')
    const started = count()
    engine.play('ui')
    expect(started()).toBeGreaterThan(0)
  })

  it('pestaña oculta: suspende el contexto y no suena nada; al volver, reanuda', async () => {
    const visibility = new FakeVisibility()
    const { engine, fake, count } = setup({ visibility })
    await engine.unlock()

    visibility.set('hidden')
    expect(fake.state).toBe('suspended')
    const started = count()
    engine.play('ui')
    expect(started()).toBe(0)

    visibility.set('visible')
    await Promise.resolve()
    expect(fake.state).toBe('running')
    engine.play('ui')
    expect(started()).toBeGreaterThan(0)
  })

  it('dispose cierra el contexto y deja todo en no-op', async () => {
    const visibility = new FakeVisibility()
    const { engine, fake, createContext, count } = setup({ visibility })
    await engine.unlock()
    engine.dispose()
    expect(fake.state).toBe('closed')
    expect(engine.isUnlocked()).toBe(false)

    const started = count()
    engine.play('key')
    engine.setAmbient('alarm')
    visibility.set('hidden')
    visibility.set('visible')
    await engine.unlock()
    expect(createContext).toHaveBeenCalledTimes(1)
    expect(started()).toBe(0)
    expect(fake.resumes).toBe(1)
  })
})
