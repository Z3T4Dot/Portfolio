// Contrato de la ronda 5 (§4 y §5) y Blueprint 09 §1.4 / §15.4 aplicados a la Guía de OpsOS y a los textos
// del navegador: todo en ES y EN, las mismas marcas en los dos idiomas, cada comando copiable sale del
// catálogo del contrato (y de la ampliación, según el registro de desvíos: nslookup, dig, ufw, ops-ticket) para la máquina donde se
// escribe, los enlaces llevan a páginas que existen en la simulación, IPs y dominios reservados, y
// ninguna marca de producto en la ficción (solo herramientas estándar).
import { describe, expect, it } from 'vitest'
import type { L10n } from '../../../core/types'
import { BOOKMARKS, browserCopy, errorCopy, guideCopy, homeCopy, httpMeaning, pageCopy } from '../copy'
import { GUIDE } from '../guide/content'
import type { Block, Host } from '../guide/types'
import { initPlayableHub } from '../../state/store'
import { load } from '../resolve'
import { CHAPTERS, isChapterId, normalizeAddress } from '../urls'

const isL10n = (value: unknown): value is L10n =>
  typeof value === 'object' &&
  value !== null &&
  Object.keys(value).length === 2 &&
  'es' in value &&
  'en' in value &&
  typeof value.es === 'string' &&
  typeof value.en === 'string'

/** Todas las entradas L10n de un árbol, con su ruta. */
function entries(tree: unknown, path = ''): Array<[string, L10n]> {
  if (isL10n(tree)) return [[path, tree]]
  if (tree && typeof tree === 'object') {
    return Object.entries(tree).flatMap(([key, value]) => entries(value, path ? `${path}.${key}` : key))
  }
  return []
}

/** Todos los strings sueltos (código, salidas): los que no son L10n. */
function systemStrings(tree: unknown): string[] {
  if (typeof tree === 'string') return [tree]
  if (isL10n(tree)) return []
  if (Array.isArray(tree)) return tree.flatMap(systemStrings)
  if (tree && typeof tree === 'object') return Object.values(tree).flatMap(systemStrings)
  return []
}

const blocks: Array<[string, Block]> = GUIDE.chapters.flatMap((chapter) =>
  chapter.blocks.map((block, i): [string, Block] => [`${chapter.id}[${String(i)}]`, block]),
)
const commands = blocks.flatMap(([path, block]) => (block.type === 'cmd' ? [[path, block] as const] : []))

const translated = [
  ...entries(GUIDE),
  ...entries({ browserCopy, guideCopy, homeCopy, pageCopy, errorCopy, httpMeaning, BOOKMARKS }),
]

/**
 * La lista final de comandos de cada máquina (informe del agente "ops" y registro de desvíos del
 * contrato): lo que puede ir primero en una línea. Los filtros de texto (grep, wc, sort…) solo van
 * después de un | (la terminal necesita algo que produzca líneas antes).
 */
const CATALOG: Readonly<Record<Host, ReadonlySet<string>>> = {
  pc: new Set([
    'ip',
    'ping',
    'nslookup',
    'dig',
    'host',
    'curl',
    'ab',
    'ssh',
    'scp',
    'ls',
    'cat',
    'help',
    'man',
    'exit',
    // Los que el agente ops está sumando a la terminal del PC.
    'nmcli',
    'wifi',
    'connect',
    'open',
    'missions',
    'start',
  ]),
  srv: new Set([
    'systemctl',
    'journalctl',
    'ops-ticket',
    'reboot',
    'poweroff',
    'curl',
    'ping',
    'ab',
    'nslookup',
    'dig',
    'host',
    'ss',
    'df',
    'free',
    'ps',
    'top',
    'uptime',
    'ip',
    'ls',
    'cat',
    'man',
    'help',
    'exit',
    'logout',
    'sudo',
  ]),
}
const SUDO = new Set(['systemctl', 'journalctl', 'ufw', 'ops-deploy', 'ops-restore', 'reboot', 'poweroff'])
const FILTERS = new Set(['head', 'tail', 'wc', 'sort', 'uniq', 'grep', 'cut', 'awk'])

