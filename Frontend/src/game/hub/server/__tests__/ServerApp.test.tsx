// Contrato de la ronda 5 §4.4 y Blueprint 09 §15.2: la ventana Servidor es el MONITOR del PC, de solo
// lectura (sin botones que actúen sobre srv-01: para eso, la terminal). Lee el resumen de srv-01 y, del
// modelo (sim), el firewall (ufw), la política de reinicio de cada unidad, el ataque en curso y la
// operación larga (restore/técnico) con su avance. Sin red o sin sistema, lo dice y por qué.
import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { Locale } from '../../../core/types'
import { HubProvider } from '../../state/HubProvider'
import { createWifi } from '../../net/wifi'
import { createMemoryHubStore, initHub, initPlayableHub, initReadyHub, withPcOnline } from '../../state/store'
import type { HubSnapshot, ServerAction } from '../../state/types'
import { LOG_SHOWN, ServerApp } from '../ServerApp'
import { DEFAULT_PROFILE, setupPlan } from '../setup/plan'

function setup(
  locale: Locale = 'es',
  points = 0,
  initial: HubSnapshot = initPlayableHub(),
  onOpenInstaller?: () => void,
  onOpenWifi?: () => void,
) {
  const store = createMemoryHubStore(initial)
  if (points > 0) store.dispatch({ type: 'mission/completed', mission: 'firewall', points })
  render(
    <HubProvider store={store} ticking={false}>
      <ServerApp
        locale={locale}
        {...(onOpenInstaller ? { onOpenInstaller } : {})}
        {...(onOpenWifi ? { onOpenWifi } : {})}
      />
    </HubProvider>,
  )
  return { store, user: userEvent.setup() }
}

const meter = (name: string) => screen.getByRole('meter', { name })
const server = (action: ServerAction) => ({ type: 'server', action }) as const
const log = () => screen.getByRole('list', { name: 'Registro de srv-01' })

