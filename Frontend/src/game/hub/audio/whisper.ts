// Dirección del hub de 2026-10-19: el PJ habla en voz baja, "como susurrando", cuando le falta algo
// (líneas en src/game/hub/speech.ts). Reemplaza a 09 G12 ("sin sonido en V1") por pedido del dueño,
// como el resto de audio/. Esta pieza decide cómo suena una línea; el motor (synth.ts) le presta el
// contexto de audio, el permiso (sonido encendido, pestaña visible, gesto) y el ambiente que se baja.
//
// - Primero, el clip pre-renderizado de la línea ("la voz del PJ es genérica: una lo más humana
//   posible"): Kokoro-82M, susurro con un poco de voz, en public/voice/ (scripts/voice/README.md). Se
//   descarga recién cuando la línea está por decirse (si espera el primer gesto, cuando la página queda
//   ociosa), se decodifica con Web Audio y suena por el mismo maestro que el resto. Sin cama de
//   respiración: el aire ya está en el clip. Un clip cuya huella no coincide con el texto actual de
//   speech.ts no suena (el texto cambió y nadie regeneró los clips).
// - Sin clip (o si falla la descarga o la decodificación, o tarda más de LOAD_TIMEOUT_MS): la voz del
//   sistema (speechSynthesis), elegida por calidad (Natural, Neural, Online, Premium, Enhanced, Google
//   primero; eSpeak, SAPI "Desktop" y voces de fantasía al final), baja, lenta y grave para que suene a
//   voz baja, con una cama de respiración debajo (ruido por un pasabanda con un vaivén lento).
// - Sin voz: un murmullo sintetizado, sílabas de ruido por 2–3 filtros tipo formante que cambian en
//   cada sílaba; ~1 sílaba cada 3 letras, entre 2,5 y 4 s.
// - Mientras habla, el ambiente baja ~60 % y después vuelve suave ("cuando entres al PC vuelve el
//   sonido").
// - Autoplay: antes del primer gesto solo espera la última línea pedida, hasta PENDING_MS; si el gesto
//   llega tarde, se descarta (el globo de la escena se ve igual). Nunca se pisan dos líneas: una nueva
//   corta la anterior; la misma línea mientras suena (o mientras carga su clip) no vuelve a empezar.
// - Nada lanza: sin speechSynthesis ni Web Audio, `say` resuelve y listo.
import { tr, type Locale } from '../../core/types'
import { SPEECH, type SpeechLine } from '../speech'
import { textHash } from './clip-key'
import { VOICE_CLIPS, type VoiceClip } from './voice-manifest'

/** Parámetros de la voz del sistema: baja, lenta y un poco grave (suena a voz baja, no a anuncio). */
export const WHISPER = { volume: 0.45, rate: 0.85, pitch: 0.8 } as const
/** Nivel del ambiente mientras el PJ habla (baja ~60 %). */
export const DUCK_LEVEL = 0.4
/** Una línea pedida antes del primer gesto espera esto; después se descarta. */
export const PENDING_MS = 8000
export const BABBLE_MIN_S = 2.5
export const BABBLE_MAX_S = 4
/**
 * Ganancia del clip sobre el maestro (0,25 en synth.ts): los clips vienen a -20 LUFS, así que salen a
 * ~-24 LUFS, cerca de la voz del sistema a volumen 0,45, con picos bajo -7 dBFS.
 */
export const CLIP_GAIN = 2.5
/** Si el clip no está listo (descarga y decodificación) en este tiempo, habla la voz del sistema. */
export const LOAD_TIMEOUT_MS = 3000
/** Una línea que espera el gesto descarga su clip cuando la página queda ociosa (o a lo sumo esto). */
export const PREFETCH_IDLE_MS = 2000
/** Dónde se sirven los clips (public/voice/). */
export const VOICE_BASE = `${import.meta.env.BASE_URL}voice/`

type Clips = Readonly<Record<string, Readonly<Record<string, VoiceClip>>>>

