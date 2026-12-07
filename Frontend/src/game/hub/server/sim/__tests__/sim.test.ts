// Contrato de la ronda 5 §1–§3 y Blueprint 09 §15.1 (motor puro y determinista): srv-01 a nivel de
// sistema. Fallas (crash, hang, dependencia), autocuración (Restart=, RestartSec=, WatchdogSec=, límite de
// arranques), drop-ins inválidos, orden de arranque, trabajos con tiempo, red, HTTP, ab, deploy con
// rollback, restore, journal, ataques, daño irreparable y el técnico.
import { describe, expect, it } from 'vitest'
import { abSaturates } from '../jobs'
import { BRUTEFORCE_SUCCESS } from '../attacks'
import { JOURNAL_MAX, type World } from '../draft'
import { initSim, installedSim, isBusy, nextDeadline, reduceLegacy, reduceSim, type SimAction } from '../engine'
import { parseUrl } from '../http'
import { queryJournal } from '../journal'
import { reachSim, resolveName } from '../net'
import { toSim } from '../parse'
import type { HttpOutcome, HttpRequestSpec, Job, ServerSim } from '../types'
import { parseDropIn, parseTimespan, restartsAfter } from '../units'
import { inCidr, ufwVerdict } from '../ufw'

const WORLD: World = { hostname: 'srv-01', online: true, firewall: true, sshKeys: true }
const OFFLINE: World = { ...WORLD, online: false }

const fresh = (world: World = WORLD): ServerSim => installedSim(initSim(0), world.hostname, world.firewall)

/** Aplica acciones en orden. */
function run(sim: ServerSim, ...actions: SimAction[]): ServerSim {
  return actions.reduce((current, action) => reduceSim(current, action, WORLD).sim, sim)
}
const runIn = (world: World, sim: ServerSim, ...actions: SimAction[]) =>
  actions.reduce((current, action) => reduceSim(current, action, world).sim, sim)

/** Pasa el tiempo en pasos de 500 ms (como el reloj del hub). */
function wait(sim: ServerSim, ms: number, world: World = WORLD): ServerSim {
  let current = sim
  for (let t = 0; t < ms; t += 500)
    current = reduceSim(current, { type: 'advance', ms: Math.min(500, ms - t) }, world).sim
  return current
}

const request = (method: string, url: string, body: string | null = null, json = true): HttpRequestSpec => ({
  method,
  url,
  headers: json && body !== null ? [['Content-Type', 'application/json']] : [],
  body,
  maxTime: null,
})

/** La respuesta (o el error) que vería curl; aplica los efectos. */
function http(sim: ServerSim, from: 'ops-pc' | 'srv-01', req: HttpRequestSpec, world: World = WORLD) {
  const job = reduceSim(
    sim,
    { type: 'job', spec: { kind: 'curl', owner: 'pc', host: from, request: req, flags: FLAGS } },
    world,
  )
  const last = job.sim.jobs.at(-1)
  const data = last?.data.kind === 'curl' ? last.data : null
  return { sim: job.sim, outcome: data?.result ?? data?.stall ?? null, job: last }
}
const FLAGS = {
  include: false,
  head: false,
  verbose: false,
  silent: false,
  showError: false,
  fail: false,
  writeOut: null,
}

const status = (outcome: HttpOutcome | null) => (outcome?.kind === 'response' ? outcome.response.status : null)
const lines = (sim: ServerSim, unit?: string) => queryJournal(sim, unit ? { unit } : {}).map((entry) => entry.m)
const lastJob = (sim: ServerSim): Job => {
  const job = sim.jobs.at(-1)
  if (!job) throw new Error('sin trabajo')
  return job
}
/** Avanza hasta que el último trabajo termine (y devuelve cuánto tardó). */
function finishJob(sim: ServerSim, world: World = WORLD, limit = 120_000): { sim: ServerSim; ms: number } {
  let current = sim
  let ms = 0
  while (!lastJob(current).done && ms < limit) {
    current = wait(current, 500, world)
    ms += 500
  }
  return { sim: current, ms }
}

const MALFORMED = '{"room":12,"nights":2,}'
const VALID = '{"room":12,"nights":2,"guest":"A. Pérez"}'
const API = 'http://10.0.9.10/api/reservations'
const HEALTH = 'http://10.0.9.10/api/health'

const dropIn = (text: string): SimAction => ({ type: 'drop-in', unit: 'api', text, reload: true })

