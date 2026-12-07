// Contrato de la ronda 5 §1: la red del laboratorio, una sola fuente para ping, ssh, scp, curl, ab, el
// navegador y el mapa de red. Puro: depende del estado de srv-01 y de si el PC tiene wifi.
// - Desde el PC sin wifi no hay nada (ni el router): "Network is unreachable"; sin DNS, los nombres no
//   resuelven. Con wifi: el router (DNS de la LAN), srv-01 si está encendido e "internet" (solo rangos
//   de documentación y dominios .example).
// - Desde srv-01 (cable): él mismo, el router e internet siempre; el PC solo si el PC está en el wifi.
// - srv-01 sin sistema o apagado: "No route to host" / "Destination Host Unreachable" (ARP sin
//   respuesta). Encendido pero con un servicio caído: el host contesta y solo ese puerto falla.
// - Firewall del perfil (deny por defecto, 22/80/443 abiertos): desde el PC, los demás puertos no
//   responden (DROP); sin firewall, lo que escucha en 127.0.0.1 rechaza la conexión. Desde la ronda 5
//   el firewall es ufw (sim/ufw.ts): sus reglas deciden, y el perfil solo puso las iniciales.
import { LAB_DOMAIN, PC_HOST, PC_IP, ROUTER_HOST, ROUTER_IP, SERVER_HOST, SERVER_IP, UNIT_DEFS } from './catalog'
import type { HostId, ServerSim, UnitId } from './types'
import { ufwVerdict } from './ufw'

/** Lo que la red necesita saber además de srv-01. */
export interface NetWorld {
  readonly online: boolean
  /** El nombre elegido al instalar srv-01 (srv-01 por defecto, que siempre sirve). */
  readonly hostname: string
  /** El firewall del perfil de instalación (solo el estado inicial de ufw). */
  readonly firewall: boolean
  /** ssh solo con llaves (perfil): sin contraseña que adivinar. */
  readonly sshKeys: boolean
  /** Registros A que el jugador agregó al DNS del router (zona lab.test, app DNS), con su TTL. */
  readonly dns?: ReadonlyArray<{ readonly host: string; readonly address: string; readonly ttl?: number }>
}

export type ReachError =
  /** Sin red en el PC: ni siquiera hay ruta (connect: Network is unreachable). */
  | 'net-unreachable'
  /** El nombre no resuelve (sin DNS, o no existe). */
  | 'unresolved'
  /** Nadie contesta al ARP: el host no existe o está apagado (No route to host). */
  | 'no-route'
  /** Se pierde en el camino (internet que no contesta). */
  | 'timeout'

export type Reach =
  | { readonly ok: true; readonly host: HostId; readonly ip: string; readonly name: string }
  | { readonly ok: false; readonly error: ReachError; readonly ip: string | null }

/** Rangos de documentación (RFC 5737): la "internet" del laboratorio. */
const DOC_RANGES = [/^192\.0\.2\.\d{1,3}$/, /^198\.51\.100\.\d{1,3}$/, /^203\.0\.113\.\d{1,3}$/]
const isIp = (text: string) => /^\d{1,3}(?:\.\d{1,3}){3}$/.test(text) && text.split('.').every((n) => Number(n) <= 255)

/** Los sitios de internet que existen en el laboratorio (y su dirección). */
export const INTERNET_SITES: Readonly<Record<string, string>> = {
  'docs.ops.example': '198.51.100.20',
  'ip.example': '198.51.100.30',
  'ops.example': '203.0.113.80',
}

/** TTL (s) de las respuestas del DNS: la zona fija del router (lab.test) y los sitios de internet. */
export const LAB_TTL = 300
export const INTERNET_TTL = 3600

/**
 * Resuelve un nombre desde `from`: la IP, qué host es y el TTL del registro (0 = no vino del DNS: una IP
 * literal o /etc/hosts). null si no resuelve (o si no hay DNS: el PC sin red). Es el único resolvedor:
 * ping, ssh, scp, curl, ab, nslookup/dig/host, el navegador y la app DNS pasan por aquí.
 */