/** La URL del clip de la línea si existe y dice el texto actual de speech.ts; si no, null. */
export function clipUrl(line: SpeechLine, locale: Locale, clips: Clips = VOICE_CLIPS): string | null {
  const clip = clips[line]?.[locale]
  if (clip?.textHash !== textHash(tr(SPEECH[line], locale))) return null
  return `${VOICE_BASE}${clip.file}`
}

/** Lo que se mira de una voz del sistema. */
export interface VoiceInfo {
  readonly name: string
  readonly lang: string
  readonly localService: boolean
}

/** Variantes preferidas por idioma, en orden; cualquier otra del mismo idioma va después. */
const PREFERRED: Readonly<Record<Locale, readonly string[]>> = {
  es: ['es-es', 'es-mx', 'es-us'],
  en: ['en-us', 'en-gb'],
}

/** Voces neuronales o de calidad alta, por el nombre (Edge, Chrome, Apple, Android). */
const NATURAL = /natural|neural|online|premium|enhanced|google|network/i
/** Motores viejos de formantes o de concatenación (eSpeak, SAPI "Desktop", Pico, MBROLA). */
const ROBOTIC = /e-?speak|\bsapi\b|desktop|compact|\bpico\b|mbrola/i
/** Voces de fantasía de macOS: nunca para el PJ ("Whisper" también: es un efecto, no una voz). */
const NOVELTY =
  /^(albert|bad news|bahh|bells|boing|bubbles|cellos|deranged|good news|hysterical|jester|organ|pipe organ|superstar|trinoids|whisper|wobble|zarvox)\b/i

/** Calidad de una voz del sistema por su nombre: 0 neuronal, 1 común, 2 robótica, 3 de fantasía. */
export function voiceTier(name: string): number {
  if (NOVELTY.test(name)) return 3
  if (ROBOTIC.test(name)) return 2
  if (NATURAL.test(name)) return 0
  return 1
}

/**
 * La voz para el idioma, o null. Primero la calidad (voiceTier: en Edge "Microsoft Dalia Online
 * (Natural)" antes que la SAPI de Windows); a igual calidad, las locales (no dependen de la red ni cortan
 * a los 15 s como algunas remotas de Chrome); entre ellas, la variante preferida (es-ES, es-MX, es-US;
 * en-US, en-GB) y después cualquier otra del idioma. Acepta `es_ES` (Android).
 */
export function pickVoice<V extends VoiceInfo>(voices: readonly V[], locale: Locale): V | null {
  const preferred = PREFERRED[locale]
  let best: V | null = null
  let bestScore = Infinity
  for (const voice of voices) {
    const lang = voice.lang.replace('_', '-').toLowerCase()
    if (lang !== locale && !lang.startsWith(`${locale}-`)) continue
    const index = preferred.indexOf(lang)
    const rank = index === -1 ? preferred.length : index
    const score = voiceTier(voice.name) * 100 + (voice.localService ? 0 : 10) + rank
    if (score < bestScore) {
      best = voice
      bestScore = score
    }
  }
  return best
}

export interface Syllable {
  /** Segundos desde el comienzo. */
  at: number
  duration: number
}

export interface BabblePlan {
  syllables: readonly Syllable[]
  /** Duración total, en segundos. */
  total: number
}

const PAUSE = /[,.;:…!?]/u

/**
 * El murmullo de una línea: una sílaba cada ~3 letras, repartidas en 2,5–4 s con un poco de azar. La
 * sílaba que cae antes de una coma o de unos puntos suspensivos es más corta y deja aire después.
 */
export function babblePlan(text: string, random: () => number): BabblePlan {
  const letters = Array.from(text.trim())
  const count = Math.max(4, Math.round(letters.length / 3))
  const total = Math.min(BABBLE_MAX_S, Math.max(BABBLE_MIN_S, count * 0.17))
  const slot = total / count
  const pauses = new Set<number>()
  letters.forEach((letter, i) => {
    if (PAUSE.test(letter)) pauses.add(Math.min(count - 1, Math.floor((i / letters.length) * count)))
  })
  const syllables = Array.from({ length: count }, (_, k) => ({
    at: Math.max(0, k * slot + (random() - 0.5) * 0.2 * slot),
    duration: slot * (0.6 + random() * 0.25) * (pauses.has(k) ? 0.5 : 1),
  }))
  return { syllables, total }
}

