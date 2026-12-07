// Contrato de la ronda 5 §3: las operaciones que llevan tiempo. Cada trabajo es una lista de fases con
// su duración (ms reales); el reloj del hub las avanza (también con la consola cerrada o tras recargar,
// porque viven en el estado guardado) y, al cumplirse cada fase, el motor aplica sus efectos y agrega
// las líneas que imprimiría el comando real. La consola muestra `out` y, mientras corre, `jobProgress`.
// - ping: un paquete por segundo (-c 4 por defecto en el juego); el resumen al final o con Ctrl+C.
// - curl (solo cuando espera): hasta la respuesta, --max-time o Ctrl+C.
// - ab: diez tandas; carga alta (c ≥ 100 y n ≥ 2000) cuelga la API a mitad de prueba.
// - scp: autenticación y copia con la barra de progreso de scp; sin red a mitad, "Broken pipe".
// - systemctl start/stop/restart: espera a que la unidad llegue a su estado (el prompt vuelve entonces).
// - reboot (~20 s), ops-deploy (~15 s, con rollback automático si falla el health check) y
//   ops-restore (~37 s; desde el esquema no se deja interrumpir: la base quedaría a medias).
import {
  BACKUP_DIR,
  dumpBytes,
  longTime,
  megabytes,
  PC_IP,
  releaseOf,
  RELEASES_DIR,
  SERVER_IP,
  spanText,
  stampName,
  START_ORDER,
  STOP_ORDER,
  syslogTime,
  tarballOf,
  UNIT_DEFS,
} from './catalog'
import { emit, log, newPid, rand, setUnit, traffic, updateJob, type Draft, type LogLine } from './draft'
import { exchange, logStalled, NGINX, parseUrl, PROXY_TIMEOUT_MS, ARP_TIMEOUT_MS } from './http'
import { portState, reachSim } from './net'
import { beginStart, beginStop, hang, initUnit, isServing, stopNow } from './units'
import { initialUfw, ufwVerdict } from './ufw'
import type { ConsoleId, CurlFlags, HttpRequestSpec, Job, JobData, JobPhase, UnitId } from './types'

/** Lo que pide la consola. El motor arma las fases y aplica los efectos. */
export type JobSpec =
  | {
      readonly kind: 'ping'
      readonly owner: ConsoleId
      readonly host: 'ops-pc' | 'srv-01'
      readonly target: string
      readonly count: number
    }
  | {
      readonly kind: 'curl'
      readonly owner: ConsoleId
      readonly host: 'ops-pc' | 'srv-01'
      readonly request: HttpRequestSpec
      readonly flags: CurlFlags
    }
  | {
      readonly kind: 'ab'
      readonly owner: ConsoleId
      readonly host: 'ops-pc' | 'srv-01'
      readonly url: string
      readonly n: number
      readonly c: number
      readonly method: string
      readonly body: string | null
      readonly contentType: string | null
      readonly timeout: number
    }
  | { readonly kind: 'scp'; readonly owner: ConsoleId; readonly version: string; readonly dest: string }
  | {
      readonly kind: 'unit'
      readonly owner: ConsoleId
      readonly verb: 'start' | 'stop' | 'restart'
      readonly unit: UnitId
    }
  | { readonly kind: 'reboot'; readonly owner: ConsoleId; readonly forced: boolean; readonly poweroff: boolean }
  /** Encender srv-01 apagado (el botón del rack): arranca desde el firmware. */
  | { readonly kind: 'boot'; readonly owner: ConsoleId }
  /** El técnico del proveedor (ops-ticket): solo con daño que ningún comando arregla. */
  | { readonly kind: 'ticket'; readonly owner: ConsoleId }
  | { readonly kind: 'deploy'; readonly owner: ConsoleId; readonly version: string }
  | { readonly kind: 'restore'; readonly owner: ConsoleId; readonly dump: string }

/** Duraciones fijas (ms). */
export const DURATIONS = {
  pingInterval: 1000,
  scpAuth: 700,
  /** Wifi del laboratorio: ~2.2 MB/s. */
  scpBytesPerMs: 2300,
  shutdown: 4200,
  firmware: 7000,
  login: 800,
  deploy: { verify: 1000, unpack: 2000, backup: 1500, migrate: 2500, noMigrate: 800, switch: 500, health: 1000 },
  restore: { precheck: 1500, schema: 4000, data: 18000, indexes: 6000, verify: 3000, health: 1000 },
} as const

const phase = (id: string, ms: number): JobPhase => ({ id, ms })

/** Fase sin fin (curl esperando sin --max-time, ab contra una API colgada sin respuesta). */
export const FOREVER = -1

const pad = (text: string, width: number) => text.padEnd(width)
const rightPad = (text: string, width: number) => text.padStart(width)

// ---------------------------------------------------------------------------------------------
// Creación

/** Crea el trabajo, aplica lo que pasa al empezar y lo agrega al borrador. */
export function createJob(d: Draft, spec: JobSpec): Job {
  const id = d.nextJob
  d.nextJob += 1
  const host = spec.kind === 'scp' ? 'ops-pc' : 'host' in spec ? spec.host : 'srv-01'
  const kind = spec.kind === 'boot' ? 'reboot' : spec.kind
  const base = {
    id,
    kind,
    owner: spec.owner,
    host,
    started: d.now,
    phase: 0,
    inPhase: 0,
    done: false,
    exit: 0,
    out: [],
  }
  let job: Job
  switch (spec.kind) {
    case 'ping':
      job = beginPing(d, {
        ...base,
        phases: [],
        data: { kind: 'ping', target: spec.target, ip: '', count: spec.count, replies: [] },
      })
      break
    case 'curl':
      job = beginCurl(d, base, spec)
      break
    case 'ab':
      job = beginAb(d, base, spec)
      break
    case 'scp':
      job = beginScp(base, spec)
      break
    case 'unit':
      job = beginUnitJob(d, base, spec)
      break
    case 'reboot':
      job = beginReboot(d, base, spec.forced, spec.poweroff)
      break
    case 'boot':
      job = beginBoot(d, base)
      break
    case 'ticket':
      job = beginTicket(d, base)
      break
    case 'deploy':
      job = beginDeploy(d, base, spec.version)
      break
    case 'restore':
      job = beginRestore(d, base, spec.dump)
      break
  }
  const finished = job.phases.length === 0 && !job.done ? { ...job, done: true } : job
  updateJob(d, finished)
  return finished
}

type Base = Omit<Job, 'phases' | 'data'>

// ---------------------------------------------------------------------------------------------
// Avance

/** Cuándo termina la fase en curso (ms absolutos), o null (terminado o sin fin). */
export function jobDeadline(d: Pick<Draft, 'now'>, job: Job): number | null {
  if (job.done) return null
  const current = job.phases[job.phase]
  if (!current || current.ms === FOREVER) return null
  return d.now + Math.max(0, current.ms - job.inPhase)
}

/** Pasa el tiempo dentro de las fases en curso (sin cumplir ninguna). */
export function passJobs(d: Draft, dt: number): void {
  if (dt <= 0) return
  d.jobs = d.jobs.map((job) =>
    job.done || job.phases[job.phase]?.ms === FOREVER ? job : { ...job, inPhase: job.inPhase + dt },
  )
}

/** Cumple la fase en curso si ya terminó: efectos, líneas y la fase siguiente (o el final). */
export function fireJob(d: Draft, jobId: number): void {
  const job = d.jobs.find((candidate) => candidate.id === jobId)
  const current = job?.phases[job.phase]
  if (!job || job.done || !current || current.ms === FOREVER || job.inPhase < current.ms) return
  let next = boundary(d, job, current.id)
  if (!next.done) {
    const index = next.phase + 1
    next = { ...next, phase: index, inPhase: 0 }
    if (index >= next.phases.length) next = finish(d, next)
  }
  updateJob(d, next)
}

function boundary(d: Draft, job: Job, id: string): Job {
  switch (job.data.kind) {
    case 'ping':
      return pingBoundary(d, job)
    case 'curl':
      return curlEnd(d, job, false)
    case 'ab':
      return abBoundary(d, job, id)
    case 'scp':
      return scpBoundary(d, job, id)
    case 'unit':
      return unitBoundary(d, job, id)
    case 'reboot':
      return rebootBoundary(d, job, id)
    case 'ticket':
      return ticketBoundary(d, job, id)
    case 'deploy':
      return deployBoundary(d, job, id)
    case 'restore':
      return restoreBoundary(d, job, id)
  }
}

