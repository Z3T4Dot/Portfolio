// Contrato de la ronda 5 §4.2: el modelo HTTP del laboratorio (curl, ab y el navegador del PC usan el
// mismo). Nada se ejecuta: la URL y el cuerpo se leen por patrones (sim/json.ts para el JSON).
// - Camino: nombre → IP (sim/net.ts) → puerto → nginx (80) → la API (127.0.0.1:8080). Cada paso falla
//   como en la vida real: no resuelve (6), sin red / rechazada / sin ruta (7), sin respuesta (28),
//   502 si la API no corre, 504 si está colgada (proxy_read_timeout 10s), 503 sin base de datos.
// - POST /api/reservations: v1.4.2 no valida: un JSON malformado o un tipo equivocado responde 500 y el
//   proceso se cae (excepción no atrapada). v1.4.3+ valida: 400 con el motivo. Sin
//   Content-Type: application/json, 415 en todas.
// - Efectos: access.log de nginx, líneas de la API en el journal, reservas creadas, la fuga de memoria
//   del hotfix, el tráfico para el mapa y los eventos de resumen (accepted / rejected).
import { PC_IP, releaseOf, SERVER_IP, UNIT_DEFS, wall, MONTHS } from './catalog'
import { access, emit, log, proc, rand, setUnit, traffic, type Draft } from './draft'
import { isRecord, readJson, writeJson, type JsonValue } from './json'
import { portState, reachSim } from './net'
import { API_MEMORY_MAX, crash, isServing, oomKill } from './units'
import type { HostId, HttpOutcome, HttpRequestSpec, HttpResponse } from './types'

export type { HttpOutcome, HttpResponse } from './types'

export const NGINX = 'nginx/1.24.0'
export const CURL_UA = 'curl/7.81.0'
/** proxy_read_timeout de nginx en este laboratorio (/etc/nginx/sites-enabled/reservas). */
export const PROXY_TIMEOUT_MS = 10_000
/** ARP sin respuesta: lo que tarda en fallar una conexión a un host que no está. */
export const ARP_TIMEOUT_MS = 3071

const REASONS: Readonly<Record<number, string>> = {
  200: 'OK',
  201: 'Created',
  204: 'No Content',
  400: 'Bad Request',
  404: 'Not Found',
  405: 'Method Not Allowed',
  415: 'Unsupported Media Type',
  422: 'Unprocessable Entity',
  500: 'Internal Server Error',
  502: 'Bad Gateway',
  503: 'Service Unavailable',
  504: 'Gateway Time-out',
}

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const