export function resolveName(
  name: string,
  from: 'ops-pc' | 'srv-01',
  world: NetWorld,
): { ip: string; host: HostId; ttl: number } | null {
  const lower = name.toLowerCase().replace(/\.$/, '')
  if (isIp(lower)) return { ip: lower, host: hostOfIp(lower, from), ttl: 0 }
  const self =
    from === 'ops-pc'
      ? [PC_HOST, `${PC_HOST}.${LAB_DOMAIN}`]
      : [SERVER_HOST, world.hostname, `${world.hostname}.${LAB_DOMAIN}`]
  // /etc/hosts: siempre resuelve, aun sin red.
  if (lower === 'localhost' || self.includes(lower))
    return { ip: from === 'ops-pc' ? '127.0.0.1' : '127.0.1.1', host: from, ttl: 0 }
  // Desde srv-01, el resto también va por el DNS del router: por cable, siempre hay.
  if (from === 'ops-pc' && !world.online) return null
  const servers = [SERVER_HOST, world.hostname, `${SERVER_HOST}.${LAB_DOMAIN}`, `${world.hostname}.${LAB_DOMAIN}`]
  if (servers.includes(lower)) return { ip: SERVER_IP, host: 'srv-01', ttl: LAB_TTL }
  if ([ROUTER_HOST, 'router', `router.${LAB_DOMAIN}`, 'gateway'].includes(lower))
    return { ip: ROUTER_IP, host: 'router', ttl: LAB_TTL }
  if ([PC_HOST, `${PC_HOST}.${LAB_DOMAIN}`].includes(lower)) return { ip: PC_IP, host: 'ops-pc', ttl: LAB_TTL }
  const site = INTERNET_SITES[lower]
  if (site) return { ip: site, host: 'internet', ttl: INTERNET_TTL }
  // Los registros que el jugador agregó en el DNS del router (nombre corto = nombre.lab.test).
  const fqdn = lower.includes('.') ? lower : `${lower}.${LAB_DOMAIN}`
  const custom = world.dns?.find((record) => record.host === fqdn)
  if (custom) return { ip: custom.address, host: hostOfIp(custom.address, from), ttl: custom.ttl ?? LAB_TTL }
  return null
}

function hostOfIp(ip: string, from: 'ops-pc' | 'srv-01'): HostId {
  if (ip.startsWith('127.')) return from
  if (ip === SERVER_IP) return 'srv-01'
  if (ip === ROUTER_IP) return 'router'
  if (ip === PC_IP) return 'ops-pc'
  return 'internet'
}

/** ¿Llega un paquete de `from` a `to` (nombre o IP)? */
export function reachSim(sim: Pick<ServerSim, 'host'>, world: NetWorld, from: 'ops-pc' | 'srv-01', to: string): Reach {
  const resolved = resolveName(to, from, world)
  if (!resolved) {
    // Una IP literal no necesita DNS: sin red, el error es de ruta.
    return { ok: false, error: from === 'ops-pc' && !world.online ? 'net-unreachable' : 'unresolved', ip: null }
  }
  const { ip, host } = resolved
  if (host === from) return { ok: true, host, ip, name: to }
  // srv-01 sin sistema o apagado no contesta ni desde sí mismo (no hay consola): aquí solo llega el PC.
  if (from === 'ops-pc') {
    if (!world.online) return { ok: false, error: 'net-unreachable', ip }
    if (host === 'srv-01')
      return sim.host === 'up' ? { ok: true, host, ip, name: to } : { ok: false, error: 'no-route', ip }
  } else if (host === 'ops-pc') {
    return world.online ? { ok: true, host, ip, name: to } : { ok: false, error: 'no-route', ip }
  }
  if (host === 'router') return { ok: true, host, ip, name: to }
  // Internet: solo los rangos de documentación existen; el resto de la LAN no tiene a nadie.
  if (ip.startsWith('10.0.9.')) return { ok: false, error: 'no-route', ip }
  if (DOC_RANGES.some((range) => range.test(ip))) return { ok: true, host: 'internet', ip, name: to }
  return { ok: false, error: 'timeout', ip }
}

export type PortState = 'open' | 'refused' | 'filtered'

/**
 * Lo que pasa al abrir una conexión TCP a `port` de `host` desde `from` (ya alcanzable). Hacia srv-01
 * desde afuera, primero decide ufw (DROP = filtered); después, si algo escucha en esa interfaz.
 */
export function portState(
  sim: Pick<ServerSim, 'units' | 'ufw'>,
  _world: NetWorld,
  from: 'ops-pc' | 'srv-01',
  host: HostId,
  port: number,
): PortState {
  switch (host) {
    case 'ops-pc':
      return 'refused' // el PC no publica nada
    case 'router':
      return port === 80 || port === 53 ? 'open' : 'refused'
    case 'internet':
      return port === 80 || port === 443 ? 'open' : 'filtered'
    case 'srv-01': {
      const local = from === 'srv-01'
      if (!local && ufwVerdict(sim.ufw, PC_IP, port) === 'deny') return 'filtered'
      if (port === 22) return 'open'
      const unit = (Object.keys(UNIT_DEFS) as UnitId[]).find((u) => UNIT_DEFS[u].port === port)
      const listening = unit !== undefined && sim.units[unit].phase === 'running'
      if (unit === undefined) return 'refused'
      if (!local && UNIT_DEFS[unit].bind === '127.0.0.1') return 'refused'
      return listening ? 'open' : 'refused'
    }
  }
}