/** Zonas de los tres primeros formantes (Hz) y cuánto pesa cada uno. */
const FORMANTS: ReadonlyArray<readonly [number, number]> = [
  [300, 850],
  [900, 2300],
  [2400, 3300],
]
const FORMANT_GAIN = [4, 3, 1.5] as const
const BABBLE_PEAK = 0.5
const BREATH_LEVEL = 0.05

/** Sílabas de ruido por 2–3 formantes que cambian de lugar (y se deslizan un poco) en cada una. */
export function babble(
  ctx: BaseAudioContext,
  out: AudioNode,
  noise: AudioBuffer,
  t: number,
  plan: BabblePlan,
  random: () => number,
): AudioBufferSourceNode[] {
  return plan.syllables.map((syllable) => {
    const start = t + syllable.at
    const end = start + syllable.duration
    const envelope = ctx.createGain()
    envelope.gain.value = 0
    envelope.gain.setValueAtTime(0, start)
    envelope.gain.linearRampToValueAtTime(BABBLE_PEAK, start + 0.025)
    envelope.gain.setValueAtTime(BABBLE_PEAK, Math.max(start + 0.025, end - 0.05))
    envelope.gain.linearRampToValueAtTime(0, end)
    envelope.connect(out)

    const source = ctx.createBufferSource()
    source.buffer = noise
    const formants = random() < 0.4 ? 2 : 3
    FORMANTS.slice(0, formants).forEach(([low, high], i) => {
      const band = ctx.createBiquadFilter()
      band.type = 'bandpass'
      band.Q.value = 7
      const center = low + random() * (high - low)
      band.frequency.setValueAtTime(center, start)
      band.frequency.linearRampToValueAtTime(center * (0.92 + random() * 0.16), end)
      const gain = ctx.createGain()
      gain.gain.value = FORMANT_GAIN[i] ?? 1
      source.connect(band).connect(gain).connect(envelope)
    })
    const length = syllable.duration + 0.02
    source.start(start, random() * Math.max(0, noise.duration - length), length)
    return source
  })
}

export interface Breath {
  readonly sources: readonly AudioScheduledSourceNode[]
  /** Sale con un fundido corto y se apaga. */
  stop(): void
}

/** Cama de respiración: ruido por un pasabanda medio, con un vaivén lento de volumen. Muy suave. */
export function breath(ctx: BaseAudioContext, out: AudioNode, noise: AudioBuffer, t: number): Breath {
  const source = ctx.createBufferSource()
  source.buffer = noise
  source.loop = true
  const band = ctx.createBiquadFilter()
  band.type = 'bandpass'
  band.frequency.value = 1600
  band.Q.value = 0.6
  const level = ctx.createGain()
  level.gain.value = BREATH_LEVEL
  const sway = ctx.createOscillator()
  sway.type = 'sine'
  sway.frequency.value = 0.7
  const depth = ctx.createGain()
  depth.gain.value = BREATH_LEVEL * 0.6
  sway.connect(depth).connect(level.gain)
  const envelope = ctx.createGain()
  envelope.gain.value = 0
  envelope.gain.setTargetAtTime(1, t, 0.08)
  source.connect(band).connect(level).connect(envelope).connect(out)
  source.start(t)
  sway.start(t)
  source.onended = () => {
    envelope.disconnect()
  }
  let stopped = false
  return {
    sources: [source, sway],
    stop() {
      if (stopped) return
      stopped = true
      const now = ctx.currentTime
      envelope.gain.setTargetAtTime(0, now, 0.1)
      for (const node of [source, sway]) {
        try {
          node.stop(now + 0.6)
        } catch {
          // ya parada
        }
      }
    },
  }
}

