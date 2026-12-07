// Contrato de la ronda 5 (§1 y §5): qué muestra el navegador del PC para cada dirección y estado de la
// simulación. El navegador pregunta con las mismas funciones que curl (server/sim: resolveName, reachSim,
// portState y previewHttp), así que aquí se comprueba la traducción a páginas y a los errores de un
// navegador real, sobre estados de srv-01 armados a mano (unidades caídas, colgadas, firewall…).
import { describe, expect, it } from 'vitest'
import type { UnitId, UnitState } from '../../server/sim/types'
import { createWifi } from '../../net/wifi'
import { initHub, initPlayableHub, initReadyHub, withPcOnline } from '../../state/store'
import type { HubSnapshot } from '../../state/types'
import { httpAction, lookup, reach, routerStatus, serverStatus } from '../backend'
import { load, type Page } from '../resolve'
import { chapterUrl, CHAPTERS, GUIDE_INDEX, guidePageOf, normalizeAddress } from '../urls'

const ONLINE = initPlayableHub()
const OFFLINE: HubSnapshot = { ...ONLINE, wifi: { ...createWifi(1), connected: false } }
const NO_FIREWALL = initPlayableHub({
  hostname: 'srv-01',
  role: 'all-in-one',
  raid: 'raid1',
  sshKeys: true,
  firewall: false,
})

const open = (snapshot: HubSnapshot, typed: string) => load(snapshot, normalizeAddress(typed), typed)
const pageOf = (snapshot: HubSnapshot, typed: string): Page => open(snapshot, typed).page
const errorOf = (snapshot: HubSnapshot, typed: string): string | null => {
  const page = pageOf(snapshot, typed)
  return page.kind === 'error' ? page.error : null
}
const jsonOf = (snapshot: HubSnapshot, typed: string): unknown => {
  const page = pageOf(snapshot, typed)
  return page.kind === 'http' && page.json ? JSON.parse(page.body) : null
}

/** srv-01 con una unidad cambiada a mano (el resto de la simulación igual). */
const withUnit = (patch: Partial<UnitState>, id: UnitId, base: HubSnapshot = ONLINE): HubSnapshot => ({
  ...base,
  sim: { ...base.sim, units: { ...base.sim.units, [id]: { ...base.sim.units[id], ...patch } } },
})

describe('direcciones', () => {
  it('normaliza como un navegador: esquema por defecto, host en minúsculas, raíz con "/"', () => {
    expect(normalizeAddress('10.0.9.10')).toBe('http://10.0.9.10/')
    expect(normalizeAddress('  SRV-01  ')).toBe('http://srv-01/')
    expect(normalizeAddress('http://10.0.9.10/api/health')).toBe('http://10.0.9.10/api/health')
    expect(normalizeAddress('HTTPS://Docs.Ops.Example')).toBe('https://docs.ops.example/')
    expect(normalizeAddress('/usr/share/doc/opsos/index.html')).toBe(GUIDE_INDEX)
    expect(normalizeAddress('about:HOME')).toBe('about:home')
    expect(normalizeAddress('http://ops:secreto@10.0.9.10/')).toBe('http://10.0.9.10/')
  })

  it('no es una dirección: vacío, con espacios o con un esquema desconocido', () => {
    for (const text of ['', '   ', 'hola mundo', 'javascript:alert(1)', 'ftp://10.0.9.10/', 'data:text/html,x']) {
      expect(normalizeAddress(text), text).toBeNull()
    }
  })

  it('la guía está en file:///usr/share/doc/opsos/, con un archivo por capítulo', () => {
    expect(CHAPTERS).toHaveLength(12)
    expect(guidePageOf('/usr/share/doc/opsos/')).toBe('index')
    expect(guidePageOf('/usr/share/doc/opsos')).toBe('index')
    expect(guidePageOf('/usr/share/doc/opsos/03-network.html')).toBe('network')
    expect(guidePageOf('/usr/share/doc/opsos/99-nada.html')).toBeNull()
    expect(guidePageOf('/etc/passwd')).toBeNull()
    expect(chapterUrl('dns')).toBe('file:///usr/share/doc/opsos/04-dns.html')
  })
})

