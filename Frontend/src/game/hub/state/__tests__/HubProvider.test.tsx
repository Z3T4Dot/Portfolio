// Dirección del hub de 2026-10-19 y Blueprint 09 §4.5–4.6: el proveedor del estado del hub. Lee lo
// guardado ya en el cliente (en un efecto), mueve el tiempo simulado cada TICK_MS solo con la página
// visible y no deja temporizadores vivos al desmontarse. useHub sin proveedor falla con un mensaje claro.
// Y la instalación de srv-01 en segundo plano: avanza el plan hasta terminar, se pausa con la pestaña
// oculta y con "reducir movimiento" sigue avanzando, en saltos más grandes.
import { act, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_PROFILE, SETUP_TOTAL_MS, setupPlan } from '../../server/setup/plan'
import { HubProvider, SETUP_TICK_MS, SETUP_TICK_REDUCED_MS, TICK_MS, useHub, useHubStore } from '../HubProvider'
import {
  createMemoryHubStore,
  HUB_STORAGE_KEY,
  initHub,
  initPlayableHub,
  reduceHub,
  serializeHub,
  withPcOnline,
} from '../store'
import type { HubAction } from '../types'

function Probe() {
  const { snapshot, consequences } = useHub()
  return (
    <p>
      clock {snapshot.clock} · points {snapshot.points} · {snapshot.server.status} ·{' '}
      {consequences.missionsLocked ? 'locked' : 'open'}
    </p>
  )
}

const setVisibility = (state: DocumentVisibilityState) => {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state })
  document.dispatchEvent(new Event('visibilitychange'))
}

afterEach(() => {
  vi.useRealTimers()
  Reflect.deleteProperty(document, 'visibilityState')
})

