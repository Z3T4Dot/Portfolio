// Blueprint 09 §15.2: la ventana Misión. Briefing → objetivos → debrief, con el estado del hub inyectado.
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { HubProvider } from '../../state/HubProvider'
import { createMemoryHubStore, initPlayableHub } from '../../state/store'
import type { HubSnapshot } from '../../state/types'
import type { UfwRule } from '../../server/sim/types'
import { MissionApp } from '../MissionApp'
import { DETECTION_ATTACKER_IP } from '../engines'
import { missionStore } from '../store'

afterEach(() => {
  missionStore.abandon()
})

const renderApp = (snapshot: HubSnapshot, missionId: 'firewall' | 'detection' | 'recovery') =>
  render(
    <HubProvider store={createMemoryHubStore(snapshot)} ticking={false}>
      <MissionApp locale="es" missionId={missionId} />
    </HubProvider>,
  )

describe('MissionApp', () => {
  it('muestra el briefing y, al Empezar, los objetivos', () => {
    renderApp(initPlayableHub(), 'firewall')
    expect(screen.getByText('La situación')).toBeInTheDocument()
    expect(screen.getByText('Simulado')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Empezar' }))
    expect(screen.getByText(/Bloquea la oleada en el borde/)).toBeInTheDocument()
    expect(missionStore.getSnapshot()).toMatchObject({ id: 'firewall', phase: 'playing' })
  })

  it('completar la detección muestra «Misión completada» con los puntos', async () => {
    // Hub con el origen del atacante ya cortado en ufw (la respuesta real).
    const base = initPlayableHub()
    const rules: UfwRule[] = [
      { action: 'deny', port: null, from: DETECTION_ATTACKER_IP },
      { action: 'allow', port: 22, from: null },
      { action: 'allow', port: 80, from: null },
    ]
    const snapshot: HubSnapshot = { ...base, sim: { ...base.sim, ufw: { enabled: true, rules } } }

    // Misión en curso con las decisiones correctas ya tomadas.
    missionStore.open('detection', 1)
    missionStore.begin(0)
    missionStore.answer('key-event', ['accepted'])
    missionStore.answer('classify', ['incident'])
    missionStore.answer('severity', ['critical'])
    missionStore.answer('respond', ['block-source', 'contain', 'preserve'])

    renderApp(snapshot, 'detection')
    await waitFor(() => {
      expect(screen.getByText('Misión completada')).toBeInTheDocument()
    })
    expect(screen.getByText(/Total: \d+ pts/)).toBeInTheDocument()
  })

  it('la recuperación comienza desde el briefing y limita el postmortem a tres acciones', () => {
    renderApp(initPlayableHub(), 'recovery')
    expect(screen.getByText(/El hotfix v1.4.4 ya está desplegado/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Empezar' }))

    const first = screen.getByRole('checkbox', { name: /Deploys graduales/ })
    const second = screen.getByRole('checkbox', { name: /Alerta de memoria/ })
    const third = screen.getByRole('checkbox', { name: /Probar el hotfix/ })
    const fourth = screen.getByRole('checkbox', { name: /Runbook/ })
    fireEvent.click(first)
    fireEvent.click(second)
    fireEvent.click(third)

    expect(first).toBeChecked()
    expect(second).toBeChecked()
    expect(third).toBeChecked()
    expect(fourth).toBeDisabled()
  })
})