describe('sin red (sin wifi)', () => {
  it('nada sale: ERR_INTERNET_DISCONNECTED, al instante (ni siquiera el router)', () => {
    for (const typed of [
      '10.0.9.10',
      'http://10.0.9.1/',
      'srv-01',
      'https://docs.ops.example/',
      'cualquiera.example',
    ]) {
      expect(open(OFFLINE, typed), typed).toMatchObject({ wait: 'instant', sent: false })
      expect(errorOf(OFFLINE, typed), typed).toBe('internet-disconnected')
    }
    expect(reach(OFFLINE, '10.0.9.10')).toMatchObject({ ok: false, error: 'net-unreachable' })
    expect(lookup(OFFLINE, 'srv-01.lab.test')).toBeNull()
  })

  it('lo que está en el disco sí: la guía y el inicio; el propio PC rechaza (no tiene servidor web)', () => {
    expect(pageOf(OFFLINE, 'about:home')).toEqual({ kind: 'home' })
    expect(pageOf(OFFLINE, GUIDE_INDEX)).toEqual({ kind: 'guide', page: 'index' })
    expect(open(OFFLINE, chapterUrl('network'))).toEqual({
      page: { kind: 'guide', page: 'network' },
      wait: 'disk',
      sent: false,
    })
    expect(errorOf(OFFLINE, 'localhost')).toBe('connection-refused')
    expect(errorOf(OFFLINE, 'http://ops-pc/')).toBe('connection-refused')
    expect(errorOf(OFFLINE, '127.0.0.1')).toBe('connection-refused')
  })
})