describe('HubProvider', () => {
  it('lee el estado guardado en localStorage después de montar', () => {
    const saved = { ...initPlayableHub(), points: 340, clock: 12 }
    localStorage.setItem(HUB_STORAGE_KEY, serializeHub(saved))
    render(
      <HubProvider ticking={false}>
        <Probe />
      </HubProvider>,
    )
    expect(screen.getByText('clock 12 · points 340 · ok · open')).toBeInTheDocument()
  })

  it('sin store inyectado, guarda cada cambio en localStorage', () => {
    function Writer() {
      const { dispatch } = useHub()
      return (
        <button
          type="button"
          onClick={() => {
            dispatch({ type: 'mission/completed', mission: 'firewall', points: 100 })
          }}
        >
          done
        </button>
      )
    }
    render(
      <HubProvider ticking={false}>
        <Writer />
      </HubProvider>,
    )
    act(() => {
      screen.getByRole('button').click()
    })
    expect(JSON.parse(localStorage.getItem(HUB_STORAGE_KEY) ?? '{}')).toMatchObject({ v: 1, hub: { points: 100 } })
  })

  it(`avanza un minuto simulado cada ${String(TICK_MS)} ms y se pausa con la pestaña oculta`, () => {
    vi.useFakeTimers()
    const store = createMemoryHubStore()
    const { unmount } = render(
      <HubProvider store={store}>
        <Probe />
      </HubProvider>,
    )
    act(() => {
      vi.advanceTimersByTime(TICK_MS * 3)
    })
    expect(screen.getByText(/^clock 3 /)).toBeInTheDocument()

    act(() => {
      setVisibility('hidden')
    })
    expect(vi.getTimerCount()).toBe(0)
    act(() => {
      vi.advanceTimersByTime(TICK_MS * 10)
    })
    expect(store.getSnapshot().clock).toBe(3)

    act(() => {
      setVisibility('visible')
      vi.advanceTimersByTime(TICK_MS)
    })
    expect(store.getSnapshot().clock).toBe(4)

    unmount()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('con ticking={false} el tiempo no corre', () => {
    vi.useFakeTimers()
    render(
      <HubProvider store={createMemoryHubStore()} ticking={false}>
        <Probe />
      </HubProvider>,
    )
    expect(vi.getTimerCount()).toBe(0)
  })

  it('las consecuencias se derivan del estado: servidor caído, misiones bloqueadas', () => {
    const store = createMemoryHubStore(initPlayableHub())
    render(
      <HubProvider store={store} ticking={false}>
        <Probe />
      </HubProvider>,
    )
    act(() => {
      for (let i = 0; i < 3; i++) store.dispatch({ type: 'server', action: { type: 'send', payload: 'flood' } })
    })
    expect(screen.getByText('clock 0 · points 0 · down · locked')).toBeInTheDocument()
  })

  it('sin servidor instalado, las misiones están bloqueadas por eso (no-server)', () => {
    function Reason() {
      const { consequences } = useHub()
      return <p>{consequences.reason ?? 'libre'}</p>
    }
    const store = createMemoryHubStore(withPcOnline(initHub()))
    render(
      <HubProvider store={store} ticking={false}>
        <Reason />
      </HubProvider>,
    )
    expect(screen.getByText('no-server')).toBeInTheDocument()
    act(() => {
      store.dispatch(START)
      store.dispatch({ type: 'server/setup-done' })
    })
    expect(screen.getByText('libre')).toBeInTheDocument()
  })

  it('la clave del wifi aparece al montar (load, ya en el cliente); el snapshot del prerender no la tiene', () => {
    const store = createMemoryHubStore(undefined, { wifiSeed: () => 7 })
    render(
      <HubProvider store={store} ticking={false}>
        <Probe />
      </HubProvider>,
    )
    expect(store.getServerSnapshot().wifi).toBeUndefined()
    expect(store.getSnapshot().wifi).toMatchObject({ ssid: 'casa-lab', connected: false })
  })

  it('useHub sin proveedor lanza; useHubStore devuelve null', () => {
    function Bare() {
      return <p>{useHubStore() === null ? 'sin hub' : 'con hub'}</p>
    }
    render(<Bare />)
    expect(screen.getByText('sin hub')).toBeInTheDocument()

    const original = console.error
    console.error = () => undefined
    try {
      expect(() => render(<Probe />)).toThrow(/HubProvider/)
    } finally {
      console.error = original
    }
  })
})

const START: HubAction = { type: 'server/setup-start', profile: DEFAULT_PROFILE }
const PLAN = setupPlan(DEFAULT_PROFILE)

function SetupProbe() {
  const { snapshot, consequences } = useHub()
  const setup = snapshot.serverSetup
  return (
    <p>
      {setup?.phase} · {Math.round((setup?.progress ?? 0) * 1000)} · {setup?.step ?? '-'} ·{' '}
      {consequences.missionsLocked ? 'locked' : 'open'}
    </p>
  )
}

const reducedMotion = (query: string): MediaQueryList => ({
  matches: query.includes('prefers-reduced-motion: reduce'),
  media: query,
  onchange: null,
  addEventListener: () => undefined,
  removeEventListener: () => undefined,
  addListener: () => undefined,
  removeListener: () => undefined,
  dispatchEvent: () => false,
})

describe('HubProvider: instalación de srv-01 en segundo plano', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it(`cada ${String(SETUP_TICK_MS)} ms avanza el plan; a los ${String(SETUP_TOTAL_MS)} ms, setup-done; oculta, se pausa`, () => {
    vi.useFakeTimers()
    const store = createMemoryHubStore(withPcOnline(initHub()))
    render(
      <HubProvider store={store}>
        <SetupProbe />
      </HubProvider>,
    )
    // Sin instalación en curso, solo corre el reloj simulado.
    expect(vi.getTimerCount()).toBe(1)
    act(() => {
      store.dispatch(START)
    })
    expect(vi.getTimerCount()).toBe(2)
    expect(screen.getByText(`installing · 0 · ${PLAN[0]?.text ?? ''} · locked`)).toBeInTheDocument()

    act(() => {
      vi.advanceTimersByTime(SETUP_TICK_MS)
    })
    expect(store.getSnapshot().serverSetup?.progress).toBe(SETUP_TICK_MS / SETUP_TOTAL_MS)

    // 2400 ms de hardware: a los 4000 ms ya está particionando.
    act(() => {
      vi.advanceTimersByTime(4000 - SETUP_TICK_MS)
    })
    expect(store.getSnapshot().serverSetup).toMatchObject({ progress: 0.1, step: PLAN[1]?.text })

    act(() => {
      setVisibility('hidden')
    })
    expect(vi.getTimerCount()).toBe(0)
    act(() => {
      vi.advanceTimersByTime(SETUP_TOTAL_MS * 2)
    })
    expect(store.getSnapshot().serverSetup?.progress).toBe(0.1)

    act(() => {
      setVisibility('visible')
      vi.advanceTimersByTime(SETUP_TOTAL_MS - 4000 - SETUP_TICK_MS)
    })
    expect(store.getSnapshot().serverSetup).toMatchObject({ phase: 'installing', step: PLAN.at(-1)?.text })
    expect(screen.getByText(/ · locked$/)).toBeInTheDocument()

    act(() => {
      vi.advanceTimersByTime(SETUP_TICK_MS)
    })
    expect(store.getSnapshot().serverSetup).toEqual({
      phase: 'ready',
      progress: 1,
      step: null,
      profile: DEFAULT_PROFILE,
    })
    expect(screen.getByText('ready · 1000 · - · open')).toBeInTheDocument()
    // Terminada, su temporizador se va; queda el reloj.
    expect(vi.getTimerCount()).toBe(1)
  })

  it('cada paso que despacha es el del plan en ese momento: nunca retrocede y recorre los diez', () => {
    vi.useFakeTimers()
    const store = createMemoryHubStore(withPcOnline(initHub()))
    const seen: Array<string | null> = []
    store.subscribe(() => {
      const step = store.getSnapshot().serverSetup?.step ?? null
      if (seen.at(-1) !== step) seen.push(step)
    })
    render(
      <HubProvider store={store} ticking>
        <SetupProbe />
      </HubProvider>,
    )
    act(() => {
      store.dispatch(START)
    })
    act(() => {
      vi.advanceTimersByTime(SETUP_TOTAL_MS)
    })
    expect(seen).toEqual([...PLAN.map((step) => step.text), null])
  })

  it('con "reducir movimiento" sigue avanzando, en saltos más grandes y al mismo ritmo', () => {
    vi.stubGlobal('matchMedia', reducedMotion)
    vi.useFakeTimers()
    const store = createMemoryHubStore(withPcOnline(initHub()))
    render(
      <HubProvider store={store}>
        <SetupProbe />
      </HubProvider>,
    )
    act(() => {
      store.dispatch(START)
    })
    act(() => {
      vi.advanceTimersByTime(SETUP_TICK_REDUCED_MS - 1)
    })
    expect(store.getSnapshot().serverSetup?.progress).toBe(0)
    act(() => {
      vi.advanceTimersByTime(1)
    })
    expect(store.getSnapshot().serverSetup?.progress).toBe(SETUP_TICK_REDUCED_MS / SETUP_TOTAL_MS)
    act(() => {
      vi.advanceTimersByTime(SETUP_TOTAL_MS)
    })
    expect(store.getSnapshot().serverSetup?.phase).toBe('ready')
  })

  it('retoma una instalación guardada a medias al montar, y con ticking={false} no avanza', () => {
    vi.useFakeTimers()
    const midway = reduceHub(reduceHub(withPcOnline(initHub()), START), {
      type: 'server/setup-progress',
      progress: 0.5,
      step: PLAN[5]?.text ?? '',
    })
    localStorage.setItem(HUB_STORAGE_KEY, serializeHub(midway))
    const { unmount } = render(
      <HubProvider>
        <SetupProbe />
      </HubProvider>,
    )
    expect(screen.getByText(`installing · 500 · ${PLAN[5]?.text ?? ''} · locked`)).toBeInTheDocument()
    act(() => {
      vi.advanceTimersByTime(SETUP_TOTAL_MS / 2)
    })
    expect(screen.getByText('ready · 1000 · - · open')).toBeInTheDocument()
    unmount()
    // jsdom programa sus propios temporizadores al escribir en localStorage (evento storage).
    vi.clearAllTimers()

    const frozen = createMemoryHubStore(reduceHub(initHub(), START))
    render(
      <HubProvider store={frozen} ticking={false}>
        <SetupProbe />
      </HubProvider>,
    )
    expect(vi.getTimerCount()).toBe(0)
    act(() => {
      vi.advanceTimersByTime(SETUP_TOTAL_MS)
    })
    expect(frozen.getSnapshot().serverSetup?.progress).toBe(0)
  })
})