describe('srv-01: fallas distintas (contrato §2)', () => {
  it('crash: un JSON malformado contra v1.4.2 responde 500 y el proceso sale (failed, exit-code)', () => {
    const { sim, outcome } = http(fresh(), 'ops-pc', request('POST', API, MALFORMED))
    expect(status(outcome)).toBe(500)
    expect(sim.units.api.phase).toBe('failed')
    expect(sim.units.api.result).toBe('exit-code')
    expect(lines(sim, 'reservas-api').join('\n')).toMatch(/SyntaxError: Unexpected token } in JSON at position 22/)
    expect(lines(sim, 'reservas-api')).toContain("reservas-api.service: Failed with result 'exit-code'.")
    // Después, nginx sigue arriba pero sin upstream: 502.
    expect(status(http(sim, 'ops-pc', request('GET', HEALTH)).outcome)).toBe(502)
  })

  it('con v1.4.3 el mismo cuerpo es un 400 con el motivo y la API sigue en pie', () => {
    let sim: ServerSim = { ...fresh(), release: 'v1.4.3' }
    const result = http(sim, 'ops-pc', request('POST', API, MALFORMED))
    sim = result.sim
    expect(status(result.outcome)).toBe(400)
    expect(result.outcome?.kind === 'response' && result.outcome.response.body).toContain('invalid JSON')
    expect(sim.units.api.phase).toBe('running')
    const types = http(sim, 'ops-pc', request('POST', API, '{"room":"doce","nights":"two","guest":""}'))
    expect(status(types.outcome)).toBe(400)
    expect(types.outcome?.kind === 'response' && types.outcome.response.body).toContain('nights must be an integer')
  })

  it('un cuerpo válido crea la reserva (201 con Location); sin Content-Type JSON, 415', () => {
    const ok = http(fresh(), 'ops-pc', request('POST', API, VALID))
    expect(status(ok.outcome)).toBe(201)
    expect(ok.sim.db.reservations).toBe(fresh().db.reservations + 1)
    expect(ok.outcome?.kind === 'response' && ok.outcome.response.headers.some(([k]) => k === 'Location')).toBe(true)
    expect(status(http(fresh(), 'ops-pc', request('POST', API, VALID, false)).outcome)).toBe(415)
  })

  it('hang: vivo y "running", pero no contesta; nginx responde 504 tras proxy_read_timeout', () => {
    let sim = run(fresh(), {
      type: 'job',
      spec: {
        kind: 'ab',
        owner: 'pc',
        host: 'ops-pc',
        url: 'http://10.0.9.10/api/health',
        n: 2000,
        c: 100,
        method: 'GET',
        body: null,
        contentType: null,
        timeout: 30,
      },
    })
    sim = finishJob(sim).sim
    expect(sim.units.api.phase).toBe('running')
    expect(sim.units.api.hung).toBe(true)
    const curl = http(sim, 'ops-pc', request('GET', HEALTH))
    expect(curl.outcome?.kind).toBe('stall')
    const done = finishJob(curl.sim)
    expect(done.ms).toBeGreaterThanOrEqual(10_000)
    const end = lastJob(done.sim)
    expect(end.data.kind === 'curl' && status(end.data.result)).toBe(504)
  })

  it('dependencia: sin postgresql la API responde 503 {"status":"degraded","db":"down"}', () => {
    let sim = run(fresh(), { type: 'job', spec: { kind: 'unit', owner: 'tty1', verb: 'stop', unit: 'db' } })
    sim = finishJob(sim).sim
    expect(sim.units.db.phase).toBe('dead')
    const { outcome } = http(sim, 'ops-pc', request('GET', HEALTH))
    expect(status(outcome)).toBe(503)
    expect(outcome?.kind === 'response' && outcome.response.body).toBe(
      '{"status":"degraded","db":"down","cache":"up","version":"v1.4.2"}',
    )
  })
})

