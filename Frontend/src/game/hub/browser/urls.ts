// Contrato de la ronda 5 (§5): direcciones del navegador del PC. TS puro, sin React ni DOM. Ninguna de
// estas direcciones se abre de verdad: son texto que interpreta la simulación (nada sale de la página).
// - about:home, la Guía de OpsOS en file:///usr/share/doc/opsos/ (instalada con el SO, funciona sin
//   red) y direcciones http(s) que resuelve el backend simulado (backend.ts).
// - Lo que se escribe en la barra se normaliza como un navegador: sin esquema se asume http://, una ruta
//   absoluta es un archivo, el host va en minúsculas y la raíz termina en "/". Con espacios, o con un
//   esquema desconocido, no es una dirección (este navegador no tiene buscador).

export const HOME_URL = 'about:home'

/** Carpeta de la guía en el disco del PC (la instala OpsOS). */
export const GUIDE_DIR = '/usr/share/doc/opsos/'
export const GUIDE_ROOT = `file://${GUIDE_DIR}`
export const GUIDE_INDEX = `${GUIDE_ROOT}index.html`

/**
 * Los capítulos de la guía, en orden, con su archivo (nombres de archivo: sistema, en inglés). Los diez
 * del contrato (§5) más DNS y "Defender el servidor" (pedido del dueño en la misma ronda).
 */
export const CHAPTERS = [
  { id: 'first-steps', file: '01-first-steps.html' },
  { id: 'terminal', file: '02-terminal.html' },
  { id: 'network', file: '03-network.html' },
  { id: 'dns', file: '04-dns.html' },
  { id: 'api', file: '05-testing-the-api.html' },
  { id: 'access', file: '06-server-access.html' },
  { id: 'services', file: '07-services.html' },
  { id: 'defense', file: '08-defending-the-server.html' },
  { id: 'deploy', file: '09-deploy.html' },
  { id: 'backups', file: '10-backups.html' },
  { id: 'self-healing', file: '11-self-healing.html' },
  { id: 'glossary', file: '12-glossary.html' },
] as const

export type ChapterId = (typeof CHAPTERS)[number]['id']
/** Una página de la guía: el índice o un capítulo. */
export type GuidePage = 'index' | ChapterId

export const isChapterId = (value: string): value is ChapterId => CHAPTERS.some((chapter) => chapter.id === value)

export function chapterUrl(id: ChapterId): string {
  const chapter = CHAPTERS.find((item) => item.id === id)
  return chapter ? `${GUIDE_ROOT}${chapter.file}` : GUIDE_INDEX
}

export const guideUrl = (page: GuidePage): string => (page === 'index' ? GUIDE_INDEX : chapterUrl(page))

/** La página de la guía de una ruta de archivo, o null si no es de la guía o no existe. */
export function guidePageOf(path: string): GuidePage | null {
  if (path === GUIDE_DIR || path === GUIDE_DIR.slice(0, -1) || path === `${GUIDE_DIR}index.html`) return 'index'
  if (!path.startsWith(GUIDE_DIR)) return null
  const file = path.slice(GUIDE_DIR.length)
  return CHAPTERS.find((chapter) => chapter.file === file)?.id ?? null
}

const SCHEMES = new Set(['http:', 'https:', 'file:'])

/**
 * Lo escrito en la barra de direcciones, normalizado; null si no es una dirección. Nunca se abre: es la
 * clave con la que la simulación decide qué mostrar.
 */
export function normalizeAddress(input: string): string | null {
  const text = input.trim()
  if (text === '' || /\s/.test(text)) return null
  if (/^about:/i.test(text)) {
    const page = text.slice('about:'.length).toLowerCase()
    return /^[a-z-]+$/.test(page) ? `about:${page}` : null
  }
  let raw = text
  if (text.startsWith('/')) raw = `file://${text}`
  else if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(text)) raw = `http://${text}`
  let url: URL
  try {
    url = new URL(raw)
  } catch {
    return null
  }
  if (!SCHEMES.has(url.protocol)) return null
  if (url.protocol !== 'file:' && url.hostname === '') return null
  // Sin usuario ni contraseña en la dirección (como hacen los navegadores con lo que se escribe).
  url.username = ''
  url.password = ''
  return url.href
}

export interface Address {
  readonly scheme: 'http' | 'https'
  readonly host: string
  /** Puerto efectivo (80 o 443 si no se escribió). */
  readonly port: number
  /** Ruta sin la consulta ni el fragmento. */
  readonly path: string
}

/** Partes de una dirección http(s) ya normalizada, o null si no lo es. */
export function addressOf(url: string): Address | null {
  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    return null
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null
  const scheme = parsed.protocol === 'https:' ? 'https' : 'http'
  const port = parsed.port === '' ? (scheme === 'https' ? 443 : 80) : Number(parsed.port)
  // Los corchetes de una IPv6 y el punto final de un FQDN no cambian a quién se le habla.
  const host = parsed.hostname.replace(/^\[|\]$/g, '').replace(/\.$/, '')
  return { scheme, host, port, path: parsed.pathname }
}

/** Ruta de un file:// ya normalizado, o null. */
export function filePathOf(url: string): string | null {
  try {
    const parsed = new URL(url)
    return parsed.protocol === 'file:' ? decodeURIComponent(parsed.pathname) : null
  } catch {
    return null
  }
}
