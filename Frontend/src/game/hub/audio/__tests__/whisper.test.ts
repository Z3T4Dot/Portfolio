// Dirección del hub de 2026-10-19: el PJ susurra lo que le falta (speech.ts). Primero el clip
// pre-renderizado (descarga perezosa, decodificación, ganancia, sin cama de respiración, caché, plazo,
// huella del texto, descarga anticipada antes del gesto); si no, la voz del sistema elegida por calidad
// e idioma, con los parámetros de voz baja; sin voz, murmullo. Ambiente que baja y vuelve, espera antes
// del gesto (solo la última, 8 s), apagado = silencio, una línea nueva corta la anterior, pestaña oculta.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { SPEECH } from '../../speech'
import { textHash } from '../clip-key'
import { createAudioEngine } from '../synth'
import { VOICE_CLIPS } from '../voice-manifest'
import {
  BABBLE_MAX_S,
  BABBLE_MIN_S,
  babblePlan,
  CLIP_GAIN,
  clipUrl,
  DUCK_LEVEL,
  LOAD_TIMEOUT_MS,
  PENDING_MS,
  pickVoice,
  PREFETCH_IDLE_MS,
  voiceTier,
  WHISPER,
} from '../whisper'
import {
  asAudioContext,
  asSpeech,
  FakeAudioContext,
  FakeGain,
  FakeSpeech,
  fakeUtterance,
  FakeVisibility,
  FakeVoice,
} from './fake-audio'

type LoadClip = (url: string) => Promise<ArrayBuffer>

interface SetupOptions {
  voices?: FakeVoice[]
  withSpeech?: boolean
  withAudio?: boolean
  visibility?: FakeVisibility | null
  /** Descarga de clips. Por defecto ninguna: la mayoría de estas pruebas son de la voz del sistema. */
  loadClip?: LoadClip | null
}

function setup({
  voices = [new FakeVoice('en-US'), new FakeVoice('es-ES')],
  withSpeech = true,
  withAudio = true,
  visibility = null,
  loadClip = null,
}: SetupOptions = {}) {
  const fake = new FakeAudioContext()
  const speech = new FakeSpeech(voices)
  const engine = createAudioEngine({
    createContext: () => (withAudio ? asAudioContext(fake) : null),
    visibility,
    random: () => 0.5,
    speech: withSpeech ? asSpeech(speech) : null,
    createUtterance: fakeUtterance,
    loadClip,
  })
  /** Último nivel pedido al nodo que baja el ambiente (maestro, ambiente, duck: el tercero). */
  const duck = () => fake.gains[2]?.gain.targets.at(-1)
  return { fake, speech, engine, duck }
}

/** Anota cuándo resuelve una promesa. */
function track(promise: Promise<void>) {
  const state = { done: false }
  void promise.then(() => {
    state.done = true
  })
  return state
}

const tick = async () => {
  await Promise.resolve()
  await Promise.resolve()
}

/** Deja correr la descarga y la decodificación (varias promesas encadenadas). */
const settle = async () => {
  for (let i = 0; i < 20; i++) await Promise.resolve()
}

const PC_OS_ES = SPEECH['pc-os'].es
const PC_OS_ES_URL = `/voice/${VOICE_CLIPS['pc-os']?.es?.file ?? ''}`
const WIFI_ES_URL = `/voice/${VOICE_CLIPS.wifi?.es?.file ?? ''}`

/** Descargas de prueba: por defecto, bytes que el doble decodifica como 2 s (8000 por segundo). */
const clipLoader = (result: () => Promise<ArrayBuffer> = () => Promise.resolve(new ArrayBuffer(16000))) =>
  vi.fn<LoadClip>(() => result())

/** Descargas que se entregan a mano, por URL. */
function deferredLoader() {
  const deliveries = new Map<string, (bytes: ArrayBuffer) => void>()
  const loadClip = vi.fn<LoadClip>(
    (url) =>
      new Promise<ArrayBuffer>((resolve) => {
        deliveries.set(url, resolve)
      }),
  )
  const deliver = (url: string) => deliveries.get(url)?.(new ArrayBuffer(16000))
  return { loadClip, deliver }
}