describe('srv-01: autocuración con systemd (contrato §2)', () => {
  it('por defecto (Restart=no) un crash se queda caído', () => {
    const sim = wait(http(fresh(), 'ops-pc', request('POST', API, MALFORMED)).sim, 30_000)
    expect(sim.units.api.phase).toBe('failed')
  })

  it('Restart=on-failure + RestartSec=5s: espera 5 s, "Scheduled restart job…" y vuelve a correr', () => {
    let sim = run(fresh(), dropIn('[Service]\nRestart=on-failure\nRestartSec=5s\n'))
    expect(sim.units.api.config.restart).toBe('on-failure')
    sim = http(sim, 'ops-pc', request('POST', API, MALFORMED)).sim
    expect(sim.units.api.phase).toBe('auto-restart')
    sim = wait(sim, 4500)
    expect(sim.units.api.phase).toBe('auto-restart')
    sim = wait(sim, 1000)
    expect(lines(sim, 'reservas-api')).toContain(
      'reservas-api.service: Scheduled restart job, restart counter is at 1.',
    )
    sim = wait(sim, 3000)
    expect(sim.units.api.phase).toBe('running')
    expect(sim.units.api.restarts).toBe(1)
  })

  it('WatchdogSec rige desde el próximo arranque; con él, un cuelgue se detecta y se reinicia solo', () => {
    let sim = run(fresh(), dropIn('[Service]\nRestart=on-failure\nRestartSec=5s\nWatchdogSec=30s\n'))
    expect(sim.units.api.config.watchdogSec).toBe(30_000)
    expect(sim.units.api.procWatchdog).toBe(0)
    sim = finishJob(run(sim, { type: 'job', spec: { kind: 'unit', owner: 'tty1', verb: 'restart', unit: 'api' } })).sim
    expect(sim.units.api.procWatchdog).toBe(30_000)
    sim = finishJob(
      run(sim, {
        type: 'job',
        spec: {
          kind: 'ab',
          owner: 'pc',
          host: 'ops-pc',
          url: HEALTH,
          n: 2000,
          c: 100,
          method: 'GET',
          body: null,
          contentType: null,
          timeout: 30,
        },
      }),
    ).sim
    expect(sim.units.api.hung).toBe(true)
    sim = wait(sim, 31_000)
    const api = lines(sim, 'reservas-api')
    expect(api).toContain('reservas-api.service: Watchdog timeout (limit 30s)!')
    expect(api.some((line) => /Killing process \d+ \(reservas-api\) with signal SIGABRT\./.test(line))).toBe(true)
    expect(api).toContain("reservas-api.service: Failed with result 'watchdog'.")
    sim = wait(sim, 9000)
    expect(sim.units.api.phase).toBe('running')
    expect(sim.units.api.hung).toBe(false)
  })

  it('sin WatchdogSec el cuelgue nunca se detecta', () => {
    let sim = run(fresh(), dropIn('[Service]\nRestart=always\n'))
    sim = finishJob(
      run(sim, {
        type: 'job',
        spec: {
          kind: 'ab',
          owner: 'pc',
          host: 'ops-pc',
          url: HEALTH,
          n: 3000,
          c: 150,
          method: 'GET',
          body: null,
          contentType: null,
          timeout: 30,
        },
      }),
    ).sim
    sim = wait(sim, 60_000)
    expect(sim.units.api.hung).toBe(true)
    expect(sim.units.api.phase).toBe('running')
  })

  it('límite de arranques: 5 en 10 min y systemd se rinde (start-limit-hit); reset-failed lo destraba', () => {
    let sim = run(fresh(), dropIn('[Service]\nRestart=on-failure\nRestartSec=1s\n'))
    for (let i = 0; i < 6; i += 1) {
      sim = http(sim, 'srv-01', request('POST', 'http://127.0.0.1/api/reservations', MALFORMED)).sim
      sim = wait(sim, 5000)
    }
    expect(sim.units.api.phase).toBe('failed')
    expect(sim.units.api.result).toBe('start-limit-hit')
    expect(lines(sim, 'reservas-api')).toContain('reservas-api.service: Start request repeated too quickly.')
    const refused = run(sim, { type: 'job', spec: { kind: 'unit', owner: 'tty1', verb: 'start', unit: 'api' } })
    expect(lastJob(refused).exit).toBe(1)
    expect(lastJob(refused).out[0]).toContain('attempted too often')
    sim = run(sim, { type: 'unit', op: 'reset-failed', unit: 'api' })
    sim = finishJob(run(sim, { type: 'job', spec: { kind: 'unit', owner: 'tty1', verb: 'start', unit: 'api' } })).sim
    expect(sim.units.api.phase).toBe('running')
  })

  it('claves desconocidas o valores inválidos: se ignoran con la advertencia real de systemd', () => {
    const sim = run(fresh(), dropIn('[Service]\nrestart=always\nRestart=sometimes\nRestartSec=abc\n'))
    const warnings = lines(sim, 'reservas-api')
    expect(warnings).toContain(
      "/etc/systemd/system/reservas-api.service.d/override.conf:2: Unknown key name 'restart' in section 'Service', ignoring.",
    )
    expect(warnings).toContain(
      '/etc/systemd/system/reservas-api.service.d/override.conf:3: Failed to parse service restart specifier, ignoring: sometimes',
    )
    expect(warnings).toContain(
      '/etc/systemd/system/reservas-api.service.d/override.conf:4: Failed to parse sec value, ignoring: abc',
    )
    expect(sim.units.api.config.restart).toBe('no')
  })

  it('parseDropIn y parseTimespan: secciones, comentarios, lapsos de systemd', () => {
    expect(parseTimespan('5s')).toBe(5000)
    expect(parseTimespan('5')).toBe(5000)
    expect(parseTimespan('1min 30s')).toBe(90_000)
    expect(parseTimespan('500ms')).toBe(500)
    expect(parseTimespan('2m')).toBe(120_000)
    expect(parseTimespan('soon')).toBeNull()
    const parsed = parseDropIn('# comentario\nRestart=always\n[Servce]\n[Unit]\nStartLimitBurst=3\n', 'x.conf')
    expect(parsed.warnings).toEqual([
      'x.conf:2: Assignment outside of section. Ignoring.',
      "x.conf:3: Unknown section 'Servce'. Ignoring.",
    ])
    expect(parsed.patch).toEqual({ startLimitBurst: 3 })
    expect(restartsAfter('on-abnormal', 'exit-code')).toBe(false)
    expect(restartsAfter('on-abnormal', 'watchdog')).toBe(true)
    expect(restartsAfter('on-watchdog', 'oom-kill')).toBe(false)
  })

  it('un drop-in escrito sin daemon-reload no rige hasta recargar', () => {
    let sim = run(fresh(), { type: 'drop-in', unit: 'api', text: '[Service]\nRestart=always\n', reload: false })
    expect(sim.units.api.stale).toBe(true)
    expect(sim.units.api.config.restart).toBe('no')
    sim = run(sim, { type: 'daemon-reload' })
    expect(sim.units.api.config.restart).toBe('always')
    expect(sim.units.api.stale).toBe(false)
  })
})