/** `Mon, 19 Oct 2026 23:52:14 GMT`. */
export function httpDate(t: number): string {
  const w = wall(t)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${DAYS[w.weekday] ?? 'Mon'}, ${p(w.day)} ${MONTHS[w.month] ?? 'Oct'} ${String(w.year)} ${p(w.h)}:${p(w.m)}:${p(w.s)} GMT`
}

export interface ParsedUrl {
  readonly scheme: 'http' | 'https'
  readonly host: string
  readonly port: number
  readonly path: string
}

export type UrlParse =
  | { readonly ok: true; readonly url: ParsedUrl }
  | { readonly ok: false; readonly code: number; readonly message: string }

/** Como curl: sin esquema es http; el puerto por defecto sale del esquema. */
export function parseUrl(raw: string): UrlParse {
  const match = /^(?:([a-zA-Z][a-zA-Z0-9+.-]*):\/\/)?([^/:?#\s]+)(?::(\d{1,5}))?([/?][^\s#]*)?(?:#.*)?$/.exec(
    raw.trim(),
  )
  if (!match) return { ok: false, code: 3, message: 'URL using bad/illegal format or missing URL' }
  const scheme = (match[1] ?? 'http').toLowerCase()
  if (scheme !== 'http' && scheme !== 'https') {
    return { ok: false, code: 1, message: `Protocol "${scheme}" not supported or disabled in libcurl` }
  }
  const port = match[3] === undefined ? (scheme === 'https' ? 443 : 80) : Number(match[3])
  if (port < 1 || port > 65535) return { ok: false, code: 3, message: 'URL using bad/illegal format or missing URL' }
  let path = match[4] ?? '/'
  if (path.startsWith('?')) path = `/${path}`
  return { ok: true, url: { scheme, host: match[2] ?? '', port, path } }
}

const html = (status: number) => {
  const title = `${String(status)} ${REASONS[status] ?? ''}`
  return `<html>\n<head><title>${title}</title></head>\n<body>\n<center><h1>${title}</h1></center>\n<hr><center>${NGINX}</center>\n</body>\n</html>\n`
}

function response(
  status: number,
  type: string,
  body: string,
  t: number,
  extra: ReadonlyArray<readonly [string, string]> = [],
): HttpResponse {
  return {
    status,
    reason: REASONS[status] ?? '',
    headers: [
      ['Server', NGINX],
      ['Date', httpDate(t)],
      ['Content-Type', type],
      ['Content-Length', String(new TextEncoder().encode(body).length)],
      ['Connection', 'keep-alive'],
      ...extra,
    ],
    body,
  }
}

const json = (status: number, value: JsonValue, t: number, extra: ReadonlyArray<readonly [string, string]> = []) =>
  response(status, 'application/json; charset=utf-8', writeJson(value), t, extra)

/** Las habitaciones del hotel ficticio. */
export const ROOMS: ReadonlyArray<{ readonly room: number; readonly type: string; readonly rate: number }> = [
  { room: 12, type: 'double', rate: 89 },
  { room: 14, type: 'double', rate: 89 },
  { room: 21, type: 'suite', rate: 149 },
  { room: 22, type: 'single', rate: 64 },
  { room: 31, type: 'family', rate: 119 },
]

/** Valor escalar de un JSON para un log (nunca '[object Object]'). */
const show = (value: unknown): string =>
  typeof value === 'object' && value !== null ? JSON.stringify(value) : String(value)

const header = (req: HttpRequestSpec, name: string): string | null =>
  req.headers.find(([key]) => key.toLowerCase() === name.toLowerCase())?.[1] ?? null

const hostIdOf = (from: 'ops-pc' | 'srv-01'): HostId => from

export interface ExchangeOptions {
  /** User-Agent del cliente (curl, ApacheBench, el navegador, ops-deploy). */
  readonly ua?: string
  /** Cuántas peticiones iguales representa (ab manda tandas): multiplica el access.log, la carga y la fuga. */
  readonly count?: number
  /** IP de origen que anota nginx (los ataques llegan de internet). */
  readonly clientIp?: string
}

/** Hace la petición: aplica sus efectos sobre el borrador y devuelve lo que pasó. */
export function exchange(
  d: Draft,
  from: 'ops-pc' | 'srv-01',
  req: HttpRequestSpec,
  options: ExchangeOptions = {},
): HttpOutcome {
  const ua = options.ua ?? CURL_UA
  const count = Math.max(1, Math.round(options.count ?? 1))
  const parsed = parseUrl(req.url)
  if (!parsed.ok) return { kind: 'error', code: parsed.code, message: parsed.message, ms: 0 }
  const { host: name, port, path } = parsed.url
  const reach = reachSim(d, d.world, from, name)
  if (!reach.ok) {
    switch (reach.error) {
      case 'unresolved':
        return { kind: 'error', code: 6, message: `Could not resolve host: ${name}`, ms: 0 }
      case 'net-unreachable':
        // Un nombre sin red ni siquiera resuelve (no hay a qué DNS preguntar).
        if (reach.ip === null) return { kind: 'error', code: 6, message: `Could not resolve host: ${name}`, ms: 0 }
        return {
          kind: 'error',
          code: 7,
          message: `Failed to connect to ${reach.ip} port ${String(port)} after 0 ms: Network is unreachable`,
          ms: 0,
        }
      case 'no-route': {
        const addr = reach.ip ?? name
        return {
          kind: 'stall',
          stage: 'connect',
          host: addr,
          port,
          after: ARP_TIMEOUT_MS,
          then: {
            kind: 'error',
            code: 7,
            message: `Failed to connect to ${addr} port ${String(port)} after ${String(ARP_TIMEOUT_MS)} ms: No route to host`,
            ms: ARP_TIMEOUT_MS,
          },
        }
      }
      case 'timeout':
        return { kind: 'stall', stage: 'connect', host: reach.ip ?? name, port, after: null, then: null }
    }
  }
  const state = portState(d, d.world, from, reach.host, port)
  if (state === 'refused') {
    return {
      kind: 'error',
      code: 7,
      message: `Failed to connect to ${name} port ${String(port)} after 0 ms: Connection refused`,
      ms: 0,
    }
  }
  if (state === 'filtered') return { kind: 'stall', stage: 'connect', host: name, port, after: null, then: null }

  if (reach.host !== from) traffic(d, hostIdOf(from), reach.host, 'http')
  const method = req.method.toUpperCase()
  switch (reach.host) {
    case 'router':
      return { kind: 'response', via: 'router', ms: 3, response: routerPage(d, path, method) }
    case 'internet':
      return { kind: 'response', via: 'internet', ms: 48, response: internetPage(d, name, path) }
    case 'ops-pc':
      return {
        kind: 'error',
        code: 7,
        message: `Failed to connect to ${name} port ${String(port)} after 0 ms: Connection refused`,
        ms: 0,
      }
    case 'srv-01':
      break
  }
  const clientIp = options.clientIp ?? (from === 'ops-pc' ? PC_IP : '127.0.0.1')
  if (port === 22) return { kind: 'error', code: 1, message: 'Received HTTP/0.9 when not allowed', ms: 2 }
  if (port === 5432 || port === 6379) return { kind: 'error', code: 52, message: 'Empty reply from server', ms: 1 }
  if (port === 8080) {
    const api = d.units.api
    if (api.hung) return { kind: 'stall', stage: 'response', host: name, port, after: null, then: null }
    const result = apiHandle(d, method, path, req, count)
    return { kind: 'response', via: 'srv-01', ms: result.ms, response: result.response }
  }
  // nginx (80).
  const send = (status: number, bytes: number) => {
    access(d, { ip: clientIp, method, path, status, bytes, ua, count })
  }
  if (!path.startsWith('/api/') && path !== '/api') {
    const isRoot = path === '/' || path === '/index.html'
    if (isRoot && method !== 'GET' && method !== 'HEAD') {
      send(405, 166)
      return { kind: 'response', via: 'srv-01', ms: 1, response: response(405, 'text/html', html(405), d.now) }
    }
    const page = isRoot ? statusPage(d) : html(404)
    send(isRoot ? 200 : 404, page.length)
    return { kind: 'response', via: 'srv-01', ms: 1, response: response(isRoot ? 200 : 404, 'text/html', page, d.now) }
  }
  const api = d.units.api
  if (api.phase !== 'running') {
    send(502, 166)
    emit(d, 'rejected')
    return { kind: 'response', via: 'srv-01', ms: 1, response: response(502, 'text/html', html(502), d.now) }
  }
  if (api.hung) {
    return {
      kind: 'stall',
      stage: 'response',
      host: name,
      port,
      after: PROXY_TIMEOUT_MS,
      then: {
        kind: 'response',
        via: 'srv-01',
        ms: PROXY_TIMEOUT_MS,
        response: response(504, 'text/html', html(504), d.now + PROXY_TIMEOUT_MS),
      },
    }
  }
  const result = apiHandle(d, method, path, req, count)
  send(result.response.status, result.response.body.length)
  return { kind: 'response', via: 'srv-01', ms: result.ms + 1, response: result.response }
}

/** El access.log apunta lo que nginx terminó respondiendo a una petición que esperó (504) o que el cliente cortó (499). */
export function logStalled(
  d: Draft,
  from: 'ops-pc' | 'srv-01',
  req: HttpRequestSpec,
  status: number,
  ua: string = CURL_UA,
  clientIp?: string,
): void {
  const parsed = parseUrl(req.url)
  if (!parsed.ok || parsed.url.port !== 80) return
  access(d, {
    ip: clientIp ?? (from === 'ops-pc' ? PC_IP : '127.0.0.1'),
    method: req.method.toUpperCase(),
    path: parsed.url.path,
    status,
    bytes: status === 504 ? 176 : 0,
    ua,
    count: 1,
  })
}

function statusPage(d: Draft): string {
  return [
    '<!DOCTYPE html>',
    '<html>',
    `<head><title>${d.world.hostname} · reservas</title></head>`,
    '<body>',
    `<h1>${d.world.hostname}</h1>`,
    `<p>nginx is serving the reservations API at /api/ (simulated lab, ${SERVER_IP}).</p>`,
    '<p>Health check: <a href="/api/health">/api/health</a></p>',
    '</body>',
    '</html>',
    '',
  ].join('\n')
}

function routerPage(d: Draft, path: string, method: string): HttpResponse {
  if (path !== '/' || (method !== 'GET' && method !== 'HEAD')) {
    return {
      ...response(404, 'text/html', '<h1>404</h1>\n', d.now),
      headers: [
        ['Server', 'casa-lab-httpd'],
        ['Content-Type', 'text/html'],
      ],
    }
  }
  const body = `<html><head><title>casa-lab router</title></head><body><h1>casa-lab</h1><p>WAN 203.0.113.42 · LAN 10.0.9.1/24 · ${d.world.online ? 'ops-pc (wifi) 10.0.9.2, ' : ''}srv-01 (eth) 10.0.9.10 (simulated)</p></body></html>\n`
  return {
    status: 200,
    reason: 'OK',
    headers: [
      ['Server', 'casa-lab-httpd'],
      ['Content-Type', 'text/html'],
      ['Content-Length', String(body.length)],
    ],
    body,
  }
}

function internetPage(d: Draft, name: string, path: string): HttpResponse {
  const body = `<html><head><title>${name}</title></head><body><h1>${name}</h1><p>A page on the lab's simulated internet (${path}). The full guide is on your PC: file:///usr/share/doc/opsos/index.html</p></body></html>\n`
  return {
    ...response(200, 'text/html', body, d.now),
    headers: [
      ['Content-Type', 'text/html'],
      ['Content-Length', String(body.length)],
    ],
  }
}

