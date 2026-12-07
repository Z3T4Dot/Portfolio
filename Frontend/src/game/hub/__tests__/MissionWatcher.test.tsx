// Blueprint 09 §3.4 (misiones dentro del juego): la Misión 01 se cumple aunque su ventana no esté abierta.
// Con el borde cerrado a los atacantes de la oleada (ufw) y la versión que valida la entrada viva, el
// vigilante la da por cumplida una sola vez: suma los puntos al hub y pasa la partida al resumen.
import { act, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { MissionWatcher } from '../MissionWatcher'
import { buildFirewallScenario } from '../missions/engines/firewall'
import { missionStore } from '../missions/store'
import { HubProvider } from '../state/HubProvider'
import { createMemoryHubStore, initPlayableHub } from '../state/store'

afterEach(() => {
  missionStore.abandon()
})

describe('MissionWatcher', () => {
  it('cumple la Misión 01 fuera de su ventana (ufw + v1.4.3) y suma los puntos una sola vez', () => {
    const store = createMemoryHubStore(initPlayableHub())
    const seed = 1234
    missionStore.open('firewall', seed)
    missionStore.begin(store.getSnapshot().sim.now)
    render(
      <HubProvider store={store} ticking={false}>
        <MissionWatcher />
      </HubProvider>,
    )
    expect(missionStore.getSnapshot()?.phase).toBe('playing')

    act(() => {
      for (const attacker of buildFirewallScenario(seed).attackers)
        store.dispatch({
          type: 'sim',
          action: { type: 'ufw', op: 'add', rule: { action: 'deny', port: null, from: attacker.ip } },
        })
    })
    // El borde solo no alcanza: falta el arreglo en el código.
    expect(missionStore.getSnapshot()?.phase).toBe('playing')

    act(() => {
      store.dispatch({ type: 'sim', action: { type: 'release', version: 'v1.4.3', previous: 'v1.4.2' } })
    })
    expect(missionStore.getSnapshot()?.phase).toBe('debrief')
    const record = store.getSnapshot().missions.firewall
    expect(record?.completed).toBe(true)
    expect(store.getSnapshot().points).toBe(record?.points)
    expect(record?.points).toBeGreaterThan(0)
  })
})