/** Contexto, salida (el maestro, sin el ambiente) y ruido que el motor le presta al susurro. */
export interface WhisperAudio {
  ctx: BaseAudioContext
  out: AudioNode
  noise: AudioBuffer
}

/** Lo que el motor le presta al susurro. */
export interface WhisperHost {
  /** Sonido encendido, pestaña visible y motor vivo. */
  allowed(): boolean
  /** Ya hubo un gesto del visitante (unlock). */
  unlocked(): boolean
  /** null sin Web Audio. */
  audio(): WhisperAudio | null
  /** Baja (true) o devuelve (false) el ambiente. */
  duck(on: boolean): void
  speech(): SpeechSynthesis | null
  createUtterance(text: string): SpeechSynthesisUtterance | null
  /** Descarga un clip (sus bytes). null = sin clips: directo a la voz del sistema. */
  loadClip: ((url: string) => Promise<ArrayBuffer>) | null
  random: () => number
}

export interface Whisper {
  /** Dice la línea. Resuelve al terminar, al cortarse o al descartarse; nunca rechaza. */
  say(line: SpeechLine, locale: Locale): Promise<void>
  /** Al desbloquear: dice la línea en espera, si no venció. */
  flush(): void
  /** Corta lo que suena (pestaña oculta). */
  cancel(): void
  /** Corta lo que suena y olvida lo que esperaba (apagado, dispose). */
  reset(): void
}

interface Entry {
  key: string
  line: SpeechLine
  locale: Locale
  /** Cuándo se pidió (Date.now): la espera vence PENDING_MS después. */
  at: number
  promise: Promise<void>
  resolve: () => void
}

interface Current {
  entry: Entry
  token: number
  text: string
  /** Esperando el clip (descarga y decodificación). */
  loading: boolean
  utterance: SpeechSynthesisUtterance | null
  breath: Breath | null
  sources: readonly AudioScheduledSourceNode[]
  out: AudioNode | null
  timer: ReturnType<typeof setTimeout> | undefined
}

function newEntry(line: SpeechLine, locale: Locale, at: number): Entry {
  let resolve: () => void = () => undefined
  const promise = new Promise<void>((done) => {
    resolve = done
  })
  return { key: `${line}:${locale}`, line, locale, at, promise, resolve }
}

const voicesOf = (speech: SpeechSynthesis): readonly SpeechSynthesisVoice[] => {
  try {
    return speech.getVoices()
  } catch {
    return []
  }
}

// Leer el estado con una función evita que TypeScript lo deje "angostado" entre dos awaits.
const stateOf = (ctx: BaseAudioContext): AudioContextState => ctx.state

/** Corre `run` cuando la página quede ociosa (requestIdleCallback; Safari no lo tiene: un temporizador). */
function whenIdle(run: () => void): void {
  if (typeof globalThis.requestIdleCallback === 'function') {
    globalThis.requestIdleCallback(run, { timeout: PREFETCH_IDLE_MS })
  } else {
    setTimeout(run, PREFETCH_IDLE_MS / 2)
  }
}

/** Tope de una línea con voz por si el navegador nunca avisa que terminó (pasa en Chrome). */
const voiceTimeoutMs = (text: string): number => Math.max(4000, (text.length * 110) / WHISPER.rate) + 3000
/** El clip arranca apenas después de pedirlo (no recorta el ataque). */
const CLIP_LEAD_S = 0.02