// --- La API de reservas (127.0.0.1:8080) ---

interface ApiResult {
  readonly response: HttpResponse
  readonly ms: number
}

const ROUTES = ['/api/health', '/api/rooms', '/api/reservations'] as const

function apiHandle(d: Draft, method: string, path: string, req: HttpRequestSpec, count: number): ApiResult {
  const release = releaseOf(d.release)
  const version = d.release
  const db = isServing(d.units.db)
  const cache = isServing(d.units.cache)
  const schemaOk = release !== null && release.schema === d.db.schema
  const t = d.now
  // Latencia: base con un poco de ruido, más lenta sin caché y con la máquina cargada.
  const ms = Math.round(6 + rand(d) * 9 + (cache ? 0 : 280) + Math.max(0, d.load - 70) * 25)
  d.load = Math.min(100, d.load + 0.05 * count)
  const bare = path.split('?')[0] ?? path
  const result = (response: HttpResponse): ApiResult => {
    emit(d, response.status < 400 ? 'accepted' : 'rejected')
    // El build con fuga pierde memoria con cada petición; el cgroup lo mata al pasar MemoryMax.
    if (release?.leaks && d.units.api.phase === 'running') {
      const leak = d.units.api.leak + 0.4 * count
      setUnit(d, 'api', { leak })
      if (UNIT_DEFS.api.memory + leak > API_MEMORY_MAX) oomKill(d, 'api')
    }
    return { response, ms }
  }
  const head = method === 'HEAD'
  const strip = (res: HttpResponse): HttpResponse => (head ? { ...res, body: '' } : res)
  const dbError = (): ApiResult => {
    log(d, proc(d, 'api', 'ERROR db: connect ECONNREFUSED 127.0.0.1:5432', 3))
    return result(strip(json(503, { error: 'database unavailable' }, t)))
  }
  const schemaError = (): ApiResult => {
    log(
      d,
      proc(
        d,
        'api',
        d.db.schema === 'none'
          ? 'ERROR db: relation "reservations" does not exist'
          : 'ERROR db: column reservations.guest does not exist',
        3,
      ),
    )
    return result(strip(json(500, { error: 'internal error' }, t)))
  }

  if (bare === '/api/health') {
    if (method !== 'GET' && !head) return result(json(405, { error: 'method not allowed' }, t))
    if (release?.broken) {
      log(d, proc(d, 'api', 'ERROR health: relation "room_rates" does not exist', 3))
      return result(strip(json(500, { status: 'error', db: 'relation "room_rates" does not exist', version }, t)))
    }
    if (!db) {
      log(d, proc(d, 'api', 'WARN health: db down (connect ECONNREFUSED 127.0.0.1:5432)', 4))
      return result(strip(json(503, { status: 'degraded', db: 'down', cache: cache ? 'up' : 'down', version }, t)))
    }
    if (!schemaOk) {
      const empty = d.db.schema === 'none'
      log(
        d,
        proc(
          d,
          'api',
          empty
            ? 'ERROR health: database is empty (relation "reservations" does not exist)'
            : `ERROR health: schema mismatch (code expects ${release?.schema ?? 'v1'}, database is ${d.db.schema})`,
          3,
        ),
      )
      return result(strip(json(500, { status: 'error', db: empty ? 'empty database' : 'schema mismatch', version }, t)))
    }
    return result(strip(json(200, { status: 'ok', db: 'up', cache: cache ? 'up' : 'down', version }, t)))
  }
  if (bare === '/api/rooms') {
    if (method !== 'GET' && !head) return result(json(405, { error: 'method not allowed' }, t))
    if (!db) return dbError()
    if (!schemaOk) return schemaError()
    return result(
      strip(
        json(
          200,
          ROOMS.map((room) => ({ ...room })),
          t,
        ),
      ),
    )
  }
  const one = /^\/api\/reservations\/rsv-(\d+)$/.exec(bare)
  if (one) {
    if (method !== 'GET' && !head) return result(json(405, { error: 'method not allowed' }, t))
    if (!db) return dbError()
    if (!schemaOk) return schemaError()
    const n = Number(one[1])
    if (n < 1 || n > d.db.reservations)
      return result(strip(json(404, { error: `reservation rsv-${String(n)} not found` }, t)))
    return result(strip(json(200, { id: `rsv-${String(n)}`, status: 'confirmed' }, t)))
  }
  if (bare === '/api/reservations') {
    if (method === 'GET' || head) {
      if (!db) return dbError()
      if (!schemaOk) return schemaError()
      return result(strip(json(200, { total: d.db.reservations }, t)))
    }
    if (method !== 'POST') return result(json(405, { error: 'method not allowed' }, t))
    if (!db) return dbError()
    if (!schemaOk) return schemaError()
    return result(createReservation(d, req, release.validates, version, count))
  }
  if (ROUTES.some((route) => bare.startsWith(route))) return result(json(404, { error: 'not found' }, t))
  return result(json(404, { error: 'not found' }, t))
}

