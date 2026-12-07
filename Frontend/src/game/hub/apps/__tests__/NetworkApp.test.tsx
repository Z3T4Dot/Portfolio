// Contrato de la ronda 5 (§4.4) y Blueprint 09 §4.3: la app Red dibuja la topología real de la casa y la
// lee del hub. Sin wifi, el enlace wifi está caído (trazo, cruz y texto), el PC no tiene dirección y no
// se anima nada hacia o desde él; srv-01 sigue por cable pero el PC no sabe cómo está. Solo se anima el
// tráfico nuevo de verdad (el diario de tráfico de la simulación, vía trafficOf); con "reducir
// movimiento", queda en texto.
import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Locale } from '../../../core/types'
import type { TrafficEntry } from '../../server/sim/types'
import { HubProvider } from '../../state/HubProvider'
import { createMemoryHubStore, initHub, initPlayableHub, initReadyHub, withPcOnline } from '../../state/store'
import type { HubAction, HubSnapshot } from '../../state/types'
import { NetworkApp } from '../NetworkApp'
import { MAP_ART, routeOf, trafficOf } from '../network'
import { serverIn } from './server'

/** Una petición HTTP de verdad en la simulación (la que hacen curl y el navegador). */
const get = (from: 'ops-pc' | 'srv-01', url: string): HubAction => ({
  type: 'sim',
  action: { type: 'http', from, request: { method: 'GET', url, headers: [], body: null, maxTime: null } },
})

/** El hub con entradas ya escritas en el diario de tráfico (de hace `ago` ms). */
const withTraffic = (
  snapshot: HubSnapshot,
  entries: ReadonlyArray<Pick<TrafficEntry, 'from' | 'to' | 'kind'>>,
  ago = 30_000,
): HubSnapshot => ({
  ...snapshot,
  sim: {
    ...snapshot.sim,
    traffic: entries.map((entry, i) => ({ ...entry, n: i + 1, t: snapshot.sim.now - ago })),
  },
})

const media =
  (reduce: boolean) =>
  (query: string): MediaQueryList => ({
    matches: reduce && query.includes('prefers-reduced-motion: reduce'),
    media: query,
    onchange: null,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    addListener: () => undefined,
    removeListener: () => undefined,
    dispatchEvent: () => false,
  })

/** El PC con sistema, srv-01 listo y el wifi sin conectar. */
const offline = (): HubSnapshot => {
  const ready = initPlayableHub()
  return { ...ready, wifi: { ...(ready.wifi ?? { ssid: 'casa-lab', password: '', failures: 0 }), connected: false } }
}

function setup(initial: HubSnapshot, { locale = 'es', paused = false }: { locale?: Locale; paused?: boolean } = {}) {
  const store = createMemoryHubStore(initial)
  const view = render(
    <HubProvider store={store} ticking={false}>
      <NetworkApp locale={locale} paused={paused} />
    </HubProvider>,
  )
  return { store, user: userEvent.setup(), ...view }
}