describe('Monitor (ventana Servidor, solo lectura)', () => {
  it('muestra srv-01 con su IP, simulado, estado en texto, medidores, servicios y la política de reinicio', () => {
    setup()
    expect(screen.getByText('srv-01 · 10.0.9.10')).toBeInTheDocument()
    expect(screen.getByText('simulado')).toBeInTheDocument()
    expect(screen.getByText('Operativo')).toBeInTheDocument()
    expect(screen.getByText('v1.4.2')).toBeInTheDocument()

    expect(meter('Salud')).toHaveAttribute('aria-valuenow', '100')
    expect(meter('Salud')).toHaveAttribute('aria-valuetext', '100 de 100')
    expect(meter('Carga')).toHaveAttribute('aria-valuenow', '12')

    const services = screen.getByRole('list', { name: 'Servicios' })
    const items = within(services)
      .getAllByRole('listitem')
      .map((item) => item.textContent)
    expect(items[0]).toBe('●webarribaservidor webRestart=no')
    expect(items[3]).toBe('●cachearribacachéRestart=always')
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.getByText('Sin eventos todavía. Prueba con un ping.')).toBeInTheDocument()
  })

  it('no tiene botones que actúen sobre el servidor: remite a la terminal (firewall activo)', () => {
    setup()
    // Sin red ni sin sistema: no hay ningún botón (el Monitor no actúa).
    expect(screen.queryAllByRole('button')).toHaveLength(0)
    expect(screen.getByText('Firewall')).toBeInTheDocument()
    expect(screen.getByText('activo')).toBeInTheDocument()
    expect(screen.getAllByText(/ssh ops@10\.0\.9\.10/).length).toBeGreaterThan(0)
  })

  it('refleja el daño que llega por la red: degradado y caído, con el aviso y lo que costó', () => {
    const { store } = setup('es', 120)
    act(() => {
      store.dispatch(server({ type: 'send', payload: 'malformed' }))
    })
    expect(meter('Salud')).toHaveAttribute('aria-valuenow', '90')
    expect(screen.queryByRole('alert')).toBeNull()

    act(() => {
      store.dispatch(server({ type: 'send', payload: 'flood' }))
      store.dispatch(server({ type: 'send', payload: 'flood' }))
      store.dispatch(server({ type: 'send', payload: 'flood' }))
    })
    expect(screen.getByText('Caído', { selector: 'dd' })).toBeInTheDocument()
    expect(meter('Carga')).toHaveAttribute('aria-valuenow', '0')
    const alert = screen.getByRole('alert')
    expect(alert).toHaveTextContent('Tu servidor está caído')
    expect(alert).toHaveTextContent('−50 puntos.')
    expect(within(alert).queryByRole('button')).toBeNull()
    expect(store.getSnapshot().points).toBe(70)
  })

  it(`el registro muestra los últimos ${String(LOG_SHOWN)} eventos, el más reciente primero, con la hora simulada`, () => {
    const { store } = setup()
    act(() => {
      for (let i = 0; i < LOG_SHOWN + 3; i++) store.dispatch(server({ type: 'ping' }))
      store.dispatch(server({ type: 'tick' }))
      store.dispatch(server({ type: 'send', payload: 'flood' }))
    })
    const entries = within(log()).getAllByRole('listitem')
    expect(entries).toHaveLength(LOG_SHOWN)
    expect(entries[0]).toHaveTextContent(/^23:48 Sobrecarga/)
    expect(entries[1]).toHaveTextContent(/^23:47 srv-01 respondió al ping/)
  })

  it('muestra la operación larga en curso (restore) con su avance', () => {
    const { store } = setup()
    act(() => {
      store.dispatch({
        type: 'sim',
        action: { type: 'job', spec: { kind: 'restore', owner: 'tty1', dump: 'reservas-2026-10-19_0300.dump' } },
      })
    })
    const bar = screen.getByRole('progressbar', { name: 'Progreso de tarea' })
    expect(bar).toBeInTheDocument()
    expect(screen.getByText('Verificando y restaurando la copia')).toBeInTheDocument()
  })

  it('avisa de un ataque en curso (defiéndete en la terminal)', () => {
    const playable = initPlayableHub()
    const attacked: HubSnapshot = {
      ...playable,
      sim: {
        ...playable.sim,
        threats: {
          ...playable.sim.threats,
          active: {
            kind: 'ssh-bruteforce',
            source: '203.0.113.120',
            started: 0,
            ends: 60_000,
            hits: 0,
            blocked: 0,
            effect: null,
            steps: 0,
          },
        },
      },
    }
    setup('es', 0, attacked)
    expect(screen.getByText(/Ataque en curso: fuerza bruta de SSH desde 203\.0\.113\.120/)).toBeInTheDocument()
  })

  it('en inglés', () => {
    setup('en')
    expect(screen.getByText('Operational')).toBeInTheDocument()
    expect(meter('Health')).toHaveAttribute('aria-valuetext', '100 of 100')
    expect(screen.getByText('Firewall')).toBeInTheDocument()
    expect(screen.getByText('enabled')).toBeInTheDocument()
  })

  it('con el nombre elegido al instalar, el registro usa ese nombre', () => {
    const ready = withPcOnline(initReadyHub({ ...DEFAULT_PROFILE, hostname: 'web-01' }))
    const { store } = setup('es', 0, ready)
    act(() => {
      store.dispatch(server({ type: 'ping' }))
    })
    expect(screen.getByRole('list', { name: 'Registro de web-01' })).toHaveTextContent('web-01 respondió al ping')
  })

  it('fuera de un HubProvider, falla con un mensaje claro', () => {
    const spy = () => render(<ServerApp locale="es" />)
    const original = console.error
    console.error = () => undefined
    try {
      expect(spy).toThrow(/HubProvider/)
    } finally {
      console.error = original
    }
  })

  it('sin sistema: no ofrece acciones; dice que se instala desde el portátil del rack', async () => {
    const onOpenInstaller = vi.fn()
    const { user } = setup('es', 0, withPcOnline(initHub()), onOpenInstaller)
    expect(screen.getByText('srv-01 · 10.0.9.10')).toBeInTheDocument()
    expect(
      screen.getByRole('heading', { name: 'srv-01 no tiene sistema todavía: instálalo desde el portátil del rack.' }),
    ).toBeInTheDocument()
    expect(screen.getByText(/las misiones están bloqueadas: sin servidor no hay misiones/)).toBeInTheDocument()
    expect(screen.queryByRole('meter')).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Ir al portátil del rack' }))
    expect(onOpenInstaller).toHaveBeenCalledTimes(1)
  })

  it('instalándose: el mismo avance que el portátil; al terminar, el panel', () => {
    const { store } = setup('es', 0, withPcOnline(initHub()))
    const profile = { ...DEFAULT_PROFILE, hostname: 'web-01' }
    const plan = setupPlan(profile)
    act(() => {
      store.dispatch({ type: 'server/setup-start', profile })
      store.dispatch({ type: 'server/setup-progress', progress: 0.452, step: plan[3]?.text ?? '' })
    })
    expect(screen.getByText('web-01 · 10.0.9.10')).toBeInTheDocument()
    const bar = screen.getByRole('progressbar', { name: 'Avance' })
    expect(bar).toHaveAttribute('aria-valuenow', '45')
    const status = screen.getByRole('status')
    expect(status).toHaveTextContent('Paso 4 de 10: configuring network 10.0.9.10/24 via 10.0.9.1')

    act(() => {
      store.dispatch({ type: 'server/setup-done' })
    })
    expect(screen.getByText('Operativo')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Registro de web-01' })).toBeInTheDocument()
  })

  it('sin red: no muestra nada de srv-01; dice que falta el wifi y dónde está la clave', async () => {
    const onOpenWifi = vi.fn()
    const offline = { ...initPlayableHub(), wifi: { ...createWifi(7), connected: false } }
    const { user } = setup('es', 0, offline, undefined, onOpenWifi)
    expect(
      screen.getByRole('heading', {
        name: 'Sin red: conéctate al wifi primero (la clave está en el tablero de la sala).',
      }),
    ).toBeInTheDocument()
    expect(screen.getByText(/srv-01 está en la red del laboratorio \(10\.0\.9\.0\/24\)/)).toBeInTheDocument()
    expect(screen.queryByRole('meter')).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Abrir Wifi' }))
    expect(onOpenWifi).toHaveBeenCalledTimes(1)
  })

  it('sin red ni sistema en srv-01, lo primero es la red', () => {
    setup('es', 0, { ...initHub(), os: { installed: true, user: 'a' }, wifi: createWifi(7) })
    expect(screen.getByRole('heading', { name: /^Sin red/ })).toBeInTheDocument()
    expect(screen.queryByText(/no tiene sistema todavía/)).toBeNull()
  })
})
