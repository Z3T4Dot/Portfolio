// Dirección del hub de 2026-10-19 y Blueprint 09 §15.2 (componentes), §12 (accesibilidad): la app Wifi.
// Lista la red de la casa y dos vecinas sin entrada; la clave incorrecta da un error enlazado al campo
// y suma un fallo en el hub; la correcta conecta y lo anuncia; "Mostrar" alterna el campo; "Olvidar la
// red" desconecta. La clave nunca aparece en la ventana.
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import type { Locale } from '../../../core/types'
import { HubProvider } from '../../state/HubProvider'
import { createMemoryHubStore, initPlayableHub } from '../../state/store'
import type { HubSnapshot } from '../../state/types'
import { createWifi } from '../wifi'
import { WifiApp } from '../WifiApp'

const WIFI = createWifi(7)
/** El PC con sistema, srv-01 listo y el wifi sin conectar todavía. */
const OFFLINE: HubSnapshot = { ...initPlayableHub(), wifi: WIFI }

function setup(locale: Locale = 'es', initial: HubSnapshot = OFFLINE) {
  const store = createMemoryHubStore(initial)
  render(
    <HubProvider store={store} ticking={false}>
      <WifiApp locale={locale} />
    </HubProvider>,
  )
  return { store, user: userEvent.setup() }
}

const field = () => screen.getByLabelText('Clave de casa-lab')

describe('WifiApp', () => {
  it('lista la red de la casa y dos vecinas que no se pueden usar, con la señal en texto', () => {
    setup()
    const list = screen.getByRole('group', { name: 'Redes disponibles' })
    const radios = within(list).getAllByRole('radio')
    expect(radios.map((radio) => [radio.getAttribute('value'), (radio as HTMLInputElement).disabled])).toEqual([
      ['casa-lab', false],
      ['vecino-5G', true],
      ['cafe-invitados', true],
    ])
    expect(radios[0]).toBeChecked()
    expect(radios[0]).toHaveAccessibleName('casa-lab Señal: 3 de 4')
    expect(radios[0]).toHaveAccessibleDescription('Protegida · tu red')
    expect(radios[1]).toHaveAccessibleDescription('Protegida · no es tu red')
    expect(radios[2]).toHaveAccessibleDescription('Fuera de alcance')
    expect(screen.getByText('Señal: 3 de 4')).toBeInTheDocument()
    expect(screen.getByText('simulado')).toBeInTheDocument()
    expect(field()).toHaveAttribute('type', 'password')
  })

  it('clave incorrecta: error enlazado al campo, foco en el campo y un fallo más en el hub', async () => {
    const { store, user } = setup()
    await user.type(field(), 'noche-mal-0000')
    await user.click(screen.getByRole('button', { name: 'Conectar' }))
    const error = 'Clave incorrecta. Está escrita en el tablero de tareas de la sala.'
    expect(screen.getByRole('alert')).toHaveTextContent(error)
    expect(field()).toHaveAttribute('aria-invalid', 'true')
    expect(field()).toHaveAccessibleDescription(new RegExp(error.replace(/\./g, '\\.')))
    expect(field()).toHaveFocus()
    expect(store.getSnapshot().wifi).toMatchObject({ connected: false, failures: 1 })

    // Otra vez: el aviso se repite y cuenta los intentos.
    await user.keyboard('{Enter}')
    expect(screen.getByRole('alert')).toHaveTextContent(`${error} Intentos fallidos: 2.`)
    expect(store.getSnapshot().wifi?.failures).toBe(2)
  })

  it('"Mostrar" alterna el campo entre clave y texto', async () => {
    const { user } = setup()
    const show = screen.getByRole('button', { name: 'Mostrar' })
    expect(show).toHaveAttribute('aria-pressed', 'false')
    await user.click(show)
    expect(show).toHaveAttribute('aria-pressed', 'true')
    expect(field()).toHaveAttribute('type', 'text')
    await user.click(show)
    expect(field()).toHaveAttribute('type', 'password')
  })

  it('clave correcta: conecta, lo anuncia con la IP del PC y el foco va al aviso; olvidar la red desconecta', async () => {
    const { store, user } = setup()
    await user.type(field(), `${WIFI.password}{Enter}`)
    expect(store.getSnapshot().wifi).toMatchObject({ connected: true, failures: 0 })
    const status = screen.getByRole('status')
    expect(status).toHaveTextContent('Conectado a casa-lab · 10.0.9.2')
    expect(within(status).getByText(/Conectado a casa-lab/)).toHaveFocus()
    expect(screen.queryByLabelText('Clave de casa-lab')).toBeNull()
    expect(screen.getByRole('radio', { name: 'casa-lab Señal: 3 de 4' })).toHaveAccessibleDescription('Conectada')
    expect(document.body).not.toHaveTextContent(WIFI.password)

    await user.click(screen.getByRole('button', { name: 'Olvidar la red' }))
    expect(store.getSnapshot().wifi?.connected).toBe(false)
    expect(field()).toHaveFocus()
    expect(screen.getByRole('status')).toHaveTextContent('')
  })

  it('en inglés', async () => {
    const { user } = setup('en')
    expect(screen.getByRole('group', { name: 'Available networks' })).toBeInTheDocument()
    await user.type(screen.getByLabelText('casa-lab password'), 'x{Enter}')
    expect(screen.getByRole('alert')).toHaveTextContent("Wrong password. It's written on the room's task board.")
  })
})