/** Después de la última fase. */
function finish(d: Draft, job: Job): Job {
  switch (job.data.kind) {
    case 'ping':
      return pingSummary(job)
    case 'ab':
      return abSummary(d, job)
    case 'curl':
    case 'scp':
    case 'unit':
    case 'reboot':
    case 'deploy':
    case 'restore':
    case 'ticket':
      return { ...job, done: true }
  }
}

/**
 * Ctrl+C sobre el trabajo en primer plano. ping, curl y ab se cortan (con su resumen); systemctl deja
 * de esperar (el trabajo de systemd sigue); un restore antes del esquema se cancela y después se niega.
 * Devuelve las líneas extra que imprime.
 */
export function cancelJob(d: Draft, jobId: number): void {
  const job = d.jobs.find((candidate) => candidate.id === jobId)
  if (!job || job.done) return
  switch (job.data.kind) {
    case 'ping':
      updateJob(d, pingSummary(job))
      return
    case 'curl':
      updateJob(d, curlEnd(d, job, true))
      return
    case 'ab':
      updateJob(d, abSummary(d, job, true))
      return
    case 'scp':
      updateJob(d, { ...job, done: true, exit: 1, out: [...job.out] })
      return
    case 'unit':
    case 'reboot':
    case 'deploy':
    case 'ticket':
      // systemctl y ops-deploy (que corre como unidad transitoria) dejan de esperar, pero lo pedido a
      // systemd sigue su curso: la consola se suelta y vuelve al prompt (lo hace la consola).
      return
    case 'restore': {
      const id = job.phases[job.phase]?.id ?? ''
      if (id === 'precheck' || id === 'drain' || id === 'stop') {
        log(d, {
          id: 'ops-restore',
          pid: d.nextPid,
          p: 4,
          m: `aborted by user before touching the database (${job.data.dump})`,
        })
        if (d.units.api.phase === 'stop') stopNow(d, 'api')
        if (!isServing(d.units.api) && d.units.api.phase !== 'start') beginStart(d, 'api')
        updateJob(d, {
          ...job,
          done: true,
          exit: 130,
          out: [...job.out, 'ops-restore: aborted before touching the database; starting reservas-api again.'],
          data: { ...job.data, aborted: true },
        })
        return
      }
      updateJob(d, {
        ...job,
        out: [
          ...job.out,
          'ops-restore: refusing to stop now: the database is being restored (interrupting it would leave it half-restored). Wait for it to finish.',
        ],
      })
      return
    }
  }
}

/** ¿El trabajo se puede cortar con Ctrl+C ahora? (si no, la consola lo dice). */
export function interruptible(job: Job): boolean {
  if (job.data.kind !== 'restore') return true
  const id = job.phases[job.phase]?.id ?? ''
  return id === 'precheck' || id === 'drain' || id === 'stop'
}

/** La línea que se reescribe mientras corre (barra de scp, avance del restore), o null. */
export function jobProgress(job: Job): string | null {
  if (job.done) return null
  const current = job.phases[job.phase]
  if (!current) return null
  const fraction = current.ms > 0 ? Math.min(1, job.inPhase / current.ms) : 0
  switch (job.data.kind) {
    case 'scp': {
      if (current.id !== 'copy') return null
      const sent = Math.round(job.data.bytes * fraction)
      const left = Math.ceil(Math.max(0, current.ms - job.inPhase) / 1000)
      return scpLine(job.data.file, Math.floor(fraction * 100), sent, `00:${String(left).padStart(2, '0')} ETA`)
    }
    case 'restore':
      return restoreProgress(current.id, fraction)
    case 'deploy':
      return deployProgress(job, current.id)
    case 'ping':
    case 'ab':
    case 'curl':
    case 'unit':
    case 'reboot':
    case 'ticket':
      return null
  }
}

// ---------------------------------------------------------------------------------------------
// ping

const PING_RTT: Readonly<Record<string, readonly [number, number]>> = {
  'ops-pc>srv-01': [2100, 6400],
  'ops-pc>router': [1500, 4200],
  'ops-pc>internet': [18_000, 31_000],
  'srv-01>router': [280, 620],
  'srv-01>ops-pc': [2500, 7200],
  'srv-01>internet': [15_000, 24_000],
  self: [30, 90],
}

function beginPing(d: Draft, job: Job): Job {
  const data = job.data
  if (data.kind !== 'ping') return job
  const reach = reachSim(d, d.world, job.host, data.target)
  const ip = reach.ip ?? data.target
  // Un paquete por segundo; después del último solo se espera su respuesta.
  const phases = Array.from({ length: data.count }, (_, i) =>
    phase(`p${String(i + 1)}`, i === data.count - 1 ? 200 : DURATIONS.pingInterval),
  )
  const started: Job = {
    ...job,
    phases,
    data: { ...data, ip },
    out: [`PING ${data.target} (${ip}) 56(84) bytes of data.`],
  }
  return sendPacket(d, started)
}

/** Manda el paquete siguiente y anota su respuesta. */
function sendPacket(d: Draft, job: Job): Job {
  if (job.data.kind !== 'ping') return job
  const data = job.data
  const seq = data.replies.length + 1
  const from = job.host
  const reach = reachSim(d, d.world, from, data.target)
  let rtt: number
  let line: string | null
  if (reach.ok) {
    const key = reach.host === from ? 'self' : `${from}>${reach.host}`
    const [lo, hi] = PING_RTT[key] ?? [1000, 3000]
    rtt = Math.round(lo + rand(d) * (hi - lo))
    const ttl = reach.host === 'internet' ? 54 : 64
    const who = reach.ip === data.target ? reach.ip : `${data.target} (${reach.ip})`
    line = `64 bytes from ${who}: icmp_seq=${String(seq)} ttl=${String(ttl)} time=${(rtt / 1000).toFixed(rtt < 10_000 ? 3 : 1)} ms`
    if (reach.host !== from) {
      traffic(d, from, reach.host, 'icmp')
      traffic(d, reach.host, from, 'icmp')
    }
    if (from === 'ops-pc' && reach.host === 'srv-01') emit(d, 'pong')
  } else if (reach.error === 'net-unreachable') {
    rtt = -2
    line = 'ping: sendmsg: Network is unreachable'
  } else if (reach.error === 'no-route') {
    rtt = -2
    line = `From ${from === 'ops-pc' ? PC_IP : SERVER_IP} icmp_seq=${String(seq)} Destination Host Unreachable`
    if (from === 'ops-pc') emit(d, 'timeout')
  } else {
    rtt = -1
    line = null
  }
  return {
    ...job,
    data: { ...data, replies: [...data.replies, rtt] },
    out: line === null ? job.out : [...job.out, line],
  }
}

function pingBoundary(d: Draft, job: Job): Job {
  if (job.data.kind !== 'ping') return job
  // Al cumplirse un segundo sale el paquete siguiente; después del último, el resumen.
  return job.data.replies.length < job.data.count ? sendPacket(d, job) : job
}

function pingSummary(job: Job): Job {
  if (job.data.kind !== 'ping') return job
  const replies = job.data.replies
  const sent = replies.length
  const ok = replies.filter((rtt) => rtt >= 0)
  const errors = replies.filter((rtt) => rtt === -2).length
  const loss = sent === 0 ? 0 : Math.round(((sent - ok.length) / sent) * 100)
  const time = Math.max(0, (sent - 1) * 1000 + (ok.length > 0 ? 3 : 0))
  const lines = [
    '',
    `--- ${job.data.target} ping statistics ---`,
    `${String(sent)} packets transmitted, ${String(ok.length)} received, ${errors > 0 ? `+${String(errors)} errors, ` : ''}${String(loss)}% packet loss, time ${String(time)}ms`,
  ]
  if (ok.length > 0) {
    const ms = ok.map((rtt) => rtt / 1000)
    const min = Math.min(...ms)
    const max = Math.max(...ms)
    const avg = ms.reduce((sum, value) => sum + value, 0) / ms.length
    const mdev = Math.sqrt(ms.reduce((sum, value) => sum + (value - avg) ** 2, 0) / ms.length)
    lines.push(`rtt min/avg/max/mdev = ${min.toFixed(3)}/${avg.toFixed(3)}/${max.toFixed(3)}/${mdev.toFixed(3)} ms`)
  }
  return { ...job, done: true, exit: ok.length > 0 ? 0 : 1, out: [...job.out, ...lines] }
}

