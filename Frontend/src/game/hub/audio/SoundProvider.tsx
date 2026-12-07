// Dirección del hub de 2026-10-19: la página de Cyber Ops suena, ENCENDIDA por defecto, y la estación
// de sonido de la sala la apaga y la prende. Reemplaza a 09 G12 ("sin sonido en V1") por pedido
// explícito del dueño. Integración con React como el estado del hub (09 §4.5–4.6):
// - SSR: en el prerender no hay audio ni se lee el storage. La preferencia guardada
//   (`cyber-ops.sound`: 'on' | 'off', vía lib/storage) se lee recién en el cliente, con
//   useSyncExternalStore (como el tema, 03): el prerender y la hidratación dicen "encendido" y, si
//   estaba apagado, React vuelve a pintar después, sin diferencias de hidratación.
// - Autoplay: el motor se crea en un efecto pero no toca Web Audio hasta el primer gesto en la página
//   (pointerdown, pointerup, keydown o touchend, en captura sobre `document`). En táctil, Chrome solo
//   cuenta el pointerup/touchend como activación: por eso escucha varios y se suelta cuando el
//   contexto ya sonó. Con el sonido apagado, el gesto no desbloquea nada.
// - Apagado: el ambiente sale con un fundido y las señales callan. Al desmontar se cierra el contexto.
// - Susurros del PJ (`say`, speech.ts): el proveedor guarda el último pedido hasta que un motor vivo
//   lo termina. Así no se pierde si se pide antes de que exista el motor (los efectos de los hijos
//   corren primero) ni cuando StrictMode desmonta y vuelve a montar en desarrollo.
//   `sayOnce(id, …)` / useSpeechOnce lo dicen una sola vez por id mientras el proveedor viva.
// - Sin proveedor, useSound() es silencio (no lanza): la terminal y las apps se pueden probar solas.
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
  type RefObject,
} from 'react'
import { safeLocal, type SafeStorage } from '../../../lib/storage'
import type { Locale } from '../../core/types'
import type { SpeechLine } from '../speech'
import { createAudioEngine, type AmbientMode, type AudioEngine, type Cue } from './synth'

export const SOUND_STORAGE_KEY = 'cyber-ops.sound'

type StoredSound = 'on' | 'off'
const isStoredSound = (value: unknown): value is StoredSound => value === 'on' || value === 'off'

/** En el prerender no se conoce la preferencia: encendido, el valor por defecto. */
const serverEnabled = (): boolean => true

interface SoundPreference {
  get: () => boolean
  set: (on: boolean) => void
  subscribe: (listener: () => void) => () => void
}

/**
 * La preferencia del visitante. Lo elegido en esta visita queda también en memoria: con el storage
 * bloqueado el interruptor funciona igual; solo no se recuerda.
 */
