// Contrato de la ronda 5 §4.3 y Blueprint 09 §15.2: la consola local de srv-01. Arranca al login/MOTD,
// ejecuta comandos de verdad contra la simulación, los trabajos con tiempo avanzan con el reloj del hub,
// `sudo systemctl edit` abre nano, un reinicio vuelve al login, apagado muestra el botón de encendido y
// un restore se vuelve a ver al regresar. Accesible (role="log", input con etiqueta).
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { HubProvider } from '../../state/HubProvider'
import { createMemoryHubStore, initPlayableHub } from '../../state/store'
import type { HubStoreHandle } from '../../state/store'
import { ServerConsole } from '../ServerConsole'

const reduced = (query: string): MediaQueryList => {
  const mql: MediaQueryList = {
    matches: query.includes('reduce'),
    media: query,
    onchange: null,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    addListener: () => undefined,
    removeListener: () => undefined,
    dispatchEvent: () => false,
  }
  return mql
}

beforeEach(() => {
  vi.stubGlobal('matchMedia', reduced)
})
afterEach(() => {
  vi.unstubAllGlobals()
})

function setup(onExit = vi.fn()): { store: HubStoreHandle } {
  const store = createMemoryHubStore(initPlayableHub())
  render(
    <HubProvider store={store} ticking={false}>
      <ServerConsole locale="es" onExit={onExit} />
    </HubProvider>,
  )
  return { store }
}

const log = () => screen.getByRole('log', { name: 'Salida de la consola de srv-01' })
const input = () => screen.getByRole('textbox', { name: 'Línea de comandos de srv-01' })

/** Escribe una línea en el input (sin interpretar llaves) y la envía. */
function run(line: string) {
  const field = input()
  act(() => {
    fireEvent.change(field, { target: { value: line } })
  })
  const form = field.closest('form')
  if (!form) throw new Error('sin formulario')
  act(() => {
    fireEvent.submit(form)
  })
}

/** Avanza el reloj del hub (pasos de 500 ms, como el ticker fino). */
function advance(store: HubStoreHandle, ms: number) {
  act(() => {
    for (let t = 0; t < ms; t += 500) store.dispatch({ type: 'sim', action: { type: 'advance', ms: 500 } })
  })
}

describe('ServerConsole (consola local de srv-01)', () => {
  it('arranca al login de tty1 con el MOTD, con el input listo y un botón para volver', () => {
    setup()
    expect(screen.getByText(/srv-01 login: ops \(autologin\)/)).toBeInTheDocument()
    expect(screen.getByText(/Welcome to OpsServer 1\.0 \(simulated\)/)).toBeInTheDocument()
    expect(input()).toHaveAttribute('data-autofocus')
    expect(input()).toHaveFocus()
    expect(input()).toHaveAccessibleDescription(/Ctrl\+C interrumpe/)
    expect(screen.getByRole('button', { name: 'Volver a la sala' })).toBeInTheDocument()
  })

  it('systemctl status muestra la unidad activa; help lista comandos', async () => {
    setup()
    run('systemctl status nginx')
    await waitFor(() => {
      expect(within(log()).getByText(/Active: active \(running\)/)).toBeInTheDocument()
    })
    run('help')
    expect(within(log()).getByText('systemctl status <unit>')).toBeInTheDocument()
  })

  it('un trabajo con tiempo (restart) corre en primer plano: el input sigue (solo lectura) y vuelve el prompt', async () => {
    const { store } = setup()
    run('sudo systemctl restart api')
    expect(screen.getByText('Ctrl+C para interrumpir')).toBeInTheDocument()
    expect(input()).toHaveAttribute('readonly')
    expect(input()).toHaveFocus()
    advance(store, 5000)
    await waitFor(() => {
      expect(store.getSnapshot().sim.units.api.phase).toBe('running')
    })
    expect(input()).not.toHaveAttribute('readonly')
    expect(screen.queryByText('Ctrl+C para interrumpir')).toBeNull()
    // sudo queda en auth.log.
    expect(store.getSnapshot().sim.journal.some((entry) => entry.id === 'sudo' && entry.m.includes('TTY=tty1'))).toBe(
      true,
    )
  })

  it('Ctrl+C corta un ping (con su resumen) y, sin nada corriendo, descarta la línea', () => {
    const { store } = setup()
    run('ping -c 10 10.0.9.1')
    advance(store, 2000)
    act(() => {
      fireEvent.keyDown(input(), { key: 'c', ctrlKey: true })
    })
    expect(within(log()).getByText(/packets transmitted/)).toBeInTheDocument()
    act(() => {
      fireEvent.change(input(), { target: { value: 'systemctl sta' } })
    })
    act(() => {
      fireEvent.keyDown(input(), { key: 'c', ctrlKey: true })
    })
    expect(within(log()).getByText('systemctl sta^C')).toBeInTheDocument()
    expect(input()).toHaveValue('')
  })

  it('curl desde localhost responde 200 con el JSON (sin wifi del PC)', async () => {
    setup()
    run('curl -s http://localhost/api/health')
    await waitFor(() => {
      expect(within(log()).getByText('{"status":"ok","db":"up","cache":"up","version":"v1.4.2"}')).toBeInTheDocument()
    })
  })

  it('un payload malformado contra v1.4.2 tumba la API (crash)', async () => {
    const { store } = setup()
    run(`curl -s -X POST -H 'Content-Type: application/json' -d '{"room":12,}' http://localhost/api/reservations`)
    await waitFor(() => {
      expect(within(log()).getByText('{"error":"internal error"}')).toBeInTheDocument()
    })
    expect(store.getSnapshot().sim.units.api.phase).toBe('failed')
  })

  it('sudo systemctl edit abre nano; guardar (^O) aplica Restart=', async () => {
    const { store } = setup()
    run('sudo systemctl edit reservas-api')
    const area = await screen.findByRole('textbox', { name: 'Contenido del archivo (drop-in de systemd)' })
    act(() => {
      fireEvent.change(area, { target: { value: '[Service]\nRestart=on-failure\nRestartSec=5s\n' } })
    })
    act(() => {
      fireEvent.keyDown(area, { key: 'o', ctrlKey: true })
    })
    const name = await screen.findByLabelText('Nombre del archivo a escribir:')
    act(() => {
      fireEvent.keyDown(name, { key: 'Enter' })
    })
    await waitFor(() => {
      expect(store.getSnapshot().sim.units.api.config.restart).toBe('on-failure')
    })
    expect(store.getSnapshot().sim.units.api.config.restartSec).toBe(5000)
  })

  it('exit (y el botón) vuelven a la sala', () => {
    const onExit = vi.fn()
    setup(onExit)
    run('exit')
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Volver a la sala' }))
    })
    expect(onExit).toHaveBeenCalledTimes(2)
  })

  it('ufw deny from agrega una regla al firewall', async () => {
    const { store } = setup()
    run('sudo ufw deny from 203.0.113.0/24')
    await waitFor(() => {
      expect(
        store.getSnapshot().sim.ufw.rules.some((rule) => rule.action === 'deny' && rule.from === '203.0.113.0/24'),
      ).toBe(true)
    })
  })

  it('journalctl -f sigue el journal en vivo hasta Ctrl+C', () => {
    const { store } = setup()
    run('journalctl -u nginx -f')
    expect(screen.getByText('siguiendo · Ctrl+C para parar')).toBeInTheDocument()
    act(() => {
      store.dispatch({
        type: 'sim',
        action: { type: 'job', spec: { kind: 'unit', owner: 'pc', verb: 'restart', unit: 'web' } },
      })
    })
    advance(store, 3000)
    expect(within(log()).getAllByText(/Started nginx\.service/).length).toBeGreaterThan(0)
    act(() => {
      fireEvent.keyDown(input(), { key: 'c', ctrlKey: true })
    })
    expect(screen.queryByText('siguiendo · Ctrl+C para parar')).toBeNull()
    expect(within(log()).getByText('^C')).toBeInTheDocument()
  })
})