// ---------------------------------------------------------------------------------------------
// curl (solo cuando la respuesta se hace esperar)

function beginCurl(d: Draft, base: Base, spec: Extract<JobSpec, { kind: 'curl' }>): Job {
  const outcome = exchange(d, spec.host, spec.request)
  if (outcome.kind !== 'stall') {
    // Respondió al instante: la consola usa la acción `http` para esto; aquí queda terminado.
    return {
      ...base,
      phases: [],
      done: true,
      data: {
        kind: 'curl',
        request: spec.request,
        flags: spec.flags,
        stall: { kind: 'stall', stage: 'response', host: '', port: 0, after: 0, then: outcome },
        result: outcome,
        timedOut: false,
      },
    }
  }
  const max = spec.request.maxTime
  const after = outcome.after
  const limit = max === null ? after : after === null ? max : Math.min(max, after)
  return {
    ...base,
    phases: [phase('wait', limit ?? FOREVER)],
    data: { kind: 'curl', request: spec.request, flags: spec.flags, stall: outcome, result: null, timedOut: false },
  }
}

function curlEnd(d: Draft, job: Job, cancelled: boolean): Job {
  if (job.data.kind !== 'curl') return job
  const { stall, request } = job.data
  const max = request.maxTime
  const viaNginx = stall.stage === 'response' && stall.port === 80
  if (cancelled) {
    if (viaNginx) logStalled(d, job.host, request, 499)
    return { ...job, done: true, exit: 130, data: { ...job.data, result: null } }
  }
  if (max !== null && (stall.after === null || max < stall.after)) {
    // --max-time venció antes de la respuesta (o de conectar).
    if (viaNginx) logStalled(d, job.host, request, 499)
    const message =
      stall.stage === 'connect'
        ? `Connection timed out after ${String(max + 1)} milliseconds`
        : `Operation timed out after ${String(max + 1)} milliseconds with 0 bytes received`
    return {
      ...job,
      done: true,
      exit: 28,
      data: { ...job.data, timedOut: true, result: { kind: 'error', code: 28, message, ms: max } },
    }
  }
  const result = stall.then
  if (viaNginx) {
    logStalled(d, job.host, request, 504)
    emit(d, 'timeout')
  }
  const exit = result?.kind === 'error' ? result.code : 0
  return { ...job, done: true, exit, data: { ...job.data, result } }
}

// ---------------------------------------------------------------------------------------------
// ab (ApacheBench)

const AB_BANNER = [
  'This is ApacheBench, Version 2.3 <$Revision: 1903618 $>',
  'Copyright 1996 Adam Twiss, Zeus Technology Ltd, http://www.zeustech.net/',
  'Licensed to The Apache Software Foundation, http://www.apache.org/',
  '',
]

/** Peticiones por segundo que aguanta el laboratorio con `c` conexiones a la vez. */
const abRate = (c: number) => Math.min(450, 8 * c + 20)
/** Carga que deja una prueba con `c` conexiones a la vez. */
export const abPeak = (c: number) => Math.min(100, 12 + c * 0.8)
/** La prueba que satura la API (contrato §4.2): c ≥ 100 y n ≥ 2000. */
export const abSaturates = (n: number, c: number) => c >= 100 && n >= 2000

function beginAb(d: Draft, base: Base, spec: Extract<JobSpec, { kind: 'ab' }>): Job {
  const parsed = parseUrl(spec.url)
  const hostName = parsed.ok ? parsed.url.host : spec.url
  const data: JobData = {
    kind: 'ab',
    url: spec.url,
    n: spec.n,
    c: spec.c,
    method: spec.method,
    body: spec.body,
    contentType: spec.contentType,
    timeout: spec.timeout,
    sent: 0,
    ok: 0,
    non2xx: 0,
    failed: 0,
    docLength: 0,
    server: '',
    hangAt: null,
    error: null,
    longest: 0,
  }
  const out = [...AB_BANNER, `Benchmarking ${hostName} (be patient)${spec.n >= 150 ? '' : '.....done'}`]
  const fail = (message: string): Job => ({
    ...base,
    phases: [],
    done: true,
    exit: 1,
    out: [...out, message],
    data: { ...data, error: message },
  })
  if (!parsed.ok) return fail('ab: invalid URL')
  const reach = reachSim(d, d.world, spec.host, parsed.url.host)
  if (!reach.ok) {
    if (reach.error === 'unresolved')
      return fail(`apr_sockaddr_info_get() for ${parsed.url.host}: Name or service not known (670002)`)
    if (reach.error === 'net-unreachable') return fail('apr_socket_connect(): Network is unreachable (101)')
    if (reach.error === 'no-route')
      return {
        ...base,
        phases: [phase('arp', ARP_TIMEOUT_MS)],
        out,
        data: { ...data, error: 'apr_socket_connect(): No route to host (113)' },
      }
    return {
      ...base,
      phases: [phase('connect', spec.timeout * 1000)],
      out,
      data: { ...data, error: 'apr_pollset_poll: The timeout specified has expired (70007)' },
    }
  }
  const port = portState(d, d.world, spec.host, reach.host, parsed.url.port)
  if (port === 'refused') return fail('apr_socket_connect(): Connection refused (111)')
  if (port === 'filtered') {
    return {
      ...base,
      phases: [phase('connect', spec.timeout * 1000)],
      out,
      data: { ...data, error: 'apr_pollset_poll: The timeout specified has expired (70007)' },
    }
  }
  if (reach.host !== spec.host) traffic(d, spec.host, reach.host, 'ab')
  const total = Math.min(10_000, Math.max(3000, Math.round((spec.n / abRate(spec.c)) * 1000)))
  const batch = Math.round(total / 10)
  const phases = Array.from({ length: 10 }, (_, i) => phase(`b${String(i + 1)}`, batch))
  log(d, {
    id: 'kernel',
    p: 6,
    m: `TCP: request_sock_TCP: Possible SYN flooding on port ${String(parsed.url.port)}. Sending cookies.`,
  })
  return { ...base, phases, out, data }
}

