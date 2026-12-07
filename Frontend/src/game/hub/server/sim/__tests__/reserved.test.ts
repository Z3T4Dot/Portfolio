// Blueprint 09 §1.4 reglas 2 y 4, §15.4 y contrato de la ronda 5 §1: todo lo que el juego muestra como
// red usa direcciones reservadas — documentación (RFC 5737: 192.0.2.0/24, 198.51.100.0/24, 203.0.113.0/24)
// o privadas (RFC 1918: aquí 10.0.0.0/8), más loopback y "cualquiera" (0.0.0.0) —, los dominios son
// .example, .test o .invalid, y no aparece ninguna marca (SIEM ni proveedores). Antes vivía en
// apps/__tests__/reserved.test.ts sobre el generador de logs de antes; ahora recorre la simulación de srv-01
// (journal, auth.log, access.log tras media hora de ataques), la salida de las dos consolas y los textos
// de las apps, el mapa y las misiones.
import { describe, expect, it } from 'vitest'
import { appsCopy } from '../../../apps/copy'
import { NODES } from '../../../apps/network'
import { MISSIONS } from '../../../missions'
import { createWifi } from '../../../net/wifi'
import { MAN, PC_HELP, SRV_HELP } from '../../../shell/man'
import { runShell, type Line, type ShellContext } from '../../../shell/engine'
import { INTERNET_SITES } from '../net'
import { PC_IP, ROUTER_IP, SERVER_IP } from '../catalog'
import { accessLines, journalLine } from '../journal'
import { initSim, installedSim, reduceSim } from '../engine'
import type { World } from '../draft'
import type { ServerSim } from '../types'

const IPV4 = /\b\d{1,3}(?:\.\d{1,3}){3}\b/g
const DOMAIN = /\b(?:[a-z0-9-]+\.)+([a-z][a-z0-9-]*)\b/gi
const URL_HOST = /\bhttps?:\/\/([a-z0-9.-]+)/gi
const TLDS = new Set(['example', 'test', 'invalid'])
const RANGES = [
  ['192.0.2.0', 24],
  ['198.51.100.0', 24],
  ['203.0.113.0', 24],
  ['10.0.0.0', 8],
  // Loopback y "cualquiera": no son equipos de nadie (ss, ip a, el proxy de nginx).
  ['127.0.0.0', 8],
  ['0.0.0.0', 32],
] as const
const BRANDS =
  /\b(wazuh|splunk|elastic|sentinel|ubuntu|debian|canonical|mozilla|microsoft|google|amazon|oracle|iwlwifi)\b/i

const toInt = (ip: string): number => ip.split('.').reduce((acc, part) => acc * 256 + Number(part), 0)

const inRange = (ip: string): boolean => {
  const parts = ip.split('.').map(Number)
  if (parts.some((part) => part > 255)) return false
  return RANGES.some(([base, bits]) => Math.floor(toInt(ip) / 2 ** (32 - bits)) === toInt(base) / 2 ** (32 - bits))
}

/** Todos los strings de un valor (objetos y arrays anidados). */
function strings(value: unknown): string[] {
  if (typeof value === 'string') return [value]
  if (Array.isArray(value)) return value.flatMap(strings)
  if (value && typeof value === 'object') return Object.values(value).flatMap(strings)
  return []
}

const lineTexts = (lines: readonly Line[]): string[] =>
  lines.flatMap((line) =>
    line.kind === 'out'
      ? [line.text]
      : line.kind === 'hint'
        ? [line.text.es, line.text.en]
        : [line.usage, line.desc.es, line.desc.en],
  )

// srv-01 después de media hora con el ssh por contraseña (la fuerza bruta deja sus líneas), algo de tráfico
// propio y los ataques que tocaron (escaneo, fuerza bruta, inundación, exploit).
const WORLD: World = { hostname: 'srv-01', online: true, firewall: true, sshKeys: false }
function attacked(): ServerSim {
  let sim = installedSim(initSim(0), 'srv-01')
  sim = reduceSim(sim, { type: 'ssh', op: 'login', method: 'password' }, WORLD).sim
  sim = reduceSim(
    sim,
    {
      type: 'http',
      from: 'ops-pc',
      request: { method: 'GET', url: 'http://10.0.9.10/api/rooms', headers: [], body: null, maxTime: null },
    },
    WORLD,
  ).sim
  for (let t = 0; t < 40 * 60_000; t += 5000) sim = reduceSim(sim, { type: 'advance', ms: 5000 }, WORLD).sim
  return sim
}
const sim = attacked()

const srv = (over: Partial<ShellContext> = {}): ShellContext => ({
  machine: 'srv-01',
  sim,
  world: WORLD,
  user: 'ops',
  hostname: 'srv-01',
  cwd: '/home/ops',
  online: true,
  ...over,
})
const pc = (online: boolean): ShellContext => ({
  machine: 'ops-pc',
  sim,
  world: { ...WORLD, online },
  user: 'ana',
  hostname: 'ops-pc',
  cwd: '/home/ana',
  online,
  wifi: { ...createWifi(7), connected: online },
  missing: online ? [] : ['wifi'],
})

