// Contrato de la ronda 5 (§1 y §4.4) y Blueprint 09 §1.4 regla 4 (solo RFC 1918 y RFC 5737): el mapa
// de la red de casa del PJ, tal como es. Internet ⇄ router casa-lab (10.0.9.1) ⇄ wifi ⇄ ops-pc
// (10.0.9.2, solo con el wifi conectado); router ⇄ switch ⇄ cable ⇄ srv-01 (10.0.9.10) y sus servicios.
// TS puro, sin React: nodos, enlaces, geometría, dibujos propios y el adaptador del tráfico.
// - El tráfico que se anima es solo el que de verdad pasó: el diario de tráfico de la simulación
//   (`snapshot.sim.traffic`), leído por UNA función, `trafficOf()`.
// - PC_IP, SERVER_IP y SERVER_HOST se siguen exportando: los usan logs.ts y el índice de apps.
import type { L10n } from '../../core/types'
import type { HostId, TrafficEntry } from '../server/sim/types'
import type { HubSnapshot, ServiceId } from '../state/types'
import { ART, type PixelArt } from './pixels'

/** La LAN del PJ (10.0.9.0/24, RFC 1918). */
export const LAN = '10.0.9.0/24'
export const PC_IP = '10.0.9.2'
export const SERVER_IP = '10.0.9.10'
export const ROUTER_IP = '10.0.9.1'
/** Dirección pública del router (RFC 5737, de documentación): la que ve internet. */
export const WAN_IP = '203.0.113.42'
/** Nombres de host: son código, no se traducen (G11). */
export const SERVER_HOST = 'srv-01'
export const PC_HOST = 'ops-pc'
export const ROUTER_HOST = 'casa-lab'

export type NodeId = 'internet' | 'router' | 'switch' | 'pc' | 'srv-01'

export interface NetNode {
  readonly id: NodeId
  /** Nombre de host (código, no se traduce) o, si no es un host, una etiqueta traducida. */
  readonly host?: string
  readonly label?: L10n
  /** Dirección fija del nodo (la del PC solo vale con el wifi conectado). */
  readonly ip?: string
  /** Interfaz con la que cuelga de la red. */
  readonly iface?: string
  readonly role: L10n
}

export const NODES: readonly NetNode[] = [
  {
    id: 'internet',
    label: { es: 'internet', en: 'internet' },
    role: {
      es: 'Internet (simulada): unos pocos sitios de prueba, como docs.ops.example. Llega por la WAN del router.',
      en: "The internet (simulated): a few test sites, such as docs.ops.example. It arrives through the router's WAN.",
    },
  },
  {
    id: 'router',
    host: ROUTER_HOST,
    ip: ROUTER_IP,
    role: {
      es: 'Router de casa: da el wifi, reparte direcciones (DHCP), traduce nombres (DNS) y sale a internet con su IP pública.',
      en: 'Home router: provides the wifi, hands out addresses (DHCP), resolves names (DNS) and goes out to the internet with its public IP.',
    },
  },
  {
    id: 'switch',
    label: { es: 'switch', en: 'switch' },
    role: {
      es: 'El switch del router: une los equipos que van por cable. srv-01 está en el puerto 1.',
      en: "The router's switch: it joins the wired machines. srv-01 is on port 1.",
    },
  },
  {
    id: 'pc',
    host: PC_HOST,
    ip: PC_IP,
    iface: 'wlan0',
    role: {
      es: 'Tu PC. Solo tiene wifi: sin wifi no tiene dirección ni llega a nada.',
      en: 'Your PC. It only has wifi: without it, it has no address and reaches nothing.',
    },
  },
  {
    id: 'srv-01',
    host: SERVER_HOST,
    ip: SERVER_IP,
    iface: 'eth0',
    role: {
      es: 'Tu servidor, en el rack. Va por cable: sigue en la red aunque tu PC pierda el wifi.',
      en: 'Your server, in the rack. It is wired: it stays on the network even if your PC loses the wifi.',
    },
  },
]

export type LinkId = 'wan' | 'wifi' | 'uplink' | 'eth0'
export type Medium = 'wan' | 'wifi' | 'internal' | 'cable'

export interface NetLink {
  readonly id: LinkId
  readonly from: NodeId
  readonly to: NodeId
  readonly medium: Medium
  /** Trazo en unidades del viewBox. */
  readonly d: string
}

/*
 * Geometría en unidades del viewBox (320 × 272). NetworkApp.module.css repite estas posiciones en
 * porcentajes (botones y etiquetas) y desplazamientos (paquetes): si cambian aquí, cambian allí.
 *   internet (40, 40) · router (160, 40) · ops-pc (280, 40) · switch (160, 120) · srv-01 (160, 184)
 */
export const MAP_VIEWBOX = '0 0 320 272'

export const LINKS: readonly NetLink[] = [
  { id: 'wan', from: 'internet', to: 'router', medium: 'wan', d: 'M40 40H160' },
  { id: 'wifi', from: 'router', to: 'pc', medium: 'wifi', d: 'M160 40H280' },
  { id: 'uplink', from: 'router', to: 'switch', medium: 'internal', d: 'M160 40V120' },
  { id: 'eth0', from: 'switch', to: 'srv-01', medium: 'cable', d: 'M160 120V184' },
]

/** Centro del tramo wifi: ahí va la cruz cuando el enlace está caído. */
export const WIFI_MIDDLE = { x: 220, y: 40 } as const

// ------------------------------------------------------------------------------------- Servicios

export interface ServiceInfo {
  readonly id: ServiceId
  /** Unidad de systemd (contrato §2). */
  readonly unit: string
  /** Nombre corto en el mapa. */
  readonly short: string
  readonly port: number
}