function abBoundary(d: Draft, job: Job, id: string): Job {
  if (job.data.kind !== 'ab') return job
  const data = job.data
  if (id === 'arp' || id === 'connect') return { ...job, done: true, exit: 1, out: [...job.out, data.error ?? ''] }
  if (id === 'stall') {
    // Venció proxy_read_timeout: lo que quedaba volvió como 504 de nginx.
    return { ...job, out: data.n >= 150 ? [...job.out, ...completedLines(data.n, data.hangAt ?? 10)] : job.out }
  }
  if (id === 'hang') {
    // Sin nginx delante, nadie corta la espera: ab se rinde a los -s segundos.
    return {
      ...job,
      done: true,
      exit: 1,
      out: [...job.out, data.error ?? '', `Total of ${String(data.sent)} requests completed`],
    }
  }
  const k = Number(id.slice(1))
  const size = k === 10 ? data.n - data.sent : Math.floor(data.n / 10)
  const parsed = parseUrl(data.url)
  const direct = parsed.ok && parsed.url.port === 8080
  // La carga sube con la prueba y llega a su techo en la tercera tanda.
  const peak = abPeak(data.c)
  const before = d.load
  d.load = Math.max(d.load, Math.min(peak, 12 + ((peak - 12) * k) / 3))
  if (before < 90 && d.load >= 90) emit(d, 'overloaded')
  // Saturación: el pool de la API se agota y deja de contestar (vivo, pero colgado).
  if (k === 7 && (abSaturates(data.n, data.c) || (before >= 90 && data.c >= 50)) && isServing(d.units.api)) {
    hang(d, 'api', [
      `WARN db connection pool exhausted (64/64 in use), ${String(data.n - data.sent)} requests queued`,
      'WARN event loop blocked for 5012ms',
    ])
    d.load = 100
  }
  const request: HttpRequestSpec = {
    method: data.method,
    url: data.url,
    headers: data.contentType ? [['Content-Type', data.contentType]] : [],
    body: data.body,
    maxTime: null,
  }
  const outcome = exchange(d, job.host, request, { ua: 'ApacheBench/2.3', count: size })
  let next = { ...data, sent: data.sent + size }
  const out = [...job.out]
  if (outcome.kind === 'response') {
    const ok = outcome.response.status >= 200 && outcome.response.status < 300
    next = {
      ...next,
      ok: next.ok + (ok ? size : 0),
      non2xx: next.non2xx + (ok ? 0 : size),
      docLength: next.docLength || outcome.response.body.length,
      server: next.server || (outcome.response.headers.find(([key]) => key === 'Server')?.[1] ?? ''),
      longest: Math.max(next.longest, outcome.ms + 40),
    }
  } else if (outcome.kind === 'stall') {
    if (direct || outcome.after === null) {
      // Contra la API colgada sin proxy: nadie contesta; ab espera hasta -s.
      return {
        ...job,
        phases: [...job.phases.slice(0, job.phase + 1), phase('hang', data.timeout * 1000)],
        data: {
          ...next,
          sent: data.sent,
          hangAt: data.hangAt ?? k,
          error: 'apr_pollset_poll: The timeout specified has expired (70007)',
        },
      }
    }
    // Detrás de nginx: lo que queda termina en 504 cuando vence proxy_read_timeout.
    const rest = data.n - data.sent
    logStalled(d, job.host, request, 504)
    next = {
      ...next,
      sent: data.n,
      non2xx: next.non2xx + rest,
      hangAt: data.hangAt ?? k,
      longest: PROXY_TIMEOUT_MS + 12,
      server: next.server || NGINX,
    }
    const phases = [...job.phases.slice(0, job.phase + 1), phase('stall', PROXY_TIMEOUT_MS)]
    return { ...job, phases, out, data: next }
  } else {
    // Conexión rechazada a mitad (nginx o la API se cayeron): ab se corta.
    const message = outcome.message.includes('refused')
      ? 'apr_socket_recv: Connection reset by peer (104)'
      : 'apr_socket_connect(): Connection refused (111)'
    return {
      ...job,
      done: true,
      exit: 1,
      out: [...out, message, `Total of ${String(data.sent)} requests completed`],
      data: { ...next, error: message },
    }
  }
  if (data.n >= 150) out.push(`Completed ${String(next.sent)} requests`)
  return { ...job, out, data: next }
}

/** "Completed N requests" de la tanda `from` a la 10 (ab avisa cada 10 %). */
function completedLines(n: number, from: number): string[] {
  const lines: string[] = []
  for (let i = from; i <= 10; i += 1)
    lines.push(`Completed ${String(i === 10 ? n : Math.floor((n / 10) * i))} requests`)
  return lines
}

function abSummary(d: Draft, job: Job, cancelled = false): Job {
  if (job.data.kind !== 'ab') return job
  const data = job.data
  const parsed = parseUrl(data.url)
  const seconds = Math.max(0.001, (d.now - job.started) / 1000)
  const complete = data.ok + data.non2xx
  const rps = complete / seconds
  const perRequest = (seconds * 1000 * data.c) / Math.max(1, complete)
  const head = cancelled ? ['^C'] : data.n >= 150 ? [`Finished ${String(data.n)} requests`] : []
  const body = [
    '',
    '',
    `Server Software:        ${data.server.split(' ')[0] ?? ''}`,
    `Server Hostname:        ${parsed.ok ? parsed.url.host : ''}`,
    `Server Port:            ${parsed.ok ? String(parsed.url.port) : ''}`,
    '',
    `Document Path:          ${parsed.ok ? parsed.url.path : ''}`,
    `Document Length:        ${String(data.docLength)} bytes`,
    '',
    `Concurrency Level:      ${String(data.c)}`,
    `Time taken for tests:   ${seconds.toFixed(3)} seconds`,
    `Complete requests:      ${String(complete)}`,
    `Failed requests:        ${String(data.failed)}`,
  ]
  if (data.non2xx > 0) body.push(`Non-2xx responses:      ${String(data.non2xx)}`)
  body.push(
    `Requests per second:    ${rps.toFixed(2)} [#/sec] (mean)`,
    `Time per request:       ${perRequest.toFixed(3)} [ms] (mean)`,
    `Time per request:       ${(perRequest / data.c).toFixed(3)} [ms] (mean, across all concurrent requests)`,
    '',
    'Percentage of the requests served within a certain time (ms)',
    `  50%  ${rightPad(String(Math.round(perRequest * 0.8)), 6)}`,
    `  90%  ${rightPad(String(Math.round(perRequest * 1.6)), 6)}`,
    ` 100%  ${rightPad(String(Math.max(Math.round(perRequest * 2.4), data.longest)), 6)} (longest request)`,
  )
  return { ...job, done: true, exit: cancelled ? 130 : 0, out: [...job.out, ...head, ...body] }
}

// ---------------------------------------------------------------------------------------------
// scp

function scpLine(file: string, percent: number, bytes: number, tail: string): string {
  const size = `${String(Math.round(bytes / 1024))}KB`
  return `${pad(file, 38)} ${rightPad(`${String(percent)}%`, 4)} ${rightPad(size, 7)}   2.2MB/s   ${tail}`
}

function beginScp(base: Base, spec: Extract<JobSpec, { kind: 'scp' }>): Job {
  const release = releaseOf(spec.version)
  const file = tarballOf(spec.version)
  const bytes = release?.bytes ?? 4_300_000
  const copyMs = Math.round(bytes / DURATIONS.scpBytesPerMs)
  return {
    ...base,
    host: 'ops-pc',
    phases: [phase('auth', DURATIONS.scpAuth), phase('copy', copyMs)],
    data: { kind: 'scp', file, version: spec.version, bytes, dest: spec.dest, failed: false },
  }
}

function scpBoundary(d: Draft, job: Job, id: string): Job {
  if (job.data.kind !== 'scp') return job
  const reach = reachSim(d, d.world, 'ops-pc', SERVER_IP)
  if (!reach.ok) {
    const lines =
      id === 'auth'
        ? [
            `ssh: connect to host ${SERVER_IP} port 22: ${reach.error === 'net-unreachable' ? 'Network is unreachable' : 'No route to host'}`,
            'lost connection',
          ]
        : ['client_loop: send disconnect: Broken pipe', 'lost connection']
    return { ...job, done: true, exit: 1, out: [...job.out, ...lines], data: { ...job.data, failed: true } }
  }
  traffic(d, 'ops-pc', 'srv-01', id === 'auth' ? 'ssh' : 'scp')
  if (id === 'auth') {
    const pid = newPid(d)
    log(
      d,
      {
        id: 'sshd',
        pid,
        m: `Accepted publickey for ops from ${PC_IP} port ${String(50_000 + (pid % 9000))} ssh2: ED25519 SHA256:k3Yq0bW1sC8pV9xF2nL7mR4tH6jD5gA0eZ1uQ8iO3wE`,
      },
      { id: 'sshd', pid, m: 'pam_unix(sshd:session): session opened for user ops(uid=1000) by (uid=0)' },
    )
    return job
  }
  const path = job.data.dest
  d.releases = d.releases.includes(path) ? d.releases : [...d.releases, path]
  log(d, { id: 'sshd', pid: d.nextPid, m: 'pam_unix(sshd:session): session closed for user ops' })
  const seconds = Math.max(1, Math.round((job.phases[1]?.ms ?? 1000) / 1000))
  return {
    ...job,
    done: true,
    out: [...job.out, scpLine(job.data.file, 100, job.data.bytes, `00:${String(seconds).padStart(2, '0')}    `)],
  }
}

// ---------------------------------------------------------------------------------------------
// systemctl start/stop/restart

const failedJobLines = (u: UnitId, limit: boolean): string[] => {
  const unit = UNIT_DEFS[u].unit
  return limit
    ? [
        `Job for ${unit} failed because start of the service was attempted too often.`,
        `See "systemctl status ${unit}" and "journalctl -xeu ${unit}" for details.`,
        `To force a start use "systemctl reset-failed ${unit}"`,
        `followed by "systemctl start ${unit}" again.`,
      ]
    : [
        `Job for ${unit} failed because the control process exited with error code.`,
        `See "systemctl status ${unit}" and "journalctl -xeu ${unit}" for details.`,
      ]
}

