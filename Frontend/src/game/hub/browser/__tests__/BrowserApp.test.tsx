// Contrato de la ronda 5 (§5) y Blueprint 09 §12 / §15.2: el navegador del PC. Barra de direcciones,
// atrás/adelante/recargar/inicio, la espera de cada carga (y Detener), las páginas de error con su
// explicación, el foco al título de la página nueva, la región viva, la guía cargada aparte con sus
// botones "Copiar" (y el plan B si el portapapeles falla) y los enlaces que nunca salen de la simulación.
import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Locale } from '../../../core/types'
import { createWifi } from '../../net/wifi'
import { HubProvider } from '../../state/HubProvider'
import { createMemoryHubStore, initPlayableHub } from '../../state/store'
import type { HubSnapshot } from '../../state/types'
import { BrowserApp } from '../BrowserApp'
import { loadGuide } from '../guide/GuideView'
import { chapterUrl, GUIDE_INDEX } from '../urls'

const ONLINE = initPlayableHub()
const OFFLINE: HubSnapshot = { ...ONLINE, wifi: { ...createWifi(1), connected: false } }

interface Options {
  locale?: Locale
  initialUrl?: string
  /** Por defecto, sin espera (las cargas llegan al instante). */
  realDelays?: boolean
}

function setup(initial: HubSnapshot = ONLINE, { locale = 'es', initialUrl, realDelays = false }: Options = {}) {
  const store = createMemoryHubStore(initial)
  const user = realDelays ? userEvent.setup({ advanceTimers: vi.advanceTimersByTime }) : userEvent.setup()
  render(
    <HubProvider store={store} ticking={false}>
      <BrowserApp locale={locale} {...(initialUrl ? { initialUrl } : {})} {...(realDelays ? {} : { delay: () => 0 })} />
    </HubProvider>,
  )
  return { store, user }
}

const address = () => screen.getByRole('textbox', { name: /^Dirección|^Address/ })
const page = () => screen.getByRole('region', { name: /^Página$|^Page$/ })
const pageHeading = () => within(page()).getByRole('heading', { level: 3 })
const live = () =>
  screen
    .getAllByRole('status')
    .find((node) => node.getAttribute('aria-live') === 'polite' && node.className === 'visually-hidden')

