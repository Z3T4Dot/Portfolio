// Dirección del hub de 2026-10-19: la página de Cyber Ops tiene sonido, ENCENDIDO por defecto, y una
// estación de sonido en la sala lo apaga y lo prende. Esto reemplaza a 09 G12 ("sin sonido en V1"):
// el dueño lo pidió de forma explícita. Motor sin React (09 §4: el motor no sabe de la vista).
//
// - Todo es síntesis con nodos simples de Web Audio: OscillatorNode, BiquadFilterNode, GainNode y
//   AudioBufferSourceNode con ruido generado en memoria. Sin data: ni blob:, sin AudioWorklet (sus
//   módulos son scripts) ni workers: la CSP de 11 §8 (media-src 'none', worker-src 'none', script-src
//   con hashes) no bloquea nada. Los únicos archivos de audio son los susurros del PJ (public/voice/):
//   se piden con fetch (connect-src 'self') y se decodifican con decodeAudioData, sin <audio>.
// - Autoplay: nada suena antes de un gesto del visitante. El AudioContext se crea recién en
//   `unlock()`, que solo se llama desde un gesto (SoundProvider). Antes, `play()` no hace nada y
//   `setAmbient()`/`setEnabled()` solo anotan lo pedido.
// - Sin Web Audio (prerender, Node, navegadores viejos) todo es un no-op; nada lanza.
// - Pestaña oculta: el contexto se suspende; al volver, se reanuda (como el tick de 09 §4.5).
// - Todo suena bajo: ganancia maestra 0,25, el ambiente mucho más abajo y límites por señal.
// - El PJ susurra lo que le falta (`say`, whisper.ts): un clip pre-renderizado o, si no hay, la voz del
//   sistema. Antes del primer gesto solo espera la última línea (8 s) y suena en el mismo gesto que
//   desbloquea el audio (speechSynthesis también pide un gesto en Chrome).
import type { Locale } from '../../core/types'
import type { SpeechLine } from '../speech'
import { createWhisper, DUCK_LEVEL } from './whisper'

/** Señales cortas. Las dispara la vista (UI, terminal, estación) o useHubSounds (estado del hub). */
export type Cue = 'key' | 'ui' | 'success' | 'error' | 'boot' | 'toggle'
/** Fondo continuo: la sala de noche, la sala con el servidor caído, o nada. */
export type AmbientMode = 'room' | 'alarm' | 'off'

export interface AudioEngine {
  /** Crea o reanuda el AudioContext. Solo desde un gesto del visitante (política de autoplay). */
  unlock(): Promise<void>
  /** `true` cuando el contexto ya sonó al menos una vez: el gesto alcanzó y no hace falta otro. */
  isUnlocked(): boolean
  /** Apagado: el ambiente sale con un fundido, las señales callan y el contexto se suspende. */
  setEnabled(on: boolean): void
  play(cue: Cue): void
  setAmbient(mode: AmbientMode): void
  /**
   * El PJ susurra la línea (speech.ts) y el ambiente baja mientras tanto. Resuelve al terminar, al
   * cortarse o al descartarse; nunca rechaza. Apagado o con la pestaña oculta resuelve ya, en silencio.
   * Antes del primer gesto espera (solo la última línea, 8 s). La misma línea mientras suena no
   * vuelve a empezar; otra la corta.
   */
  say(line: SpeechLine, locale: Locale): Promise<void>
  /** Cierra el contexto. Después, todo es un no-op. */
  dispose(): void
}

/** Lo único que el motor lee del documento: la visibilidad. */
export interface VisibilitySource {
  readonly visibilityState: DocumentVisibilityState
  addEventListener(type: 'visibilitychange', listener: () => void): void
  removeEventListener(type: 'visibilitychange', listener: () => void): void
}

