// Blueprint 09 §15.2 (componentes) y contrato de la ronda 5 §4.2: la terminal del PC sobre el shell.
// Comandos de verdad (nmcli, ping, ssh…), efectos del escritorio hacia quien la monta (open, start, exit),
// historial con flechas, Tab, Ctrl+L, Escape, la etiqueta de datos simulados (§1.4) y el arranque: escritura
// rápida que se salta con cualquier tecla e instantánea con "reducir movimiento". `ssh` abre srv-01 dentro de
// la misma ventana; `exit` vuelve al PC y un reinicio de srv-01 corta la conexión.
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Locale } from '../../../core/types'
import { createWifi } from '../../net/wifi'
import { HubProvider } from '../../state/HubProvider'
import { createMemoryHubStore, initHub, initPlayableHub, withPcOnline, type HubStoreHandle } from '../../state/store'
import type { HubSnapshot } from '../../state/types'
import { Terminal, type Effect } from '../Terminal'

const BANNER = 'OpsOS 1.0 (simulated) · operator@ops-pc · pts/1'
const HINT_ES = 'Escribe help para ver qué puedes hacer. La guía está en el navegador: open browser.'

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

function setup(options: { locale?: Locale; focusOnMount?: boolean; initial?: HubSnapshot } = {}): {
  store: HubStoreHandle
  onEffect: ReturnType<typeof vi.fn<(effect: Effect) => void>>
  input: HTMLElement
  log: HTMLElement
  user: ReturnType<typeof userEvent.setup>
  rerender: (locale: Locale) => void
} {
  const { locale = 'es', focusOnMount = false, initial = initPlayableHub() } = options
  const store = createMemoryHubStore(initial)
  const onEffect = vi.fn<(effect: Effect) => void>()
  const tree = (lang: Locale) => (
    <HubProvider store={store} ticking={false}>
      <Terminal locale={lang} onEffect={onEffect} focusOnMount={focusOnMount} />
    </HubProvider>
  )
  const view = render(tree(locale))
  const input = screen.getByRole('textbox', { name: locale === 'es' ? 'Comando' : 'Command' })
  const log = screen.getByRole('log', { name: locale === 'es' ? 'Salida de la terminal' : 'Terminal output' })
  return {
    store,
    onEffect,
    input,
    log,
    user: userEvent.setup(),
    rerender: (lang) => {
      view.rerender(tree(lang))
    },
  }
}

/** Escribe una línea tal cual (sin interpretar llaves) y la envía. */
function run(line: string) {
  const field = screen.getByRole('textbox')
  act(() => {
    fireEvent.change(field, { target: { value: line } })
  })
  const form = field.closest('form')
  if (!form) throw new Error('sin formulario')
  act(() => {
    fireEvent.submit(form)
  })
}

/** El prompt de la línea de comandos (lo que hay antes del input). */
const promptText = () =>
  screen.getByRole('textbox').closest('form')?.querySelector('[aria-hidden="true"]')?.textContent.trim() ?? ''