/** Lo que el build sin validación revienta con cada tipo de cuerpo (el mensaje de Node). */
function unvalidatedCrash(value: JsonValue): string | null {
  const body = isRecord(value) ? value : null
  const guest = body?.guest
  if (guest === undefined || guest === null) return "TypeError: Cannot read properties of undefined (reading 'trim')"
  if (typeof guest !== 'string') return 'TypeError: body.guest.trim is not a function'
  const nights = body?.nights
  if (nights === undefined || nights === null)
    return "TypeError: Cannot read properties of undefined (reading 'toFixed')"
  if (typeof nights !== 'number') return 'TypeError: body.nights.toFixed is not a function'
  const room = body?.room
  if (typeof room !== 'number' || !ROOMS.some((r) => r.room === room))
    return "TypeError: Cannot read properties of undefined (reading 'rate')"
  return null
}

function validationErrors(value: JsonValue): string[] {
  if (!isRecord(value)) return ['body must be a JSON object']
  const errors: string[] = []
  const { room, nights, guest } = value
  if (typeof room !== 'number' || !Number.isInteger(room)) errors.push('room must be an integer')
  else if (!ROOMS.some((r) => r.room === room)) errors.push(`room ${String(room)} does not exist`)
  if (typeof nights !== 'number' || !Number.isInteger(nights) || nights < 1 || nights > 30) {
    errors.push('nights must be an integer between 1 and 30')
  }
  if (typeof guest !== 'string' || guest.trim() === '' || guest.length > 80)
    errors.push('guest must be a non-empty string')
  return errors
}