afterEach(() => {
  vi.useRealTimers()
})

describe('pickVoice', () => {
  it('es: primero las locales; entre ellas es-ES, es-MX, es-US y después cualquier otra en español', () => {
    const voices = [
      new FakeVoice('en-US'),
      new FakeVoice('es-ES', false),
      new FakeVoice('es-AR'),
      new FakeVoice('es-MX'),
      new FakeVoice('eu-ES'),
    ]
    expect(pickVoice(voices, 'es')?.lang).toBe('es-MX')
    expect(pickVoice([new FakeVoice('es-US', false), new FakeVoice('es-ES', false)], 'es')?.lang).toBe('es-ES')
    expect(pickVoice([new FakeVoice('es-AR'), new FakeVoice('es-US', false)], 'es')?.lang).toBe('es-AR')
    expect(pickVoice([new FakeVoice('es-MX'), new FakeVoice('es_ES')], 'es')?.lang).toBe('es_ES')
  })

  it('en: cualquier en-*, locales primero; sin voz del idioma, null', () => {
    const voices = [new FakeVoice('es-ES'), new FakeVoice('en-US', false), new FakeVoice('en-AU')]
    expect(pickVoice(voices, 'en')?.lang).toBe('en-AU')
    expect(pickVoice([new FakeVoice('es-ES')], 'en')).toBeNull()
    expect(pickVoice([], 'es')).toBeNull()
  })

  it('la calidad va primero: una neuronal remota antes que la SAPI local; eSpeak y las de fantasía al final', () => {
    const sapi = new FakeVoice('es-MX', true, 'Microsoft Sabina - Spanish (Mexico)')
    const edge = new FakeVoice('es-MX', false, 'Microsoft Dalia Online (Natural) - Spanish (Mexico)')
    const espeak = new FakeVoice('es-ES', true, 'eSpeak Spanish')
    expect(pickVoice([sapi, espeak, edge], 'es')).toBe(edge)
    expect(pickVoice([espeak, sapi], 'es')).toBe(sapi)

    const zira = new FakeVoice('en-US', true, 'Microsoft Zira - English (United States)')
    const google = new FakeVoice('en-US', false, 'Google US English')
    expect(pickVoice([zira, google], 'en')).toBe(google)

    const novelty = new FakeVoice('en-US', true, 'Whisper')
    const enhanced = new FakeVoice('en-GB', true, 'Daniel (Enhanced)')
    expect(pickVoice([novelty, enhanced], 'en')).toBe(enhanced)
    expect(pickVoice([novelty], 'en')).toBe(novelty) // la única: mejor que el murmullo
  })
})

describe('voiceTier', () => {
  it('0 neuronal, 1 común, 2 robótica, 3 de fantasía', () => {
    for (const name of [
      'Microsoft Dalia Online (Natural) - Spanish (Mexico)',
      'Microsoft Aria (Natural)',
      'Google español',
      'Mónica (Premium)',
      'Samantha (Enhanced)',
      'es-us-x-esd-network',
      'Neural voice',
    ]) {
      expect(voiceTier(name)).toBe(0)
    }
    for (const name of ['Microsoft Helena - Spanish (Spain)', 'Paulina', 'es-ES']) expect(voiceTier(name)).toBe(1)
    for (const name of ['eSpeak Spanish', 'espeak-ng', 'Microsoft Sabina Desktop - Spanish (Mexico)', 'Pico TTS']) {
      expect(voiceTier(name)).toBe(2)
    }
    for (const name of ['Whisper', 'Zarvox', 'Bad News', 'Bells']) expect(voiceTier(name)).toBe(3)
  })
})

