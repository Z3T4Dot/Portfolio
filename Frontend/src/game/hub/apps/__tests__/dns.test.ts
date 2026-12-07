// Ampliación de la ronda 5 (DNS del laboratorio): la validación del formulario de la app DNS, campo por
// campo, y que todas las vistas resuelvan igual. La app DNS (lookupName), el Navegador (browser/backend
// lookup) y nslookup/dig de la consola (resolveName de server/sim/net.ts) usan el mismo resolvedor; la
// zona fija y los registros del jugador son los de net/dns.ts (resolveDns).
import { describe, expect, it } from 'vitest'
import { lookup as browserLookup } from '../../browser/backend'
import { resolveDns } from '../../net/dns'
import { createWifi } from '../../net/wifi'
import { resolveName } from '../../server/sim/net'
import { initPlayableHub, worldOf } from '../../state/store'
import type { HubSnapshot } from '../../state/types'
import { appsCopy } from '../copy'
import { checkRecord, fqdnOf, isPrivateIpv4, lookupName } from '../dns'
import { NODES } from '../network'

const RECORDS = [
  { host: 'api.lab.test', address: '10.0.9.10', ttl: 300 },
  { host: 'nas.lab.test', address: '10.0.9.20', ttl: 60 },
]
const ONLINE: HubSnapshot = { ...initPlayableHub(), dnsRecords: RECORDS }
const OFFLINE: HubSnapshot = { ...ONLINE, wifi: { ...createWifi(3), connected: false } }

describe('app DNS: el formulario', () => {
  it('un nombre corto se completa con la zona; todo en minúsculas y sin punto final', () => {
    expect(fqdnOf('api')).toBe('api.lab.test')
    expect(fqdnOf(' API.lab.test. ')).toBe('api.lab.test')
    expect(checkRecord({ host: 'api', address: ' 10.0.9.10 ', ttl: '300' })).toEqual({
      ok: true,
      record: { host: 'api.lab.test', address: '10.0.9.10', ttl: 300 },
    })
    expect(checkRecord({ host: 'Tienda.LAB.test', address: '192.168.1.5', ttl: '30' })).toMatchObject({
      ok: true,
      record: { host: 'tienda.lab.test' },
    })
  })

  it('dice qué está mal en cada campo', () => {
    expect(checkRecord({ host: '', address: '10.0.9', ttl: '10' })).toEqual({
      ok: false,
      errors: { host: 'empty', address: 'ipv4', ttl: 'ttl' },
    })
    expect(checkRecord({ host: 'tienda.example', address: '8.8.8.8', ttl: '86401' })).toEqual({
      ok: false,
      errors: { host: 'name', address: 'private', ttl: 'ttl' },
    })
    expect(checkRecord({ host: 'mal_nombre', address: '010.0.0.1', ttl: '300.5' })).toEqual({
      ok: false,
      errors: { host: 'name', address: 'ipv4', ttl: 'ttl' },
    })
    // Los nombres del router no se pisan.
    expect(checkRecord({ host: 'srv-01', address: '10.0.9.11', ttl: '300' })).toEqual({
      ok: false,
      errors: { host: 'reserved' },
    })
    expect(checkRecord({ host: 'router.lab.test', address: '10.0.9.11', ttl: 'abc' })).toEqual({
      ok: false,
      errors: { host: 'reserved', ttl: 'ttl' },
    })
  })

  it('solo direcciones privadas (RFC 1918)', () => {
    for (const ip of ['10.0.9.10', '172.16.0.1', '172.31.255.255', '192.168.1.1'])
      expect(isPrivateIpv4(ip), ip).toBe(true)
    for (const ip of ['172.32.0.1', '203.0.113.5', '8.8.8.8', '192.169.0.1', '10.0.9']) {
      expect(isPrivateIpv4(ip), ip).toBe(false)
    }
  })
})

describe('datos reservados de la app DNS y del mapa de red (09 §1.4 regla 4)', () => {
  /** Todos los strings de un valor (objetos y arrays anidados). */
  const strings = (value: unknown): string[] =>
    typeof value === 'string'
      ? [value]
      : Array.isArray(value)
        ? value.flatMap(strings)
        : value && typeof value === 'object'
          ? Object.values(value).flatMap(strings)
          : []
  const corpus = [...strings(appsCopy.dns), ...strings(appsCopy.network), ...strings(NODES)]
  const toInt = (ip: string): number => ip.split('.').reduce((acc, part) => acc * 256 + Number(part), 0)
  const RANGES = [
    ['192.0.2.0', 24],
    ['198.51.100.0', 24],
    ['203.0.113.0', 24],
    ['10.0.0.0', 8],
  ] as const
  const inRange = (ip: string): boolean =>
    RANGES.some(([base, bits]) => Math.floor(toInt(ip) / 2 ** (32 - bits)) === toInt(base) / 2 ** (32 - bits))

  it('toda IP es de documentación o privada, y todo dominio es .example o .test', () => {
    const ips = corpus.flatMap((text) => text.match(/\b\d{1,3}(?:\.\d{1,3}){3}\b/g) ?? [])
    expect(ips).toContain('10.0.9.10')
    expect(ips.filter((ip) => !inRange(ip))).toEqual([])
    const domains = corpus.flatMap((text) => [...text.matchAll(/\b(?:[a-z0-9-]+\.)+([a-z][a-z0-9-]*)\b/gi)])
    expect(domains.length).toBeGreaterThan(0)
    expect(domains.filter((match) => !['example', 'test'].includes((match[1] ?? '').toLowerCase()))).toEqual([])
  })
})

describe('DNS: la app, el Navegador y nslookup coinciden', () => {
  const NAMES = ['srv-01.lab.test', 'router.lab.test', 'api.lab.test', 'api', 'nas.lab.test', 'tienda.lab.test']

  it('para cada nombre de la zona, las tres vistas dan la misma IP (o ninguna)', () => {
    const world = worldOf(ONLINE)
    for (const name of NAMES) {
      const console = resolveName(name, 'ops-pc', world)?.ip ?? null
      const app = lookupName(ONLINE, name)
      expect(browserLookup(ONLINE, name), name).toBe(console)
      expect(app.found ? app.address : null, name).toBe(console)
      // Y la zona de net/dns.ts dice lo mismo.
      expect(resolveDns(name, RECORDS)?.address ?? null, name).toBe(console)
    }
  })

  it('la consulta trae el TTL de la zona; un sitio .example resuelve sin TTL de la zona', () => {
    expect(lookupName(ONLINE, 'nas')).toEqual({ found: true, name: 'nas.lab.test', address: '10.0.9.20', ttl: 60 })
    expect(lookupName(ONLINE, 'srv-01.lab.test')).toMatchObject({ address: '10.0.9.10', ttl: 300 })
    expect(lookupName(ONLINE, 'docs.ops.example')).toEqual({
      found: true,
      name: 'docs.ops.example',
      address: '198.51.100.20',
      ttl: null,
    })
    expect(lookupName(ONLINE, 'tienda.lab.test')).toEqual({ found: false, name: 'tienda.lab.test' })
  })

  it('sin red no hay a quién preguntar: nada resuelve (salvo el propio PC)', () => {
    expect(lookupName(OFFLINE, 'srv-01.lab.test')).toEqual({ found: false, name: 'srv-01.lab.test' })
    expect(browserLookup(OFFLINE, 'api.lab.test')).toBeNull()
    expect(lookupName(OFFLINE, 'localhost')).toMatchObject({ found: true, address: '127.0.0.1' })
  })
})