describe('ServerConsole: la pantalla sigue a la máquina', () => {
  it('sudo reboot muestra el apagado y el arranque, y vuelve al login', async () => {
    const { store } = setup()
    run('sudo reboot')
    expect(screen.getByText('srv-01 arrancando…')).toBeInTheDocument()
    advance(store, 60_000)
    await waitFor(() => {
      expect(store.getSnapshot().sim.host).toBe('up')
    })
    expect(within(log()).getByText(/Reached target reboot\.target/)).toBeInTheDocument()
    // El login nuevo (derivado del arranque): el MOTD aparece otra vez.
    expect(screen.getAllByText(/srv-01 login: ops \(autologin\)/)).toHaveLength(2)
    run('uptime')
    expect(input()).toBeInTheDocument()
  })

  it('después de sudo poweroff queda apagado, con el botón de encendido; encenderlo arranca hasta el login', async () => {
    const { store } = setup()
    run('sudo poweroff')
    advance(store, 6000)
    const power = await screen.findByRole('button', { name: /Encender srv-01/ })
    expect(screen.getByRole('heading', { name: 'srv-01 está apagado' })).toBeInTheDocument()
    expect(screen.queryByRole('textbox')).toBeNull()
    act(() => {
      fireEvent.click(power)
    })
    expect(screen.getByText(/\[power button\] srv-01 powering on/)).toBeInTheDocument()
    advance(store, 60_000)
    await waitFor(() => {
      expect(store.getSnapshot().sim.host).toBe('up')
    })
    expect(screen.getByText(/srv-01 login: ops \(autologin\)/)).toBeInTheDocument()
  })

  it('un restore sigue al salir de la sala: al volver, la consola se engancha y muestra su avance', () => {
    const store = createMemoryHubStore(initPlayableHub())
    const tree = (
      <HubProvider store={store} ticking={false}>
        <ServerConsole locale="es" onExit={vi.fn()} />
      </HubProvider>
    )
    const { unmount } = render(tree)
    run('sudo ops-restore /var/backups/postgres/reservas-2026-10-19_0300.dump')
    unmount()
    advance(store, 12_000)
    render(tree)
    expect(screen.getByText(/pg_restore: restoring data for table "public\.reservations" \d+%/)).toBeInTheDocument()
    expect(screen.getByText('Ctrl+C para interrumpir')).toBeInTheDocument()
    // Pasado el punto sin retorno, Ctrl+C se niega.
    act(() => {
      fireEvent.keyDown(input(), { key: 'c', ctrlKey: true })
    })
    expect(within(log()).getByText(/No se puede interrumpir ahora/)).toBeInTheDocument()
  })
})