export function createWhisper(host: WhisperHost): Whisper {
  let pending: { entry: Entry; timer: ReturnType<typeof setTimeout> } | null = null
  let current: Current | null = null
  let tokens = 0
  let primed = false
  /** Bytes por URL: una descarga compartida; si falla, se olvida y se reintenta la próxima vez. */
  const downloads = new Map<string, Promise<ArrayBuffer | null>>()
  /** Clips ya decodificados (el motor tiene un solo contexto). */
  const decoded = new Map<string, AudioBuffer>()

  // Chrome carga la lista de voces recién después del primer getVoices().
  const prime = (): void => {
    if (primed) return
    primed = true
    const speech = host.speech()
    if (speech) voicesOf(speech)
  }

  function download(url: string): Promise<ArrayBuffer | null> {
    const known = downloads.get(url)
    if (known) return known
    const load = host.loadClip
    const promise = (async () => {
      try {
        return load ? await load(url) : null
      } catch {
        return null
      }
    })()
    downloads.set(url, promise)
    void promise.then((bytes) => {
      if (!bytes) downloads.delete(url)
    })
    return promise
  }

  async function clipBuffer(url: string, ctx: BaseAudioContext): Promise<AudioBuffer | null> {
    const ready = decoded.get(url)
    if (ready) return ready
    const bytes = await download(url)
    if (!bytes) return null
    try {
      // decodeAudioData se queda con los bytes (los "separa"): se le pasa una copia.
      const buffer = await ctx.decodeAudioData(bytes.slice(0))
      decoded.set(url, buffer)
      downloads.delete(url)
      return buffer
    } catch {
      return null
    }
  }

  /** Antes del gesto: el clip de la línea que espera se descarga cuando la página queda ociosa. */
  function prefetch(line: SpeechLine, locale: Locale): void {
    const url = host.loadClip ? clipUrl(line, locale) : null
    if (!url || downloads.has(url) || decoded.has(url)) return
    whenIdle(() => {
      if (host.allowed() && pending?.entry.line === line) void download(url)
    })
  }

  function wait(entry: Entry): void {
    const left = PENDING_MS - (Date.now() - entry.at)
    if (left <= 0) {
      entry.resolve()
      return
    }
    const waiting = {
      entry,
      timer: setTimeout(() => {
        if (pending === waiting) dropPending()
      }, left),
    }
    pending = waiting
  }

  function dropPending(): void {
    const waiting = pending
    pending = null
    if (!waiting) return
    clearTimeout(waiting.timer)
    waiting.entry.resolve()
  }

  function settle(c: Current): void {
    current = null
    clearTimeout(c.timer)
    c.breath?.stop()
    host.duck(false)
  }

  /** No se pudo sonar sin un gesto nuevo: vuelve a esperar con su hora, salvo que ya espere otra línea. */
  function requeue(c: Current): void {
    settle(c)
    if (pending) c.entry.resolve()
    else wait(c.entry)
  }

  function finish(token: number): void {
    const c = current
    if (c?.token !== token) return
    settle(c)
    c.out?.disconnect()
    c.entry.resolve()
  }

  function cancel(): void {
    const c = current
    if (!c) return
    settle(c)
    if (c.utterance) {
      try {
        host.speech()?.cancel()
      } catch {
        // nada que cortar
      }
    }
    for (const source of c.sources) {
      try {
        source.stop()
      } catch {
        // ya parada
      }
    }
    c.out?.disconnect()
    c.entry.resolve()
  }

  function murmur(c: Current): void {
    const audio = host.audio()
    if (!audio) {
      finish(c.token)
      return
    }
    c.utterance = null
    const plan = babblePlan(c.text, host.random)
    const out = audio.ctx.createGain()
    out.connect(audio.out)
    c.out = out
    c.breath ??= breath(audio.ctx, audio.out, audio.noise, audio.ctx.currentTime)
    c.sources = babble(audio.ctx, out, audio.noise, audio.ctx.currentTime + 0.02, plan, host.random)
    clearTimeout(c.timer)
    c.timer = setTimeout(
      () => {
        finish(c.token)
      },
      (plan.total + 0.25) * 1000,
    )
  }

  /** La voz del sistema; sin voz para el idioma, el murmullo. */
  function voice(c: Current): void {
    const { entry, token, text } = c
    clearTimeout(c.timer)
    const speech = host.speech()
    const chosen = speech ? pickVoice(voicesOf(speech), entry.locale) : null
    const utterance = speech && chosen ? host.createUtterance(text) : null
    if (!speech || !chosen || !utterance) {
      murmur(c)
      return
    }

    utterance.voice = chosen
    utterance.lang = chosen.lang
    utterance.volume = WHISPER.volume
    utterance.rate = WHISPER.rate
    utterance.pitch = WHISPER.pitch
    utterance.onend = () => {
      finish(token)
    }
    utterance.onerror = (event) => {
      if (current?.token !== token) return
      if (event.error === 'interrupted' || event.error === 'canceled') {
        finish(token)
      } else if (event.error === 'not-allowed') {
        // El gesto no contó como activación (un toque en Chrome): espera el próximo.
        requeue(c)
      } else {
        murmur(c) // la voz falló: murmullo
      }
    }
    c.utterance = utterance
    const audio = host.audio()
    if (audio) c.breath = breath(audio.ctx, audio.out, audio.noise, audio.ctx.currentTime)
    c.timer = setTimeout(() => {
      if (current?.token === token) cancel()
    }, voiceTimeoutMs(text))
    try {
      if (speech.speaking || speech.pending) speech.cancel()
      speech.speak(utterance)
    } catch {
      murmur(c)
    }
  }

  function play(c: Current, buffer: AudioBuffer, audio: WhisperAudio): void {
    try {
      const source = audio.ctx.createBufferSource()
      source.buffer = buffer
      const level = audio.ctx.createGain()
      level.gain.value = CLIP_GAIN
      source.connect(level).connect(audio.out)
      c.out = level
      c.sources = [source]
      source.onended = () => {
        finish(c.token)
      }
      source.start(audio.ctx.currentTime + CLIP_LEAD_S)
      // Por si `ended` no llega (contexto suspendido a mitad de camino).
      c.timer = setTimeout(
        () => {
          finish(c.token)
        },
        (buffer.duration + CLIP_LEAD_S + 1) * 1000,
      )
    } catch {
      c.out?.disconnect()
      c.out = null
      c.sources = []
      voice(c)
    }
  }

  /** El clip: se descarga (o ya estaba), se decodifica y suena; si falla o tarda, la voz del sistema. */
  function clip(c: Current, url: string, audio: WhisperAudio): void {
    c.loading = true
    c.timer = setTimeout(() => {
      if (current !== c || !c.loading) return
      c.loading = false
      voice(c) // tardó demasiado (la descarga sigue y queda para la próxima)
    }, LOAD_TIMEOUT_MS)
    void clipBuffer(url, audio.ctx).then((buffer) => {
      if (current !== c || !c.loading) return // cortada, reemplazada o ya habló la voz del sistema
      c.loading = false
      clearTimeout(c.timer)
      if (!buffer) voice(c)
      else if (stateOf(audio.ctx) === 'running') play(c, buffer, audio)
      else requeue(c) // el contexto no arrancó (todavía): suena con el próximo flush
    })
  }

  function start(entry: Entry): void {
    cancel()
    tokens += 1
    const c: Current = {
      entry,
      token: tokens,
      text: tr(SPEECH[entry.line], entry.locale),
      loading: false,
      utterance: null,
      breath: null,
      sources: [],
      out: null,
      timer: undefined,
    }
    current = c
    host.duck(true)
    const audio = host.audio()
    const url = audio && host.loadClip ? clipUrl(entry.line, entry.locale) : null
    if (audio && url) clip(c, url, audio)
    else voice(c)
  }

  return {
    say(line, locale) {
      if (!host.allowed()) return Promise.resolve()
      const key = `${line}:${locale}`
      if (current?.entry.key === key) return current.entry.promise
      if (pending?.entry.key === key) return pending.entry.promise
      prime()
      const entry = newEntry(line, locale, Date.now())
      if (host.unlocked()) {
        start(entry)
      } else {
        dropPending() // solo espera la última
        wait(entry)
        prefetch(line, locale)
      }
      return entry.promise
    },

    flush() {
      const waiting = pending
      if (!waiting || !host.allowed() || !host.unlocked()) return
      pending = null
      clearTimeout(waiting.timer)
      if (Date.now() - waiting.entry.at > PENDING_MS) waiting.entry.resolve()
      else start(waiting.entry)
    },

    cancel,

    reset() {
      cancel()
      dropPending()
    },
  }
}