export interface AudioEngineOptions {
  /** Crea el AudioContext (tests). Por defecto el del navegador; `null` si no hay Web Audio. */
  createContext?: () => AudioContext | null
  /** De dónde leer la visibilidad. Por defecto `document`; `null` = siempre visible. */
  visibility?: VisibilitySource | null
  /** Azar del ruido y de la variación de las teclas. No es estado del juego: 09 G5 no aplica. */
  random?: () => number
  /** Síntesis de voz del navegador (tests). Por defecto `speechSynthesis`; `null` = sin voz. */
  speech?: SpeechSynthesis | null
  /** Crea el enunciado (tests). Por defecto `new SpeechSynthesisUtterance(text)`. */
  createUtterance?: (text: string) => SpeechSynthesisUtterance | null
  /** Descarga un clip del susurro (tests). Por defecto `fetch`; `null` = sin clips (voz del sistema). */
  loadClip?: ((url: string) => Promise<ArrayBuffer>) | null
}

/** Volumen general. */
export const MASTER_GAIN = 0.25
/** Fundido de entrada y salida del ambiente, en segundos. */
export const AMBIENT_FADE_S = 1
/** La alarma (servidor caído) da un bip doble cada 2,5 s… */
export const ALARM_EVERY_MS = 2500
/** …y se calla después de 12 (~30 s): avisa sin volverse una sirena. La sala sigue sonando. */
export const ALARM_MAX_BEEPS = 12

interface CueLimit {
  /** Separación mínima entre dos disparos de la misma señal, en segundos. */
  gap: number
  /** De a una: mientras suena, otra igual se descarta. */
  exclusive: boolean
  /** Lo que dura (para `exclusive` y para contar voces). */
  duration: number
}

export const CUE_LIMITS: Readonly<Record<Cue, CueLimit>> = {
  key: { gap: 0.05, exclusive: false, duration: 0.06 }, // ≤ 20 por segundo
  ui: { gap: 0.06, exclusive: false, duration: 0.15 },
  toggle: { gap: 0.08, exclusive: false, duration: 0.1 },
  success: { gap: 0, exclusive: true, duration: 0.8 },
  error: { gap: 0, exclusive: true, duration: 0.32 },
  boot: { gap: 0, exclusive: true, duration: 0.8 },
}

/** Voces simultáneas como máximo; lo que pase de ahí se descarta. */
const MAX_VOICES = 10
/** Pequeño margen para no recortar el ataque. */
const LEAD_S = 0.005
/** Las rampas exponenciales no llegan a 0. */
const FLOOR = 0.0001

/** Niveles del ambiente, antes de la ganancia maestra. */
const LEVEL = {
  roomNoise: 0.16,
  fanNoise: 0.08,
  hum: 0.1,
  humHarmonic: 0.03,
  humBeat: 0.03,
  alarm: 0.12,
} as const

interface Graph {
  readonly ctx: AudioContext
  readonly master: GainNode
  /** Bus del ambiente (sala y alarma): entra y sale con un fundido. */
  readonly ambient: GainNode
  /** Después del ambiente: baja mientras el PJ habla y vuelve después. */
  readonly duck: GainNode
  readonly white: AudioBuffer
  brown: AudioBuffer | null
}

interface Room {
  readonly bus: GainNode
  readonly sources: readonly AudioScheduledSourceNode[]
}

type Synth = (graph: Graph, out: AudioNode, t: number, random: () => number) => AudioScheduledSourceNode[]

// --- Piezas ---

function amp(ctx: BaseAudioContext, level: number): GainNode {
  const node = ctx.createGain()
  node.gain.value = level
  return node
}

function osc(ctx: BaseAudioContext, type: OscillatorType, frequency: number): OscillatorNode {
  const node = ctx.createOscillator()
  node.type = type
  node.frequency.value = frequency
  return node
}

function filter(ctx: BaseAudioContext, type: BiquadFilterType, frequency: number, q: number): BiquadFilterNode {
  const node = ctx.createBiquadFilter()
  node.type = type
  node.frequency.value = frequency
  node.Q.value = q
  return node
}

/** Envolvente percusiva: ataque lineal corto y caída exponencial. Devuelve cuándo termina. */
function envelope(param: AudioParam, t: number, peak: number, attack: number, decay: number): number {
  const end = t + attack + decay
  param.setValueAtTime(FLOOR, t)
  param.linearRampToValueAtTime(peak, t + attack)
  param.exponentialRampToValueAtTime(FLOOR, end)
  param.setValueAtTime(0, end)
  return end
}

