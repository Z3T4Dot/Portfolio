// Dirección del hub de 2026-10-19: cuando falta algo, el PJ lo susurra una vez al llegar a la sala y
// otra al entrar al PC sin sistema; nunca repite una frase, pero al volver avisa de lo siguiente que
// falta. Lo que susurra se anuncia en una región viva (el globo de la escena es aria-hidden).
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createRoutesStub } from 'react-router'
import { HubPage, type HubLinks } from '../HubPage'
import { SPEECH, type SpeechLine } from '../speech'
import { missionStore } from '../missions/store'
import { HUB_STORAGE_KEY, initHub, initPlayableHub, reduceHub, serializeHub } from '../state/store'

const links: HubLinks = {
  securityLab: '/es/laboratorio/',
  cases: '/es/trabajo/',
  about: '/es/sobre-mi/',
}

/** "Reducir movimiento": entrar al PC es inmediato, sin el vuelo de la cámara. */
const reduced = (query: string): MediaQueryList => ({
  matches: query.includes('reduce'),
  media: query,
  onchange: null,
  addEventListener: () => undefined,
  removeEventListener: () => undefined,
  addListener: () => undefined,
  removeListener: () => undefined,
  dispatchEvent: () => false,
})

function renderHub() {
  const Stub = createRoutesStub([{ path: '*', Component: () => <HubPage locale="es" links={links} /> }])
  return render(<Stub initialEntries={['/es/cyber-ops/']} />)
}

/** ¿La región viva anuncia esta frase? */
const announced = (line: SpeechLine) =>
  screen.getAllByRole('status').some((region) => region.textContent === SPEECH[line].es)

beforeEach(() => {
  vi.stubGlobal('matchMedia', reduced)
})

afterEach(() => {
  vi.unstubAllGlobals()
  missionStore.abandon()
  localStorage.clear()
})

describe('HubPage: lo que susurra el PJ', () => {
  it('al llegar sin nada instalado dice que no tiene sistema; al entrar al PC lo repite; al volver, calla', async () => {
    renderHub()
    await waitFor(() => {
      expect(announced('pc-os')).toBe(true)
    })

    fireEvent.click(screen.getByRole('button', { name: /^PC: sin sistema operativo/ }))
    const cancel = await screen.findByRole('button', { name: 'Volver a la sala' })
    expect(announced('pc-os')).toBe(true)

    fireEvent.click(cancel)
    await screen.findByRole('button', { name: /^PC: sin sistema operativo/ })
    // Ya lo dijo y sigue siendo lo que falta: no lo repite.
    expect(announced('pc-os')).toBe(false)
    expect(screen.queryByText(SPEECH['pc-os'].es)).not.toBeInTheDocument()
  })

  it('con el sistema del PC ya instalado, lo primero que falta es el wifi', async () => {
    localStorage.setItem(HUB_STORAGE_KEY, serializeHub(reduceHub(initHub(), { type: 'os/installed', user: 'ana' })))
    renderHub()
    await waitFor(() => {
      expect(announced('wifi')).toBe(true)
    })
    expect(announced('pc-os')).toBe(false)
  })
})

describe('HubPage: las misiones se juegan dentro del juego', () => {
  it('«Jugar» en la lista abre la partida y lleva al escritorio con la ventana Misión al frente', async () => {
    localStorage.setItem(HUB_STORAGE_KEY, serializeHub(initPlayableHub()))
    renderHub()
    const missions = screen.getByRole('region', { name: 'Misiones' })
    const play = await within(missions).findAllByRole('button', { name: /^Jugar/ })
    const first = play[0]
    if (!first) throw new Error('sin botón Jugar')
    fireEvent.click(first)
    await waitFor(() => {
      expect(missionStore.getSnapshot()?.id).toBe('firewall')
    })
    expect(missionStore.getSnapshot()?.phase).toBe('briefing')
    // El escritorio, con su ventana Misión abierta (en la barra de tareas).
    expect(await screen.findByRole('button', { name: 'Volver a la sala' }, { timeout: 5000 })).toBeInTheDocument()
    expect((await screen.findAllByText('Misión', {}, { timeout: 5000 })).length).toBeGreaterThan(0)
  })

  it('bloqueadas (sin srv-01), «Jugar» no abre nada', async () => {
    localStorage.setItem(HUB_STORAGE_KEY, serializeHub(reduceHub(initHub(), { type: 'os/installed', user: 'ana' })))
    renderHub()
    const missions = screen.getByRole('region', { name: 'Misiones' })
    const play = within(missions).queryAllByRole('button', { name: /^Jugar/ })
    for (const button of play) fireEvent.click(button)
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(missionStore.getSnapshot()).toBeNull()
  })
})
