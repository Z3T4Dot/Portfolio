// Dirección del hub de 2026-10-19 y Blueprint 09 §15.2 (componentes), §12 (accesibilidad): el
// instalador de srv-01 en el portátil del rack. Se recorre entero con el teclado (↑ ↓ eligen, Enter
// confirma, el foco va a cada título), valida el nombre de host, "Instalar" despacha setup-start con el
// perfil y desde ahí muestra el avance del store; listo, abre el panel; y salir no detiene la instalación.
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Locale } from '../../../../core/types'
import { HubProvider } from '../../../state/HubProvider'
import { createMemoryHubStore, initHub, initReadyHub, reduceHub } from '../../../state/store'
import type { HubAction, HubSnapshot } from '../../../state/types'
import { DEFAULT_PROFILE, SETUP_TOTAL_MS, setupPlan } from '../plan'
import { ServerInstaller } from '../ServerInstaller'

const START: HubAction = { type: 'server/setup-start', profile: DEFAULT_PROFILE }
const PLAN = setupPlan(DEFAULT_PROFILE)

function setup({
  locale = 'es',
  initial = initHub(),
  focusOnMount,
}: { locale?: Locale; initial?: HubSnapshot; focusOnMount?: boolean } = {}) {
  const store = createMemoryHubStore(initial)
  const onExit = vi.fn()
  const onOpenPanel = vi.fn()
  render(
    <HubProvider store={store} ticking={false}>
      <ServerInstaller
        locale={locale}
        onExit={onExit}
        onOpenPanel={onOpenPanel}
        {...(focusOnMount === undefined ? {} : { focusOnMount })}
      />
    </HubProvider>,
  )
  return { store, onExit, onOpenPanel, user: userEvent.setup() }
}

const heading = () => screen.getByRole('heading', { level: 2 })
const radio = (name: string) => screen.getByRole('radio', { name })
const hostInput = () => screen.getByRole('textbox', { name: 'Nombre de host' })

afterEach(() => {
  vi.useRealTimers()
})