const wire = (container: HTMLElement, id: string) => container.querySelector(`path[data-link="${id}"]`)
const packets = (container: HTMLElement) => container.querySelectorAll('svg rect').length
/** La línea visible de "Último tráfico" (la región viva repite solo lo nuevo, oculta). */
const trafficLine = () => screen.getByText(/^Último tráfico:|^Last traffic:/).closest('p')

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('NetworkApp', () => {
  it('con wifi: la topología real, con el PC en 10.0.9.2 y srv-01 con sus servicios', () => {
    const { container } = setup(initPlayableHub())
    const group = screen.getByRole('group', { name: 'Mapa de red' })
    expect(group).toHaveAccessibleDescription(/router casa-lab \(10\.0\.9\.1\)/)
    const names = within(group)
      .getAllByRole('button')
      .map((button) => button.textContent)
    expect(names).toEqual(['internet', 'casa-lab10.0.9.1', 'switch', 'ops-pc10.0.9.2', 'srv-0110.0.9.10OK'])
    expect(wire(container, 'wifi')).toHaveAttribute('data-state', 'up')
    expect(screen.queryByText(/Tu PC no tiene red/)).not.toBeInTheDocument()

    const services = screen.getByRole('list', { name: 'srv-01 · Servicios' })
    expect(
      within(services)
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual(['nginx activo', 'api activo', 'db activo', 'cache activo'])

    // La tabla de enlaces es el texto alternativo del dibujo.
    const table = screen.getByRole('table', { name: 'Enlaces' })
    const rows = within(table)
      .getAllByRole('row')
      .slice(1)
      .map((row) => row.textContent)
    expect(rows).toEqual([
      'internet ⇄ casa-labWAN: la salida a internet (simulada)activo',
      'casa-lab ⇄ ops-pcwifi (radio)activo',
      'casa-lab ⇄ switchinterno del routeractivo',
      'switch ⇄ srv-01cable de red (eth0)activo',
    ])
    expect(screen.getByText(/Todavía no pasó nada por la red/)).toBeInTheDocument()
  })

  it('sin wifi: enlace caído en texto, trazo y cruz; el PC sin IP; srv-01 sin datos; el cable sigue', () => {
    const { container } = setup(offline())
    expect(screen.getByText(/Tu PC no tiene red: sin wifi queda aislado/)).toBeInTheDocument()

    const link = wire(container, 'wifi')
    expect(link).toHaveAttribute('data-state', 'down')
    expect(wire(container, 'eth0')).toHaveAttribute('data-state', 'up')
    expect(wire(container, 'uplink')).toHaveAttribute('data-state', 'up')
    // La cruz sobre el wifi (pixel art de 2 × 2 unidades).
    expect(container.querySelectorAll('svg path[d*="h2v2h-2z"]')).toHaveLength(1)

    expect(screen.getByRole('button', { name: /^ops-pc/ })).toHaveTextContent('ops-pcsin red')
    expect(screen.queryByText('10.0.9.2')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^srv-01/ })).toHaveTextContent('srv-0110.0.9.10sin datos')
    expect(screen.queryByRole('list', { name: 'srv-01 · Servicios' })).not.toBeInTheDocument()

    const table = screen.getByRole('table', { name: 'Enlaces' })
    expect(within(table).getByRole('row', { name: /casa-lab ⇄ ops-pc/ })).toHaveTextContent(
      'caído: el PC no está conectado al wifi',
    )
    expect(within(table).getByRole('row', { name: /switch ⇄ srv-01/ })).toHaveTextContent('activo')
  })

  it('el tráfico sale del diario de la simulación, con su origen y destino reales', () => {
    const snapshot = withTraffic(initPlayableHub(), [
      { from: 'ops-pc', to: 'srv-01', kind: 'icmp' },
      { from: 'srv-01', to: 'ops-pc', kind: 'icmp' },
      { from: 'srv-01', to: 'srv-01', kind: 'http' },
    ])
    expect(trafficOf(snapshot)).toEqual([
      { key: '1', at: snapshot.sim.now - 30_000, kind: 'icmp', from: 'pc', to: 'srv-01' },
      { key: '2', at: snapshot.sim.now - 30_000, kind: 'icmp', from: 'srv-01', to: 'pc' },
      { key: '3', at: snapshot.sim.now - 30_000, kind: 'http', from: 'srv-01', to: 'srv-01' },
    ])
    expect(trafficOf(snapshot).map(routeOf)).toEqual(['pc-srv-01', 'srv-01-pc', null])
  })

  it('sin wifi, nada sale del PC; srv-01 sigue hablando por su cable (y eso sí se anima)', () => {
    const { store, container } = setup(offline())
    act(() => {
      store.dispatch(get('ops-pc', 'http://10.0.9.10/api/health'))
    })
    expect(store.getSnapshot().sim.traffic).toHaveLength(0)
    expect(packets(container)).toBe(0)

    act(() => {
      store.dispatch(get('srv-01', 'https://docs.ops.example/'))
    })
    expect(trafficOf(store.getSnapshot()).at(-1)).toMatchObject({ from: 'srv-01', to: 'internet', kind: 'http' })
    expect(packets(container)).toBe(1)
    expect(trafficLine()).toHaveTextContent('petición HTTP · srv-01 → internet')
  })

  it('solo se anima el tráfico nuevo; lo que ya había al abrir queda en la línea de texto', () => {
    vi.useFakeTimers()
    const before = withTraffic(initPlayableHub(), [
      { from: 'ops-pc', to: 'srv-01', kind: 'ssh' },
      { from: 'srv-01', to: 'ops-pc', kind: 'logs' },
    ])
    const { store, container } = setup(before)
    expect(packets(container)).toBe(0)
    expect(trafficLine()).toHaveTextContent('sesión SSH · ops-pc → srv-01 · hace 30 s (simulados)')
    expect(screen.getByText(/^Reenvío de logs:/).closest('p')).toHaveTextContent(
      'Reenvío de logs: srv-01 → ops-pc · hace 30 s (simulados)',
    )

    act(() => {
      store.dispatch(get('ops-pc', 'http://10.0.9.10/api/health'))
    })
    expect(packets(container)).toBe(1)
    expect(trafficLine()).toHaveTextContent('petición HTTP · ops-pc → srv-01 · hace 0 s (simulados)')

    // Lo que no es tráfico (el reloj, una acción sin red) no anima nada nuevo.
    act(() => {
      store.dispatch({ type: 'server', action: { type: 'tick' } })
    })
    expect(packets(container)).toBe(1)

    // Terminada la animación, el paquete se va.
    act(() => {
      vi.advanceTimersByTime(3000)
    })
    expect(packets(container)).toBe(0)
  })

  it('con "reducir movimiento" no se anima nada: el tráfico queda en texto', () => {
    vi.stubGlobal('matchMedia', media(true))
    const { store, container } = setup(initPlayableHub())
    expect(screen.getByText(/Movimiento reducido: el tráfico se cuenta aquí en texto/)).toBeInTheDocument()
    act(() => {
      store.dispatch(get('ops-pc', 'http://10.0.9.10/api/health'))
    })
    expect(packets(container)).toBe(0)
    expect(trafficLine()).toHaveTextContent('petición HTTP · ops-pc → srv-01')
  })

  it('en pausa (prop de quien integra) tampoco se anima', () => {
    const { store, container } = setup(initPlayableHub(), { paused: true })
    act(() => {
      store.dispatch(get('ops-pc', 'http://10.0.9.10/api/health'))
    })
    expect(packets(container)).toBe(0)
  })

  it('srv-01 sin sistema o instalándose lo dice; con datos, su estado en texto', () => {
    const { unmount } = setup(withPcOnline(initHub()))
    expect(screen.getByRole('button', { name: /^srv-01/ })).toHaveTextContent('sin sistema')
    unmount()

    const degraded = { ...initPlayableHub(), server: serverIn('degraded') }
    setup(degraded, { locale: 'en' })
    expect(screen.getByRole('button', { name: /^srv-01/ })).toHaveTextContent('srv-0110.0.9.10Degraded')
    const services = screen.getByRole('list', { name: 'srv-01 · Services' })
    expect(
      within(services)
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual(['nginx up', 'api down', 'db up', 'cache up'])
  })

  it('elegir un equipo muestra su rol, IP, interfaz y estado; srv-01, sus unidades y puertos', async () => {
    const { user } = setup(initPlayableHub())
    const pc = screen.getByRole('button', { name: /^ops-pc/ })
    await user.click(pc)
    expect(pc).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('heading', { level: 3 })).toHaveTextContent('ops-pc')
    expect(screen.getByText('10.0.9.2/24')).toBeInTheDocument()
    expect(screen.getByText('wlan0')).toBeInTheDocument()
    expect(screen.getByText('conectado por wifi (casa-lab)')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /^casa-lab/ }))
    expect(screen.getByText('203.0.113.42')).toBeInTheDocument()
    expect(screen.getByText('10.0.9.1 (LAN 10.0.9.0/24)')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /^srv-01/ }))
    expect(screen.getByText('v1.4.2')).toBeInTheDocument()
    expect(screen.getByText('reservas-api.service')).toBeInTheDocument()
    expect(screen.getByText('postgresql.service').closest('li')).toHaveTextContent(
      'postgresql.service (puerto 5432) activo',
    )
    // Volver a pulsarlo quita la selección.
    await user.click(screen.getByRole('button', { name: /^srv-01/ }))
    expect(screen.getByText('Elige un equipo para ver sus detalles.')).toBeInTheDocument()
  })

  it('sin wifi, el detalle de srv-01 explica por qué no hay datos; el del PC, que no tiene IP', async () => {
    const { user } = setup(offline())
    await user.click(screen.getByRole('button', { name: /^srv-01/ }))
    expect(screen.getByText('Sin datos: tu PC no tiene red para preguntarle a srv-01.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /^ops-pc/ }))
    expect(screen.getByText('sin IP')).toBeInTheDocument()
  })

  it('se opera con el teclado', async () => {
    const { user } = setup(initReadyHub(), { locale: 'en' })
    await user.tab()
    expect(screen.getByRole('button', { name: 'internet' })).toHaveFocus()
    await user.tab()
    await user.keyboard('{Enter}')
    expect(screen.getByRole('button', { name: /^casa-lab/ })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByText(/Home router: provides the wifi/)).toBeInTheDocument()
  })

  it('los dibujos propios son de 16 × 16', () => {
    for (const art of Object.values(MAP_ART)) {
      expect(art).toHaveLength(16)
      for (const row of art) expect(row).toHaveLength(16)
    }
  })
})