const IPV4 = /\b\d{1,3}(?:\.\d{1,3}){3}\b/g
const DOMAIN = /\b(?:[a-z0-9-]+\.)+([a-z][a-z0-9-]*)\b/gi
const TLDS = new Set(['example', 'test', 'invalid'])
const RANGES = [
  ['192.0.2.0', 24],
  ['198.51.100.0', 24],
  ['203.0.113.0', 24],
  ['10.0.0.0', 8],
  ['127.0.0.0', 8],
  // 0.0.0.0: «todas las interfaces», en la salida de ss.
  ['0.0.0.0', 32],
] as const
const toInt = (ip: string): number => ip.split('.').reduce((acc, part) => acc * 256 + Number(part), 0)
const inRange = (ip: string): boolean =>
  ip.split('.').every((part) => Number(part) <= 255) &&
  RANGES.some(([base, bits]) => Math.floor(toInt(ip) / 2 ** (32 - bits)) === toInt(base) / 2 ** (32 - bits))

/** Las marcas de un texto: código, enlaces y referencias a capítulos (deben coincidir en ES y EN). */
const marks = (text: string) => ({
  code: [...text.matchAll(/`([^`]+)`/g)].length,
  links: [...text.matchAll(/\[([^\]]+)\]\(([^)\s]+)\)/g)].map((match) => match[2]).sort(),
  chapters: [...text.matchAll(/\[\[([a-z-]+)\]\]/g)].map((match) => match[1]).sort(),
})

describe('Guía de OpsOS: contenido', () => {
  it('los capítulos siguen el orden de CHAPTERS (doce: los diez del contrato, DNS y defensa)', () => {
    expect(GUIDE.chapters.map((chapter) => chapter.id)).toEqual(CHAPTERS.map((chapter) => chapter.id))
  })

  it('cada texto existe en ES y EN, sin vacíos, y traducido (salvo lo que es código)', () => {
    expect(translated.length).toBeGreaterThan(400)
    for (const [path, entry] of translated) {
      expect(entry.es.trim(), path).not.toBe('')
      expect(entry.en.trim(), path).not.toBe('')
      const codeOnly = /^[\w\s<>.:/#'’()`+-]*$/.test(entry.es) && entry.es.length < 16
      if (!codeOnly) expect(entry.es, path).not.toBe(entry.en)
    }
  })

  it('ES y EN llevan las mismas marcas: tantos `código`, los mismos enlaces y capítulos', () => {
    for (const [path, entry] of translated) {
      expect(marks(entry.es), path).toEqual(marks(entry.en))
    }
  })

  it('cada comando copiable es de la lista final de su máquina; los filtros, solo después de un |', () => {
    expect(commands.length).toBeGreaterThan(40)
    for (const [path, block] of commands) {
      block.cmd.split('|').forEach((segment, i) => {
        const [first = '', second = ''] = segment.trim().split(/\s+/)
        if (i === 0) {
          expect(CATALOG[block.host].has(first), `${path}: ${first}`).toBe(true)
          if (first === 'sudo') expect(SUDO.has(second), `${path}: sudo ${second}`).toBe(true)
        } else {
          expect(FILTERS.has(first), `${path}: | ${first}`).toBe(true)
        }
      })
    }
  })

  it('los comandos clave del contrato están en la guía', () => {
    const all = commands.map(([, block]) => block.cmd)
    for (const expected of [
      'ip a',
      'ip route',
      'nmcli device wifi list',
      'nmcli device wifi connect casa-lab password ',
      'ping -c 4 10.0.9.10',
      'curl -i http://10.0.9.10/api/health',
      'ab -n 200 -c 10 http://10.0.9.10/api/health',
      'ssh ops@10.0.9.10',
      'scp builds/reservas-api-v1.4.3.tar.gz ops@10.0.9.10:/srv/releases/',
      'sudo ops-deploy /srv/releases/reservas-api-v1.4.3.tar.gz',
      'sudo ops-restore /var/backups/postgres/',
      'sudo systemctl edit reservas-api',
      'journalctl -u reservas-api -f',
      'nslookup srv-01.lab.test',
      'dig srv-01.lab.test',
      'sudo ufw status',
      'sudo ufw limit 22/tcp',
      'sudo ufw deny from ',
      'sudo ufw enable',
      'ops-ticket open',
      'ops-ticket status',
      'df -h',
    ]) {
      expect(all, expected).toContain(expected)
    }
    // El POST válido y el malformado son los del contrato.
    expect(all.some((cmd) => cmd.includes(`-d '{"room":12,"nights":2,"guest":"A. Pérez"}'`))).toBe(true)
    expect(all.some((cmd) => cmd.includes(`-d '{"room":"doce","nights":2}'`))).toBe(true)
  })

  it('un comando con algo por completar termina listo para escribirlo (espacio o barra) y lo dice', () => {
    for (const [path, block] of commands) {
      if (!block.arg) continue
      expect(block.cmd, path).toMatch(/[ /]$/)
    }
  })

  it('el drop-in de systemd es el del contrato', () => {
    const file = blocks.find(([, block]) => block.type === 'file')?.[1]
    expect(file).toEqual({
      type: 'file',
      path: '/etc/systemd/system/reservas-api.service.d/override.conf',
      text: '[Service]\nRestart=on-failure\nRestartSec=5s\nWatchdogSec=30s',
    })
  })

  it('cada enlace lleva a algo que existe en la simulación (o a un capítulo)', () => {
    const ready = { ...initPlayableHub(), dnsRecords: [{ host: 'api.lab.test', address: '10.0.9.10', ttl: 300 }] }
    for (const [path, entry] of translated) {
      for (const match of entry.es.matchAll(/\[([^\]]+)\]\(([^)\s]+)\)/g)) {
        const target = match[2] ?? ''
        if (target.startsWith('#')) {
          expect(isChapterId(target.slice(1)), `${path}: ${target}`).toBe(true)
          continue
        }
        const page = load(ready, normalizeAddress(target), target).page
        expect(page.kind, `${path}: ${target}`).not.toBe('error')
      }
      for (const match of entry.es.matchAll(/\[\[([a-z-]+)\]\]/g)) {
        expect(isChapterId(match[1] ?? ''), `${path}: ${match[0]}`).toBe(true)
      }
    }
  })

  it('cada capítulo (menos el glosario) dice qué simplifica', () => {
    for (const chapter of GUIDE.chapters) {
      if (chapter.id === 'glossary') continue
      const simplified = chapter.blocks.some((block) => block.type === 'note' && block.tone === 'simplified')
      expect(simplified, chapter.id).toBe(true)
    }
  })

  it('las salidas son de sistema: en inglés (salvo el nombre del huésped del ejemplo)', () => {
    const outputs = blocks.flatMap(([, block]) =>
      block.type === 'cmd' ? [block.out ?? ''] : block.type === 'out' ? [block.text] : [],
    )
    expect(outputs.length).toBeGreaterThan(25)
    for (const text of outputs) expect(text.replaceAll('A. Pérez', ''), text).not.toMatch(/[áéíóúñ¿¡]/i)
  })

  it('toda IP es de documentación, privada o loopback, y todo dominio es .example o .test', () => {
    const corpus = [
      ...translated.flatMap(([, entry]) => [entry.es, entry.en]),
      ...systemStrings(GUIDE),
      ...BOOKMARKS.map((bookmark) => bookmark.url),
    ]
    const ips = corpus.flatMap((text) => text.match(IPV4) ?? [])
    expect(ips).toContain('10.0.9.10')
    expect(ips.filter((ip) => !inRange(ip))).toEqual([])
    const domains = corpus
      .flatMap((text) => [...text.replace(/https?:\/\/|file:\/\/\S*/g, ' ').matchAll(DOMAIN)])
      .map((match) => match[0])
      // Nombres de archivo, versiones y unidades no son dominios.
      .filter((name) => !/\.(?:html|tar|gz|dump|log|conf|service|txt|json|d)$/i.test(name))
      .filter((name) => !/^v?\d/.test(name) && !/^(?:e\.g|i\.e|A\. P)/.test(name))
      // Tablas y columnas de la base de datos (public.reservations, reservations.guest).
      .filter((name) => !/^(?:public|reservations)\./.test(name))
    expect(domains.length).toBeGreaterThan(5)
    expect(domains.filter((name) => !TLDS.has(name.split('.').pop()?.toLowerCase() ?? ''))).toEqual([])
  })

  it('ninguna marca de producto en la ficción (solo herramientas estándar)', () => {
    const corpus = [...translated.flatMap(([, entry]) => [entry.es, entry.en]), ...systemStrings(GUIDE)]
    const brands =
      /windows|microsoft|apple|mac ?os|ubuntu|debian|fedora|red ?hat|android|google|chrome|firefox|safari|edge\b|amazon|aws|azure|cloudflare|wazuh|splunk|elastic|sentinel/i
    expect(corpus.filter((text) => brands.test(text))).toEqual([])
  })
})