interface NoteSpec {
  type: OscillatorType
  freq: number
  t: number
  peak: number
  attack: number
  decay: number
  /** Desliza la altura hasta esta frecuencia… */
  glideTo?: number
  /** …en estos segundos (por defecto, toda la nota). */
  glide?: number
}

/** Una nota con envolvente hacia `out`. */
function note(ctx: BaseAudioContext, out: AudioNode, spec: NoteSpec): OscillatorNode {
  const node = osc(ctx, spec.type, spec.freq)
  if (spec.glideTo !== undefined) {
    node.frequency.setValueAtTime(spec.freq, spec.t)
    node.frequency.exponentialRampToValueAtTime(spec.glideTo, spec.t + (spec.glide ?? spec.attack + spec.decay))
  }
  const gain = amp(ctx, 0)
  const end = envelope(gain.gain, spec.t, spec.peak, spec.attack, spec.decay)
  node.connect(gain).connect(out)
  node.start(spec.t)
  node.stop(end + 0.02)
  return node
}

interface BurstSpec {
  buffer: AudioBuffer
  t: number
  type: BiquadFilterType
  freq: number
  q: number
  peak: number
  attack: number
  decay: number
  /** 0–1: desde dónde del búfer de ruido se lee (variación). */
  offset: number
  /** Barre el filtro hasta esta frecuencia durante la ráfaga. */
  sweepTo?: number
}

/** Ráfaga de ruido filtrado hacia `out`. */
function burst(ctx: BaseAudioContext, out: AudioNode, spec: BurstSpec): AudioBufferSourceNode {
  const source = ctx.createBufferSource()
  source.buffer = spec.buffer
  const band = filter(ctx, spec.type, spec.freq, spec.q)
  const end = spec.t + spec.attack + spec.decay
  if (spec.sweepTo !== undefined) {
    band.frequency.setValueAtTime(spec.freq, spec.t)
    band.frequency.exponentialRampToValueAtTime(spec.sweepTo, end)
  }
  const gain = amp(ctx, 0)
  envelope(gain.gain, spec.t, spec.peak, spec.attack, spec.decay)
  source.connect(band).connect(gain).connect(out)
  const length = end - spec.t + 0.02
  source.start(spec.t, Math.max(0, spec.buffer.duration - length) * spec.offset, length)
  return source
}

/** La voz se desconecta sola cuando termina su última fuente. */
function release(out: AudioNode, sources: readonly AudioScheduledSourceNode[]): void {
  let left = sources.length
  for (const source of sources) {
    source.onended = () => {
      left -= 1
      if (left === 0) out.disconnect()
    }
  }
}

/** Ruido blanco (clics y soplidos). */
function whiteNoise(ctx: BaseAudioContext, random: () => number, seconds = 1): AudioBuffer {
  const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate)
  const data = buffer.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = random() * 2 - 1
  return buffer
}

/**
 * Ruido marrón en bucle (tono de la sala y aire del ventilador). El final se funde con el principio
 * (potencia constante) para que la costura del bucle no haga clic.
 */
function brownNoise(ctx: BaseAudioContext, random: () => number, seconds = 4): AudioBuffer {
  const length = Math.floor(ctx.sampleRate * seconds)
  const seam = Math.floor(ctx.sampleRate * 0.25)
  const raw = new Float32Array(length + seam)
  let last = 0
  for (let i = 0; i < raw.length; i++) {
    last = (last + 0.02 * (random() * 2 - 1)) / 1.02
    raw[i] = last * 3.5
  }
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate)
  const data = buffer.getChannelData(0)
  for (let i = 0; i < length; i++) {
    const own = raw[i] ?? 0
    if (i < seam) {
      const w = i / seam
      data[i] = own * Math.sqrt(w) + (raw[length + i] ?? 0) * Math.sqrt(1 - w)
    } else {
      data[i] = own
    }
  }
  return buffer
}