function createReservation(
  d: Draft,
  req: HttpRequestSpec,
  validates: boolean,
  version: string,
  count: number,
): HttpResponse {
  const t = d.now
  const type = header(req, 'Content-Type') ?? (req.body === null ? null : 'application/x-www-form-urlencoded')
  if (type === null || !/^application\/json\b/i.test(type)) {
    log(d, proc(d, 'api', `WARN POST /api/reservations 415 content-type=${type ?? 'none'}`, 4))
    return json(415, { error: 'expected Content-Type: application/json' }, t)
  }
  const parsed = readJson(req.body ?? '')
  const src = `/srv/reservas/releases/${version}/src`
  if (!validates) {
    const failure = parsed.ok ? unvalidatedCrash(parsed.value) : `SyntaxError: ${parsed.error}`
    if (failure !== null) {
      const frames = parsed.ok
        ? [
            `    at createReservation (${src}/routes/reservations.js:57:31)`,
            `    at Layer.handle (${src}/http/router.js:95:5)`,
          ]
        : ['    at JSON.parse (<anonymous>)', `    at parseBody (${src}/http/body.js:18:21)`]
      // El manejador de errores alcanza a responder 500; después el proceso sale (excepción no atrapada).
      crash(d, 'api', [
        `POST /api/reservations 500 ${failure}`,
        failure,
        ...frames,
        'uncaught exception: exiting with code 1',
      ])
      return json(500, { error: 'internal error' }, t)
    }
  } else {
    if (!parsed.ok) {
      log(d, proc(d, 'api', `WARN POST /api/reservations 400 invalid JSON: ${parsed.error}`, 4))
      return json(400, { error: 'invalid JSON', detail: parsed.error }, t)
    }
    const errors = validationErrors(parsed.value)
    if (errors.length > 0) {
      log(d, proc(d, 'api', `WARN POST /api/reservations 400 validation failed: ${errors.join('; ')}`, 4))
      return json(400, { error: 'validation failed', details: errors }, t)
    }
  }
  const body = parsed.ok && isRecord(parsed.value) ? parsed.value : {}
  if (d.disk >= 100) {
    log(d, proc(d, 'api', 'ERROR db: could not extend file "base/16384/16402": No space left on device', 3))
    return json(500, { error: 'internal error' }, t)
  }
  d.db = { ...d.db, reservations: d.db.reservations + count }
  const id = `rsv-${String(d.db.reservations)}`
  const many = count > 1 ? ` (+${String(count - 1)} more)` : ''
  log(d, proc(d, 'api', `reservation created id=${id} room=${show(body.room)} nights=${show(body.nights)}${many}`))
  return json(
    201,
    { id, room: body.room ?? null, nights: body.nights ?? null, guest: body.guest ?? null, status: 'confirmed' },
    t,
    [['Location', `/api/reservations/${id}`]],
  )
}