describe('srv-01: trabajos con tiempo (contrato §3)', () => {
  it('reboot: ~20 s, apagado al revés y arranque en orden db → cache → api → web; nuevo boot', () => {
    let sim = run(fresh(), { type: 'job', spec: { kind: 'reboot', owner: 'tty1', forced: false, poweroff: false } })
    expect(sim.host).toBe('down')
    const boot = sim.boot
    const done = finishJob(sim)
    sim = done.sim
    expect(done.ms).toBeGreaterThanOrEqual(17_000)
    expect(done.ms).toBeLessThanOrEqual(22_000)
    expect(sim.boot).toBe(boot + 1)
    const started = queryJournal(sim, { boot: true })
      .map((entry) => /^Started (\S+)/.exec(entry.m)?.[1])
      .filter(Boolean)
    expect(started).toEqual(['postgresql.service', 'redis-server.service', 'reservas-api.service', 'nginx.service'])
  })

  it('restart de la API: 2–4 s y el prompt vuelve cuando está activa', () => {
    const { ms, sim } = finishJob(
      run(fresh(), { type: 'job', spec: { kind: 'unit', owner: 'tty1', verb: 'restart', unit: 'api' } }),
    )
    expect(ms).toBeGreaterThanOrEqual(2000)
    expect(ms).toBeLessThanOrEqual(4000)
    expect(sim.units.api.phase).toBe('running')
  })

  it('ping: un paquete por segundo y el resumen real', () => {
    const { ms, sim } = finishJob(
      run(fresh(), { type: 'job', spec: { kind: 'ping', owner: 'pc', host: 'ops-pc', target: '10.0.9.10', count: 4 } }),
    )
    expect(ms).toBeGreaterThanOrEqual(3000)
    expect(ms).toBeLessThanOrEqual(4000)
    const out = lastJob(sim).out
    expect(out[0]).toBe('PING 10.0.9.10 (10.0.9.10) 56(84) bytes of data.')
    expect(
      out.filter((line) => /^64 bytes from 10\.0\.9\.10: icmp_seq=\d ttl=64 time=\d+\.\d+ ms$/.test(line)),
    ).toHaveLength(4)
    expect(out).toContain('--- 10.0.9.10 ping statistics ---')
    expect(out.some((line) => line.startsWith('4 packets transmitted, 4 received, 0% packet loss'))).toBe(true)
  })

  it('scp: 2–5 s con su línea de progreso y el tarball llega a /srv/releases', () => {
    const { ms, sim } = finishJob(
      run(fresh(), {
        type: 'job',
        spec: { kind: 'scp', owner: 'pc', version: 'v1.4.3', dest: '/srv/releases/reservas-api-v1.4.3.tar.gz' },
      }),
    )
    expect(ms).toBeGreaterThanOrEqual(2000)
    expect(ms).toBeLessThanOrEqual(5000)
    expect(sim.releases).toContain('/srv/releases/reservas-api-v1.4.3.tar.gz')
    expect(lastJob(sim).out.at(-1)).toMatch(/^reservas-api-v1\.4\.3\.tar\.gz\s+100%\s+\d+KB\s+2\.2MB\/s\s+00:0\d/)
  })

  it('scp sin wifi a mitad de la copia: Broken pipe y no llega nada', () => {
    let sim = run(fresh(), {
      type: 'job',
      spec: { kind: 'scp', owner: 'pc', version: 'v1.4.3', dest: '/srv/releases/reservas-api-v1.4.3.tar.gz' },
    })
    sim = wait(sim, 1000)
    sim = wait(sim, 4000, OFFLINE)
    expect(lastJob(sim).out).toContain('client_loop: send disconnect: Broken pipe')
    expect(sim.releases).not.toContain('/srv/releases/reservas-api-v1.4.3.tar.gz')
  })

  it('ab: 3–10 s; c ≥ 100 y n ≥ 2000 satura (la API se cuelga); carga moderada, no', () => {
    expect(abSaturates(2000, 100)).toBe(true)
    expect(abSaturates(1000, 100)).toBe(false)
    const moderate = finishJob(
      run(fresh(), {
        type: 'job',
        spec: {
          kind: 'ab',
          owner: 'pc',
          host: 'ops-pc',
          url: HEALTH,
          n: 500,
          c: 10,
          method: 'GET',
          body: null,
          contentType: null,
          timeout: 30,
        },
      }),
    )
    expect(moderate.ms).toBeGreaterThanOrEqual(3000)
    expect(moderate.ms).toBeLessThanOrEqual(10_500)
    expect(moderate.sim.units.api.hung).toBe(false)
    const out = lastJob(moderate.sim).out
    expect(out).toContain('Completed 50 requests'.replace('50', '50'))
    expect(out.some((line) => line.startsWith('Complete requests:      500'))).toBe(true)
  })

  it('deploy v1.4.3: ~15 s, verifica, respalda, cambia current y pasa el health check', () => {
    let sim = run(fresh(), {
      type: 'job',
      spec: { kind: 'scp', owner: 'pc', version: 'v1.4.3', dest: '/srv/releases/reservas-api-v1.4.3.tar.gz' },
    })
    sim = finishJob(sim).sim
    const { ms, sim: after } = finishJob(
      run(sim, { type: 'job', spec: { kind: 'deploy', owner: 'tty1', version: 'v1.4.3' } }),
    )
    expect(ms).toBeGreaterThanOrEqual(10_000)
    expect(ms).toBeLessThanOrEqual(16_000)
    expect(after.release).toBe('v1.4.3')
    expect(after.previous).toBe('v1.4.2')
    expect(lastJob(after).out.at(-1)).toBe('ops-deploy: v1.4.3 is live (previous: v1.4.2).')
    expect(after.dumps.some((dump) => dump.name.startsWith('reservas-pre-v1.4.3-'))).toBe(true)
  })

  it('deploy v1.5.0: el health check falla, rollback automático… y la base quedó migrada (hace falta restore)', () => {
    const { sim } = finishJob(
      run(fresh(), { type: 'job', spec: { kind: 'deploy', owner: 'tty1', version: 'v1.5.0' } }),
      WORLD,
      40_000,
    )
    const out = lastJob(sim).out
    expect(out).toContain('ops-deploy: health check FAILED: rolling back automatically.')
    expect(sim.release).toBe('v1.4.2')
    expect(sim.db.schema).toBe('v2')
    expect(lastJob(sim).exit).toBe(2)
    expect(out.some((line) => line.includes('sudo ops-restore /var/backups/postgres/reservas-pre-v1.5.0-'))).toBe(true)
    const pre = sim.dumps.find((dump) => dump.name.startsWith('reservas-pre-v1.5.0-'))
    expect(pre?.schema).toBe('v1')
    const restored = finishJob(
      run(sim, { type: 'job', spec: { kind: 'restore', owner: 'tty1', dump: pre?.name ?? '' } }),
    ).sim
    expect(restored.db.schema).toBe('v1')
    expect(status(http(restored, 'ops-pc', request('GET', HEALTH)).outcome)).toBe(200)
  })

  it('restore: 30–40 s con avance visible; desde el esquema no se deja interrumpir', () => {
    let sim = run(fresh(), {
      type: 'job',
      spec: { kind: 'restore', owner: 'tty1', dump: 'reservas-2026-10-19_0300.dump' },
    })
    const id = lastJob(sim).id
    sim = wait(sim, 8000)
    sim = run(sim, { type: 'cancel', id })
    expect(lastJob(sim).done).toBe(false)
    expect(lastJob(sim).out.at(-1)).toContain('refusing to stop now')
    const done = finishJob(sim)
    expect(done.ms + 8000).toBeGreaterThanOrEqual(30_000)
    expect(done.ms + 8000).toBeLessThanOrEqual(40_000)
    expect(done.sim.db.reservations).toBe(1279)
    expect(lastJob(done.sim).out.at(-1)).toMatch(
      /^ops-restore: done in \d+\.\ds · reservations made after the dump and lost: 5$/,
    )
  })

  it('restore antes del esquema sí se cancela (y la API vuelve a arrancar)', () => {
    let sim = run(fresh(), {
      type: 'job',
      spec: { kind: 'restore', owner: 'tty1', dump: 'reservas-2026-10-19_0300.dump' },
    })
    sim = run(sim, { type: 'cancel', id: lastJob(sim).id })
    expect(lastJob(sim).exit).toBe(130)
    sim = wait(sim, 5000)
    expect(sim.units.api.phase).toBe('running')
  })

  it('los trabajos viven en el estado: sobreviven a guardar y leer a mitad de un restore', () => {
    let sim = run(fresh(), {
      type: 'job',
      spec: { kind: 'restore', owner: 'tty1', dump: 'reservas-2026-10-19_0300.dump' },
    })
    sim = wait(sim, 12_000)
    const loaded = toSim(JSON.parse(JSON.stringify(sim)))
    expect(loaded).not.toBeNull()
    if (!loaded) return
    expect(lastJob(loaded).done).toBe(false)
    const done = finishJob(loaded).sim
    expect(lastJob(done).done).toBe(true)
    expect(done.db.reservations).toBe(1279)
  })
})