// --- Sonidos ---

const CUES: Readonly<Record<Cue, Synth>> = {
  // Tecla mecánica: un clic de ruido agudo por un pasabanda y un golpe grave cortísimo (el "thock" del
  // switch al tocar fondo). Altura, nivel e instante varían un poco: dos teclas nunca suenan igual.
  key(graph, out, t, random) {
    const { ctx } = graph
    const start = t + random() * 0.008
    const pitch = 0.9 + random() * 0.2
    const peak = 0.1 + random() * 0.05
    return [
      burst(ctx, out, {
        buffer: graph.white,
        t: start,
        type: 'bandpass',
        freq: 3200 * pitch,
        q: 1.4,
        peak,
        attack: 0.001,
        decay: 0.016,
        offset: random(),
      }),
      note(ctx, out, {
        type: 'sine',
        freq: 170 * pitch,
        glideTo: 90 * pitch,
        t: start,
        peak: peak * 0.6,
        attack: 0.002,
        decay: 0.03,
      }),
    ]
  },

  // Blip suave de interfaz (abrir, cerrar, enfocar): un triángulo que sube de 660 a 880 Hz.
  ui(graph, out, t) {
    return [
      note(graph.ctx, out, {
        type: 'triangle',
        freq: 660,
        glideTo: 880,
        glide: 0.05,
        t,
        peak: 0.11,
        attack: 0.006,
        decay: 0.12,
      }),
    ]
  },

  // Logro (restaurar, misión terminada, sistema instalado): dos notas que suben una quinta (sol5 → re6),
  // cada una con su octava muy suave encima: una campanita.
  success(graph, out, t) {
    const { ctx } = graph
    return [784, 1175].flatMap((freq, i) => {
      const start = t + i * 0.11
      return [
        note(ctx, out, { type: 'sine', freq, t: start, peak: 0.13, attack: 0.008, decay: 0.55 }),
        note(ctx, out, { type: 'sine', freq: freq * 2, t: start, peak: 0.03, attack: 0.005, decay: 0.25 }),
      ]
    })
  },

  // Error (rechazo, caída): zumbido grave y corto. Dos sierras casi al unísono (110 Hz, con un batido
  // lento) que bajan un poco, por un pasabajos para que no raspen.
  error(graph, out, t) {
    const { ctx } = graph
    const lowpass = filter(ctx, 'lowpass', 650, 0.9)
    lowpass.connect(out)
    const gain = amp(ctx, 0)
    gain.gain.setValueAtTime(FLOOR, t)
    gain.gain.linearRampToValueAtTime(0.1, t + 0.012)
    gain.gain.setValueAtTime(0.1, t + 0.17)
    gain.gain.exponentialRampToValueAtTime(FLOOR, t + 0.26)
    gain.gain.setValueAtTime(0, t + 0.26)
    gain.connect(lowpass)
    return [110, 111.6].map((freq) => {
      const node = osc(ctx, 'sawtooth', freq)
      node.frequency.setValueAtTime(freq, t)
      node.frequency.exponentialRampToValueAtTime(freq * 0.84, t + 0.24)
      node.connect(gain)
      node.start(t)
      node.stop(t + 0.28)
      return node
    })
  },

  // Encendido (PC, sistema operativo): un triángulo que barre de 110 a 880 Hz, un soplido de ruido que
  // se abre detrás y un "listo" corto al final.
  boot(graph, out, t, random) {
    const { ctx } = graph
    return [
      note(ctx, out, {
        type: 'triangle',
        freq: 110,
        glideTo: 880,
        glide: 0.42,
        t,
        peak: 0.08,
        attack: 0.2,
        decay: 0.3,
      }),
      burst(ctx, out, {
        buffer: graph.white,
        t,
        type: 'bandpass',
        freq: 300,
        sweepTo: 3000,
        q: 1.2,
        peak: 0.03,
        attack: 0.2,
        decay: 0.3,
        offset: random(),
      }),
      note(ctx, out, { type: 'sine', freq: 1320, t: t + 0.48, peak: 0.06, attack: 0.005, decay: 0.22 }),
    ]
  },

  // Interruptor de la estación de sonido: clic al presionar, un tic metálico y un clic más suave al
  // soltar.
  toggle(graph, out, t, random) {
    const { ctx } = graph
    return [
      burst(ctx, out, {
        buffer: graph.white,
        t,
        type: 'bandpass',
        freq: 1900,
        q: 2,
        peak: 0.14,
        attack: 0.001,
        decay: 0.02,
        offset: random(),
      }),
      note(ctx, out, { type: 'sine', freq: 1150, t, peak: 0.05, attack: 0.001, decay: 0.025 }),
      burst(ctx, out, {
        buffer: graph.white,
        t: t + 0.045,
        type: 'bandpass',
        freq: 2400,
        q: 2,
        peak: 0.08,
        attack: 0.001,
        decay: 0.015,
        offset: random(),
      }),
    ]
  },
}