const SRV_COMMANDS = [
  'help',
  'cat /var/log/syslog',
  'cat /var/log/auth.log',
  'cat /var/log/nginx/access.log',
  'cat /var/log/nginx/error.log',
  'cat /etc/motd',
  'journalctl -n 300',
  'systemctl status nginx',
  'systemctl status reservas-api',
  'systemctl status postgresql',
  'systemctl status redis-server',
  'systemctl cat reservas-api',
  'systemctl list-units --type=service',
  'ufw status verbose',
  'ss -tlnp',
  'ip a',
  'ip route',
  'df -h',
  'ps aux',
  'top',
  'uname -a',
  'nslookup docs.ops.example',
  'dig ops.example',
  'host ip.example',
  'curl -i http://localhost/',
  'curl -v http://localhost/api/health',
  'curl -i http://ip.example/',
  'ls -la /srv/releases',
  'ls -la /var/backups/postgres',
  'ops-ticket status',
]
const PC_COMMANDS = [
  'help',
  'nmcli',
  'nmcli device wifi list',
  'nmcli connection show',
  'nmcli device status',
  'ip a',
  'ip route',
  'wifi',
  'cat README.txt',
  'cat ~/.ssh/config',
  'cat ~/.ssh/known_hosts',
  'ls -la ~/payloads',
  'ssh srv-01',
  'missions',
  'send flood',
  'deploy hotfix',
  'stress 3',
  'restart',
  'restore',
  'firewall on',
  'status',
  'curl -i http://10.0.9.10/api/health',
  'curl -i https://docs.ops.example/',
  'nslookup -debug srv-01.lab.test',
  'dig srv-01.lab.test',
]

const consoles = [
  ...SRV_COMMANDS.flatMap((cmd) => lineTexts(runShell(srv(), cmd).lines)),
  ...PC_COMMANDS.flatMap((cmd) => [
    ...lineTexts(runShell(pc(true), cmd).lines),
    ...lineTexts(runShell(pc(false), cmd).lines),
  ]),
  ...strings(MAN),
  ...strings(SRV_HELP),
  ...strings(PC_HELP),
]
const simLines = [...sim.journal.map((entry) => journalLine(entry, 'srv-01')), ...accessLines(sim.access)]
const catalog = [PC_IP, ROUTER_IP, SERVER_IP, ...Object.values(INTERNET_SITES)]
const copy = [...strings(NODES), ...strings(MISSIONS), ...strings(appsCopy)]
const corpus = [...copy, ...simLines, ...consoles, ...catalog]

describe('datos reservados (red, dominios y marcas)', () => {
  it('la comprobación de rangos funciona', () => {
    expect(inRange('198.51.100.23')).toBe(true)
    expect(inRange('10.255.0.1')).toBe(true)
    expect(inRange('127.0.0.1')).toBe(true)
    expect(inRange('203.0.114.1')).toBe(false)
    expect(inRange('8.8.8.8')).toBe(false)
    expect(inRange('192.0.2.256')).toBe(false)
  })

  it('la simulación tuvo ataques de verdad (el corpus no está vacío de lo que importa)', () => {
    expect(simLines.some((line) => /\[UFW BLOCK\]|Failed password|Invalid user|Connection closed/.test(line))).toBe(
      true,
    )
    expect(sim.traffic.some((entry) => entry.attack !== undefined && entry.from === 'internet')).toBe(true)
  })

  it('la LAN del PJ (su PC, el router y srv-01) está en 10.0.9.0/24 y aparece en consolas y logs', () => {
    expect([PC_IP, ROUTER_IP, SERVER_IP]).toEqual(['10.0.9.2', '10.0.9.1', '10.0.9.10'])
    const ips = corpus.flatMap((text) => text.match(IPV4) ?? [])
    expect(ips).toContain(PC_IP)
    expect(ips).toContain(SERVER_IP)
    expect(ips).toContain(ROUTER_IP)
  })

  it('toda IP está en un rango de documentación, privado o loopback', () => {
    const ips = corpus.flatMap((text) => text.match(IPV4) ?? [])
    expect(ips.length).toBeGreaterThan(200)
    expect([...new Set(ips.filter((ip) => !inRange(ip)))]).toEqual([])
  })

  it('todo host de una URL es una IP reservada, un nombre local o un dominio .example/.test/.invalid', () => {
    const hosts = corpus.flatMap((text) => [...text.matchAll(URL_HOST)].map((match) => (match[1] ?? '').toLowerCase()))
    expect(hosts.length).toBeGreaterThan(5)
    const bad = hosts.filter((host) => {
      if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) return !inRange(host)
      if (!host.includes('.')) return false
      return !TLDS.has(host.split('.').pop() ?? '')
    })
    expect([...new Set(bad)]).toEqual([])
  })

  it('en los textos de las apps, el mapa y las misiones, todo dominio termina en .example, .test o .invalid', () => {
    const domains = copy.flatMap((text) => [...text.matchAll(DOMAIN)])
    expect(domains.length).toBeGreaterThan(0)
    expect(domains.filter((match) => !TLDS.has((match[1] ?? '').toLowerCase())).map((match) => match[0])).toEqual([])
  })

  it('ninguna marca: ni SIEM ni proveedores (nginx, PostgreSQL y compañía son el software del contrato)', () => {
    expect(corpus.filter((text) => BRANDS.test(text))).toEqual([])
    // El encabezado Server de nginx, sin distribución.
    expect(consoles.filter((text) => text.startsWith('Server: '))).toContain('Server: nginx/1.24.0')
  })
})