describe('red del laboratorio (contrato §1)', () => {
  it('matriz de alcance: el PC sin wifi no llega a nada; srv-01 por cable llega al router siempre', () => {
    const sim = fresh()
    expect(reachSim(sim, OFFLINE, 'ops-pc', '10.0.9.10')).toEqual({
      ok: false,
      error: 'net-unreachable',
      ip: '10.0.9.10',
    })
    expect(reachSim(sim, OFFLINE, 'ops-pc', 'srv-01')).toEqual({ ok: false, error: 'net-unreachable', ip: null })
    expect(reachSim(sim, OFFLINE, 'ops-pc', 'localhost').ok).toBe(true)
    expect(reachSim(sim, WORLD, 'ops-pc', 'srv-01')).toMatchObject({ ok: true, host: 'srv-01', ip: '10.0.9.10' })
    expect(reachSim(sim, WORLD, 'ops-pc', 'router')).toMatchObject({ ok: true, host: 'router' })
    expect(reachSim(sim, WORLD, 'ops-pc', 'nope.test')).toEqual({ ok: false, error: 'unresolved', ip: null })
    expect(reachSim(sim, OFFLINE, 'srv-01', '10.0.9.1')).toMatchObject({ ok: true, host: 'router' })
    expect(reachSim(sim, OFFLINE, 'srv-01', '10.0.9.2')).toMatchObject({ ok: false, error: 'no-route' })
    expect(reachSim(sim, WORLD, 'srv-01', 'ops-pc')).toMatchObject({ ok: true, host: 'ops-pc' })
    expect(reachSim({ ...sim, host: 'down' }, WORLD, 'ops-pc', '10.0.9.10')).toMatchObject({
      ok: false,
      error: 'no-route',
    })
    expect(reachSim(sim, WORLD, 'ops-pc', 'docs.ops.example')).toMatchObject({ ok: true, host: 'internet' })
  })

  it('los registros del DNS del laboratorio (app DNS) resuelven', () => {
    const world: World = { ...WORLD, dns: [{ host: 'api.lab.test', address: '10.0.9.10' }] }
    expect(reachSim(fresh(), world, 'ops-pc', 'api')).toMatchObject({ ok: true, host: 'srv-01', ip: '10.0.9.10' })
    expect(reachSim(fresh(), world, 'ops-pc', 'api.lab.test')).toMatchObject({ ok: true, host: 'srv-01' })
  })

  it('curl: errores de cada capa como los imprime curl', () => {
    const err = (outcome: HttpOutcome | null) =>
      outcome?.kind === 'error' ? `(${String(outcome.code)}) ${outcome.message}` : outcome?.kind
    expect(err(http(fresh(), 'ops-pc', request('GET', HEALTH), OFFLINE).outcome)).toBe(
      '(7) Failed to connect to 10.0.9.10 port 80 after 0 ms: Network is unreachable',
    )
    expect(err(http(fresh(), 'ops-pc', request('GET', 'http://srv-01/'), OFFLINE).outcome)).toBe(
      '(6) Could not resolve host: srv-01',
    )
    const noNginx = finishJob(
      run(fresh(), { type: 'job', spec: { kind: 'unit', owner: 'tty1', verb: 'stop', unit: 'web' } }),
    ).sim
    expect(err(http(noNginx, 'ops-pc', request('GET', HEALTH)).outcome)).toBe(
      '(7) Failed to connect to 10.0.9.10 port 80 after 0 ms: Connection refused',
    )
    // 8080 escucha solo en 127.0.0.1 y el firewall lo filtra desde el PC.
    expect(http(fresh(), 'ops-pc', request('GET', 'http://10.0.9.10:8080/api/health')).outcome?.kind).toBe('stall')
    expect(status(http(fresh(), 'srv-01', request('GET', 'http://localhost:8080/api/health')).outcome)).toBe(200)
    expect(parseUrl('ftp://x')).toEqual({
      ok: false,
      code: 1,
      message: 'Protocol "ftp" not supported or disabled in libcurl',
    })
  })

  it('ufw decide: deny 80 desde todos deja al PC esperando (DROP)', () => {
    const sim = run(fresh(), { type: 'ufw', op: 'delete', index: 2 })
    expect(http(sim, 'ops-pc', request('GET', HEALTH)).outcome?.kind).toBe('stall')
    expect(ufwVerdict(sim.ufw, '10.0.9.2', 22)).toBe('allow')
    expect(inCidr('198.51.100.150', '198.51.100.0/24')).toBe(true)
    expect(inCidr('198.51.101.1', '198.51.100.0/24')).toBe(false)
  })
})