/** Avanza el reloj del hub (pasos de 500 ms, como el ticker fino). */
function advance(store: HubStoreHandle, ms: number) {
  act(() => {
    for (let t = 0; t < ms; t += 500) store.dispatch({ type: 'sim', action: { type: 'advance', ms: 500 } })
  })
}

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('Terminal', () => {
  it('tiene un input con etiqueta, un log anunciado y la etiqueta permanente de datos simulados', () => {
    const { input, log } = setup()
    expect(log).toHaveAttribute('aria-live', 'polite')
    expect(input).toHaveAccessibleDescription(/Tab completa/)
    expect(screen.getByRole('button', { name: /^Datos simulados/ })).toBeInTheDocument()
    expect(promptText()).toBe('operator@ops-pc:~$')
  })

  it('help + Enter muestra la ayuda del PC en el log, con el eco del comando', async () => {
    const { input, log, user } = setup()
    await user.type(input, 'help{Enter}')
    expect(within(log).getByText('nmcli device wifi list')).toBeInTheDocument()
    expect(within(log).getByText('Las redes al alcance.')).toBeInTheDocument()
    expect(within(log).getAllByText('help').length).toBeGreaterThan(0)
    expect(input).toHaveValue('')
  })

  it('start firewall entrega el efecto start y marca la misión empezada', async () => {
    const { input, log, onEffect, store, user } = setup()
    await user.type(input, 'start firewall{Enter}')
    expect(onEffect.mock.calls).toEqual([[{ type: 'start', mission: 'firewall' }]])
    expect(within(log).getByText('Iniciando la misión firewall…')).toBeInTheDocument()
    expect(store.getSnapshot().missions.firewall).toMatchObject({ started: true })
  })

  it('open, exit y la etiqueta de datos simulados también son efectos', async () => {
    const { input, onEffect, user } = setup()
    await user.type(input, 'abrir red{Enter}')
    await user.type(input, 'open browser{Enter}')
    await user.type(input, 'salir{Enter}')
    await user.click(screen.getByRole('button', { name: /^Datos simulados/ }))
    expect(onEffect.mock.calls).toEqual([
      [{ type: 'open', app: 'network' }],
      [{ type: 'open', app: 'browser' }],
      [{ type: 'exit' }],
      [{ type: 'open', app: 'about' }],
    ])
  })

  it('un comando desconocido muestra el error de bash y sugiere el más cercano', async () => {
    const { input, log, user } = setup()
    await user.type(input, 'strat{Enter}')
    expect(within(log).getByText('-bash: strat: command not found')).toBeInTheDocument()
    expect(within(log).getByText('¿Quisiste decir start? (help lista los comandos)')).toBeInTheDocument()
  })

  it('↑ recupera el historial y ↓ vuelve a la línea que se estaba escribiendo', async () => {
    const { input, user } = setup()
    await user.type(input, 'wifi{Enter}')
    await user.type(input, 'whoami{Enter}')
    await user.type(input, 'he')
    await user.keyboard('{ArrowUp}')
    expect(input).toHaveValue('whoami')
    await user.keyboard('{ArrowUp}')
    expect(input).toHaveValue('wifi')
    await user.keyboard('{ArrowUp}')
    expect(input).toHaveValue('wifi')
    await user.keyboard('{ArrowDown}')
    expect(input).toHaveValue('whoami')
    await user.keyboard('{ArrowDown}')
    expect(input).toHaveValue('he')
  })

  it('Tab completa sin sacar el foco; con la línea vacía, Tab sale de la terminal', async () => {
    const { input, user } = setup()
    await user.type(input, 'nmc')
    await user.keyboard('{Tab}')
    expect(input).toHaveValue('nmcli ')
    expect(input).toHaveFocus()
    await user.clear(input)
    await user.type(input, 'open bro')
    await user.keyboard('{Tab}')
    expect(input).toHaveValue('open browser ')

    await user.clear(input)
    await user.keyboard('{Tab}')
    expect(input).not.toHaveFocus()
  })

  it('Ctrl+L limpia la pantalla (también el arranque) y conserva el historial', async () => {
    vi.stubGlobal('matchMedia', media(true))
    const { input, log, user } = setup()
    await user.type(input, 'help{Enter}')
    expect(within(log).getByText('nmcli device wifi list')).toBeInTheDocument()
    await user.keyboard('{Control>}l{/Control}')
    expect(within(log).queryByText('nmcli device wifi list')).toBeNull()
    expect(screen.queryByText(BANNER)).toBeNull()
    await user.keyboard('{ArrowUp}')
    expect(input).toHaveValue('help')
  })

  it('Escape borra la línea', async () => {
    const { input, user } = setup()
    await user.type(input, 'missions')
    await user.keyboard('{Escape}')
    expect(input).toHaveValue('')
  })

  it('un clic en la pantalla lleva el foco al input', async () => {
    const { input, log, user } = setup()
    expect(input).not.toHaveFocus()
    await user.click(log)
    expect(input).toHaveFocus()
  })

  it('focusOnMount enfoca el input al montar', () => {
    const { input } = setup({ focusOnMount: true })
    expect(input).toHaveFocus()
  })

  it('en inglés, el cromo cambia de idioma y la salida del sistema no se marca', () => {
    vi.stubGlobal('matchMedia', media(true))
    setup({ locale: 'en' })
    expect(screen.getByRole('button', { name: /^Simulated data/ })).toBeInTheDocument()
    expect(
      screen.getByText('Type help to see what you can do. The guide is in the browser: open browser.'),
    ).toBeInTheDocument()
    expect(screen.getByText(BANNER)).not.toHaveAttribute('lang')
  })
})

