// Contrato de la ronda 5 §1–§3: el ARRANQUE de srv-01 (estado inicial y recién instalado). Es la parte
// LIGERA del motor: solo depende de catalog, draft, units, ufw y threats (NO de jobs, http ni attacks).
// Así el store puede crear el estado inicial y derivar el instalado sin arrastrar el motor pesado al
// chunk principal de la ruta (el motor completo, reduceSim, se carga aparte: sim/engine.ts).
import {
  DEFAULT_SEED,
  DISK_BASE,
  INITIAL_DUMPS,
  LOAD_BASE,
  RELEASES_DIR,
  RESERVATIONS_AT_START,
  START_ORDER,
  tarballOf,
  UNIT_DEFS,
  VERSIONS,
} from './catalog'
import { log, rand, sd, seal, toDraft } from './draft'
import { initialThreats } from './threats'
import type { ServerSim, UnitId, UnitState } from './types'
import { initUnit } from './units'
import { initialUfw } from './ufw'

const pcSide = (): ServerSim['pc'] => ({ knownHost: false, lastContact: null, shipped: 0, shippedAt: null })

function units(now: number, pid: number): Record<UnitId, UnitState> {
  return {
    db: initUnit('db', now, pid + 3),
    cache: initUnit('cache', now, pid + 11),
    api: initUnit('api', now, pid + 24),
    web: initUnit('web', now, pid + 40),
  }
}

/** srv-01 sin sistema (o instalándose): no hay nada que contestar. */
export function initSim(now = 0, seed = DEFAULT_SEED): ServerSim {
  const base = units(now, 700)
  const off = Object.fromEntries(
    START_ORDER.map((u) => [u, { ...base[u], phase: 'dead', pid: 0 } satisfies UnitState]),
  ) as Record<UnitId, UnitState>
  return {
    now,
    host: 'none',
    boot: 0,
    bootAt: now,
    units: off,
    release: VERSIONS.backup,
    previous: null,
    releases: [],
    db: { schema: 'v1', reservations: RESERVATIONS_AT_START },
    dumps: [],
    load: 0,
    journal: [],
    seq: 0,
    access: [],
    traffic: [],
    jobs: [],
    nextJob: 1,
    nextPid: 700,
    rng: seed | 0,
    pc: pcSide(),
    ufw: initialUfw(true),
    threats: { next: now + 3_600_000, active: null, count: 0, last: null },
    damage: null,
    disk: DISK_BASE,
  }
}

/**
 * srv-01 recién instalado (setup-done): encendido, las cuatro unidades corriendo, v1.4.2 desplegada, los
 * respaldos nocturnos y un journal con el arranque. Conserva el tiempo, el RNG y los trabajos del PC.
 */
export function installedSim(prev: ServerSim, hostname: string, firewall = true): ServerSim {
  const now = prev.now
  const fresh: ServerSim = {
    ...initSim(now, prev.rng),
    host: 'up',
    boot: prev.boot + 1,
    bootAt: now,
    units: units(now, 700),
    releases: [`${RELEASES_DIR}/${tarballOf(VERSIONS.backup)}`],
    dumps: INITIAL_DUMPS,
    load: LOAD_BASE,
    traffic: prev.traffic,
    jobs: prev.jobs.filter((job) => job.host === 'ops-pc'),
    nextJob: prev.nextJob,
    nextPid: 760,
    seq: prev.seq,
    ufw: initialUfw(firewall),
    disk: DISK_BASE,
  }
  const d = toDraft(fresh, { hostname, online: false, firewall, sshKeys: true })
  d.threats = initialThreats(now, rand(d))
  log(
    d,
    { id: 'kernel', m: 'Linux version 6.8.0-45-generic (builder@opsserver) #45-OpsServer SMP PREEMPT_DYNAMIC' },
    { id: 'systemd', pid: 1, m: 'systemd 255.4-1opsserver1 running in system mode' },
    { id: 'systemd', pid: 1, m: `Hostname set to <${hostname}>.` },
  )
  for (const u of START_ORDER) {
    const def = UNIT_DEFS[u]
    log(d, sd(u, `Starting ${def.unit} - ${def.description}...`), sd(u, `Started ${def.unit} - ${def.description}.`))
  }
  log(d, { id: 'systemd', pid: 1, m: 'Reached target multi-user.target - Multi-User System.' })
  return seal(d)
}

/** ¿Algo corre o está programado en srv-01? (sin tirar del motor pesado: lo usa el reloj del hub). */
export function simBusy(sim: ServerSim): boolean {
  if (sim.jobs.some((job) => !job.done)) return true
  if (sim.host === 'up' && sim.threats.active !== null) return true
  return START_ORDER.some((u) => {
    const unit = sim.units[u]
    return unit.timer !== null || (unit.hung && unit.phase === 'running' && unit.procWatchdog > 0)
  })
}