describe('journal y persistencia', () => {
  it('el journal tiene tope y números de secuencia crecientes', () => {
    let sim = fresh()
    for (let i = 0; i < 400; i += 1)
      sim = run(sim, {
        type: 'sudo',
        user: 'ops',
        tty: 'tty1',
        cwd: '/home/ops',
        command: `/usr/bin/true ${String(i)}`,
      })
    expect(sim.journal.length).toBe(JOURNAL_MAX)
    const ns = sim.journal.map((entry) => entry.n)
    expect(ns.every((n, i) => i === 0 || n > (ns[i - 1] ?? 0))).toBe(true)
    expect(sim.journal.at(-1)?.m).toContain('/usr/bin/true 399')
  })

  it('ida y vuelta por JSON; un modelo roto devuelve null (el store lo reconstruye)', () => {
    const sim = wait(fresh(), 3000)
    expect(toSim(JSON.parse(JSON.stringify(sim)))).toEqual(sim)
    expect(toSim({ ...sim, units: {} })).toBeNull()
    // Un journal con una línea rara se pierde solo él.
    const broken = toSim({ ...JSON.parse(JSON.stringify(sim)), journal: [{ n: 'x' }] })
    expect(broken?.journal).toEqual([])
  })

  it('el reenvío de logs y el monitor del PC solo avanzan con red', () => {
    let sim = wait(fresh(), 1000, OFFLINE)
    expect(sim.pc.lastContact).toBeNull()
    sim = wait(sim, 1000)
    expect(sim.pc.lastContact).toBe(sim.now)
    expect(sim.pc.shipped).toBe(sim.seq)
  })

  it('reloj fino: ocupado mientras corre un trabajo, y el próximo vencimiento', () => {
    const sim = run(fresh(), {
      type: 'job',
      spec: { kind: 'ping', owner: 'pc', host: 'ops-pc', target: 'srv-01', count: 2 },
    })
    expect(isBusy(sim)).toBe(true)
    expect(nextDeadline(sim)).toBe(sim.now + 1000)
    expect(isBusy(finishJob(sim).sim)).toBe(false)
  })
})