function beginUnitJob(d: Draft, base: Base, spec: Extract<JobSpec, { kind: 'unit' }>): Job {
  const u = spec.unit
  const unit = d.units[u]
  const data: JobData = { kind: 'unit', verb: spec.verb, unit: u, failed: false }
  const def = UNIT_DEFS[u]
  const startPhase = (): Job | null => {
    if (!beginStart(d, u))
      return { ...base, phases: [], done: true, exit: 1, out: failedJobLines(u, true), data: { ...data, failed: true } }
    return null
  }
  if (spec.verb === 'stop') {
    if (unit.phase === 'auto-restart' || unit.phase === 'start') {
      stopNow(d, u)
      log(d, { id: 'systemd', pid: 1, u, m: `Stopped ${def.unit} - ${def.description}.` })
      return { ...base, phases: [], done: true, data }
    }
    if (unit.phase !== 'running') return { ...base, phases: [], done: true, data }
    beginStop(d, u)
    return { ...base, phases: [phase('stop', def.stopMs)], data }
  }
  if (spec.verb === 'start') {
    if (unit.phase === 'running' || unit.phase === 'start') return { ...base, phases: [], done: true, data }
    if (unit.phase === 'auto-restart') setUnit(d, u, { timer: null })
    const failed = startPhase()
    return failed ?? { ...base, phases: [phase('start', def.startMs)], data }
  }
  // restart: para si corre (también colgada) y vuelve a arrancar.
  if (unit.phase === 'running' || unit.phase === 'stop') {
    if (unit.phase === 'running') beginStop(d, u)
    return { ...base, phases: [phase('stop', def.stopMs), phase('start', def.startMs)], data }
  }
  if (unit.phase === 'auto-restart') setUnit(d, u, { timer: null })
  const failed = startPhase()
  return failed ?? { ...base, phases: [phase('start', def.startMs)], data }
}

function unitBoundary(d: Draft, job: Job, id: string): Job {
  if (job.data.kind !== 'unit') return job
  const u = job.data.unit
  if (id === 'stop') {
    if (d.units[u].phase === 'stop') stopNow(d, u)
    if (job.data.verb === 'restart') {
      if (!beginStart(d, u))
        return { ...job, done: true, exit: 1, out: failedJobLines(u, true), data: { ...job.data, failed: true } }
      emit(d, 'restarted')
    }
    return job
  }
  // start: el temporizador de la unidad ya la dejó corriendo (se cumple antes que el trabajo).
  if (d.units[u].phase !== 'running')
    return { ...job, done: true, exit: 1, out: failedJobLines(u, false), data: { ...job.data, failed: true } }
  return job
}

// ---------------------------------------------------------------------------------------------
// reboot

/** Trabajos de srv-01 que escriben en la base: cortarlos a la fuerza la deja corrupta. */
function writer(job: Job): string | null {
  if (job.done || job.host !== 'srv-01') return null
  const id = job.phases[job.phase]?.id ?? ''
  if (job.kind === 'restore' && ['schema', 'data', 'indexes'].includes(id)) return 'pg_restore'
  if (job.kind === 'deploy' && id === 'migrate') return 'migration 0042'
  return null
}

/** El proceso que escribía muere a mitad: el cluster de la base queda corrupto (sin arreglo por comandos). */
export function corruptDatabase(d: Draft, cause: string): void {
  d.damage = { kind: 'database', level: 2, cause, at: d.now, attempts: 0 }
  log(d, {
    id: 'postgres',
    pid: d.units.db.pid,
    p: 0,
    u: 'db',
    m: 'PANIC:  could not write to file "pg_wal/xlogtemp.4127": Input/output error',
  })
  stopNow(d, 'db')
  setUnit(d, 'db', { phase: 'failed', result: 'core-dump' })
}

function beginReboot(d: Draft, base: Base, forced: boolean, poweroff: boolean): Job {
  const host = d.world.hostname
  const verb = poweroff ? 'power off' : 'reboot'
  // Un restore o una migración toman un bloqueo (inhibidor) de systemd: sin -i/-f, el reinicio se niega.
  const busy = d.jobs.map((job) => ({ job, what: writer(job) })).find((entry) => entry.what !== null)
  if (busy && !forced) {
    const tool = busy.job.kind === 'restore' ? 'ops-restore' : 'ops-deploy'
    return {
      ...base,
      phases: [],
      done: true,
      exit: 1,
      out: [
        `Operation inhibited by "${tool}" (PID ${String(d.nextPid)} "${tool}", user root), reason is "${busy.what ?? ''} in progress".`,
        'Please retry operation after closing inhibitors and logging out other users.',
        `Alternatively, ignore inhibitors and users with 'systemctl ${poweroff ? 'poweroff' : 'reboot'} -i'.`,
      ],
      data: { kind: 'reboot', forced, poweroff },
    }
  }
  // A la fuerza (-f, -i): lo que estaba escribiendo muere sin terminar.
  for (const job of d.jobs) {
    const what = writer(job)
    if (!what && (job.done || job.host !== 'srv-01')) continue
    if (what && forced) corruptDatabase(d, `forced ${verb} while ${what} was writing`)
    updateJob(d, { ...job, done: true, exit: 137, out: [...job.out, 'Killed'] })
  }
  log(d, { id: 'systemd-logind', pid: 612, m: `System is ${poweroff ? 'powering down' : 'rebooting'}.` })
  const out = forced
    ? []
    : [`Broadcast message from ops@${host} on pts/0 (${longTime(d.now)}):`, '', `The system will ${verb} now!`, '']
  // Nada vuelve a arrancar solo durante el apagado.
  for (const u of STOP_ORDER) if (d.units[u].timer?.op === 'restart-wait') setUnit(d, u, { timer: null })
  for (const u of STOP_ORDER) {
    const unit = d.units[u]
    if (forced || unit.phase === 'dead' || unit.phase === 'failed') continue
    const def = UNIT_DEFS[u]
    if (unit.hung)
      log(d, { id: 'systemd', pid: 1, p: 4, u, m: `${def.unit}: State 'stop-sigterm' timed out. Killing.` })
    log(d, { id: 'systemd', pid: 1, u, m: `Stopping ${def.unit} - ${def.description}...` })
    out.push(`         Stopping ${def.unit} - ${def.description}...`)
  }
  d.host = 'down'
  const shutdown = phase(poweroff ? 'poweroff' : 'shutdown', forced ? 600 : DURATIONS.shutdown)
  if (poweroff) return { ...base, phases: [shutdown], out, data: { kind: 'reboot', forced, poweroff } }
  return {
    ...base,
    phases: [shutdown, phase('firmware', DURATIONS.firmware), ...bootPhases(d), phase('login', DURATIONS.login)],
    out,
    data: { kind: 'reboot', forced, poweroff },
  }
}

/** Encender srv-01 apagado: firmware, kernel y las unidades habilitadas, como al reiniciar. */
function beginBoot(d: Draft, base: Base): Job {
  return {
    ...base,
    kind: 'reboot',
    phases: [phase('firmware', DURATIONS.firmware), ...bootPhases(d), phase('login', DURATIONS.login)],
    out: ['[power button] srv-01 powering on…'],
    data: { kind: 'reboot', forced: false, poweroff: false },
  }
}

const bootPhases = (d: Draft): JobPhase[] =>
  START_ORDER.filter((u) => d.units[u].enabled).map((u) => phase(`boot-${u}`, UNIT_DEFS[u].startMs))