describe('ServerInstaller: asistente', () => {
  it('arranca en modo texto, etiquetado como simulado, con el foco en el título', () => {
    setup()
    expect(heading()).toHaveTextContent('Instalación del servidor')
    expect(heading()).toHaveFocus()
    expect(screen.getByText('Simulado')).toBeInTheDocument()
    expect(screen.getByText('Portátil del rack · consola de srv-01')).toBeInTheDocument()
    // Salida del sistema en inglés, marcada como tal en la página en español.
    const boot = screen.getByText('no operating system found on sda: starting installer')
    expect(boot.closest('[lang]')).toHaveAttribute('lang', 'en')
    expect(screen.getByRole('button', { name: 'Empezar' })).toBeInTheDocument()
  })

  it('se recorre solo con el teclado: ↑ ↓ eligen (también desde el título), Enter confirma, el foco va a cada título', async () => {
    const { store, user } = setup()
    await user.keyboard('{Enter}')
    expect(heading()).toHaveTextContent('Nombre del servidor')
    expect(heading()).toHaveFocus()
    expect(screen.getByText('Paso 1 de 6')).toBeInTheDocument()
    expect(hostInput()).toHaveValue('srv-01')

    await user.tab()
    expect(hostInput()).toHaveFocus()
    await user.clear(hostInput())
    await user.type(hostInput(), 'web-01{Enter}')

    expect(heading()).toHaveTextContent('Rol del servidor')
    expect(heading()).toHaveFocus()
    expect(radio('Todo en uno · recomendado')).toBeChecked()
    expect(radio('Web')).toHaveAccessibleDescription('Afinado para servir páginas: más trabajadores para web y caché.')
    await user.keyboard('{ArrowDown}')
    expect(radio('Web')).toBeChecked()
    expect(radio('Web')).toHaveFocus()
    await user.keyboard('{ArrowDown}')
    expect(radio('API')).toBeChecked()
    await user.keyboard('{ArrowUp}')
    expect(radio('Web')).toBeChecked()
    await user.keyboard('{Enter}')

    expect(heading()).toHaveTextContent('Discos (RAID)')
    expect(radio('RAID 1, espejo · recomendado')).toBeChecked()
    expect(radio('RAID 1, espejo · recomendado')).toHaveAccessibleDescription(/si uno se muere, el servidor sigue/)
    await user.keyboard('{ArrowDown}{Enter}')

    expect(heading()).toHaveTextContent('Acceso SSH')
    expect(radio('Solo llaves · recomendado')).toHaveAccessibleDescription(/fuerza bruta no tiene nada que probar/)
    await user.keyboard('{ArrowDown}{Enter}')

    expect(heading()).toHaveTextContent('Firewall')
    expect(radio('Negar por defecto · recomendado')).toHaveAccessibleDescription(/Todo cerrado salvo lo necesario/)
    await user.keyboard('{ArrowDown}{Enter}')

    expect(heading()).toHaveTextContent('Revisar e instalar')
    expect(heading()).toHaveFocus()
    expect(screen.getByText('Paso 6 de 6')).toBeInTheDocument()
    expect(screen.getByText('web-01.lab.test')).toBeInTheDocument()
    expect(screen.getByText('10.0.9.10/24 · gw 10.0.9.1')).toBeInTheDocument()
    const risky = screen.getByRole('list', { name: /el servidor queda más expuesto/ })
    expect(
      within(risky)
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual([
      '! Sin RAID: Un solo disco: más simple, pero si ese disco falla se pierde todo.',
      '! Contraseña: Cómodo, pero cualquiera en la red puede intentar adivinarla una y otra vez.',
      '! Apagado: Cada puerto queda abierto: un servicio expuesto por error se ve desde toda la red.',
    ])
    expect(store.getSnapshot().serverSetup?.phase).toBe('none')

    await user.keyboard('{Enter}')
    expect(store.getSnapshot().serverSetup).toEqual({
      phase: 'installing',
      progress: 0,
      step: 'detecting hardware: 2 disks (sda, sdb), 16 GiB RAM, nic0',
      profile: { hostname: 'web-01', role: 'web', raid: 'none', sshKeys: false, firewall: false },
    })
    expect(heading()).toHaveTextContent('Instalando web-01')
    expect(heading()).toHaveFocus()
  })

  it('con lo recomendado, la revisión no avisa de riesgos', async () => {
    const { user } = setup()
    for (let i = 0; i < 6; i++) await user.keyboard('{Enter}')
    expect(heading()).toHaveTextContent('Revisar e instalar')
    expect(screen.queryByText(/queda más expuesto/)).toBeNull()
  })

  it('valida el nombre de host: dice qué está mal, marca el campo y lo enfoca', async () => {
    const { store, user } = setup()
    await user.keyboard('{Enter}')
    const input = hostInput()
    await user.clear(input)
    await user.type(input, 'Srv 01{Enter}')
    expect(heading()).toHaveTextContent('Nombre del servidor')
    expect(input).toHaveAttribute('aria-invalid', 'true')
    expect(input).toHaveFocus()
    expect(input).toHaveAccessibleDescription(
      /Solo minúsculas, números y guiones: sin espacios, tildes ni otros signos\./,
    )

    // Después del primer intento, se valida mientras escribe.
    await user.clear(input)
    expect(screen.getByText('Escribe un nombre para el servidor.')).toBeInTheDocument()
    await user.type(input, '1srv')
    expect(screen.getByText('Empieza con una letra y no termines con un guion.')).toBeInTheDocument()
    await user.clear(input)
    await user.type(input, 'x'.repeat(16))
    expect(screen.getByText('Máximo 15 caracteres.')).toBeInTheDocument()

    await user.clear(input)
    await user.type(input, 'DB-01')
    expect(input).not.toHaveAttribute('aria-invalid')
    expect(screen.getByText('En la red: db-01.lab.test')).toBeInTheDocument()
    await user.keyboard('{Enter}')
    expect(heading()).toHaveTextContent('Rol del servidor')
    for (let i = 0; i < 4; i++) await user.keyboard('{Enter}')
    expect(screen.getByText('db-01.lab.test')).toBeInTheDocument()
    expect(store.getSnapshot().serverSetup?.phase).toBe('none')
  })

  it('Atrás conserva lo elegido; Volver a la sala sale sin instalar nada', async () => {
    const { store, onExit, user } = setup()
    await user.click(screen.getByRole('button', { name: 'Empezar' }))
    await user.click(screen.getByRole('button', { name: 'Siguiente' }))
    await user.click(radio('API'))
    await user.click(screen.getByRole('button', { name: 'Siguiente' }))
    await user.click(screen.getByRole('button', { name: 'Atrás' }))
    expect(heading()).toHaveTextContent('Rol del servidor')
    expect(radio('API')).toBeChecked()

    await user.click(screen.getByRole('button', { name: 'Volver a la sala' }))
    expect(onExit).toHaveBeenCalledTimes(1)
    expect(store.getSnapshot().serverSetup?.phase).toBe('none')
  })

  it('con focusOnMount={false} no mueve el foco al montar', () => {
    setup({ focusOnMount: false })
    expect(heading()).not.toHaveFocus()
  })

  it('en inglés', async () => {
    const { user } = setup({ locale: 'en' })
    expect(heading()).toHaveTextContent('Server installation')
    expect(screen.getByText('no operating system found on sda: starting installer').closest('[lang]')).toBeNull()
    await user.keyboard('{Enter}{Enter}')
    expect(heading()).toHaveTextContent('Server role')
    expect(radio('All-in-one · recommended')).toBeChecked()
  })
})

describe('ServerInstaller: instalación en el estado del hub', () => {
  it('muestra el avance del store: porcentaje, paso en curso y registro de lo terminado', () => {
    const { store } = setup({ initial: reduceHub(initHub(), START) })
    expect(heading()).toHaveTextContent('Instalando srv-01')
    const bar = screen.getByRole('progressbar', { name: 'Avance' })
    expect(bar).toHaveAttribute('aria-valuenow', '0')

    act(() => {
      store.dispatch({ type: 'server/setup-progress', progress: 0.452, step: PLAN[3]?.text ?? '' })
    })
    expect(bar).toHaveAttribute('aria-valuenow', '45')
    expect(bar).toHaveAttribute('aria-valuetext', '45 % · configuring network 10.0.9.10/24 via 10.0.9.1')
    expect(bar).toHaveTextContent('[###########.............]')
    expect(screen.getByText('Paso 4 de 10:')).toBeInTheDocument()

    const log = screen.getByRole('list')
    expect(
      within(log)
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual([
      '[  OK  ] hecho: detecting hardware: 2 disks (sda, sdb), 16 GiB RAM, nic0',
      '[  OK  ] hecho: partitioning RAID 1: mirroring sda + sdb',
      '[  OK  ] hecho: installing base system',
      '[ .... ] en curso: configuring network 10.0.9.10/24 via 10.0.9.1',
    ])
    // Se anuncia el paso, no cada punto de avance.
    expect(screen.getByRole('status')).toHaveTextContent('Paso 4 de 10: configuring network 10.0.9.10/24 via 10.0.9.1')
    expect(
      screen.getByText('La instalación sigue: puedes volver a la sala y mirar el portátil del rack.'),
    ).toBeInTheDocument()
  })

  it('listo: "srv-01 listo" (con el foco en el título) y "Abrir el panel del servidor" llama a onOpenPanel', async () => {
    const { store, onOpenPanel, onExit, user } = setup({ initial: reduceHub(initHub(), START) })
    act(() => {
      store.dispatch({ type: 'server/setup-done' })
    })
    expect(heading()).toHaveTextContent('srv-01 listo')
    expect(heading()).toHaveFocus()
    expect(screen.getByRole('status')).toHaveTextContent('srv-01 listo')
    expect(within(screen.getByRole('list')).getAllByRole('listitem')).toHaveLength(PLAN.length)
    expect(screen.queryByRole('progressbar')).toBeNull()

    await user.click(screen.getByRole('button', { name: 'Abrir el panel del servidor' }))
    expect(onOpenPanel).toHaveBeenCalledTimes(1)
    await user.click(screen.getByRole('button', { name: 'Volver a la sala' }))
    expect(onExit).toHaveBeenCalledTimes(1)
  })

  it('con srv-01 ya instalado, abre directo en "listo" con el nombre elegido', () => {
    setup({ initial: initReadyHub({ ...DEFAULT_PROFILE, hostname: 'web-01' }) })
    expect(heading()).toHaveTextContent('web-01 listo')
    expect(screen.getByText(/web-01 ya tiene sistema y responde en 10\.0\.9\.10 \(simulado\)/)).toBeInTheDocument()
  })

  it('Volver a la sala mientras instala: sale y la instalación sigue en segundo plano hasta terminar', () => {
    vi.useFakeTimers()
    const store = createMemoryHubStore(reduceHub(initHub(), START))
    const onExit = vi.fn()
    const installer = <ServerInstaller locale="es" onExit={onExit} onOpenPanel={() => undefined} />
    const { rerender } = render(<HubProvider store={store}>{installer}</HubProvider>)

    act(() => {
      vi.advanceTimersByTime(SETUP_TOTAL_MS / 4)
    })
    expect(screen.getByRole('progressbar', { name: 'Avance' })).toHaveAttribute('aria-valuenow', '25')

    fireEvent.click(screen.getByRole('button', { name: 'Volver a la sala' }))
    expect(onExit).toHaveBeenCalledTimes(1)
    // La sala ya no muestra el instalador; el proveedor sigue montado.
    rerender(
      <HubProvider store={store}>
        <p>sala</p>
      </HubProvider>,
    )
    act(() => {
      vi.advanceTimersByTime(SETUP_TOTAL_MS / 4)
    })
    expect(store.getSnapshot().serverSetup).toMatchObject({ phase: 'installing', progress: 0.5 })
    act(() => {
      vi.advanceTimersByTime(SETUP_TOTAL_MS / 2)
    })
    expect(store.getSnapshot().serverSetup?.phase).toBe('ready')

    rerender(<HubProvider store={store}>{installer}</HubProvider>)
    expect(heading()).toHaveTextContent('srv-01 listo')
  })
})