describe('ataques, daño irreparable y el técnico (owner, 2026-10-19)', () => {
  /** Avanza hasta que empiece un ataque de ese tipo (la semilla manda) o falle. */
  function untilAttack(sim: ServerSim, world: World, kind: string): ServerSim {
    let current = sim
    for (let i = 0; i < 4000; i += 1) {
      if (current.threats.active?.kind === kind) return current
      current = reduceSim(current, { type: 'advance', ms: 2000 }, world).sim
    }
    throw new Error(`no llegó ${kind}`)
  }

  it('llegan solos, con el RNG con semilla: el primero entre 2,5 y 5 min después de instalar', () => {
    const sim = fresh()
    expect(sim.threats.next).toBeGreaterThanOrEqual(150_000)
    expect(sim.threats.next).toBeLessThanOrEqual(300_000)
    expect(fresh().threats.next).toBe(sim.threats.next)
  })

  it('fuerza bruta con login por contraseña y sin defensa: entra (comprometido)', () => {
    const world: World = { ...WORLD, sshKeys: false }
    let sim = untilAttack(fresh(world), world, 'ssh-bruteforce')
    sim = runIn(world, sim, { type: 'advance', ms: 30_000 })
    expect(BRUTEFORCE_SUCCESS).toBeGreaterThan(0)
    expect(sim.damage?.kind).toBe('compromise')
    expect(lines(sim).some((line) => /^Accepted password for ops from 203\.0\.113\.\d+/.test(line))).toBe(true)
  })

  it('la misma fuerza bruta contra ufw deny from: todo bloqueado ([UFW BLOCK])', () => {
    const world: World = { ...WORLD, sshKeys: false }
    let sim = untilAttack(fresh(world), world, 'ssh-bruteforce')
    const source = sim.threats.active?.source ?? ''
    sim = runIn(
      world,
      sim,
      { type: 'ufw', op: 'add', rule: { action: 'deny', port: null, from: source } },
      { type: 'advance', ms: 60_000 },
    )
    expect(sim.damage).toBeNull()
    expect(lines(sim).some((line) => line.startsWith('[UFW BLOCK]') && line.includes(`SRC=${source}`))).toBe(true)
  })

  it('reinicio forzado a mitad del restore: el cluster queda corrupto; la base no arranca y empeora', () => {
    let sim = run(fresh(), {
      type: 'job',
      spec: { kind: 'restore', owner: 'tty1', dump: 'reservas-2026-10-19_0300.dump' },
    })
    sim = wait(sim, 9000)
    sim = finishJob(
      run(sim, { type: 'job', spec: { kind: 'reboot', owner: 'tty1', forced: true, poweroff: false } }),
    ).sim
    expect(sim.damage?.kind).toBe('database')
    expect(sim.units.db.phase).toBe('failed')
    expect(lines(sim, 'postgresql')).toContain('PANIC:  could not locate a valid checkpoint record')
    const level = sim.damage?.level ?? 0
    for (let i = 0; i < 2; i += 1)
      sim = finishJob(run(sim, { type: 'job', spec: { kind: 'unit', owner: 'tty1', verb: 'start', unit: 'db' } })).sim
    expect(sim.damage?.level).toBeGreaterThan(level)
  })

  it('ops-ticket: el técnico tarda según el daño y deja la base vacía; restaurar la devuelve', () => {
    let sim = run(fresh(), {
      type: 'job',
      spec: { kind: 'restore', owner: 'tty1', dump: 'reservas-2026-10-19_0300.dump' },
    })
    sim = finishJob(
      run(wait(sim, 9000), { type: 'job', spec: { kind: 'reboot', owner: 'tty1', forced: true, poweroff: false } }),
    ).sim
    const ticket = finishJob(run(sim, { type: 'job', spec: { kind: 'ticket', owner: 'tty1' } }), WORLD, 300_000)
    expect(ticket.ms).toBeGreaterThanOrEqual(50_000)
    sim = ticket.sim
    expect(sim.damage).toBeNull()
    expect(sim.db.schema).toBe('none')
    expect(status(http(sim, 'srv-01', request('GET', 'http://localhost/api/health')).outcome)).toBe(500)
    sim = finishJob(
      run(sim, { type: 'job', spec: { kind: 'restore', owner: 'tty1', dump: 'reservas-2026-10-19_0300.dump' } }),
    ).sim
    expect(status(http(sim, 'srv-01', request('GET', 'http://localhost/api/health')).outcome)).toBe(200)
  })

  it('un reboot sin -f no corta el restore: lo hace el inhibidor (la consola lo rechaza antes)', () => {
    let sim = run(fresh(), {
      type: 'job',
      spec: { kind: 'restore', owner: 'tty1', dump: 'reservas-2026-10-19_0300.dump' },
    })
    sim = wait(sim, 9000)
    sim = finishJob(
      run(sim, { type: 'job', spec: { kind: 'reboot', owner: 'tty1', forced: false, poweroff: false } }),
    ).sim
    expect(sim.damage).toBeNull()
  })
})

describe('lo que pidieron el navegador y el mapa (ronda 5)', () => {
  const hungSim = (): ServerSim => {
    const sim = run(fresh(), {
      type: 'job',
      spec: {
        kind: 'ab',
        owner: 'pc',
        host: 'ops-pc',
        url: 'http://10.0.9.10/api/health',
        n: 2000,
        c: 100,
        method: 'GET',
        body: null,
        contentType: null,
        timeout: 30,
      },
    })
    return finishJob(sim).sim
  }

  it('una carga del navegador contra la API colgada deja el 504 de nginx en access.log (con su agente)', () => {
    const sim = hungSim()
    expect(sim.units.api.hung).toBe(true)
    const before = sim.access.length
    const after = reduceSim(
      sim,
      { type: 'http', from: 'ops-pc', request: request('GET', HEALTH), ua: 'OpsBrowser/1.0' },
      WORLD,
    ).sim
    const last = after.access.at(-1)
    expect(after.access.length).toBe(before + 1)
    expect(last).toMatchObject({ ip: '10.0.9.2', path: '/api/health', status: 504, ua: 'OpsBrowser/1.0' })
  })

  it('los ataques escriben en el diario de tráfico: de internet a srv-01, marcados (y descartados si ufw no deja)', () => {
    const sim = wait(fresh(), 30 * 60_000)
    const hostile = sim.traffic.filter((entry) => entry.attack !== undefined)
    expect(hostile.length).toBeGreaterThan(0)
    expect(hostile.every((entry) => entry.from === 'internet' || entry.to === 'internet')).toBe(true)
    // Persisten tal cual.
    const parsed = toSim(JSON.parse(JSON.stringify(sim)))
    expect(parsed?.traffic.filter((entry) => entry.attack !== undefined)).toEqual(hostile)
  })

  it('el ping de antes (macro) no deja tráfico del PC sin wifi, y no responde', () => {
    const sim = fresh()
    const offline = reduceLegacy(sim, { type: 'ping' }, OFFLINE)
    expect(offline.events).toEqual(['timeout'])
    expect(offline.sim.traffic.filter((entry) => entry.from === 'ops-pc')).toEqual([])
    const online = reduceLegacy(sim, { type: 'ping' }, WORLD)
    expect(online.events).toEqual(['pong'])
    expect(online.sim.traffic.at(-1)).toMatchObject({ from: 'ops-pc', to: 'srv-01', kind: 'icmp' })
  })

  it('cada nombre resuelve con el TTL de su registro (zona del router, internet o el del jugador)', () => {
    const world: World = { ...WORLD, dns: [{ host: 'tienda.lab.test', address: '10.0.9.10', ttl: 120 }] }
    expect(resolveName('srv-01.lab.test', 'ops-pc', world)).toEqual({ ip: '10.0.9.10', host: 'srv-01', ttl: 300 })
    expect(resolveName('docs.ops.example', 'ops-pc', world)?.ttl).toBe(3600)
    expect(resolveName('tienda', 'ops-pc', world)).toEqual({ ip: '10.0.9.10', host: 'srv-01', ttl: 120 })
    expect(resolveName('10.0.9.1', 'ops-pc', world)?.ttl).toBe(0)
  })

  it('el encabezado Server de nginx no lleva distribución', () => {
    const { outcome } = http(fresh(), 'ops-pc', request('GET', HEALTH))
    const server = outcome?.kind === 'response' ? outcome.response.headers.find(([key]) => key === 'Server') : null
    expect(server?.[1]).toBe('nginx/1.24.0')
  })
})

