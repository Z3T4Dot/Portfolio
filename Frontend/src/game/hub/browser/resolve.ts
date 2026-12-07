// Contrato de la ronda 5 (§5): qué muestra el navegador para una dirección, y cuánto tarda. TS puro: le
// pregunta a la simulación solo por el adaptador (backend.ts) y traduce lo que contesta (el mismo
// resultado que vería curl) a la página o al error de un navegador real.
// - Antes de salir a la red hace lo que hace un navegador: rechaza los puertos que los navegadores
//   bloquean (22, 25…) y, sin conexión, ni lo intenta (ERR_INTERNET_DISCONNECTED). El propio PC
//   (localhost, ops-pc) funciona sin red.
// - La página se "congela" al cargar: las de estado (router y srv-01) guardan los datos de ese momento.
//   Para ver lo nuevo, se recarga (eso enseña que HTTP es pedir y recibir, no una conexión viva).
// - Los tiempos son los de la red simulada: el ARP sin respuesta (~3 s), el proxy_read_timeout de nginx
//   (10 s) ante una API colgada, y un timeout de conexión de unos segundos (uno real tarda 20–30 s).
import { ARP_TIMEOUT_MS, PROXY_TIMEOUT_MS } from '../server/sim/http'
import type { HttpOutcome } from '../server/sim/types'
import type { HubSnapshot } from '../state/types'
import {
  httpGet,
  isSelf,
  routerStatus,
  serverStatus,
  siteOf,
  type RouterStatus,
  type ServerStatusPage,
  type SiteHost,
} from './backend'
import { addressOf, filePathOf, guidePageOf, HOME_URL, type GuidePage } from './urls'

export type NetError =
  | 'internet-disconnected'
  | 'name-not-resolved'
  | 'connection-refused'
  | 'connection-timed-out'
  | 'timed-out'
  | 'address-unreachable'
  | 'empty-response'
  | 'unsafe-port'
  | 'invalid-url'
  | 'file-not-found'

/** El código que muestra la página de error (sistema: igual en ambos idiomas). */
export const ERROR_CODES: Readonly<Record<NetError, string>> = {
  'internet-disconnected': 'ERR_INTERNET_DISCONNECTED',
  'name-not-resolved': 'ERR_NAME_NOT_RESOLVED',
  'connection-refused': 'ERR_CONNECTION_REFUSED',
  'connection-timed-out': 'ERR_CONNECTION_TIMED_OUT',
  'timed-out': 'ERR_TIMED_OUT',
  'address-unreachable': 'ERR_ADDRESS_UNREACHABLE',
  'empty-response': 'ERR_EMPTY_RESPONSE',
  'unsafe-port': 'ERR_UNSAFE_PORT',
  'invalid-url': 'ERR_INVALID_URL',
  'file-not-found': 'ERR_FILE_NOT_FOUND',
}

/** Puertos que los navegadores se niegan a usar para HTTP (la lista de los navegadores reales). */
export const UNSAFE_PORTS: ReadonlySet<number> = new Set([
  1, 7, 9, 11, 13, 15, 17, 19, 20, 21, 22, 23, 25, 37, 42, 43, 53, 69, 77, 79, 87, 95, 101, 102, 103, 104, 109, 110,
  111, 113, 115, 117, 119, 123, 135, 137, 139, 143, 161, 179, 389, 427, 465, 512, 513, 514, 515, 526, 530, 531, 532,
  540, 548, 554, 556, 563, 587, 601, 636, 989, 990, 993, 995, 1719, 1720, 1723, 2049, 3659, 4045, 5060, 5061, 6000,
  6566, 6665, 6666, 6667, 6668, 6669, 6697, 10080,
])

export type Page =
  | { readonly kind: 'home' }
  | { readonly kind: 'guide'; readonly page: GuidePage }
  | { readonly kind: 'router'; readonly data: RouterStatus }
  | { readonly kind: 'server'; readonly data: ServerStatusPage }
  /** Una página de la internet simulada: uno de los sitios conocidos, o cualquier otro (`site` null). */
  | { readonly kind: 'site'; readonly site: SiteHost | null; readonly host: string }
  /** Una respuesta HTTP que se muestra tal cual: JSON, o la página de error de quien contestó. */
  | {
      readonly kind: 'http'
      readonly status: number
      readonly reason: string
      readonly json: boolean
      readonly body: string
      readonly server: string
    }
  | { readonly kind: 'error'; readonly error: NetError; readonly host: string }

/** Cuánto se espera: lo decide dónde está lo pedido (y, si nadie contesta, el tiempo de espera). */
export type Wait = 'instant' | 'disk' | 'lan' | 'internet' | 'dns' | 'arp' | 'proxy' | 'timeout'