export const SERVICES: readonly ServiceInfo[] = [
  { id: 'web', unit: 'nginx.service', short: 'nginx', port: 80 },
  { id: 'api', unit: 'reservas-api.service', short: 'api', port: 8080 },
  { id: 'db', unit: 'postgresql.service', short: 'db', port: 5432 },
  { id: 'cache', unit: 'redis-server.service', short: 'cache', port: 6379 },
]

// ------------------------------------------------------------------------------------- Tráfico

/** Lo que pasó por la red, como lo anota la simulación (ping, curl/navegador, ssh, scp, ab, logs). */
export type TrafficKind = TrafficEntry['kind']

export interface Traffic {
  /** Estable entre llamadas (el número de la entrada en el diario): sirve para saber qué es nuevo. */
  readonly key: string
  /** ms simulados del turno en que pasó (`sim.now`). */
  readonly at: number
  readonly kind: TrafficKind
  readonly from: NodeId
  readonly to: NodeId
}

/** Los equipos de la simulación (sim/types HostId) en el mapa. */
const NODE_OF: Readonly<Record<HostId, NodeId>> = {
  'ops-pc': 'pc',
  router: 'router',
  'srv-01': 'srv-01',
  internet: 'internet',
}

/**
 * ADAPTADOR: el tráfico que de verdad pasó por la red, del más viejo al más nuevo. Sale del diario de
 * tráfico de la simulación (`snapshot.sim.traffic`, sim/draft.ts `traffic()`): lo escriben ping, curl y
 * el navegador, ssh, scp, ab y el reenvío de logs, con su origen y destino reales (sin wifi, nada sale
 * del PC; srv-01 sigue hablando por su cable).
 */
export function trafficOf(snapshot: HubSnapshot): readonly Traffic[] {
  return snapshot.sim.traffic.map((entry) => ({
    key: String(entry.n),
    at: entry.t,
    kind: entry.kind,
    from: NODE_OF[entry.from],
    to: NODE_OF[entry.to],
  }))
}

/**
 * Recorridos animables: de un equipo a otro por los enlaces del mapa (el switch está en el camino de
 * srv-01). `start` es el punto de partida en unidades del viewBox; NetworkApp.module.css tiene un
 * @keyframes por recorrido con los mismos tramos.
 */
export const ROUTES = {
  'pc-srv-01': { x: 280, y: 40 },
  'srv-01-pc': { x: 160, y: 184 },
  'pc-router': { x: 280, y: 40 },
  'router-pc': { x: 160, y: 40 },
  'pc-internet': { x: 280, y: 40 },
  'internet-pc': { x: 40, y: 40 },
  'srv-01-router': { x: 160, y: 184 },
  'router-srv-01': { x: 160, y: 40 },
  'srv-01-internet': { x: 160, y: 184 },
  'internet-srv-01': { x: 40, y: 40 },
} as const satisfies Record<string, { x: number; y: number }>

export type Route = keyof typeof ROUTES

const isRoute = (key: string): key is Route => key in ROUTES

/** El recorrido de un tráfico, o null si no cruza ningún enlace del mapa (de un equipo a sí mismo). */
export function routeOf(traffic: Pick<Traffic, 'from' | 'to'>): Route | null {
  const key = `${traffic.from}-${traffic.to}`
  return isRoute(key) ? key : null
}

// ------------------------------------------------------------------------------------- Dibujos

/** Dibujos de 16 × 16 que no tiene pixels.ts (mismos tonos: a tinta, b lámpara, c ok, d amenaza, e tenue). */
export const MAP_ART = {
  internet: [
    '................',
    '................',
    '................',
    '......aaaa......',
    '.....a....a.....',
    '..aaa......aa...',
    '.a...........a..',
    '.a...........aa.',
    'a..............a',
    'a..............a',
    'a..............a',
    '.aaaaaaaaaaaaaa.',
    '................',
    '....e..e..e.....',
    '................',
    '................',
  ],
  router: [
    '................',
    '..a.........a...',
    '..a.........a...',
    '..a.........a...',
    '..a.........a...',
    '..a.........a...',
    'aaaaaaaaaaaaaaaa',
    'a..............a',
    'a.c.c.c.b......a',
    'a..............a',
    'aaaaaaaaaaaaaaaa',
    '.a............a.',
    '................',
    '................',
    '................',
    '................',
  ],
  switch: [
    '................',
    '................',
    '................',
    '................',
    'aaaaaaaaaaaaaaaa',
    'a..............a',
    'a.aa.aa.aa.aa..a',
    'a.aa.aa.aa.aa..a',
    'a..............a',
    'a.c..c..e..e...a',
    'aaaaaaaaaaaaaaaa',
    '................',
    '................',
    '................',
    '................',
    '................',
  ],
  /** srv-01 sin sistema o sin datos: el mismo servidor con las luces apagadas. */
  srvUnknown: ART.srvOk.map((row) => row.replaceAll('c', 'e')),
  /** El PC sin red: el mismo PC con la pantalla apagada. */
  pcOffline: ART.pc.map((row) => row.replaceAll('b', 'e')),
} as const satisfies Record<string, PixelArt>

export type MapArtId = keyof typeof MAP_ART

/** Una "x" en pixel art centrada en (x, y), de 10 × 10 unidades. */
export const crossPath = (x: number, y: number): string =>
  [
    [-5, -5],
    [3, -5],
    [-3, -3],
    [1, -3],
    [-1, -1],
    [-3, 1],
    [1, 1],
    [-5, 3],
    [3, 3],
  ]
    .map(([dx = 0, dy = 0]) => `M${String(x + dx)} ${String(y + dy)}h2v2h-2z`)
    .join('')