describe('montaje de misiones (acciones de la simulación para missions/sim-adapter.ts)', () => {
  it('http con clientIp: nginx anota la IP de origen real (la que se niega con ufw)', () => {
    const sim = reduceSim(
      fresh(),
      {
        type: 'http',
        from: 'srv-01',
        request: request('GET', 'http://127.0.0.1/api/rooms?q=%27%20OR%201=1--'),
        ua: 'browser/1.0 (wave; simulated)',
        clientIp: '203.0.113.77',
      },
      WORLD,
    ).sim
    expect(sim.access.at(-1)).toMatchObject({ ip: '203.0.113.77', path: '/api/rooms?q=%27%20OR%201=1--' })
  })

  it('threat: una fuerza bruta montada empieza ya y, con llaves, entra por la cuenta secundaria (auth.log)', () => {
    let sim = run(fresh(), { type: 'threat', kind: 'ssh-bruteforce', source: '203.0.113.66' })
    expect(sim.threats.active).toMatchObject({ kind: 'ssh-bruteforce', source: '203.0.113.66', staged: true })
    sim = wait(sim, 20_000)
    const auth = sim.journal.filter((entry) => entry.id === 'sshd' || entry.id === 'useradd').map((entry) => entry.m)
    expect(auth).toContain('Failed password for backup from 203.0.113.66 port 51005 ssh2')
    expect(auth.some((m) => m.startsWith('Accepted password for backup from 203.0.113.66'))).toBe(true)
    expect(auth.some((m) => m.startsWith('new user: name=sysbackup'))).toBe(true)
    // Evidencia completa, pero sin daño irreparable ni minero: la misión sigue jugable.
    expect(sim.damage).toBeNull()
    expect(sim.threats.active?.effect ?? sim.threats.last?.effect).toBe('compromise')
    // Persiste con su marca.
    expect(toSim(JSON.parse(JSON.stringify(sim)))?.threats.active?.staged).toBe(sim.threats.active?.staged)
  })

  it('threat: ufw deny desde el origen lo corta; un origen que no es de documentación se reemplaza; sin sistema, nada', () => {
    let denied = run(
      fresh(),
      { type: 'ufw', op: 'add', rule: { action: 'deny', port: null, from: '203.0.113.66' } },
      { type: 'threat', kind: 'ssh-bruteforce', source: '203.0.113.66' },
    )
    denied = wait(denied, 20_000)
    expect(denied.journal.some((entry) => entry.m.startsWith('Accepted password'))).toBe(false)
    expect(
      denied.journal.some((entry) => entry.m.includes('[UFW BLOCK]') && entry.m.includes('SRC=203.0.113.66')),
    ).toBe(true)
    const replaced = run(fresh(), { type: 'threat', kind: 'port-scan', source: '8.8.8.8' })
    expect(replaced.threats.active?.source).toMatch(/^203\.0\.113\.\d+$/)
    const none = reduceSim(initSim(0), { type: 'threat', kind: 'exploit' }, WORLD).sim
    expect(none.threats.active).toBeNull()
  })

  it('release: una versión queda viva sin ops-deploy, con su tarball y la API sirviendo', () => {
    const sim = run(fresh(), { type: 'release', version: 'v1.4.4-hotfix', previous: 'v1.4.2' })
    expect(sim.release).toBe('v1.4.4-hotfix')
    expect(sim.previous).toBe('v1.4.2')
    expect(sim.releases).toContain('/srv/releases/reservas-api-v1.4.4-hotfix.tar.gz')
    expect(sim.units.api.phase).toBe('running')
    expect(status(http(sim, 'ops-pc', request('GET', HEALTH)).outcome)).toBe(200)
    // Una versión que no existe no cambia nada.
    const same = fresh()
    expect(reduceSim(same, { type: 'release', version: 'v9.9.9', previous: null }, WORLD).sim).toBe(same)
  })
})