export const WAIT_MS: Readonly<Record<Wait, number>> = {
  instant: 0,
  disk: 150,
  lan: 400,
  internet: 800,
  dns: 1200,
  arp: ARP_TIMEOUT_MS,
  proxy: PROXY_TIMEOUT_MS,
  timeout: 4000,
}

export interface Load {
  readonly page: Page
  readonly wait: Wait
  /**
   * Si la petición llegó a un servidor (hubo respuesta, o la conexión se abrió y nadie contestó). Solo
   * entonces el navegador despacha la acción `http` de la simulación (access.log, tráfico del mapa).
   */
  readonly sent: boolean
}

const error = (kind: NetError, host: string, wait: Wait, sent = false): Load => ({
  page: { kind: 'error', error: kind, host },
  wait,
  sent,
})

const isHome = (url: string): boolean => url === HOME_URL || url === 'about:blank'

const headerOf = (headers: ReadonlyArray<readonly [string, string]>, name: string): string =>
  headers.find(([key]) => key.toLowerCase() === name.toLowerCase())?.[1] ?? ''

/** La página (o el error) de lo que contestó la red. `wait` es la espera de la parte que ya llegó. */
function pageOf(snapshot: HubSnapshot, outcome: HttpOutcome, host: string, path: string, wait: Wait): Load {
  switch (outcome.kind) {
    case 'error': {
      // Los códigos y mensajes de curl (los mismos de la simulación) → los de un navegador.
      if (outcome.code === 6) return error('name-not-resolved', host, 'dns')
      if (outcome.code === 3) return error('invalid-url', host, 'instant')
      if (outcome.code === 52 || outcome.code === 1) return error('empty-response', host, wait)
      if (outcome.message.includes('Network is unreachable')) return error('internet-disconnected', host, 'instant')
      if (outcome.message.includes('No route to host')) return error('address-unreachable', host, wait)
      return error('connection-refused', host, wait)
    }
    case 'stall': {
      if (outcome.then) {
        const next = outcome.stage === 'connect' && outcome.after === ARP_TIMEOUT_MS ? 'arp' : 'proxy'
        return pageOf(snapshot, outcome.then, host, path, next)
      }
      // Nadie contesta y no hay final: el navegador se rinde. Sin conexión abierta, "connection timed
      // out"; con la conexión abierta y sin respuesta (un servicio colgado), "timed out".
      return outcome.stage === 'connect'
        ? error('connection-timed-out', host, 'timeout')
        : error('timed-out', host, 'timeout', true)
    }
    case 'response': {
      const { response, via } = outcome
      const html = headerOf(response.headers, 'Content-Type').startsWith('text/html')
      const root = path === '/' || path === '/index.html'
      if (response.status === 200 && html) {
        if (via === 'router' && root)
          return { page: { kind: 'router', data: routerStatus(snapshot) }, wait, sent: true }
        if (via === 'srv-01' && root)
          return { page: { kind: 'server', data: serverStatus(snapshot) }, wait, sent: true }
        if (via === 'internet') return { page: { kind: 'site', site: siteOf(host), host }, wait, sent: true }
      }
      return {
        page: {
          kind: 'http',
          status: response.status,
          reason: response.reason,
          json: headerOf(response.headers, 'Content-Type').startsWith('application/json'),
          body: response.body,
          server: headerOf(response.headers, 'Server'),
        },
        wait,
        sent: true,
      }
    }
  }
}

/**
 * Lo que muestra el navegador del PC para `url` (ya normalizada con normalizeAddress, o null si lo
 * escrito no era una dirección).
 */
export function load(snapshot: HubSnapshot, url: string | null, typed = ''): Load {
  if (url === null) return error('invalid-url', typed, 'instant')
  if (isHome(url)) return { page: { kind: 'home' }, wait: 'instant', sent: false }
  if (url.startsWith('about:')) return error('invalid-url', url, 'instant')

  const path = filePathOf(url)
  if (path !== null) {
    const page = guidePageOf(path)
    return page ? { page: { kind: 'guide', page }, wait: 'disk', sent: false } : error('file-not-found', path, 'disk')
  }

  const address = addressOf(url)
  if (!address) return error('invalid-url', url, 'instant')
  const { host } = address
  // Como un navegador real: los puertos bloqueados ni se intentan, y sin conexión tampoco (salvo el PC).
  if (UNSAFE_PORTS.has(address.port)) return error('unsafe-port', host, 'instant')
  const self = isSelf(snapshot, host)
  if (!self && !(snapshot.os.installed && snapshot.wifi?.connected === true)) {
    return error('internet-disconnected', host, 'instant')
  }
  const outcome = httpGet(snapshot, url)
  const local = self || /^10\.0\.9\.\d+$/.test(host) || !host.includes('.') || host.endsWith('.lab.test')
  return pageOf(snapshot, outcome, host, address.path, self ? 'disk' : local ? 'lan' : 'internet')
}
