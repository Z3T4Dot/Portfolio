// Ampliación de la ronda 5 y Blueprint 09 §12 / §15.2: la app DNS. Sin wifi no muestra la zona (vive en
// el router); con wifi lista los registros fijos y los del jugador, agrega y cambia registros con errores
// por campo enlazados y foco en el primero mal, los elimina, y consulta nombres como nslookup.
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import type { Locale } from '../../../core/types'
import { createWifi } from '../../net/wifi'
import { HubProvider } from '../../state/HubProvider'
import { createMemoryHubStore, initPlayableHub } from '../../state/store'
import type { HubSnapshot } from '../../state/types'
import { DNSApp } from '../DNSApp'

const ONLINE = initPlayableHub()
const OFFLINE: HubSnapshot = { ...ONLINE, wifi: { ...createWifi(5), connected: false } }

function setup(initial: HubSnapshot = ONLINE, locale: Locale = 'es') {
  const store = createMemoryHubStore(initial)
  render(
    <HubProvider store={store} ticking={false}>
      <DNSApp locale={locale} />
    </HubProvider>,
  )
  return { store, user: userEvent.setup() }
}

const table = () => screen.getByRole('table', { name: 'Registros de lab.test' })
const rows = () =>
  within(table())
    .getAllByRole('row')
    .slice(1)
    .map((row) => row.textContent)
const field = (name: RegExp) => screen.getByRole('textbox', { name })

describe('DNSApp', () => {
  it('sin wifi no puede leer la zona del router: lo dice y no muestra registros ni formularios', () => {
    setup(OFFLINE)
    expect(screen.getByText(/Sin red: la zona está en el router \(10\.0\.9\.1\)/)).toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
    expect(screen.getByText('casa-lab (10.0.9.1:53)')).toBeInTheDocument()
  })

  it('lista los registros fijos del router, sin botón para borrarlos', () => {
    setup()
    expect(rows()).toEqual([
      'router.lab.testA10.0.9.1300 srouter (fijo)',
      'srv-01.lab.testA10.0.9.10300 srouter (fijo)',
    ])
    expect(within(table()).queryByRole('button')).not.toBeInTheDocument()
    expect(screen.getByText('Simulado')).toBeInTheDocument()
  })

  it('agrega un registro (nombre corto), lo actualiza y lo elimina; cada paso se anuncia', async () => {
    const { store, user } = setup()
    await user.type(field(/^Nombre/), 'api')
    await user.click(screen.getByRole('button', { name: 'Guardar registro' }))
    expect(store.getSnapshot().dnsRecords).toEqual([{ host: 'api.lab.test', address: '10.0.9.10', ttl: 300 }])
    expect(rows()).toContain('api.lab.testA10.0.9.10300 stuyoEliminar')
    expect(screen.getByText(/^Guardado: api\.lab\.test → 10\.0\.9\.10 \(TTL 300 s\)/)).toHaveAttribute('role', 'status')
    expect(field(/^Nombre/)).toHaveValue('')

    await user.type(field(/^Nombre/), 'api.lab.test')
    await user.clear(field(/^TTL/))
    await user.type(field(/^TTL/), '60')
    await user.click(screen.getByRole('button', { name: 'Guardar registro' }))
    expect(store.getSnapshot().dnsRecords).toEqual([{ host: 'api.lab.test', address: '10.0.9.10', ttl: 60 }])
    expect(screen.getByText('Actualizado: api.lab.test → 10.0.9.10 (TTL 60 s).')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Eliminar api.lab.test' }))
    expect(store.getSnapshot().dnsRecords).toEqual([])
    expect(screen.getByText('Eliminado: api.lab.test.')).toBeInTheDocument()
  })

  it('errores por campo, enlazados y con el foco en el primero mal; nada se guarda', async () => {
    const { store, user } = setup()
    await user.type(field(/^Nombre/), 'srv-01')
    await user.clear(field(/^Dirección/))
    await user.type(field(/^Dirección/), '8.8.8.8')
    await user.clear(field(/^TTL/))
    await user.type(field(/^TTL/), '5')
    await user.click(screen.getByRole('button', { name: 'Guardar registro' }))

    expect(store.getSnapshot().dnsRecords ?? []).toEqual([])
    const name = field(/^Nombre/)
    expect(name).toHaveFocus()
    expect(name).toHaveAttribute('aria-invalid', 'true')
    expect(name).toHaveAccessibleDescription(/^Ese nombre lo administra el router: elige otro\./)
    expect(field(/^Dirección/)).toHaveAccessibleDescription(/^Solo direcciones privadas/)
    expect(field(/^TTL/)).toHaveAccessibleDescription(/^Un TTL entero entre 30 y 86400 segundos\./)

    // Al corregir un campo, su error se va.
    await user.clear(name)
    await user.type(name, 'nas')
    expect(name).not.toHaveAttribute('aria-invalid')
  })

  it('consulta un nombre como nslookup: la IP (y el TTL de la zona) o NXDOMAIN', async () => {
    const { user } = setup({ ...ONLINE, dnsRecords: [{ host: 'nas.lab.test', address: '10.0.9.20', ttl: 60 }] }, 'en')
    const query = screen.getByRole('textbox', { name: 'Look up a name' })
    await user.click(screen.getByRole('button', { name: 'Look up' }))
    expect(screen.getByText('srv-01.lab.test → 10.0.9.10 (TTL 300 s)')).toBeInTheDocument()
    await user.clear(query)
    await user.type(query, 'nas{Enter}')
    expect(screen.getByText('nas.lab.test → 10.0.9.20 (TTL 60 s)')).toBeInTheDocument()
    await user.clear(query)
    await user.type(query, 'shop.lab.test{Enter}')
    expect(
      screen.getByText('NXDOMAIN: shop.lab.test does not exist. The browser would show ERR_NAME_NOT_RESOLVED.'),
    ).toBeInTheDocument()
  })
})
