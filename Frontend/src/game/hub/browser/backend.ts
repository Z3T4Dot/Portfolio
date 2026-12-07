// Contrato de la ronda 5 (§1 alcance, §2 servicios, §5 navegador): ADAPTADOR del navegador con la
// simulación de srv-01 y su red (server/sim/). Es el único archivo del navegador que le pregunta al hub
// qué pasa en la red; el resto solo pinta. Usa las MISMAS funciones que curl, ping y nslookup de las
// consolas, así el navegador, la terminal y el Monitor coinciden en cada estado:
// - lookup: el DNS del PC (`resolveName` de sim/net.ts; la zona lab.test incluye los registros de la app
//   DNS, `snapshot.dnsRecords`).
// - reach: ¿llega el PC a ese nombre? (`reachSim`).
// - httpGet: qué devuelve un GET, sin efectos (`previewHttp` de sim/engine.ts: un borrador que se tira).
// - httpAction: la petición de verdad (access.log de nginx, journal, tráfico del mapa). La despacha el
//   navegador desde el clic que la pide, nunca desde un render.
// - routerStatus / serverStatus: los datos de las páginas de estado, leídos de `snapshot.sim`.
// `world` es siempre `worldOf(snapshot)` (state/store.ts). Todo es simulado: nada sale de la página.
import { INTERNET_SITES, reachSim, resolveName, type Reach } from '../server/sim/net'
import { clockTime, INTERNET_DNS, PC_IP, ROUTER_IP, SERVER_IP, UNIT_DEFS, WAN_IP } from '../server/sim/catalog'
import { previewHttp } from '../server/sim/engine'
import type { HttpOutcome, HttpRequestSpec, UnitId, UnitState } from '../server/sim/types'
import { worldOf } from '../state/store'
import type { HubAction, HubSnapshot } from '../state/types'

/** Cómo se presenta el navegador del PC en el access.log de nginx (sistema, G11). */
export const BROWSER_UA = 'OpsOS-Browser/1.0 (simulated)'

/** Sitios de la internet simulada: los mismos que conoce la red de la simulación. */
export const SITES = INTERNET_SITES
export type SiteHost = 'docs.ops.example' | 'ip.example' | 'ops.example'
const SITE_HOSTS: readonly SiteHost[] = ['docs.ops.example', 'ip.example', 'ops.example']

/** El sitio conocido de un nombre o de su IP, o null (otra dirección de la internet simulada). */
export function siteOf(name: string): SiteHost | null {
  const lower = name.toLowerCase()
  return SITE_HOSTS.find((site) => site === lower || SITES[site] === lower) ?? null
}

/** La petición que arma el navegador: GET, sin cuerpo y sin límite propio (el tiempo lo pone la red). */
export const requestOf = (url: string): HttpRequestSpec => ({
  method: 'GET',
  url,
  headers: [
    ['User-Agent', BROWSER_UA],
    ['Accept', 'text/html,application/json'],
  ],
  body: null,
  maxTime: null,
})

/** DNS del PC: el nombre → la IP, o null (sin red, solo resuelven los nombres del propio PC). */
export const lookup = (snapshot: HubSnapshot, name: string): string | null =>
  resolveName(name, 'ops-pc', worldOf(snapshot))?.ip ?? null

/** ¿Llega el PC a `name`? (y si no, por qué). */
export const reach = (snapshot: HubSnapshot, name: string): Reach =>
  reachSim(snapshot.sim, worldOf(snapshot), 'ops-pc', name)

/** ¿`name` es el propio PC? (localhost, ops-pc, 127.0.0.1): funciona sin red. */
export const isSelf = (snapshot: HubSnapshot, name: string): boolean =>
  resolveName(name, 'ops-pc', worldOf(snapshot))?.host === 'ops-pc'

/** Qué devuelve un GET a `url` desde el PC, sin tocar el estado (vista previa pura). */
export const httpGet = (snapshot: HubSnapshot, url: string): HttpOutcome =>
  previewHttp(snapshot.sim, worldOf(snapshot), 'ops-pc', requestOf(url))

/** La petición de verdad, para despachar desde el clic: deja su huella en srv-01 y en el mapa. */
export const httpAction = (url: string): HubAction => ({
  type: 'sim',
  action: { type: 'http', from: 'ops-pc', request: requestOf(url), ua: BROWSER_UA },
})

// ------------------------------------------------------------------------------------- Páginas de estado

export interface RouterClient {
  readonly host: string
  readonly ip: string
  readonly mac: string
  readonly link: 'wifi' | 'cable'
  /** Concesión DHCP (la del PC) o IP fija (la de srv-01). */
  readonly lease: 'dhcp' | 'static'
}

export interface RouterStatus {
  readonly wanIp: string
  readonly wanGateway: string
  readonly dns: string
  readonly lan: string
  readonly ssid: string
  readonly clients: readonly RouterClient[]
  /** Hora simulada en que se generó la página. */
  readonly at: string
}

/** El panel del router: quién está en la red ahora (srv-01 solo si está encendido y con sistema). */
export function routerStatus(snapshot: HubSnapshot): RouterStatus {
  const world = worldOf(snapshot)
  const clients: RouterClient[] = []
  if (world.online) clients.push({ host: 'ops-pc', ip: PC_IP, mac: '02:00:00:0a:09:02', link: 'wifi', lease: 'dhcp' })
  if (snapshot.sim.host === 'up') {
    clients.push({ host: world.hostname, ip: SERVER_IP, mac: '02:00:00:0a:09:0a', link: 'cable', lease: 'static' })
  }
  return {
    wanIp: WAN_IP,
    wanGateway: '203.0.113.1',
    dns: INTERNET_DNS,
    lan: `${ROUTER_IP}/24`,
    ssid: snapshot.wifi?.ssid ?? 'casa-lab',
    clients,
    at: clockTime(snapshot.sim.now),
  }
}

/** Lo que diría `systemctl` de una unidad (un cuelgue sigue diciendo "active (running)"). */
export function unitStateText(unit: Pick<UnitState, 'phase'>): string {
  switch (unit.phase) {
    case 'running':
      return 'active (running)'
    case 'dead':
      return 'inactive (dead)'
    case 'failed':
      return 'failed'
    case 'auto-restart':
      return 'activating (auto-restart)'
    case 'start':
      return 'activating (start)'
    case 'stop':
      return 'deactivating (stop)'
  }
}

export interface ServerStatusPage {
  readonly hostname: string
  readonly ip: string
  readonly version: string
  readonly units: ReadonlyArray<{
    readonly unit: string
    readonly port: number
    readonly state: string
    readonly active: boolean
  }>
  readonly at: string
}

const UNIT_ORDER: readonly UnitId[] = ['web', 'api', 'db', 'cache']

/** La página de estado que nginx sirve en srv-01 (la genera un script con lo que dice systemd). */
export function serverStatus(snapshot: HubSnapshot): ServerStatusPage {
  const sim = snapshot.sim
  return {
    hostname: worldOf(snapshot).hostname,
    ip: SERVER_IP,
    version: sim.release,
    units: UNIT_ORDER.map((id) => ({
      unit: UNIT_DEFS[id].unit,
      port: UNIT_DEFS[id].port,
      state: unitStateText(sim.units[id]),
      active: sim.units[id].phase === 'running',
    })),
    at: clockTime(sim.now),
  }
}