/** Bip doble de la alarma: 880 y 660 Hz, senos con bordes redondeados. Aviso, no sirena. */
function alarmBeep(graph: Graph, out: AudioNode, t: number): AudioScheduledSourceNode[] {
  return [880, 660].map((freq, i) =>
    note(graph.ctx, out, { type: 'sine', freq, t: t + i * 0.17, peak: LEVEL.alarm, attack: 0.012, decay: 0.12 }),
  )
}

/**
 * La sala de noche: ruido marrón por un pasabajos (tono de la sala) y el ventilador del rack (el mismo
 * ruido por un pasabanda grave, más un zumbido de 57 Hz con su armónico y un batido lento).
 */
function startRoom(graph: Graph, random: () => number): Room {
  const { ctx } = graph
  graph.brown ??= brownNoise(ctx, random)
  const bus = amp(ctx, 1)
  bus.connect(graph.ambient)

  const noise = ctx.createBufferSource()
  noise.buffer = graph.brown
  noise.loop = true
  noise
    .connect(filter(ctx, 'lowpass', 380, 0.5))
    .connect(amp(ctx, LEVEL.roomNoise))
    .connect(bus)
  noise
    .connect(filter(ctx, 'bandpass', 180, 1.8))
    .connect(amp(ctx, LEVEL.fanNoise))
    .connect(bus)

  const humGain = amp(ctx, LEVEL.hum)
  const hum = osc(ctx, 'sine', 57)
  hum.connect(humGain).connect(bus)
  const harmonic = osc(ctx, 'sine', 114)
  harmonic.connect(amp(ctx, LEVEL.humHarmonic)).connect(bus)
  const beat = osc(ctx, 'sine', 0.23)
  beat.connect(amp(ctx, LEVEL.humBeat)).connect(humGain.gain)

  const sources = [noise, hum, harmonic, beat]
  const t = ctx.currentTime
  for (const source of sources) source.start(t)
  return { bus, sources }
}

// Leer el estado con una función evita que TypeScript lo deje "angostado" entre dos awaits.
const stateOf = (ctx: BaseAudioContext): AudioContextState => ctx.state

function browserContext(): AudioContext | null {
  if (typeof globalThis.AudioContext !== 'function') return null
  try {
    return new AudioContext({ latencyHint: 'interactive' })
  } catch {
    return null
  }
}

function browserSpeech(): SpeechSynthesis | null {
  try {
    return typeof globalThis.speechSynthesis === 'undefined' ? null : globalThis.speechSynthesis
  } catch {
    return null
  }
}

function browserUtterance(text: string): SpeechSynthesisUtterance | null {
  if (typeof globalThis.SpeechSynthesisUtterance !== 'function') return null
  try {
    return new SpeechSynthesisUtterance(text)
  } catch {
    return null
  }
}

/**
 * Los clips del susurro, con fetch (mismo origen: connect-src 'self'). Sin fetch o sin Web Audio (no se
 * podrían decodificar) no hay clips ni descargas: habla la voz del sistema.
 */