describe('clipUrl', () => {
  it('el clip del manifiesto si dice el texto actual de speech.ts; si no, null', () => {
    const hash = textHash(PC_OS_ES)
    expect(clipUrl('pc-os', 'es', { 'pc-os': { es: { file: 'a.mp3', textHash: hash } } })).toBe('/voice/a.mp3')
    expect(clipUrl('pc-os', 'es', { 'pc-os': { es: { file: 'a.mp3', textHash: '00000000' } } })).toBeNull()
    expect(clipUrl('pc-os', 'en', { 'pc-os': { es: { file: 'a.mp3', textHash: hash } } })).toBeNull()
    expect(clipUrl('wifi', 'es', {})).toBeNull()
    expect(clipUrl('pc-os', 'es')).toBe(PC_OS_ES_URL)
  })
})

describe('babblePlan', () => {
  it('una sílaba cada ~3 letras, en 2,5–4 s', () => {
    for (const text of Object.values(SPEECH).flatMap((line) => [line.es, line.en])) {
      const plan = babblePlan(text, () => 0.5)
      expect(plan.syllables).toHaveLength(Math.max(4, Math.round(Array.from(text).length / 3)))
      expect(plan.total).toBeGreaterThanOrEqual(BABBLE_MIN_S)
      expect(plan.total).toBeLessThanOrEqual(BABBLE_MAX_S)
      const last = plan.syllables.at(-1)
      expect((last?.at ?? 0) + (last?.duration ?? 0)).toBeLessThanOrEqual(plan.total + 0.1)
    }
    expect(babblePlan('hola', () => 0.5)).toMatchObject({ total: BABBLE_MIN_S })
  })
})