describe('Terminal: arranque', () => {
  it('se escribe rápido una sola vez y no deja temporizadores vivos', () => {
    vi.useFakeTimers()
    setup()
    expect(screen.queryByText(BANNER)).toBeNull()
    act(() => {
      vi.advanceTimersByTime(80)
    })
    expect(screen.queryByText(BANNER)).toBeNull()
    expect(screen.getByText(/^OpsOS 1/)).toBeInTheDocument()
    act(() => {
      vi.advanceTimersByTime(3000)
    })
    expect(screen.getByText(BANNER)).toBeInTheDocument()
    expect(screen.getByText(HINT_ES)).toBeInTheDocument()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('terminado, un cambio de idioma no lo vuelve a escribir', () => {
    vi.useFakeTimers()
    const { rerender } = setup({ locale: 'en' })
    act(() => {
      vi.advanceTimersByTime(3000)
    })
    rerender('es')
    expect(screen.getByText(HINT_ES)).toBeInTheDocument()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('cualquier tecla lo salta', () => {
    vi.useFakeTimers()
    const { input } = setup()
    expect(screen.queryByText(HINT_ES)).toBeNull()
    fireEvent.keyDown(input, { key: 'Shift' })
    expect(screen.getByText(BANNER)).toBeInTheDocument()
    expect(screen.getByText(HINT_ES)).toBeInTheDocument()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('con "reducir movimiento" es instantáneo, y la salida del sistema va marcada en inglés', () => {
    vi.useFakeTimers()
    vi.stubGlobal('matchMedia', media(true))
    setup()
    expect(screen.getByText(BANNER)).toHaveAttribute('lang', 'en')
    expect(screen.getByText('wlan0: connected to casa-lab · 10.0.9.2/24 via 10.0.9.1')).toBeInTheDocument()
    expect(screen.getByText(HINT_ES)).not.toHaveAttribute('lang')
    expect(vi.getTimerCount()).toBe(0)
  })

  it('sin wifi, el arranque dice que no hay red y cómo conectarse (sin la clave)', () => {
    vi.stubGlobal('matchMedia', media(true))
    const offline = { ...initPlayableHub(), wifi: { ...createWifi(7), connected: false } }
    setup({ initial: offline })
    expect(screen.getByText('wlan0: disconnected · Network is unreachable')).toBeInTheDocument()
    expect(screen.getByText(/^Sin red: conecta el wifi \(nmcli device wifi connect casa-lab/)).toBeInTheDocument()
    expect(screen.queryByText(new RegExp(createWifi(7).password))).toBeNull()
  })
})

describe('Terminal: el wifi con nmcli (y los alias)', () => {
  it('sin red no llega a nada; con la clave del tablero conecta y el hub cuenta los intentos', () => {
    vi.stubGlobal('matchMedia', media(true))
    const wifi = createWifi(7)
    const { store, log } = setup({ initial: { ...initPlayableHub(), wifi: { ...wifi, connected: false } } })
    run('ping -c 1 srv-01')
    expect(within(log).getByText('ping: srv-01: Temporary failure in name resolution')).toBeInTheDocument()

    run('nmcli device wifi connect casa-lab password noche-mal-0000')
    expect(within(log).getByText(/Secrets were required, but not provided/)).toBeInTheDocument()
    expect(store.getSnapshot().wifi).toMatchObject({ connected: false, failures: 1 })

    run(`nmcli device wifi connect casa-lab password ${wifi.password}`)
    expect(within(log).getByText(/Device 'wlan0' successfully activated/)).toBeInTheDocument()
    expect(store.getSnapshot().wifi).toMatchObject({ connected: true, failures: 0 })
    expect(within(log).queryByText(new RegExp(`activated.*${wifi.password}`))).toBeNull()

    run('nmcli device disconnect wlan0')
    expect(store.getSnapshot().wifi).toMatchObject({ connected: false })
    run(`connect ${wifi.password}`)
    expect(store.getSnapshot().wifi).toMatchObject({ connected: true })
    expect(within(log).getByText(/Conectado a casa-lab: tu PC es 10\.0\.9\.2/)).toBeInTheDocument()
  })

  it('ping es un trabajo: corre con el reloj del hub y deja su resumen', () => {
    vi.stubGlobal('matchMedia', media(true))
    const { store, log } = setup()
    run('ping -c 2 srv-01')
    expect(screen.getByText('Ctrl+C para interrumpir')).toBeInTheDocument()
    advance(store, 4000)
    expect(within(log).getByText(/2 packets transmitted, 2 received/)).toBeInTheDocument()
    expect(screen.queryByText('Ctrl+C para interrumpir')).toBeNull()
  })
})

describe('Terminal: ssh abre srv-01 en la misma ventana', () => {
  it('el prompt pasa a ops@srv-01, los comandos corren allí y exit vuelve al PC', () => {
    vi.stubGlobal('matchMedia', media(true))
    const { store, log } = setup()
    run('ssh ops@10.0.9.10')
    expect(within(log).getByText(/Welcome to OpsServer 1\.0 \(simulated\)/)).toBeInTheDocument()
    expect(promptText()).toBe('ops@srv-01:~$')
    expect(screen.getByText(/operator@ops-pc → ssh ops@10\.0\.9\.10/)).toBeInTheDocument()
    expect(
      store.getSnapshot().sim.journal.some((entry) => entry.m.includes('Accepted publickey for ops from 10.0.9.2')),
    ).toBe(true)

    run('systemctl status nginx')
    expect(within(log).getByText(/Active: active \(running\)/)).toBeInTheDocument()

    run('exit')
    expect(within(log).getByText('logout')).toBeInTheDocument()
    expect(within(log).getByText('Connection to 10.0.9.10 closed.')).toBeInTheDocument()
    expect(promptText()).toBe('operator@ops-pc:~$')
    expect(store.getSnapshot().sim.journal.some((entry) => entry.m.includes('session closed for user ops'))).toBe(true)
  })

  it('sudo reboot dentro de ssh corta la conexión desde el otro lado', () => {
    vi.stubGlobal('matchMedia', media(true))
    const { store, log } = setup()
    run('ssh srv-01')
    run('sudo reboot')
    expect(within(log).getByText(/The system will reboot now!/)).toBeInTheDocument()
    expect(within(log).getByText('Connection to 10.0.9.10 closed by remote host.')).toBeInTheDocument()
    expect(promptText()).toBe('operator@ops-pc:~$')
    expect(store.getSnapshot().sim.host).toBe('down')
    // srv-01 todavía arranca: ssh no tiene ruta.
    run('ssh srv-01')
    expect(within(log).getByText(/port 22: No route to host/)).toBeInTheDocument()
  })

  it('si srv-01 se reinicia por su cuenta o el PC pierde el wifi, la sesión se cae sola', () => {
    vi.stubGlobal('matchMedia', media(true))
    const { store, log } = setup()
    run('ssh srv-01')
    act(() => {
      store.dispatch({ type: 'wifi/forget' })
    })
    expect(within(log).getByText('client_loop: send disconnect: Broken pipe')).toBeInTheDocument()
    expect(promptText()).toBe('operator@ops-pc:~$')
    run('whoami')
    expect(within(log).getByText('operator')).toBeInTheDocument()
  })

  it('sin wifi no hay ssh; con srv-01 sin sistema, no hay ruta', () => {
    vi.stubGlobal('matchMedia', media(true))
    const { log } = setup({ initial: withPcOnline(initHub()) })
    run('ssh ops@10.0.9.10')
    expect(within(log).getByText('ssh: connect to host 10.0.9.10 port 22: No route to host')).toBeInTheDocument()
    expect(within(log).getByText(/srv-01 todavía no tiene sistema/)).toBeInTheDocument()
    expect(promptText()).toBe('operator@ops-pc:~$')
  })
})