async function visit(user: ReturnType<typeof userEvent.setup>, url: string) {
  await user.clear(address())
  await user.type(address(), `${url}{Enter}`)
}

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('BrowserApp', () => {
  it('abre en el inicio: marcadores, red conectada y la etiqueta "Simulado"', () => {
    setup()
    expect(pageHeading()).toHaveTextContent('Inicio')
    expect(address()).toHaveValue('about:home')
    const links = within(page()).getAllByRole('link')
    expect(links.map((link) => link.textContent)).toEqual([
      'Guía de OpsOS',
      'Router casa-lab',
      'srv-01: página de estado',
      'srv-01: salud de la API',
      'Documentación en línea',
      '¿Cuál es mi IP?',
    ])
    // Los enlaces nunca apuntan a una red real: son "#" + la dirección simulada.
    for (const link of links) expect(link.getAttribute('href')).toMatch(/^#(?:file|https?):/)
    expect(screen.getByText('Red: wlan0 · 10.0.9.2')).toBeInTheDocument()
    expect(screen.getByText('Simulado')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Atrás' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Adelante' })).toBeDisabled()
  })

  it('sin wifi: el inicio lo avisa y cualquier dirección da ERR_INTERNET_DISCONNECTED con su explicación', async () => {
    const { user } = setup(OFFLINE)
    expect(screen.getByText(/Tu PC no tiene red: solo funcionará la guía/)).toBeInTheDocument()
    expect(screen.getByText(/^Sin red: solo abre lo que está en el disco/)).toBeInTheDocument()

    await visit(user, '10.0.9.10')
    expect(pageHeading()).toHaveTextContent('Sin conexión')
    expect(pageHeading()).toHaveFocus()
    expect(screen.getByText('ERR_INTERNET_DISCONNECTED')).toBeInTheDocument()
    const explain = screen.getByRole('complementary', { name: 'Qué significa' })
    expect(explain).toHaveTextContent('Tu PC no tiene red: sin wifi no llega a ningún lado, ni siquiera al router.')
    expect(live()).toHaveTextContent('No se pudo cargar: ERR_INTERNET_DISCONNECTED')
    expect(address()).toHaveValue('http://10.0.9.10/')
  })

  it('la página de srv-01, su /api/health y un 502 cuando la API está caída', async () => {
    const { user, store } = setup()
    await visit(user, '10.0.9.10')
    expect(pageHeading()).toHaveTextContent('srv-01 · OpsServer 1.0')
    expect(screen.getByText('No seguro')).toBeInTheDocument()
    expect(screen.getByRole('row', { name: /reservas-api\.service/ })).toHaveTextContent('active (running)')

    await user.click(within(page()).getByRole('link', { name: '/api/health' }))
    expect(address()).toHaveValue('http://10.0.9.10/api/health')
    expect(pageHeading()).toHaveTextContent('HTTP/1.1 200 OK')
    expect(pageHeading()).toHaveFocus()
    expect(within(page()).getByText(/"status": "ok"/)).toBeInTheDocument()

    // La página cargada es una foto: si el PC pierde el wifi no cambia sola; al recargar, ya no hay red.
    act(() => {
      store.dispatch({ type: 'wifi/forget' })
    })
    expect(pageHeading()).toHaveTextContent('HTTP/1.1 200 OK')
    await user.click(screen.getByRole('button', { name: 'Recargar' }))
    expect(screen.getByText('ERR_INTERNET_DISCONNECTED')).toBeInTheDocument()
  })

  it('con la API caída y nginx vivo, /api/health es la página 502 de nginx, con su explicación', () => {
    const apiDown: HubSnapshot = {
      ...ONLINE,
      sim: { ...ONLINE.sim, units: { ...ONLINE.sim.units, api: { ...ONLINE.sim.units.api, phase: 'failed' } } },
    }
    setup(apiDown, { initialUrl: 'http://10.0.9.10/api/health' })
    expect(pageHeading()).toHaveTextContent('502 Bad Gateway')
    expect(within(page()).getByText(/^nginx/)).toBeInTheDocument()
    expect(screen.getByRole('complementary', { name: 'Qué significa' })).toHaveTextContent(
      '502 Bad Gateway: contestó nginx, pero no pudo pasarle la petición a la API. La API está caída.',
    )
  })

  it('cada página que pide queda en la simulación: access.log de nginx y tráfico del mapa (un rechazo, no)', async () => {
    const { user, store } = setup()
    const before = store.getSnapshot().sim
    await visit(user, 'http://10.0.9.10/api/health')
    const after = store.getSnapshot().sim
    expect(after.access.at(-1)).toMatchObject({
      ip: '10.0.9.2',
      method: 'GET',
      path: '/api/health',
      status: 200,
      ua: 'OpsOS-Browser/1.0 (simulated)',
    })
    expect(after.traffic.length).toBe(before.traffic.length + 1)
    expect(after.traffic.at(-1)).toMatchObject({ from: 'ops-pc', to: 'srv-01', kind: 'http' })

    // Un puerto que el navegador bloquea no sale a la red.
    await visit(user, 'http://10.0.9.10:22/')
    expect(screen.getByText('ERR_UNSAFE_PORT')).toBeInTheDocument()
    expect(store.getSnapshot().sim.traffic.length).toBe(after.traffic.length)
  })

  it('atrás, adelante e inicio recorren el historial; la barra conserva el foco', async () => {
    const { user } = setup()
    await visit(user, 'http://10.0.9.1/')
    expect(pageHeading()).toHaveTextContent('casa-lab · Router status')
    await visit(user, 'ip.example')
    expect(pageHeading()).toHaveTextContent('¿Cuál es mi IP?')
    expect(screen.getByText('203.0.113.42')).toBeInTheDocument()

    const back = screen.getByRole('button', { name: 'Atrás' })
    await user.click(back)
    expect(address()).toHaveValue('http://10.0.9.1/')
    expect(back).toHaveFocus()
    await user.click(back)
    expect(address()).toHaveValue('about:home')
    expect(back).toBeDisabled()
    await user.click(screen.getByRole('button', { name: 'Adelante' }))
    expect(address()).toHaveValue('http://10.0.9.1/')

    await user.click(screen.getByRole('button', { name: 'Inicio' }))
    expect(pageHeading()).toHaveTextContent('Inicio')
    expect(screen.getByRole('button', { name: 'Adelante' })).toBeDisabled()
  })

  it('un nombre que no existe y texto suelto: ERR_NAME_NOT_RESOLVED y ERR_INVALID_URL', async () => {
    const { user } = setup(ONLINE, { locale: 'en' })
    await visit(user, 'shop.example')
    expect(pageHeading()).toHaveTextContent("This site can't be reached")
    expect(screen.getByText("shop.example's IP address could not be found.")).toBeInTheDocument()
    expect(screen.getByText('ERR_NAME_NOT_RESOLVED')).toBeInTheDocument()
    await visit(user, 'how do I fix my server')
    expect(screen.getByText('ERR_INVALID_URL')).toBeInTheDocument()
    expect(address()).toHaveValue('how do I fix my server')
  })

  it('cada carga espera lo suyo: un timeout avisa que nadie contesta y "Detener" lo corta', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const { user } = setup(ONLINE, { realDelays: true })
    await visit(user, 'http://10.0.9.10:8080/')
    expect(screen.getByText('Esperando respuesta de 10.0.9.10…')).toBeInTheDocument()
    expect(page()).toHaveAttribute('aria-busy', 'true')
    expect(pageHeading()).toHaveTextContent('Inicio')
    act(() => {
      vi.advanceTimersByTime(2100)
    })
    expect(screen.getByText(/Un navegador real espera 20–30 s/)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Detener' }))
    expect(screen.queryByText('Esperando respuesta de 10.0.9.10…')).not.toBeInTheDocument()
    expect(address()).toHaveValue('about:home')
    expect(live()).toHaveTextContent('Carga detenida.')

    await visit(user, 'http://10.0.9.10:8080/')
    act(() => {
      vi.advanceTimersByTime(4000)
    })
    expect(screen.getByText('ERR_CONNECTION_TIMED_OUT')).toBeInTheDocument()
  })

  it('la guía se carga aparte: índice con los doce capítulos y un capítulo con su navegación', async () => {
    const { user } = setup()
    await user.click(screen.getByRole('link', { name: 'Guía de OpsOS' }))
    expect(address()).toHaveValue(GUIDE_INDEX)
    expect(screen.getByText('Archivo local')).toBeInTheDocument()
    const heading = await within(page()).findByRole('heading', { level: 3, name: 'Guía de OpsOS' })
    expect(heading).toHaveFocus()
    const chapters = within(page()).getAllByRole('listitem')
    expect(chapters).toHaveLength(12)

    await user.click(within(page()).getByRole('link', { name: 'La red' }))
    expect(address()).toHaveValue(chapterUrl('network'))
    expect(pageHeading()).toHaveTextContent('La red')
    expect(pageHeading()).toHaveFocus()
    expect(screen.getByText('Capítulo 3 de 12')).toBeInTheDocument()
    const pager = screen.getByRole('navigation', { name: 'Otros capítulos' })
    expect(
      within(pager)
        .getAllByRole('link')
        .map((link) => link.textContent),
    ).toEqual(['Anterior: La terminal', 'Índice de la guía', 'Siguiente: Nombres: DNS'])
    // Una referencia [[capítulo]] lleva el número de hoy.
    expect(within(page()).getByRole('link', { name: 'capítulo 5' })).toHaveAttribute('href', `#${chapterUrl('api')}`)
  })

  it('la guía funciona sin red: está en el disco', async () => {
    setup(OFFLINE, { initialUrl: chapterUrl('first-steps') })
    expect(await within(page()).findByRole('heading', { level: 3, name: 'Primeros pasos' })).toBeInTheDocument()
    expect(screen.getAllByText('ana@ops-pc:~$'.replace('ana', 'operator')).length).toBeGreaterThan(0)
  })

  it('"Copiar" copia exactamente el comando (sin el prompt) y lo anuncia', async () => {
    await loadGuide()
    const { user } = setup(ONLINE, { initialUrl: chapterUrl('network') })
    const copy = screen.getByRole('button', { name: 'Copiar: ip a' })
    await user.click(copy)
    expect(await navigator.clipboard.readText()).toBe('ip a')
    const block = copy.closest('div')?.parentElement
    expect(within(block ?? document.body).getByRole('status')).toHaveTextContent('Copiado: pégalo en la terminal.')

    // Con algo por completar se copia lo de antes (listo para escribir la clave), nunca la clave.
    await user.click(screen.getByRole('button', { name: /^Copiar: nmcli device disconnect/ }))
    expect(await navigator.clipboard.readText()).toBe('nmcli device disconnect wlan0')
  })

  it('si el portapapeles falla (permiso negado), el comando queda seleccionado y se explica cómo copiarlo', async () => {
    await loadGuide()
    const { user } = setup(ONLINE, { initialUrl: chapterUrl('first-steps') })
    vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValueOnce(new DOMException('denied', 'NotAllowedError'))
    await user.click(
      screen.getByRole('button', { name: 'Copiar: nmcli device wifi connect casa-lab password <clave>' }),
    )
    expect(screen.getByText('No se pudo copiar. Lo dejé seleccionado: cópialo con Ctrl+C.')).toBeInTheDocument()
    expect(window.getSelection()?.toString()).toBe('nmcli device wifi connect casa-lab password ')
    expect(screen.getByText('Completa <clave> antes de pulsar Enter.')).toBeInTheDocument()
  })

  it('el panel del router lista los equipos conectados y explica DHCP y NAT', async () => {
    const { user } = setup(ONLINE, { locale: 'en' })
    await user.click(screen.getByRole('link', { name: 'casa-lab router' }))
    const clients = screen.getByRole('table', { name: 'Clients' })
    expect(within(clients).getByRole('row', { name: /ops-pc/ })).toHaveTextContent('wifi (2.4 GHz)')
    expect(within(clients).getByRole('row', { name: /srv-01/ })).toHaveTextContent('static')
    expect(screen.getByRole('complementary', { name: 'What it means' })).toHaveTextContent(/DHCP/)
  })
})