function createPreference(storage: SafeStorage): SoundPreference {
  let chosen: boolean | null = null
  const listeners = new Set<() => void>()
  return {
    get: () => chosen ?? storage.read(SOUND_STORAGE_KEY, isStoredSound) !== 'off',
    set(on) {
      chosen = on
      storage.write(SOUND_STORAGE_KEY, on ? 'on' : 'off')
      for (const listener of [...listeners]) listener()
    },
    subscribe(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
  }
}

/** Gestos que pueden desbloquear el audio (activación de usuario). */
const GESTURES = ['pointerdown', 'pointerup', 'keydown', 'touchend'] as const

export interface SoundApi {
  /** La preferencia (encendido por defecto). */
  enabled: boolean
  /** Prende o apaga, con el clic de la estación, y lo recuerda. */
  toggle: () => void
  play: (cue: Cue) => void
  /** El PJ susurra la línea (ver AudioEngine.say). Resuelve al terminar o descartarse. */
  say: (line: SpeechLine, locale: Locale) => Promise<void>
  /** Como `say`, pero una sola vez por `id` mientras el proveedor viva ('arrive', 'pc'…). */
  sayOnce: (id: string, line: SpeechLine, locale: Locale) => Promise<void>
}

/** Controles estables para los hooks (no cambian de identidad al prender o apagar). */
export interface SoundControls {
  play: (cue: Cue) => void
  setAmbient: (mode: AmbientMode) => void
  say: (line: SpeechLine, locale: Locale) => Promise<void>
  sayOnce: (id: string, line: SpeechLine, locale: Locale) => Promise<void>
}

const noop = (): void => undefined
const resolved = (): Promise<void> => Promise.resolve()
const SILENT: SoundApi = { enabled: false, toggle: noop, play: noop, say: resolved, sayOnce: resolved }

interface SayRequest {
  line: SpeechLine
  locale: Locale
  promise: Promise<void>
  resolve: () => void
}

/** Le pasa el pedido al motor; solo lo da por terminado si lo terminó el motor vivo. */
function issue(
  engine: AudioEngine,
  request: SayRequest,
  engineRef: RefObject<AudioEngine | null>,
  requestRef: RefObject<SayRequest | null>,
): void {
  void engine.say(request.line, request.locale).then(() => {
    // El motor descartado (StrictMode, desmontar) también resuelve: eso no cuenta.
    if (engineRef.current !== engine || requestRef.current !== request) return
    requestRef.current = null
    request.resolve()
  })
}

const SoundContext = createContext<SoundApi | null>(null)
const ControlsContext = createContext<SoundControls | null>(null)

export interface SoundProviderProps {
  children: ReactNode
  /** Fábrica del motor (tests). Se toma una vez. Por defecto createAudioEngine (Web Audio). */
  createEngine?: () => AudioEngine
  /** Dónde se guarda la preferencia (se toma una vez). Por defecto localStorage seguro de lib/storage. */
  storage?: SafeStorage
}

export function SoundProvider({ children, createEngine = createAudioEngine, storage = safeLocal }: SoundProviderProps) {
  const [makeEngine] = useState(() => createEngine)
  const [preference] = useState(() => createPreference(storage))
  const enabled = useSyncExternalStore(preference.subscribe, preference.get, serverEnabled)
  const engineRef = useRef<AudioEngine | null>(null)
  const enabledRef = useRef(enabled)
  // Lo pedido antes de que exista el motor (los efectos de los hijos corren antes que este).
  const ambientRef = useRef<AmbientMode>('room')
  const requestRef = useRef<SayRequest | null>(null)
  const saidRef = useRef<Set<string> | null>(null)

  // Antes que el del motor: así el motor nace ya con la preferencia de este render.
  useEffect(() => {
    enabledRef.current = enabled
    engineRef.current?.setEnabled(enabled)
  }, [enabled])

  useEffect(() => {
    const engine = makeEngine()
    engineRef.current = engine
    engine.setEnabled(enabledRef.current)
    engine.setAmbient(ambientRef.current)
    const waiting = requestRef.current
    if (waiting) issue(engine, waiting, engineRef, requestRef)

    let listening = true
    const stopListening = () => {
      if (!listening) return
      listening = false
      for (const type of GESTURES) document.removeEventListener(type, onGesture, true)
    }
    function onGesture() {
      if (engine.isUnlocked()) {
        stopListening()
        return
      }
      if (!enabledRef.current) return
      // unlock() crea o reanuda el contexto en este mismo gesto (antes de su primer await).
      void engine.unlock().then(() => {
        if (engine.isUnlocked()) stopListening()
      })
    }
    for (const type of GESTURES) document.addEventListener(type, onGesture, { capture: true, passive: true })

    return () => {
      stopListening()
      engineRef.current = null
      engine.dispose()
      // Si no nace otro motor enseguida (no era StrictMode), lo pedido se da por terminado.
      queueMicrotask(() => {
        if (engineRef.current !== null) return
        const request = requestRef.current
        requestRef.current = null
        request?.resolve()
      })
    }
  }, [makeEngine])

  const play = useCallback((cue: Cue) => {
    engineRef.current?.play(cue)
  }, [])

  const setAmbient = useCallback((mode: AmbientMode) => {
    ambientRef.current = mode
    engineRef.current?.setAmbient(mode)
  }, [])

  const toggle = useCallback(() => {
    const next = !enabledRef.current
    enabledRef.current = next
    const engine = engineRef.current
    if (engine) {
      // El clic de la estación se oye en los dos sentidos: al prender, después de prender; al apagar,
      // antes de apagar. El clic es un gesto: prender también desbloquea.
      if (next) {
        engine.setEnabled(true)
        void engine.unlock()
        engine.play('toggle')
      } else {
        engine.play('toggle')
        engine.setEnabled(false)
      }
    }
    preference.set(next)
  }, [preference])

  const say = useCallback((line: SpeechLine, locale: Locale): Promise<void> => {
    const previous = requestRef.current
    if (previous?.line === line && previous.locale === locale) return previous.promise
    let resolve: () => void = noop
    const promise = new Promise<void>((done) => {
      resolve = done
    })
    const request: SayRequest = { line, locale, promise, resolve }
    requestRef.current = request
    previous?.resolve() // una línea nueva reemplaza a la anterior (el motor también la corta)
    const engine = engineRef.current
    if (engine) issue(engine, request, engineRef, requestRef)
    return promise
  }, [])

  const sayOnce = useCallback(
    (id: string, line: SpeechLine, locale: Locale): Promise<void> => {
      saidRef.current ??= new Set()
      if (saidRef.current.has(id)) return Promise.resolve()
      saidRef.current.add(id)
      return say(line, locale)
    },
    [say],
  )

  const controls = useMemo<SoundControls>(() => ({ play, setAmbient, say, sayOnce }), [play, setAmbient, say, sayOnce])
  const api = useMemo<SoundApi>(() => ({ enabled, toggle, play, say, sayOnce }), [enabled, toggle, play, say, sayOnce])

  return (
    <ControlsContext value={controls}>
      <SoundContext value={api}>{children}</SoundContext>
    </ControlsContext>
  )
}

/** Sonido de la página: la preferencia, el interruptor y las señales. Sin proveedor, silencio. */
export function useSound(): SoundApi {
  return useContext(SoundContext) ?? SILENT
}

/** Controles estables (señales y ambiente), o null sin proveedor. Para useHubSounds y useKeyClicks. */
export function useSoundControls(): SoundControls | null {
  return useContext(ControlsContext)
}