function browserClips(): ((url: string) => Promise<ArrayBuffer>) | null {
  if (typeof globalThis.fetch !== 'function' || typeof globalThis.AudioContext !== 'function') return null
  return async (url) => {
    const response = await fetch(url)
    if (!response.ok) throw new Error(`HTTP ${String(response.status)} ${url}`)
    return response.arrayBuffer()
  }
}

/** Motor de sonido del hub. Crearlo no toca Web Audio: eso pasa en `unlock()`. */
export function createAudioEngine(options: AudioEngineOptions = {}): AudioEngine {
  const makeContext = options.createContext ?? browserContext
  const random = options.random ?? Math.random

  let graph: Graph | null = null
  let room: Room | null = null
  let doc: VisibilitySource | null = null
  let enabled = true
  let mode: AmbientMode = 'room'
  let unlocked = false
  let ran = false
  let disposed = false
  let alarmTimer: ReturnType<typeof setInterval> | undefined
  let alarmBeeps = 0
  let roomTimer: ReturnType<typeof setTimeout> | undefined
  let suspendTimer: ReturnType<typeof setTimeout> | undefined
  const lastAt = new Map<Cue, number>()
  const busyUntil = new Map<Cue, number>()
  let voices: number[] = []

  const visible = (): boolean => doc?.visibilityState !== 'hidden'
  /** El ambiente debería sonar (la visibilidad solo suspende el contexto). */
  const ambientWanted = (): boolean => unlocked && enabled && mode !== 'off'
  const audible = (target: Graph): boolean =>
    !disposed && unlocked && enabled && visible() && stateOf(target.ctx) !== 'closed'

  const whisper = createWhisper({
    allowed: () => !disposed && enabled && visible(),
    unlocked: () => unlocked,
    audio: () => {
      const target = graph
      return target && stateOf(target.ctx) !== 'closed'
        ? { ctx: target.ctx, out: target.master, noise: target.white }
        : null
    },
    duck(on) {
      const target = graph
      if (!target) return
      try {
        target.duck.gain.setTargetAtTime(on ? DUCK_LEVEL : 1, target.ctx.currentTime, on ? 0.08 : 0.35)
      } catch {
        // contexto cerrado
      }
    },
    speech: () => (options.speech === undefined ? browserSpeech() : options.speech),
    createUtterance: options.createUtterance ?? browserUtterance,
    loadClip: options.loadClip === undefined ? browserClips() : options.loadClip,
    random,
  })

  async function wake(ctx: AudioContext): Promise<void> {
    if (stateOf(ctx) !== 'running') {
      try {
        await ctx.resume()
      } catch {
        return // sin gesto válido todavía: el próximo lo intenta de nuevo
      }
    }
    if (stateOf(ctx) === 'running') ran = true
  }

  async function pause(ctx: AudioContext): Promise<void> {
    if (stateOf(ctx) !== 'running') return
    try {
      await ctx.suspend()
    } catch {
      // cerrado: no hay nada que suspender
    }
  }

  function stopRoom(): void {
    const current = room
    room = null
    if (!current) return
    for (const source of current.sources) {
      try {
        source.stop()
      } catch {
        // ya estaba parada
      }
    }
    current.bus.disconnect()
  }

  function stopAlarm(): void {
    clearInterval(alarmTimer)
    alarmTimer = undefined
  }

  function startAlarm(): void {
    if (alarmTimer !== undefined) return
    alarmTimer = setInterval(() => {
      const target = graph
      if (!target || alarmBeeps >= ALARM_MAX_BEEPS) {
        stopAlarm()
        return
      }
      alarmBeeps += 1
      try {
        const out = amp(target.ctx, 1)
        out.connect(target.ambient)
        release(out, alarmBeep(target, out, target.ctx.currentTime + LEAD_S))
      } catch {
        // sin este bip
      }
    }, ALARM_EVERY_MS)
  }

  /** Lleva el grafo al estado pedido (encendido, modo, visibilidad). Idempotente. */
  function sync(): Promise<void> {
    const target = graph
    if (!target || disposed) return Promise.resolve()
    const { ctx } = target
    const ambientOn = ambientWanted()

    clearTimeout(suspendTimer)
    suspendTimer = undefined
    if (ambientOn) {
      clearTimeout(roomTimer)
      roomTimer = undefined
      room ??= startRoom(target, random)
    } else if (room && roomTimer === undefined) {
      // Después del fundido de salida, la sala se apaga del todo.
      roomTimer = setTimeout(
        () => {
          roomTimer = undefined
          if (!ambientWanted()) stopRoom()
        },
        (AMBIENT_FADE_S + 0.5) * 1000,
      )
    }
    // setTargetAtTime parte del valor actual: el fundido no salta aunque se cruce con otro.
    target.ambient.gain.setTargetAtTime(ambientOn ? 1 : 0, ctx.currentTime, AMBIENT_FADE_S / 4)

    if (ambientOn && mode === 'alarm' && visible()) startAlarm()
    else stopAlarm()

    if (!visible()) return pause(ctx)
    if (!enabled) {
      suspendTimer = setTimeout(
        () => {
          suspendTimer = undefined
          if (!enabled) void pause(ctx)
        },
        (AMBIENT_FADE_S + 0.3) * 1000,
      )
      return Promise.resolve()
    }
    return unlocked ? wake(ctx) : Promise.resolve()
  }

  const onVisibility = (): void => {
    if (!visible()) whisper.cancel()
    void sync()
  }

  let watching = false

  return {
    async unlock() {
      if (disposed) return
      try {
        if (!watching) {
          watching = true
          doc =
            options.visibility === undefined ? (typeof document === 'undefined' ? null : document) : options.visibility
          doc?.addEventListener('visibilitychange', onVisibility)
        }
        if (!graph) {
          // Sin Web Audio la voz del sistema puede funcionar igual: el gesto cuenta para las dos.
          const ctx = makeContext()
          if (ctx) {
            const master = amp(ctx, MASTER_GAIN)
            master.connect(ctx.destination)
            const ambient = amp(ctx, 0)
            const duck = amp(ctx, 1)
            ambient.connect(duck).connect(master)
            graph = { ctx, master, ambient, duck, white: whiteNoise(ctx, random), brown: null }
          }
        }
        unlocked = true
        const waking = sync()
        // En el mismo gesto, antes de esperar: speechSynthesis.speak también pide activación.
        whisper.flush()
        await waking
        // Un clip que quedó listo antes de que el contexto arrancara volvió a esperar: ahora suena.
        whisper.flush()
      } catch {
        // Web Audio a medias: la página sigue, en silencio.
      }
    },

    isUnlocked: () => ran && !disposed,

    setEnabled(on) {
      if (on === enabled) return
      enabled = on
      if (!on) whisper.reset()
      void sync()
    },

    play(cue) {
      const target = graph
      if (!target || !audible(target)) return
      try {
        const now = target.ctx.currentTime
        const limit = CUE_LIMITS[cue]
        if (now - (lastAt.get(cue) ?? -Infinity) < limit.gap) return
        if (limit.exclusive && now < (busyUntil.get(cue) ?? -Infinity)) return
        voices = voices.filter((end) => end > now)
        if (voices.length >= MAX_VOICES) return
        lastAt.set(cue, now)
        busyUntil.set(cue, now + limit.duration)
        voices.push(now + limit.duration)
        const out = amp(target.ctx, 1)
        out.connect(target.master)
        release(out, CUES[cue](target, out, now + LEAD_S, random))
      } catch {
        // sin esta señal
      }
    },

    setAmbient(next) {
      if (next === mode) return
      // Cada caída nueva vuelve a avisar desde cero.
      if (next === 'alarm') alarmBeeps = 0
      mode = next
      void sync()
    },

    say: (line, locale) => whisper.say(line, locale),

    dispose() {
      if (disposed) return
      whisper.reset()
      disposed = true
      stopAlarm()
      clearTimeout(roomTimer)
      clearTimeout(suspendTimer)
      doc?.removeEventListener('visibilitychange', onVisibility)
      const target = graph
      graph = null
      room = null
      if (target) {
        target.ctx.close().catch(() => undefined)
      }
    },
  }
}