describe('say', () => {
  it('con voz: baja, lenta y grave, en el idioma pedido, con respiración debajo y el ambiente bajo', async () => {
    const { fake, speech, engine, duck } = setup()
    await engine.unlock()
    const done = track(engine.say('pc-os', 'es'))

    const utterance = speech.spoken.at(-1)
    expect(utterance?.text).toBe(PC_OS_ES)
    expect(utterance?.voice?.lang).toBe('es-ES')
    expect(utterance?.lang).toBe('es-ES')
    expect(utterance).toMatchObject({ volume: WHISPER.volume, rate: WHISPER.rate, pitch: WHISPER.pitch })
    expect(WHISPER).toEqual({ volume: 0.45, rate: 0.85, pitch: 0.8 })
    expect(duck()).toBe(DUCK_LEVEL)
    expect(fake.looping).toHaveLength(2) // la sala y la respiración

    speech.end()
    await tick()
    expect(done.done).toBe(true)
    expect(duck()).toBe(1)
    expect(fake.looping).toHaveLength(1)

    void engine.say('pc-os', 'en')
    expect(speech.spoken.at(-1)?.text).toBe(SPEECH['pc-os'].en)
    expect(speech.spoken.at(-1)?.voice?.lang).toBe('en-US')
  })

  it('sin voz para el idioma: murmullo de sílabas de ruido de 2,5–4 s, con el ambiente bajo', async () => {
    vi.useFakeTimers()
    const { fake, speech, engine, duck } = setup({ voices: [new FakeVoice('en-US')] })
    await engine.unlock()
    const before = fake.started.length
    const done = track(engine.say('pc-os', 'es'))

    expect(speech.spoken).toHaveLength(0)
    const syllables = babblePlan(PC_OS_ES, () => 0.5).syllables.length
    expect(fake.started.length - before).toBe(syllables + 2) // sílabas + respiración (ruido y vaivén)
    expect(duck()).toBe(DUCK_LEVEL)

    await vi.advanceTimersByTimeAsync(BABBLE_MIN_S * 1000 - 100)
    expect(done.done).toBe(false)
    await vi.advanceTimersByTimeAsync((BABBLE_MAX_S - BABBLE_MIN_S) * 1000 + 500)
    expect(done.done).toBe(true)
    expect(duck()).toBe(1)
  })

  it('sin speechSynthesis también murmura; sin voz ni Web Audio resuelve sin lanzar', async () => {
    const { fake, engine } = setup({ withSpeech: false })
    await engine.unlock()
    const before = fake.started.length
    void engine.say('wifi', 'en')
    expect(fake.started.length).toBeGreaterThan(before)

    const silent = createAudioEngine({ createContext: () => null, speech: null, visibility: null })
    await silent.unlock()
    await expect(silent.say('pc-os', 'es')).resolves.toBeUndefined()
  })

  it('sin Web Audio pero con voz: habla igual', async () => {
    const { speech, engine } = setup({ withAudio: false })
    await engine.unlock()
    void engine.say('server-os', 'es')
    expect(speech.spoken.at(-1)?.text).toBe(SPEECH['server-os'].es)
  })

  it('antes del primer gesto espera solo la última línea y la dice al desbloquear', async () => {
    const { speech, engine } = setup()
    const first = track(engine.say('pc-os', 'es'))
    const second = track(engine.say('wifi', 'es'))
    await tick()
    expect(first.done).toBe(true)
    expect(second.done).toBe(false)
    expect(speech.spoken).toHaveLength(0)

    await engine.unlock()
    expect(speech.spoken.map((utterance) => utterance.text)).toEqual([SPEECH.wifi.es])
    speech.end()
    await tick()
    expect(second.done).toBe(true)
  })

  it('si el gesto llega antes de 8 s suena; si llega después, la línea se descarta', async () => {
    vi.useFakeTimers()
    const late = setup()
    const dropped = track(late.engine.say('pc-os', 'es'))
    await vi.advanceTimersByTimeAsync(PENDING_MS + 1)
    expect(dropped.done).toBe(true)
    await late.engine.unlock()
    expect(late.speech.spoken).toHaveLength(0)

    const early = setup()
    void early.engine.say('pc-os', 'es')
    await vi.advanceTimersByTimeAsync(PENDING_MS - 1000)
    await early.engine.unlock()
    expect(early.speech.spoken).toHaveLength(1)
  })

  it('apagado: silencio y resuelve ya; apagar mientras habla lo corta y olvida lo que esperaba', async () => {
    const { speech, engine, duck } = setup()
    const waiting = track(engine.say('wifi', 'es'))
    engine.setEnabled(false)
    await tick()
    expect(waiting.done).toBe(true)

    await engine.unlock()
    const silent = track(engine.say('pc-os', 'es'))
    await tick()
    expect(silent.done).toBe(true)
    expect(speech.spoken).toHaveLength(0)

    engine.setEnabled(true)
    const talking = track(engine.say('pc-os', 'es'))
    expect(speech.spoken).toHaveLength(1)
    engine.setEnabled(false)
    await tick()
    expect(talking.done).toBe(true)
    expect(speech.cancels).toBeGreaterThan(0)
    expect(duck()).toBe(1)
  })

  it('la misma línea mientras suena no vuelve a empezar; una nueva corta la anterior', async () => {
    const { speech, engine, duck } = setup()
    await engine.unlock()
    const first = engine.say('pc-os', 'es')
    expect(engine.say('pc-os', 'es')).toBe(first)
    expect(speech.spoken).toHaveLength(1)

    const firstDone = track(first)
    const second = track(engine.say('wifi', 'es'))
    await tick()
    expect(speech.cancels).toBeGreaterThan(0)
    expect(firstDone.done).toBe(true)
    expect(second.done).toBe(false)
    expect(speech.spoken.map((utterance) => utterance.text)).toEqual([PC_OS_ES, SPEECH.wifi.es])
    expect(duck()).toBe(DUCK_LEVEL)
  })

  it('pestaña oculta: corta la línea y no dice nuevas', async () => {
    const visibility = new FakeVisibility()
    const { speech, engine, duck } = setup({ visibility })
    await engine.unlock()
    const talking = track(engine.say('pc-os', 'es'))
    visibility.set('hidden')
    await tick()
    expect(talking.done).toBe(true)
    expect(speech.cancels).toBeGreaterThan(0)
    expect(duck()).toBe(1)
    await expect(engine.say('wifi', 'es')).resolves.toBeUndefined()
    expect(speech.spoken).toHaveLength(1)
  })

  it('el navegador no lo permitió (not-allowed): vuelve a esperar y suena en el próximo gesto', async () => {
    const { speech, engine } = setup()
    await engine.unlock()
    const line = track(engine.say('pc-os', 'es'))
    speech.fail('not-allowed')
    await tick()
    expect(line.done).toBe(false)
    await engine.unlock()
    expect(speech.spoken).toHaveLength(2)
  })

  it('la voz falla: murmullo en su lugar', async () => {
    const { fake, speech, engine } = setup()
    await engine.unlock()
    void engine.say('pc-os', 'es')
    const before = fake.started.length
    speech.fail('synthesis-failed')
    expect(fake.started.length).toBeGreaterThan(before)
  })

  it('dispose corta lo que suena', async () => {
    const { engine } = setup()
    await engine.unlock()
    const talking = track(engine.say('pc-os', 'es'))
    engine.dispose()
    await tick()
    expect(talking.done).toBe(true)
    await expect(engine.say('wifi', 'es')).resolves.toBeUndefined()
  })
})

