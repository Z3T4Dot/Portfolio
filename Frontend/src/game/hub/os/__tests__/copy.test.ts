// Blueprint 09 §15.4 (contenido) aplicado al instalador del SO: todo texto existe en ES y EN (G10), cada
// plantilla se rellena por completo, el texto de sistema va en inglés (G11), y §1.4 regla 4: toda IP
// está en 192.0.2.0/24, 198.51.100.0/24, 203.0.113.0/24 o 10.0.0.0/8 y todo dominio termina en
// .example, .test o .invalid. Regla 2 y contrato de 00: ninguna marca real. Ronda 5 (contrato §1): el PC
// instala sin red, así que ningún texto da una IP ni nombra el servidor.
import { describe, expect, it } from 'vitest'
import type { L10n, Locale } from '../../../core/types'
import {
  BOOT_LINES,
  fill,
  IFACE_STATE,
  LANGUAGE_NAMES,
  listChars,
  LOG_MARK,
  OS_NAME,
  OS_VALUES,
  osCopy,
  osSays,
} from '../copy'
import { LOCALES, PC_NET } from '../model'

const IPV4 = /\b\d{1,3}(?:\.\d{1,3}){3}\b/g
const DOMAIN = /\b(?:[a-z0-9-]+\.)+([a-z][a-z0-9-]*)\b/gi
const TLDS = new Set(['example', 'test', 'invalid'])
const RANGES = [
  ['192.0.2.0', 24],
  ['198.51.100.0', 24],
  ['203.0.113.0', 24],
  ['10.0.0.0', 8],
] as const

const toInt = (ip: string): number => ip.split('.').reduce((acc, part) => acc * 256 + Number(part), 0)

const inRange = (ip: string): boolean => {
  if (ip.split('.').some((part) => Number(part) > 255)) return false
  return RANGES.some(([base, bits]) => Math.floor(toInt(ip) / 2 ** (32 - bits)) === toInt(base) / 2 ** (32 - bits))
}

const isL10n = (value: unknown): value is L10n =>
  typeof value === 'object' &&
  value !== null &&
  Object.keys(value).length === 2 &&
  'es' in value &&
  'en' in value &&
  typeof value.es === 'string' &&
  typeof value.en === 'string'

/** Todas las entradas L10n de un árbol de textos, con su ruta. */
function entries(tree: unknown, path = ''): Array<[string, L10n]> {
  if (isL10n(tree)) return [[path, tree]]
  if (tree && typeof tree === 'object') {
    return Object.entries(tree).flatMap(([key, value]) => entries(value, path ? `${path}.${key}` : key))
  }
  return []
}

const placeholders = (text: string): string[] => [...text.matchAll(/\{(\w+)\}/g)].map((match) => match[1] ?? '').sort()

// Valores de ejemplo para rellenar cada plantilla.
const SAMPLE = { ...OS_VALUES, user: 'operator', chars: '«é»', char: 'é', size: 128, n: 2, total: 7 }

const translated = [...entries(osCopy), ...entries(osSays)]
const corpus = [
  ...translated.flatMap(([, entry]) => LOCALES.map((locale: Locale) => fill(entry[locale], SAMPLE))),
  ...BOOT_LINES.map((line) => line.text),
  ...Object.values(LOG_MARK),
  IFACE_STATE,
  ...Object.values(PC_NET),
  ...Object.values(LANGUAGE_NAMES),
  OS_NAME,
]

describe('instalador del SO: textos', () => {
  it('cada texto existe en ES y EN, sin vacíos y con traducciones distintas', () => {
    expect(translated.length).toBeGreaterThan(80)
    for (const [path, entry] of translated) {
      expect(entry.es.trim(), path).not.toBe('')
      expect(entry.en.trim(), path).not.toBe('')
      expect(entry.es, path).not.toBe(entry.en)
    }
  })

  it('ES y EN usan las mismas plantillas, y con los valores del juego no queda ninguna sin rellenar', () => {
    for (const [path, entry] of translated) {
      expect(placeholders(entry.es), path).toEqual(placeholders(entry.en))
    }
    for (const text of corpus) expect(text).not.toMatch(/\{\w+\}/)
  })

  it('la voz del SO deja wlan0 sin conexión y manda a conectar el wifi desde el escritorio', () => {
    expect(fill(osSays.tasks.network.es, OS_VALUES)).toBe('Configurando wlan0: sin conexión por ahora')
    expect(fill(osSays.tasks.user.en, { user: 'nova_7' })).toBe('Creating the user nova_7')
    expect(fill(osSays.finished.en, { user: 'nova_7' })).toBe(
      'All set, nova_7. Once in, join the wifi from the desktop.',
    )
  })

  it('sin red al instalar: ningún texto da una IP ni nombra el servidor del rack', () => {
    const offending = corpus.filter((text) => text.match(IPV4) !== null || /servidor|server|srv-01|rack/i.test(text))
    expect(offending).toEqual([])
  })

  it('el texto de sistema va en inglés: arranque tipo POST con columnas alineadas y marcas del log', () => {
    expect(BOOT_LINES[0]?.text).toBe('OpsBIOS v1.0 · simulated hardware')
    expect(BOOT_LINES.map((line) => line.text)).toContain('Boot from install media…')
    const rows = BOOT_LINES.map((line) => line.text).filter((text) => text.endsWith('ok'))
    expect(rows).toHaveLength(4)
    expect(new Set(rows.map((text) => text.length)).size).toBe(1)
    expect(rows.find((text) => text.startsWith('RAM'))).toMatch(/memory check/)
    expect(LOG_MARK).toEqual({ done: '[ ok ]', run: '[ .. ]' })
    // Sin letras propias del español en el texto de sistema.
    for (const text of BOOT_LINES.map((line) => line.text)) expect(text).not.toMatch(/[áéíóúñ¿¡]/i)
  })

  it('cada idioma se nombra en su propio idioma', () => {
    expect(LANGUAGE_NAMES).toEqual({ es: 'Español', en: 'English' })
  })

  it('listChars cita los caracteres con las comillas del idioma y nombra el espacio', () => {
    expect(listChars([' ', 'é'], 'es')).toBe('«espacio», «é»')
    expect(listChars(['ñ', ' '], 'en')).toBe('“ñ”, “space”')
  })

  it('la comprobación de rangos funciona', () => {
    expect(inRange('10.0.9.10')).toBe(true)
    expect(inRange('198.51.100.23')).toBe(true)
    expect(inRange('203.0.114.1')).toBe(false)
    expect(inRange('8.8.8.8')).toBe(false)
    expect(inRange('192.0.2.256')).toBe(false)
  })

  it('toda IP está en un rango de documentación o privado (§1.4 regla 4)', () => {
    const ips = corpus.flatMap((text) => text.match(IPV4) ?? [])
    expect(ips.filter((ip) => !inRange(ip))).toEqual([])
  })

  it('todo dominio termina en .example, .test o .invalid (§1.4 regla 4)', () => {
    const domains = corpus.flatMap((text) => [...text.matchAll(DOMAIN)])
    expect(domains.filter((match) => !TLDS.has((match[1] ?? '').toLowerCase())).map((match) => match[0])).toEqual([])
  })

  it('ninguna marca real de SO, firmware, hardware o SIEM', () => {
    const brands =
      /windows|microsoft|apple|mac ?os|ubuntu|debian|fedora|red ?hat|linux|android|intel|amd\b|nvidia|phoenix|award|american megatrends|wazuh|splunk|elastic|sentinel/i
    expect(corpus.filter((text) => brands.test(text))).toEqual([])
  })
})