describe('con wifi: lo mismo que vería curl', () => {
  it('el router muestra su panel: el PC por wifi (DHCP) y srv-01 por cable (IP fija)', () => {
    const page = pageOf(ONLINE, 'http://10.0.9.1/')
    expect(page).toEqual({ kind: 'router', data: routerStatus(ONLINE) })
    expect(routerStatus(ONLINE).clients).toEqual([
      { host: 'ops-pc', ip: '10.0.9.2', mac: '02:00:00:0a:09:02', link: 'wifi', lease: 'dhcp' },
      { host: 'srv-01', ip: '10.0.9.10', mac: '02:00:00:0a:09:0a', link: 'cable', lease: 'static' },
    ])
    expect(routerStatus(ONLINE).wanIp).toBe('203.0.113.42')
    expect(pageOf(ONLINE, 'casa-lab').kind).toBe('router')
    expect(pageOf(ONLINE, 'router.lab.test').kind).toBe('router')
    // srv-01 sin sistema no está en la lista del router.
    expect(routerStatus(withPcOnline(initHub())).clients.map((client) => client.host)).toEqual(['ops-pc'])
  })

  it('srv-01 sano: la página de estado de nginx (con lo que dice systemd) y /api/health', () => {
    expect(pageOf(ONLINE, '10.0.9.10')).toEqual({ kind: 'server', data: serverStatus(ONLINE) })
    expect(serverStatus(ONLINE).units.map((unit) => `${unit.unit} ${unit.state}`)).toEqual([
      'nginx.service active (running)',
      'reservas-api.service active (running)',
      'postgresql.service active (running)',
      'redis-server.service active (running)',
    ])
    expect(pageOf(ONLINE, 'srv-01').kind).toBe('server')
    expect(pageOf(ONLINE, 'http://srv-01.lab.test/').kind).toBe('server')
    expect(open(ONLINE, '10.0.9.10')).toMatchObject({ wait: 'lan', sent: true })
    expect(jsonOf(ONLINE, 'http://10.0.9.10/api/health')).toEqual({
      status: 'ok',
      db: 'up',
      cache: 'up',
      version: 'v1.4.2',
    })
    expect(pageOf(ONLINE, 'http://10.0.9.10/api/health')).toMatchObject({ kind: 'http', status: 200, json: true })
  })

  it('cada falla de srv-01 da el error real: rechazo, 502, 503, 200 sin caché y 504 si la API se colgó', () => {
    expect(errorOf(withUnit({ phase: 'failed' }, 'web'), 'http://10.0.9.10/')).toBe('connection-refused')
    const apiDown = withUnit({ phase: 'failed' }, 'api')
    // nginx vivo: la página estática carga aunque la API esté caída; la API da 502 (página de nginx).
    expect(pageOf(apiDown, 'http://10.0.9.10/').kind).toBe('server')
    expect(serverStatus(apiDown).units[1]).toMatchObject({ state: 'failed', active: false })
    const bad = pageOf(apiDown, 'http://10.0.9.10/api/health')
    expect(bad).toMatchObject({ kind: 'http', status: 502, json: false })
    expect(bad.kind === 'http' ? bad.server : '').toMatch(/^nginx/)
    expect(jsonOf(withUnit({ phase: 'failed' }, 'db'), 'http://10.0.9.10/api/health')).toEqual({
      status: 'degraded',
      db: 'down',
      cache: 'up',
      version: 'v1.4.2',
    })
    expect(jsonOf(withUnit({ phase: 'failed' }, 'cache'), 'http://10.0.9.10/api/health')).toMatchObject({
      status: 'ok',
      cache: 'down',
    })
    // Colgada: systemd sigue diciendo "active (running)"; nginx espera su proxy_read_timeout y da 504.
    const hung = withUnit({ hung: true }, 'api')
    expect(serverStatus(hung).units[1]?.state).toBe('active (running)')
    expect(open(hung, 'http://10.0.9.10/api/health')).toMatchObject({
      page: { kind: 'http', status: 504 },
      wait: 'proxy',
      sent: true,
    })
  })

  it('rutas de la API: habitaciones, total de reservas, 404 de nginx y de la API', () => {
    expect(jsonOf(ONLINE, 'http://10.0.9.10/api/rooms')).toHaveLength(5)
    expect(jsonOf(ONLINE, 'http://10.0.9.10/api/reservations')).toHaveProperty('total')
    expect(pageOf(ONLINE, 'http://10.0.9.10/admin')).toMatchObject({ status: 404, json: false })
    expect(pageOf(ONLINE, 'http://10.0.9.10/api/nada')).toMatchObject({ status: 404, json: true })
  })

  it('puertos: los que bloquean los navegadores no salen; el firewall descarta; sin él, rechaza', () => {
    expect(open(ONLINE, 'http://10.0.9.10:22/')).toMatchObject({ page: { error: 'unsafe-port' }, sent: false })
    expect(errorOf(ONLINE, 'http://10.0.9.10:8080/')).toBe('connection-timed-out')
    expect(errorOf(ONLINE, 'http://10.0.9.10:5432/')).toBe('connection-timed-out')
    expect(errorOf(NO_FIREWALL, 'http://10.0.9.10:8080/')).toBe('connection-refused')
    expect(errorOf(ONLINE, 'https://10.0.9.10/')).toBe('connection-refused')
  })

  it('srv-01 sin sistema, apagado o una IP vacía de la casa: ERR_ADDRESS_UNREACHABLE tras el ARP', () => {
    const noServer = withPcOnline(initHub())
    expect(open(noServer, '10.0.9.10')).toMatchObject({ page: { error: 'address-unreachable' }, wait: 'arp' })
    const off: HubSnapshot = { ...ONLINE, sim: { ...ONLINE.sim, host: 'down' } }
    expect(errorOf(off, '10.0.9.10')).toBe('address-unreachable')
    expect(errorOf(ONLINE, '10.0.9.55')).toBe('address-unreachable')
  })

  it('internet simulada: sitios .example; otra IP de documentación contesta; lo demás no resuelve o no contesta', () => {
    expect(pageOf(ONLINE, 'https://docs.ops.example/')).toEqual({
      kind: 'site',
      site: 'docs.ops.example',
      host: 'docs.ops.example',
    })
    expect(pageOf(ONLINE, 'ip.example')).toMatchObject({ kind: 'site', site: 'ip.example' })
    expect(pageOf(ONLINE, 'ops.example')).toMatchObject({ kind: 'site', site: 'ops.example' })
    expect(pageOf(ONLINE, '198.51.100.20')).toMatchObject({ kind: 'site', site: 'docs.ops.example' })
    expect(pageOf(ONLINE, '198.51.100.77')).toEqual({ kind: 'site', site: null, host: '198.51.100.77' })
    expect(open(ONLINE, 'https://docs.ops.example/').wait).toBe('internet')
    expect(open(ONLINE, 'tienda.example')).toMatchObject({ page: { error: 'name-not-resolved' }, wait: 'dns' })
    expect(errorOf(ONLINE, 'tienda.lab.test')).toBe('name-not-resolved')
    expect(open(ONLINE, '8.8.8.8')).toMatchObject({ page: { error: 'connection-timed-out' }, wait: 'timeout' })
  })

  it('DNS: la zona lab.test del router y los registros que agrega el jugador (los mismos de nslookup)', () => {
    expect(lookup(ONLINE, 'srv-01.lab.test')).toBe('10.0.9.10')
    expect(lookup(ONLINE, 'router.lab.test')).toBe('10.0.9.1')
    expect(lookup(ONLINE, 'api.lab.test')).toBeNull()
    const withRecords: HubSnapshot = {
      ...ONLINE,
      dnsRecords: [
        { host: 'api.lab.test', address: '10.0.9.10', ttl: 300 },
        { host: 'nas.lab.test', address: '10.0.9.20', ttl: 60 },
      ],
    }
    expect(lookup(withRecords, 'api.lab.test')).toBe('10.0.9.10')
    expect(lookup(withRecords, 'api')).toBe('10.0.9.10')
    expect(pageOf(withRecords, 'http://api.lab.test/api/health')).toMatchObject({ status: 200 })
    // Que resuelva no quiere decir que haya alguien: nas.lab.test apunta a una IP vacía.
    expect(errorOf(withRecords, 'nas.lab.test')).toBe('address-unreachable')
  })

  it('el nombre elegido al instalar srv-01 también resuelve', () => {
    const named = withPcOnline(
      initReadyHub({ hostname: 'nube', role: 'all-in-one', raid: 'none', sshKeys: false, firewall: true }),
    )
    expect(lookup(named, 'nube')).toBe('10.0.9.10')
    expect(lookup(named, 'nube.lab.test')).toBe('10.0.9.10')
    expect(lookup(named, 'srv-01')).toBe('10.0.9.10')
    expect(serverStatus(named).hostname).toBe('nube')
  })

  it('la petición de verdad es la acción http de la simulación, con el agente del navegador', () => {
    expect(httpAction('http://10.0.9.10/api/health')).toEqual({
      type: 'sim',
      action: {
        type: 'http',
        from: 'ops-pc',
        request: {
          method: 'GET',
          url: 'http://10.0.9.10/api/health',
          headers: [
            ['User-Agent', 'OpsOS-Browser/1.0 (simulated)'],
            ['Accept', 'text/html,application/json'],
          ],
          body: null,
          maxTime: null,
        },
        ua: 'OpsOS-Browser/1.0 (simulated)',
      },
    })
    // Solo sale a la red lo que llega a un servidor: un rechazo o un nombre que no existe, no.
    expect(open(ONLINE, 'http://10.0.9.10/api/health').sent).toBe(true)
    expect(open(withUnit({ phase: 'failed' }, 'web'), 'http://10.0.9.10/').sent).toBe(false)
    expect(open(ONLINE, 'tienda.example').sent).toBe(false)
  })
})

describe('lo que no es una dirección o no existe', () => {
  it('texto suelto: ERR_INVALID_URL (no hay buscador); un archivo que no existe: ERR_FILE_NOT_FOUND', () => {
    expect(errorOf(ONLINE, 'cómo arreglo mi servidor')).toBe('invalid-url')
    expect(errorOf(ONLINE, 'about:config')).toBe('invalid-url')
    expect(errorOf(ONLINE, 'file:///etc/passwd')).toBe('file-not-found')
    expect(errorOf(OFFLINE, '/usr/share/doc/opsos/99-nada.html')).toBe('file-not-found')
  })
})
