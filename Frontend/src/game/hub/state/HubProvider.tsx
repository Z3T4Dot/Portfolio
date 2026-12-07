// Dirección del hub de 2026-10-19 y Blueprint 09 §4.5 (integración con React): el estado compartido
// del hub entra por contexto y se lee con useSyncExternalStore. El proveedor además mueve el tiempo,
// que entra al store como acciones (09 §2 G1: los reducers no leen el reloj):
// - Tiempo simulado: mientras el hub está montado y la página visible, un `server/tick` cada TICK_MS
//   (en una pestaña oculta se pausa: el servidor no se cae mientras nadie mira).
// - Instalación de srv-01 en segundo plano: mientras serverSetup está en 'installing', cada
//   SETUP_TICK_MS avanza ese tiempo del plan (server/setup/plan.ts) y despacha setup-progress, y al
//   completar el total, setup-done. Sigue aunque el jugador vuelva a la sala (el instalador puede no
//   estar montado) y se pausa con la pestaña oculta. Con "reducir movimiento" el avance no se detiene
//   (es información, no decoración): llega en saltos más grandes y menos frecuentes, al mismo ritmo.
// - Ronda 5: el tiempo de srv-01 (`sim.now`) corre al ritmo real. En reposo, un `server/tick` (5 s) cada
//   TICK_MS; mientras algo corre o está programado (un restart, un restore, un ping, un reinicio
//   automático pendiente, un ataque en curso), `sim/advance` cada JOB_TICK_MS (con "reducir movimiento",
//   cada JOB_TICK_REDUCED_MS: menos repintado, el mismo ritmo). La pestaña oculta pausa todo.
import { createContext, useContext, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react'
import { useMediaQuery } from '../../../hooks/useMediaQuery'
import { advanceSetup } from '../server/setup/plan'
import { simBusy } from '../server/sim/boot'
import { consequences, createHubStore, createMemoryHubStore, setupOf, type HubStoreHandle } from './store'
import type { HubAction, HubConsequences, HubSnapshot, HubStore, SetupPhase } from './types'

/** Un minuto simulado cada 5 s reales. */
export const TICK_MS = 5000
/** Cada cuánto avanza la instalación de srv-01 (y cuánto avanza: tiempo real). */
export const SETUP_TICK_MS = 400
/** Con "reducir movimiento": menos actualizaciones, más grandes; el total no cambia. */
export const SETUP_TICK_REDUCED_MS = 2000
/** Reloj fino de srv-01 mientras algo corre o está programado (tiempo real). */
export const JOB_TICK_MS = 500
export const JOB_TICK_REDUCED_MS = 1000

const TICK: HubAction = { type: 'server', action: { type: 'tick' } }
const REDUCE = '(prefers-reduced-motion: reduce)'

const HubContext = createContext<HubStoreHandle | null>(null)

// Respaldo para llamar a useSyncExternalStore siempre (reglas de hooks) cuando falta el proveedor.
const DETACHED = createMemoryHubStore()

/** Corre `callback` cada `ms` solo con la página visible. Devuelve cómo detenerlo. */
function everyVisible(callback: () => void, ms: number): () => void {
  let timer: ReturnType<typeof setInterval> | undefined
  const stop = () => {
    if (timer !== undefined) clearInterval(timer)
    timer = undefined
  }
  const sync = () => {
    if (document.visibilityState === 'hidden') stop()
    else timer ??= setInterval(callback, ms)
  }
  sync()
  document.addEventListener('visibilitychange', sync)
  return () => {
    document.removeEventListener('visibilitychange', sync)
    stop()
  }
}

export interface HubProviderProps {
  children: ReactNode
  /** Store a usar (tests, o compartirlo con algo fuera del árbol). Por defecto, uno sobre localStorage. */
  store?: HubStoreHandle
  /** Avanza el tiempo: el reloj simulado y la instalación de srv-01 en segundo plano. Por defecto sí. */
  ticking?: boolean
  tickMs?: number
  /** Cada cuánto avanza la instalación de srv-01 (sin "reducir movimiento"). */
  setupTickMs?: number
  /** Cada cuánto avanza srv-01 mientras algo corre (sin "reducir movimiento"). */
  jobTickMs?: number
}

export function HubProvider({
  children,
  store: injected,
  ticking = true,
  tickMs = TICK_MS,
  setupTickMs = SETUP_TICK_MS,
  jobTickMs = JOB_TICK_MS,
}: HubProviderProps) {
  const [store] = useState(() => injected ?? createHubStore())
  // Solo la fase: el proveedor se vuelve a pintar al empezar o terminar una instalación, no con cada tick.
  const phase = useSyncExternalStore<SetupPhase>(
    store.subscribe,
    () => setupOf(store.getSnapshot()).phase,
    () => 'none',
  )
  // Algo corre en srv-01 o en la red: el reloj fino reemplaza al de 5 s mientras dure.
  const busy = useSyncExternalStore(
    store.subscribe,
    () => simBusy(store.getSnapshot().sim),
    () => false,
  )
  const reduce = useMediaQuery(REDUCE)
  const setupStep = reduce ? Math.max(setupTickMs, SETUP_TICK_REDUCED_MS) : setupTickMs
  const jobStep = reduce ? Math.max(jobTickMs, JOB_TICK_REDUCED_MS) : jobTickMs

  // El motor pesado de srv-01 (reduceSim) se carga aparte y se registra en el store (setSimReducer): así
  // no entra al chunk principal de la ruta. La sala inicial no despacha acciones `sim`; para cuando el
  // reloj fino o la consola necesiten una, ya está cargado.
  useEffect(() => {
    let alive = true
    void Promise.all([import('../server/sim/engine'), import('./store')]).then(([engine, mod]) => {
      if (alive) mod.setSimReducer(engine.reduceSim)
    })
    return () => {
      alive = false
    }
  }, [])

  // Lo guardado se lee ya en el cliente (09 §4.6): el prerender usa el estado inicial.
  useEffect(() => {
    store.load()
  }, [store])

  useEffect(() => {
    if (!ticking) return undefined
    if (busy) {
      return everyVisible(() => {
        store.dispatch({ type: 'sim', action: { type: 'advance', ms: jobStep } })
      }, jobStep)
    }
    return everyVisible(() => {
      store.dispatch(TICK)
    }, tickMs)
  }, [store, ticking, tickMs, busy, jobStep])

  useEffect(() => {
    if (!ticking || phase !== 'installing') return undefined
    return everyVisible(() => {
      // Se lee el estado del momento: el avance guardado manda (sobrevive a recargar la página).
      const action = advanceSetup(setupOf(store.getSnapshot()), setupStep)
      if (action) store.dispatch(action)
    }, setupStep)
  }, [store, ticking, phase, setupStep])

  return <HubContext value={store}>{children}</HubContext>
}

export interface HubApi {
  snapshot: HubSnapshot
  dispatch: (action: HubAction) => void
  consequences: HubConsequences
}

/** Estado del hub, su dispatch y sus consecuencias. Lanza si no hay un HubProvider arriba. */
export function useHub(): HubApi {
  const store = useContext(HubContext)
  const target = store ?? DETACHED
  const snapshot = useSyncExternalStore(target.subscribe, target.getSnapshot, target.getServerSnapshot)
  const derived = useMemo(() => consequences(snapshot), [snapshot])
  if (!store) throw new Error('useHub() necesita un <HubProvider> arriba (estado del hub de Cyber Ops).')
  return { snapshot, dispatch: store.dispatch, consequences: derived }
}

/**
 * El store del proveedor, o null si no hay uno. Sin suscripción: para quien solo lee el estado en el
 * momento de actuar (la terminal) y no necesita volver a pintarse con cada tick.
 */
export function useHubStore(): HubStore | null {
  return useContext(HubContext)
}