function rebootBoundary(d: Draft, job: Job, id: string): Job {
  const out = [...job.out]
  if (id === 'shutdown' || id === 'poweroff') {
    for (const u of STOP_ORDER) {
      const unit = d.units[u]
      if (unit.phase === 'dead' || unit.phase === 'failed') continue
      const def = UNIT_DEFS[u]
      log(d, { id: 'systemd', pid: 1, u, m: `Stopped ${def.unit} - ${def.description}.` })
      out.push(`[  OK  ] Stopped ${def.unit} - ${def.description}.`)
      stopNow(d, u)
    }
    const off = id === 'poweroff'
    log(
      d,
      { id: 'systemd-shutdown', pid: 1, m: 'Syncing filesystems and block devices.' },
      { id: 'kernel', m: off ? 'reboot: Power down' : 'reboot: Restarting system' },
    )
    out.push(
      off
        ? '[  OK  ] Reached target poweroff.target - System Power Off.'
        : '[  OK  ] Reached target reboot.target - System Reboot.',
      off ? 'reboot: Power down' : 'reboot: Restarting system',
      '',
    )
    return off ? { ...job, out, done: true } : { ...job, out }
  }
  if (id === 'firmware') {
    // El kernel arranca: nuevo arranque (las sesiones ssh de antes ya no existen).
    d.host = 'up'
    d.boot += 1
    d.bootAt = d.now
    d.load = 12
    for (const u of START_ORDER) {
      setUnit(d, u, {
        phase: 'dead',
        result: 'success',
        starts: [],
        restarts: 0,
        hung: false,
        hungAt: 0,
        timer: null,
        pid: 0,
        config: d.units[u].config,
      })
    }
    const forced = job.data.kind === 'reboot' && job.data.forced
    log(
      d,
      { id: 'kernel', m: 'Linux version 6.8.0-45-generic (builder@opsserver) #45-OpsServer SMP PREEMPT_DYNAMIC' },
      { id: 'kernel', m: 'Command line: BOOT_IMAGE=/vmlinuz-6.8.0-45-generic root=/dev/md0 ro quiet' },
      ...(forced ? [{ id: 'kernel', p: 4 as const, m: 'EXT4-fs (md0): recovery complete' }] : []),
      { id: 'systemd', pid: 1, m: 'systemd 255.4-1opsserver1 running in system mode' },
      { id: 'systemd', pid: 1, m: `Hostname set to <${d.world.hostname}>.` },
    )
    out.push(
      'OpsServer 1.0 (simulated) · Linux 6.8.0-45-generic',
      `[  OK  ] Reached target network-online.target - Network is Online.`,
    )
    const first = START_ORDER.find((u) => d.units[u].enabled)
    if (first) beginStart(d, first)
    return { ...job, out }
  }
  if (id.startsWith('boot-')) {
    const u = id.slice(5) as UnitId
    const def = UNIT_DEFS[u]
    if (d.units[u].phase === 'running') out.push(`[  OK  ] Started ${def.unit} - ${def.description}.`)
    else out.push(`[FAILED] Failed to start ${def.unit} - ${def.description}.`)
    const index = START_ORDER.indexOf(u)
    const next = START_ORDER.slice(index + 1).find((candidate) => d.units[candidate].enabled)
    if (next) beginStart(d, next)
    return { ...job, out }
  }
  // login: getty en tty1.
  log(
    d,
    { id: 'systemd', pid: 1, m: 'Reached target multi-user.target - Multi-User System.' },
    { id: 'systemd', pid: 1, m: `Startup finished in 3.112s (kernel) + 9.804s (userspace) = 12.916s.` },
  )
  emit(d, 'restarted')
  out.push('[  OK  ] Reached target multi-user.target - Multi-User System.', '')
  return { ...job, out }
}

// ---------------------------------------------------------------------------------------------
// ops-deploy

const DEPLOY_STEPS = ['verify', 'unpack', 'backup', 'migrate', 'switch', 'stop', 'start', 'health'] as const

function deployLog(d: Draft, m: string, p: 3 | 4 | 6 = 6): LogLine {
  const line: LogLine = { id: 'ops-deploy', pid: d.nextPid, p, u: null, m }
  log(d, line)
  return line
}

function beginDeploy(d: Draft, base: Base, version: string): Job {
  const release = releaseOf(version)
  const migrate =
    release?.migrates && release.migrates !== d.db.schema ? DURATIONS.deploy.migrate : DURATIONS.deploy.noMigrate
  newPid(d)
  deployLog(d, `deploying ${version} (current: ${d.release})`)
  const out = [`ops-deploy: deploying ${version} (current: ${d.release}) · simulated`]
  return {
    ...base,
    phases: [
      phase('verify', DURATIONS.deploy.verify),
      phase('unpack', DURATIONS.deploy.unpack),
      phase('backup', DURATIONS.deploy.backup),
      phase('migrate', migrate),
      phase('switch', DURATIONS.deploy.switch),
      phase('stop', UNIT_DEFS.api.stopMs),
      phase('start', UNIT_DEFS.api.startMs),
      phase('health', DURATIONS.deploy.health),
    ],
    out,
    data: { kind: 'deploy', version, from: d.release, checks: 0, healthy: null, rolledBack: false },
  }
}

function healthCheck(d: Draft): { ok: boolean; text: string } {
  const outcome = exchange(
    d,
    'srv-01',
    { method: 'GET', url: 'http://127.0.0.1:8080/api/health', headers: [], body: null, maxTime: 2000 },
    { ua: 'ops-deploy/1.0' },
  )
  if (outcome.kind === 'response') {
    const { status, reason } = outcome.response
    return { ok: status === 200, text: `${String(status)} ${reason}` }
  }
  if (outcome.kind === 'stall') return { ok: false, text: 'timeout after 2000 ms' }
  return { ok: false, text: outcome.message }
}

function deployProgress(job: Job, id: string): string | null {
  const index = DEPLOY_STEPS.indexOf(id as (typeof DEPLOY_STEPS)[number])
  const labels: Record<string, string> = {
    verify: 'verifying sha256',
    unpack: 'unpacking',
    backup: 'pre-deploy backup (pg_dump)',
    migrate: 'running database migrations',
    switch: 'switching current release',
    stop: 'stopping reservas-api',
    start: 'starting reservas-api',
    health: 'health check',
    'rb-switch': 'rolling back: switching current release',
    'rb-stop': 'rolling back: stopping reservas-api',
    'rb-start': 'rolling back: starting reservas-api',
    'rb-health': 'rolling back: health check',
  }
  const label = labels[id]
  if (!label) return null
  const step = index === -1 ? '' : `[${String(index + 1)}/${String(DEPLOY_STEPS.length)}] `
  return `${step}${label}… ${'⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏'.charAt(Math.floor(job.inPhase / 120) % 10)}`
}