describe('say con clip', () => {
  it('descarga el clip, lo decodifica y lo reproduce por el maestro con el ambiente bajo, sin voz ni respiración', async () => {
    const loadClip = clipLoader()
    const { fake, speech, engine, duck } = setup({ loadClip })
    await engine.unlock()
    const done = track(engine.say('pc-os', 'es'))
    expect(duck()).toBe(DUCK_LEVEL)
    await settle()

    expect(loadClip.mock.calls).toEqual([[PC_OS_ES_URL]])
    expect(fake.decoded).toHaveLength(1)
    const [clip] = fake.clips
    expect(clip?.buffer?.duration).toBe(2)
    const level = clip?.outputs[0]
    expect(level).toBeInstanceOf(FakeGain)
    expect(level instanceof FakeGain && level.gain.value).toBe(CLIP_GAIN)
    expect(level instanceof FakeGain && level.outputs[0]).toBe(fake.gains[0]) // el maestro
    expect(speech.spoken).toHaveLength(0)
    expect(fake.looping).toHaveLength(1) // solo la sala: el aire ya está en el clip

    clip?.onended?.()
    await tick()
    expect(done.done).toBe(true)
    expect(duck()).toBe(1)
  })

  it('la misma línea mientras carga no vuelve a empezar; un clip ya decodificado no se vuelve a descargar', async () => {
    const loadClip = clipLoader()
    const { fake, engine } = setup({ loadClip })
    await engine.unlock()
    const first = engine.say('pc-os', 'es')
    expect(engine.say('pc-os', 'es')).toBe(first)
    await settle()
    fake.clips[0]?.onended?.()
    await settle()

    void engine.say('wifi', 'es')
    await settle()
    fake.clips[1]?.onended?.()
    await settle()
    void engine.say('pc-os', 'es')
    await settle()
    expect(loadClip.mock.calls).toEqual([[PC_OS_ES_URL], [WIFI_ES_URL]])
    expect(fake.decoded).toHaveLength(2)
    expect(fake.clips).toHaveLength(3)
  })

  it('si falla la descarga o la decodificación habla la voz del sistema; la próxima vez lo vuelve a intentar', async () => {
    const offline = clipLoader(() => Promise.reject(new Error('offline')))
    const failing = setup({ loadClip: offline })
    await failing.engine.unlock()
    void failing.engine.say('pc-os', 'es')
    await settle()
    expect(failing.speech.spoken.map((utterance) => utterance.text)).toEqual([PC_OS_ES])
    expect(failing.fake.clips).toHaveLength(0)
    expect(failing.fake.looping).toHaveLength(2) // la sala y la respiración de la voz del sistema
    failing.speech.end()
    await settle()
    void failing.engine.say('pc-os', 'es')
    await settle()
    expect(offline).toHaveBeenCalledTimes(2)

    const broken = setup({ loadClip: clipLoader(() => Promise.resolve(new ArrayBuffer(0))) })
    await broken.engine.unlock()
    void broken.engine.say('pc-os', 'es')
    await settle()
    expect(broken.fake.decoded).toHaveLength(1)
    expect(broken.speech.spoken.at(-1)?.text).toBe(PC_OS_ES)
  })

  it('si tarda más de LOAD_TIMEOUT_MS habla la voz del sistema y el clip que llega tarde no suena', async () => {
    vi.useFakeTimers()
    const { loadClip, deliver } = deferredLoader()
    const { fake, speech, engine } = setup({ loadClip })
    await engine.unlock()
    void engine.say('pc-os', 'es')
    await vi.advanceTimersByTimeAsync(LOAD_TIMEOUT_MS - 100)
    expect(speech.spoken).toHaveLength(0)
    await vi.advanceTimersByTimeAsync(200)
    expect(speech.spoken.at(-1)?.text).toBe(PC_OS_ES)

    deliver(PC_OS_ES_URL)
    await vi.advanceTimersByTimeAsync(0)
    expect(fake.decoded).toHaveLength(1) // queda decodificado para la próxima…
    expect(fake.clips).toHaveLength(0) // …pero ahora no suena encima de la voz
  })

  it('una línea nueva mientras carga corta la anterior; el clip viejo que llega no suena', async () => {
    const { loadClip, deliver } = deferredLoader()
    const { fake, engine } = setup({ loadClip })
    await engine.unlock()
    const first = track(engine.say('pc-os', 'es'))
    const second = track(engine.say('wifi', 'es'))
    await settle()
    expect(first.done).toBe(true)

    deliver(PC_OS_ES_URL)
    await settle()
    expect(fake.clips).toHaveLength(0)
    deliver(WIFI_ES_URL)
    await settle()
    expect(fake.clips).toHaveLength(1)
    expect(second.done).toBe(false)
  })

  it('antes del gesto, el clip de la línea que espera se descarga cuando la página queda ociosa', async () => {
    vi.useFakeTimers()
    const loadClip = clipLoader()
    const { fake, engine } = setup({ loadClip })
    void engine.say('pc-os', 'es')
    expect(loadClip).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(PREFETCH_IDLE_MS)
    expect(loadClip).toHaveBeenCalledTimes(1)
    expect(fake.decoded).toHaveLength(0) // sin contexto todavía: solo los bytes

    await engine.unlock()
    await vi.advanceTimersByTimeAsync(0)
    expect(loadClip).toHaveBeenCalledTimes(1)
    expect(fake.clips).toHaveLength(1)
  })

  it('apagado no descarga nada, ni lo que esperaba el gesto', async () => {
    vi.useFakeTimers()
    const loadClip = clipLoader()
    const { engine } = setup({ loadClip })
    void engine.say('pc-os', 'es')
    engine.setEnabled(false)
    await vi.advanceTimersByTimeAsync(PREFETCH_IDLE_MS)
    await expect(engine.say('wifi', 'es')).resolves.toBeUndefined()
    expect(loadClip).not.toHaveBeenCalled()
  })

  it('apagar mientras suena lo corta', async () => {
    const { fake, engine, duck } = setup({ loadClip: clipLoader() })
    await engine.unlock()
    const talking = track(engine.say('pc-os', 'es'))
    await settle()
    engine.setEnabled(false)
    await tick()
    expect(talking.done).toBe(true)
    expect(fake.clips[0]?.stopped).toBe(true)
    expect(duck()).toBe(1)
  })

  it('si el contexto no arrancó cuando el clip estuvo listo, vuelve a esperar y suena con el próximo gesto', async () => {
    const { fake, engine } = setup({ loadClip: clipLoader() })
    await engine.unlock()
    fake.state = 'suspended' // el gesto no alcanzó
    const line = track(engine.say('pc-os', 'es'))
    await settle()
    expect(fake.clips).toHaveLength(0)
    expect(line.done).toBe(false)

    await engine.unlock()
    await settle()
    expect(fake.clips).toHaveLength(1)
  })

  it('sin Web Audio no hay clip: habla la voz del sistema', async () => {
    const loadClip = clipLoader()
    const { speech, engine } = setup({ withAudio: false, loadClip })
    await engine.unlock()
    void engine.say('pc-os', 'es')
    expect(speech.spoken.at(-1)?.text).toBe(PC_OS_ES)
    expect(loadClip).not.toHaveBeenCalled()
  })
})
