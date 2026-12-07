// Contrato de la ronda 5 §4.4: la app Logs es el journal de srv-01 reenviado al PC (log forwarder), de
// solo lectura y la misma fuente que journalctl y el Monitor. Sin wifi, se detiene y lo dice; srv-01
// caído, dice que no responde; filtra. Nada "sigue funcionando" sin red (dirección del owner).
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { HubProvider } from '../../state/HubProvider'
import { createMemoryHubStore, initPlayableHub } from '../../state/store'
import type { HubSnapshot } from '../../state/types'
import { createWifi } from '../../net/wifi'
import { LogsApp } from '../LogsApp'

function setup(initial: HubSnapshot = initPlayableHub()) {
  const store = createMemoryHubStore(initial)
  // Un poco de actividad en srv-01 para que haya journal reenviado.
  act(() => {
    store.dispatch({
      type: 'sim',
      action: {
        type: 'http',
        from: 'srv-01',
        request: { method: 'GET', url: 'http://localhost/api/health', headers: [], body: null, maxTime: null },
      },
    })
    store.dispatch({ type: 'sim', action: { type: 'advance', ms: 1000 } })
  })
  render(
    <HubProvider store={store} ticking={false}>
      <LogsApp locale="es" />
    </HubProvider>,
  )
  return { store }
}

const region = () => screen.getByRole('log', { name: 'Journal de srv-01, reenviado al PC (simulado)' })

describe('LogsApp (reenvío del journal de srv-01)', () => {
  it('con red, muestra el journal reenviado en vivo y una etiqueta de simulado', () => {
    setup()
    expect(screen.getByText('En vivo')).toBeInTheDocument()
    expect(within(region()).getAllByRole('listitem').length).toBeGreaterThan(0)
    expect(screen.getByText('Simulado')).toBeInTheDocument()
    // Remite a la terminal (es solo lectura).
    expect(screen.getByText(/Para actuar, usa la terminal/)).toBeInTheDocument()
  })

  it('sin wifi, el reenvío se detiene y lo dice (no "sigue funcionando")', () => {
    const offline: HubSnapshot = { ...initPlayableHub(), wifi: { ...createWifi(7), connected: false } }
    setup(offline)
    expect(screen.getByText('Sin datos: el PC no tiene red')).toBeInTheDocument()
    expect(screen.getByText(/El reenvío de logs se detuvo/)).toBeInTheDocument()
    expect(screen.queryByText('En vivo')).toBeNull()
  })

  it('el filtro reduce las líneas y anuncia cuántas coinciden', () => {
    setup()
    const before = within(region()).getAllByRole('listitem').length
    act(() => {
      fireEvent.change(screen.getByRole('searchbox', { name: 'Filtrar' }), { target: { value: 'reservas-api' } })
    })
    const after = within(region()).queryAllByRole('listitem').length
    expect(after).toBeLessThanOrEqual(before)
    expect(screen.getByRole('status').textContent).toMatch(/coinciden/)
  })

  it('srv-01 caído: dice que no responde (último dato hace N min)', () => {
    const { store } = setup()
    act(() => {
      // Tres floods tumban la API (resumen), pero el journal del sim sigue siendo la fuente; forzamos la
      // caída real con un reinicio forzado a mitad de un restore no hace falta: basta parar servicios.
      store.dispatch({
        type: 'sim',
        action: { type: 'job', spec: { kind: 'reboot', owner: 'tty1', forced: false, poweroff: true } },
      })
      for (let i = 0; i < 12; i += 1) store.dispatch({ type: 'sim', action: { type: 'advance', ms: 500 } })
    })
    expect(screen.getByText(/srv-01 no responde · último dato hace \d+ min/)).toBeInTheDocument()
  })
})