function deployBoundary(d: Draft, job: Job, id: string): Job {
  if (job.data.kind !== 'deploy') return job
  const data = job.data
  const out = [...job.out]
  const step = (n: number, text: string) => `[${String(n)}/${String(DEPLOY_STEPS.length)}] ${text}`
  const release = releaseOf(data.version)
  switch (id) {
    case 'verify':
      out.push(
        step(1, `sha256 OK  ${RELEASES_DIR}/${tarballOf(data.version)} (${release?.sha256.slice(0, 16) ?? ''}…)`),
      )
      deployLog(d, `sha256 verified for ${tarballOf(data.version)}`)
      return { ...job, out }
    case 'unpack':
      out.push(step(2, `unpacked to /srv/reservas/releases/${data.version} (312 files)`))
      return { ...job, out }
    case 'backup': {
      if (d.disk >= 98) {
        out.push(
          step(3, 'pg_dump: error: could not write to output file: No space left on device'),
          'ops-deploy: aborted before changing anything (free some disk space: df -h).',
        )
        deployLog(d, `pre-deploy backup failed: no space left on device`, 3)
        emit(d, 'deploy-failed')
        return { ...job, done: true, exit: 1, out }
      }
      d.disk = Math.min(100, d.disk + 2)
      const name = `reservas-pre-${data.version}-${stampName(d.now)}.dump`
      d.dumps = [
        ...d.dumps.filter((dump) => dump.name !== name),
        { name, schema: d.db.schema, reservations: d.db.reservations, t: d.now },
      ]
      out.push(
        step(
          3,
          `pre-deploy backup: ${BACKUP_DIR}/${name} (${megabytes(dumpBytes({ name, schema: d.db.schema, reservations: d.db.reservations, t: d.now }))}M)`,
        ),
      )
      deployLog(d, `pre-deploy backup written to ${BACKUP_DIR}/${name}`)
      return { ...job, out }
    }
    case 'migrate':
      if (release?.migrates && release.migrates !== d.db.schema && d.disk >= 98) {
        // Disco lleno a mitad de la migración: la base queda corrupta (owner: daño sin arreglo por comandos).
        out.push(
          step(
            4,
            'migrations: 0042_rename_guest_column FAILED: could not extend file "base/16384/16402": No space left on device',
          ),
        )
        corruptDatabase(d, 'disk full during migration 0042')
        out.push('ops-deploy: the database cluster is damaged; the deploy stopped. Open a ticket: ops-ticket open')
        deployLog(d, 'migration failed half-way (no space left on device): database cluster damaged', 3)
        emit(d, 'deploy-failed')
        return { ...job, done: true, exit: 2, out }
      }
      if (release?.migrates && release.migrates !== d.db.schema) {
        d.db = { ...d.db, schema: release.migrates }
        out.push(step(4, 'migrations: applied 0042_rename_guest_column (reservations.guest -> guest_name)'))
        log(d, {
          id: 'postgres',
          pid: d.units.db.pid,
          u: 'db',
          m: 'statement: ALTER TABLE reservations RENAME COLUMN guest TO guest_name',
        })
      } else {
        out.push(step(4, 'migrations: none pending'))
      }
      return { ...job, out }
    case 'switch':
      d.previous = d.release
      d.release = data.version
      out.push(step(5, `current -> /srv/reservas/releases/${data.version}`))
      if (d.units.api.phase === 'running') beginStop(d, 'api')
      return { ...job, out }
    case 'rb-switch':
      d.release = data.from
      d.previous = data.version
      out.push(`ops-deploy: rolling back: current -> /srv/reservas/releases/${data.from}`)
      deployLog(d, `rolling back to ${data.from}`, 4)
      if (d.units.api.phase === 'running') beginStop(d, 'api')
      return { ...job, out }
    case 'stop':
    case 'rb-stop':
      if (d.units.api.phase === 'stop') stopNow(d, 'api')
      if (id === 'stop') out.push(step(6, 'stopped reservas-api.service'))
      if (!beginStart(d, 'api')) out.push('ops-deploy: reservas-api.service refused to start (start-limit-hit)')
      return { ...job, out }
    case 'start':
      out.push(
        step(
          7,
          d.units.api.phase === 'running' ? 'started reservas-api.service' : 'reservas-api.service failed to start',
        ),
      )
      return { ...job, out }
    case 'rb-start':
      return job
    case 'health': {
      const check = healthCheck(d)
      out.push(step(8, `health check: GET http://127.0.0.1:8080/api/health -> ${check.text}`))
      if (check.ok) {
        out.push(`ops-deploy: ${data.version} is live (previous: ${data.from}).`)
        deployLog(d, `${data.version} is live (previous: ${data.from})`)
        emit(d, 'deployed')
        return { ...job, done: true, out, data: { ...data, checks: 1, healthy: true } }
      }
      out.push('ops-deploy: health check FAILED: rolling back automatically.')
      deployLog(d, `health check failed for ${data.version}: ${check.text}`, 3)
      const phases = [
        ...job.phases,
        phase('rb-switch', DURATIONS.deploy.switch),
        phase('rb-stop', UNIT_DEFS.api.stopMs),
        phase('rb-start', UNIT_DEFS.api.startMs),
        phase('rb-health', DURATIONS.deploy.health),
      ]
      return { ...job, phases, out, data: { ...data, checks: 1, healthy: false } }
    }
    case 'rb-health': {
      const check = healthCheck(d)
      out.push(`ops-deploy: health check after rollback -> ${check.text}`)
      emit(d, 'deploy-failed')
      if (check.ok) {
        out.push(`ops-deploy: rolled back to ${data.from}; ${data.version} was NOT deployed.`)
        deployLog(d, `rolled back to ${data.from}; ${data.version} not deployed`, 4)
        return { ...job, done: true, exit: 1, out, data: { ...data, rolledBack: true } }
      }
      const pre = [...d.dumps].reverse().find((dump) => dump.name.startsWith(`reservas-pre-${data.version}-`))
      out.push(
        `ops-deploy: WARNING: ${data.from} is unhealthy after the rollback: the migration already changed the database schema.`,
        `ops-deploy: restore the pre-deploy backup: sudo ops-restore ${BACKUP_DIR}/${pre?.name ?? '<dump>'}`,
      )
      deployLog(
        d,
        `rollback to ${data.from} is unhealthy: database schema was migrated; restore ${pre?.name ?? 'a backup'}`,
        3,
      )
      return { ...job, done: true, exit: 2, out, data: { ...data, rolledBack: true } }
    }
    default:
      return job
  }
}

// ---------------------------------------------------------------------------------------------
// ops-restore

function restoreLog(d: Draft, m: string, p: 3 | 4 | 6 = 6): void {
  log(d, { id: 'ops-restore', pid: d.nextPid, p, u: null, m })
}

/**
 * Cuánto tarda la carga de datos: crece con el tamaño del respaldo (las reservas que trae). Owner: "delay
 * entre reparación y restauración de copia dependiendo las acciones que hayas hecho".
 */
export const restoreDataMs = (reservations: number) => 6000 + Math.round(reservations * 9)

function beginRestore(d: Draft, base: Base, name: string): Job {
  newPid(d)
  restoreLog(d, `restoring ${BACKUP_DIR}/${name}`)
  const r = DURATIONS.restore
  const dump = d.dumps.find((candidate) => candidate.name === name)
  const apiUp = d.units.api.phase === 'running' || d.units.api.phase === 'stop'
  // Si la API seguía atendiendo, hay que esperar que terminen sus conexiones (más con carga).
  const drain = apiUp ? phase('drain', 1500 + Math.round(d.load * 40)) : null
  const phases = [
    phase('precheck', r.precheck),
    ...(drain ? [drain] : []),
    ...(apiUp ? [phase('stop', UNIT_DEFS.api.stopMs)] : []),
    phase('schema', r.schema),
    phase('data', restoreDataMs(dump?.reservations ?? 1200)),
    phase('indexes', r.indexes),
    phase('verify', r.verify),
    phase('start', UNIT_DEFS.api.startMs),
    phase('health', r.health),
  ]
  return {
    ...base,
    phases,
    out: [
      `ops-restore: restoring ${BACKUP_DIR}/${name} · simulated · takes about ${spanText(phases.reduce((sum, p) => sum + p.ms, 0))}`,
    ],
    data: { kind: 'restore', dump: name, aborted: false, before: d.db.reservations },
  }
}

function restoreProgress(id: string, fraction: number): string | null {
  const percent = Math.floor(fraction * 100)
  switch (id) {
    case 'precheck':
      return 'checking dump…'
    case 'drain':
      return 'waiting for open requests to finish…'
    case 'stop':
      return 'stopping reservas-api.service…'
    case 'schema':
      return 'pg_restore: dropping and recreating schema "public"…'
    case 'data':
      return `pg_restore: restoring data for table "public.reservations" ${String(percent)}%`
    case 'indexes':
      return 'pg_restore: creating indexes and constraints…'
    case 'verify':
      return 'verifying checksums…'
    case 'start':
      return 'starting reservas-api.service…'
    case 'health':
      return 'health check…'
    default:
      return null
  }
}

function restoreBoundary(d: Draft, job: Job, id: string): Job {
  if (job.data.kind !== 'restore') return job
  const data = job.data
  const dump = d.dumps.find((candidate) => candidate.name === data.dump)
  const out = [...job.out]
  switch (id) {
    case 'precheck':
      if (d.units.db.phase !== 'running') {
        out.push(
          'pg_restore: error: connection to server on socket "/var/run/postgresql/.s.PGSQL.5432" failed: No such file or directory',
          'ops-restore: postgresql is not running; nothing was changed.',
        )
        restoreLog(d, 'restore aborted: postgresql is not running', 3)
        return { ...job, done: true, exit: 1, out }
      }
      out.push(
        `dump OK: PostgreSQL custom format · schema ${dump?.schema ?? '?'} · ${String(dump?.reservations ?? 0)} reservations · taken ${syslogTime(dump?.t ?? 0)}`,
      )
      if (job.phases.some((p) => p.id === 'drain')) {
        out.push(`waiting for reservas-api to finish its open requests (load ${String(Math.round(d.load))}%)…`)
        return { ...job, out }
      }
      if (d.units.api.phase === 'running') beginStop(d, 'api')
      if (d.units.api.phase === 'auto-restart' || d.units.api.phase === 'start') stopNow(d, 'api')
      return { ...job, out }
    case 'drain':
      if (d.units.api.phase === 'running') beginStop(d, 'api')
      return job
    case 'stop':
      if (d.units.api.phase === 'stop') stopNow(d, 'api')
      out.push('stopped reservas-api.service (no writes during the restore)')
      return { ...job, out }
    case 'schema':
      d.db = { ...d.db, schema: dump?.schema ?? d.db.schema }
      out.push('pg_restore: schema "public" recreated · past this point the restore cannot be interrupted')
      restoreLog(d, 'schema recreated (point of no return)')
      log(d, { id: 'postgres', pid: d.units.db.pid, u: 'db', m: 'statement: DROP SCHEMA public CASCADE' })
      return { ...job, out }
    case 'data':
      d.db = { ...d.db, reservations: dump?.reservations ?? d.db.reservations }
      out.push(`pg_restore: restored ${String(dump?.reservations ?? 0)} rows into public.reservations`)
      return { ...job, out }
    case 'indexes':
      out.push('pg_restore: created 7 indexes, 4 constraints')
      return { ...job, out }
    case 'verify':
      out.push('verify: checksums OK')
      if (!beginStart(d, 'api')) out.push('ops-restore: reservas-api.service refused to start (start-limit-hit)')
      return { ...job, out }
    case 'start':
      out.push(
        d.units.api.phase === 'running' ? 'started reservas-api.service' : 'reservas-api.service failed to start',
      )
      return { ...job, out }
    case 'health': {
      const check = healthCheck(d)
      const lost = Math.max(0, data.before - (dump?.reservations ?? data.before))
      const seconds = ((d.now - job.started) / 1000).toFixed(1)
      out.push(`health check: GET http://127.0.0.1:8080/api/health -> ${check.text}`)
      if (check.ok) {
        out.push(`ops-restore: done in ${seconds}s · reservations made after the dump and lost: ${String(lost)}`)
        restoreLog(d, `restore of ${data.dump} finished in ${seconds}s`)
        emit(d, 'restored')
        return { ...job, done: true, out }
      }
      out.push(
        `ops-restore: restored, but the API is still unhealthy (${check.text}): check journalctl -u reservas-api -n 20`,
      )
      restoreLog(d, `restore of ${data.dump} finished but health check failed: ${check.text}`, 3)
      return { ...job, done: true, exit: 1, out }
    }
    default:
      return job
  }
}

// ---------------------------------------------------------------------------------------------
// ops-ticket: el técnico del proveedor (owner, 2026-10-19). Cuánto tarda depende del daño y de lo que
// hizo el jugador: el nivel sube si se insistió sobre la base corrupta, y un servidor comprometido
// tarda más si el atacante sigue teniendo acceso (sin `ufw deny from`).

export const TICKET_BASE_MS = { database: 50_000, compromise: 90_000 } as const

export function ticketPlan(d: Pick<Draft, 'damage' | 'ufw' | 'threats'>): { ms: number; why: string[] } | null {
  const damage = d.damage
  if (!damage) return null
  const why: string[] = []
  let ms: number = TICKET_BASE_MS[damage.kind]
  if (damage.level > 1) {
    ms += (damage.level - 1) * 25_000
    why.push(
      `+${String((damage.level - 1) * 25)}s: damage level ${String(damage.level)}/3${damage.kind === 'database' ? ' (repeated start attempts on the damaged cluster make recovery harder)' : ''}`,
    )
  }
  if (damage.kind === 'compromise') {
    const src = d.threats.last?.source ?? d.threats.active?.source ?? null
    const cut = src !== null && ufwVerdict(d.ufw, src.split('/')[0] ?? src, 22) === 'deny'
    if (!cut) {
      ms += 30_000
      why.push('+30s: the attacker can still reach srv-01 (no "ufw deny from" rule): the technician cuts it off first')
    }
  }
  return { ms, why }
}

function beginTicket(d: Draft, base: Base): Job {
  const damage = d.damage
  const plan = ticketPlan(d)
  if (!damage || !plan)
    return {
      ...base,
      phases: [],
      done: true,
      exit: 1,
      out: [],
      data: { kind: 'ticket', ticket: 0, damage: 'database', level: 1, why: [] },
    }
  const ticket = 4800 + d.nextJob
  log(d, { id: 'ops-ticket', pid: newPid(d), p: 5, m: `ticket #${String(ticket)} opened: ${damage.cause}` })
  const ms = plan.ms
  const phases = [
    phase('dispatch', Math.round(ms * 0.25)),
    phase('onsite', Math.round(ms * 0.2)),
    phase('repair', Math.round(ms * 0.45)),
    phase('handover', Math.round(ms * 0.1)),
  ]
  return {
    ...base,
    phases,
    out: [],
    data: { kind: 'ticket', ticket, damage: damage.kind, level: damage.level, why: plan.why },
  }
}

function ticketLog(d: Draft, job: Job, m: string): string {
  const ticket = job.data.kind === 'ticket' ? job.data.ticket : 0
  log(d, { id: 'ops-ticket', pid: d.nextPid, p: 5, m: `#${String(ticket)}: ${m}` })
  return `ops-ticket #${String(ticket)}: ${m}`
}

function ticketBoundary(d: Draft, job: Job, id: string): Job {
  if (job.data.kind !== 'ticket') return job
  const out = [...job.out]
  const kind = job.data.damage
  switch (id) {
    case 'dispatch':
      out.push(ticketLog(d, job, 'technician on site, running diagnostics'))
      if (kind === 'compromise') {
        // Primero se aísla: srv-01 sale de la red y se apaga para clonar el disco (evidencia).
        d.host = 'down'
        out.push(ticketLog(d, job, 'srv-01 isolated from the network for forensics'))
      }
      return { ...job, out }
    case 'onsite':
      out.push(
        ticketLog(
          d,
          job,
          kind === 'database'
            ? 'database cluster unrecoverable: re-initializing it (initdb)'
            : 'reimaging srv-01 from the golden image (backups in /var/backups are kept)',
        ),
      )
      return { ...job, out }
    case 'repair':
      if (kind === 'database') {
        d.damage = null
        d.db = { schema: 'none', reservations: 0 }
        setUnit(d, 'db', { phase: 'dead', result: 'success', starts: [], restarts: 0, timer: null })
        beginStart(d, 'db')
        out.push(ticketLog(d, job, 'new empty database cluster created and postgresql started'))
      } else {
        reimage(d)
        out.push(
          ticketLog(
            d,
            job,
            'srv-01 reinstalled: fresh system, default units, firewall from the install profile, empty database',
          ),
        )
      }
      return { ...job, out }
    default: {
      const latest = [...d.dumps].sort((a, b) => b.t - a.t)[0]
      out.push(
        ticketLog(d, job, 'resolved'),
        `next step: restore the data: sudo ops-restore ${BACKUP_DIR}/${latest?.name ?? '<dump>'}`,
      )
      return { ...job, out, done: true }
    }
  }
}

/** Reinstalación completa (servidor comprometido): sistema y unidades de fábrica, base vacía. */
function reimage(d: Draft): void {
  d.host = 'up'
  d.boot += 1
  d.bootAt = d.now
  d.damage = null
  d.load = 12
  d.release = 'v1.4.2'
  d.previous = null
  d.releases = [`${RELEASES_DIR}/${tarballOf('v1.4.2')}`]
  d.db = { schema: 'none', reservations: 0 }
  d.ufw = initialUfw(d.world.firewall)
  d.threats = { ...d.threats, active: null, next: d.now + 300_000 }
  for (const u of START_ORDER) {
    d.units[u] = { ...initUnit(u, d.now, newPid(d)), dropIn: null, stale: false }
  }
  log(
    d,
    { id: 'kernel', m: 'Linux version 6.8.0-45-generic (builder@opsserver) #45-OpsServer SMP PREEMPT_DYNAMIC' },
    { id: 'systemd', pid: 1, m: 'Reached target multi-user.target - Multi-User System.' },
  )
  d.dirty = true
}

/** ¿Hay un trabajo de este tipo corriendo? (uno a la vez para reboot, deploy y restore). */
export const busyWith = (jobs: readonly Job[], kinds: ReadonlyArray<Job['kind']>): Job | null =>
  jobs.find((job) => !job.done && kinds.includes(job.kind)) ?? null

/** srv-01 está reiniciando (el trabajo de reboot corre). */
export const rebooting = (jobs: readonly Job[]): boolean => jobs.some((job) => !job.done && job.kind === 'reboot')
