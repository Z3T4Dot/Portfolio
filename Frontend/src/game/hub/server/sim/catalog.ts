// Contrato de la ronda 5 §1–§3: lo fijo del laboratorio. Máquinas y direcciones (RFC 1918 dentro, RFC
// 5737 afuera, dominios .test y .example, 09 §1.4 regla 4), las cuatro unidades de srv-01 con sus
// tiempos de arranque y parada, las versiones de la API de reservas y lo que trae cada una, los
// respaldos que ya existen y la hora del turno. Todo SIMULADO.
import type { DbSchema, DumpFile, RestartPolicy, UnitConfig, UnitId } from './types'

// --- Red (contrato §1) ---

export const PC_HOST = 'ops-pc'
export const PC_IP = '10.0.9.2'
export const ROUTER_HOST = 'casa-lab'
export const ROUTER_IP = '10.0.9.1'
export const SERVER_HOST = 'srv-01'
export const SERVER_IP = '10.0.9.10'
export const LAB_PREFIX = 24
export const LAB_DOMAIN = 'lab.test'
/** La WAN del router (documentación, RFC 5737) y el DNS de "internet". */
export const WAN_IP = '203.0.113.42'
export const INTERNET_DNS = '198.51.100.53'
/** El usuario administrador de srv-01 (el instalador no pide otro). */
export const SERVER_USER = 'ops'

// --- Tiempo ---

// --- Constantes del modelo (aquí, para que server/engine.ts y el store no tiren del motor pesado). ---

/** 23:47 del turno: la semilla por defecto del RNG (09 G5). */
export const DEFAULT_SEED = 0x2347
/** Carga en reposo (%) y cuánto baja por segundo sin tráfico. */
export const LOAD_BASE = 12
export const LOAD_DECAY_PER_S = 4
/** Fuga del hotfix sin tráfico (MB/s). */
export const IDLE_LEAK_MB_PER_S = 0.5
/** Uso del disco raíz recién instalado (%). */
export const DISK_BASE = 63
/** Carga mínima con el servidor comprometido (el minero del atacante). */
export const MINER_LOAD = 88

/** 23:47:00 UTC del 19 de octubre de 2026: el minuto 0 del turno (09 §1.2, la noche de la Misión 01). */
export const SHIFT_START = Date.UTC(2026, 9, 19, 23, 47, 0)
export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const

const pad = (n: number, width = 2) => String(n).padStart(width, '0')

/** Fecha y hora UTC de un instante simulado. */
export function wall(t: number) {
  const d = new Date(SHIFT_START + Math.floor(t))
  return {
    year: d.getUTCFullYear(),
    month: d.getUTCMonth(),
    day: d.getUTCDate(),
    weekday: d.getUTCDay(),
    h: d.getUTCHours(),
    m: d.getUTCMinutes(),
    s: d.getUTCSeconds(),
    ms: d.getUTCMilliseconds(),
  }
}

/** `Oct 19 23:52:14` (journalctl, syslog). */
export function syslogTime(t: number): string {
  const w = wall(t)
  return `${MONTHS[w.month] ?? 'Oct'} ${pad(w.day)} ${pad(w.h)}:${pad(w.m)}:${pad(w.s)}`
}

/** `23:52:14`. */
export function clockTime(t: number): string {
  const w = wall(t)
  return `${pad(w.h)}:${pad(w.m)}:${pad(w.s)}`
}

/** `Mon 2026-10-19 23:52:14 UTC` (systemctl status, date). */
export function longTime(t: number): string {
  const w = wall(t)
  return `${DAYS[w.weekday] ?? 'Mon'} ${String(w.year)}-${pad(w.month + 1)}-${pad(w.day)} ${pad(w.h)}:${pad(w.m)}:${pad(w.s)} UTC`
}

/** `19/Oct/2026:23:52:14 +0000` (access.log de nginx). */
export function accessTime(t: number): string {
  const w = wall(t)
  return `${pad(w.day)}/${MONTHS[w.month] ?? 'Oct'}/${String(w.year)}:${pad(w.h)}:${pad(w.m)}:${pad(w.s)} +0000`
}

/** `2026-10-19_2352` (nombres de respaldo). */
export function stampName(t: number): string {
  const w = wall(t)
  return `${String(w.year)}-${pad(w.month + 1)}-${pad(w.day)}_${pad(w.h)}${pad(w.m)}`
}

/** "3s", "2min 5s", "1h 4min" (como systemd). */
export function spanText(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000))
  const h = Math.floor(total / 3600)
  const min = Math.floor((total % 3600) / 60)
  const s = total % 60
  if (h > 0) return min > 0 ? `${String(h)}h ${String(min)}min` : `${String(h)}h`
  if (min > 0) return s > 0 ? `${String(min)}min ${String(s)}s` : `${String(min)}min`
  if (total === 0 && ms > 0) return `${String(Math.round(ms))}ms`
  return `${String(s)}s`
}

// --- Unidades (contrato §2) ---

export interface UnitDef {
  readonly id: UnitId
  /** Nombre de la unidad (`nginx.service`). */
  readonly unit: string
  /** Nombre corto (lo que se escribe sin `.service`). */
  readonly name: string
  /** SYSLOG_IDENTIFIER de sus líneas. */
  readonly ident: string
  readonly description: string
  readonly port: number
  readonly bind: string
  /** Proceso (como lo muestran ps y ss). */
  readonly process: string
  readonly user: string
  readonly execStart: string
  readonly type: 'notify' | 'forking' | 'simple'
  readonly startMs: number
  readonly stopMs: number
  /** MB de memoria en reposo. */
  readonly memory: number
  readonly base: UnitConfig
  /** Unidades de las que depende (After=/Wants=). */
  readonly after: readonly string[]
}

/** Lo que systemd usa si la unidad no dice otra cosa. */
export const SYSTEMD_DEFAULTS: UnitConfig = {
  restart: 'no',
  restartSec: 100,
  watchdogSec: 0,
  startLimitBurst: 5,
  startLimitIntervalSec: 10_000,
}

/**
 * La API fija su propio límite de arranques en la unidad (contrato §2: 5 en 10 min; el valor por
 * defecto real de systemd es 10 s y así lo dice `man systemd.unit`).
 */
const API_LIMITS = { startLimitBurst: 5, startLimitIntervalSec: 600_000 }

export const UNIT_DEFS: Readonly<Record<UnitId, UnitDef>> = {
  web: {
    id: 'web',
    unit: 'nginx.service',
    name: 'nginx',
    ident: 'nginx',
    description: 'A high performance web server and a reverse proxy server',
    port: 80,
    bind: '0.0.0.0',
    process: 'nginx',
    user: 'root',
    execStart: '/usr/sbin/nginx -g daemon on; master_process on;',
    type: 'forking',
    startMs: 900,
    stopMs: 400,
    memory: 12,
    base: SYSTEMD_DEFAULTS,
    after: ['network-online.target', 'remote-fs.target', 'nss-lookup.target'],
  },
  api: {
    id: 'api',
    unit: 'reservas-api.service',
    name: 'reservas-api',
    ident: 'reservas-api',
    description: 'Reservas API (simulated reservations service)',
    port: 8080,
    bind: '127.0.0.1',
    process: 'reservas-api',
    user: 'reservas',
    execStart: '/srv/reservas/current/bin/reservas-api --port 8080',
    type: 'notify',
    startMs: 2600,
    stopMs: 700,
    memory: 182,
    base: { ...SYSTEMD_DEFAULTS, ...API_LIMITS },
    after: ['network.target', 'postgresql.service', 'redis-server.service'],
  },
  db: {
    id: 'db',
    unit: 'postgresql.service',
    name: 'postgresql',
    ident: 'postgres',
    description: 'PostgreSQL RDBMS',
    port: 5432,
    bind: '127.0.0.1',
    process: 'postgres',
    user: 'postgres',
    execStart: '/usr/lib/postgresql/16/bin/postgres -D /var/lib/postgresql/16/main',
    type: 'notify',
    startMs: 1400,
    stopMs: 600,
    memory: 96,
    base: SYSTEMD_DEFAULTS,
    after: ['network.target'],
  },
  cache: {
    id: 'cache',
    unit: 'redis-server.service',
    name: 'redis-server',
    ident: 'redis-server',
    description: 'Advanced key-value store',
    port: 6379,
    bind: '127.0.0.1',
    process: 'redis-server',
    user: 'redis',
    execStart: '/usr/bin/redis-server /etc/redis/redis.conf --supervised systemd',
    type: 'notify',
    startMs: 700,
    stopMs: 300,
    memory: 9,
    base: { ...SYSTEMD_DEFAULTS, restart: 'always' },
    after: ['network.target'],
  },
}

/** Orden de arranque (contrato §2): db → cache → api → web. La parada va al revés. */
export const START_ORDER: readonly UnitId[] = ['db', 'cache', 'api', 'web']
export const STOP_ORDER: readonly UnitId[] = ['web', 'api', 'cache', 'db']

/** Busca una unidad por nombre: `nginx`, `nginx.service`, el id corto (`web`) o el proceso. */
export function unitByName(name: string): UnitId | null {
  const clean = name.trim().replace(/\.service$/, '')
  for (const def of Object.values(UNIT_DEFS)) {
    if (clean === def.name || clean === def.id) return def.id
  }
  if (clean === 'postgres' || clean === 'redis' || clean === 'api' || clean === 'reservas') {
    return clean === 'postgres' ? 'db' : clean === 'redis' ? 'cache' : 'api'
  }
  return null
}

export const RESTART_POLICIES: readonly RestartPolicy[] = [
  'no',
  'on-success',
  'on-failure',
  'on-abnormal',
  'on-watchdog',
  'on-abort',
  'always',
]

// --- La API de reservas: versiones (contrato §4.2) ---

export interface Release {
  readonly version: string
  /** Valida la entrada (v1.4.3+): un payload malformado es 400, no una caída. */
  readonly validates: boolean
  /** Pierde memoria con cada petición (el hotfix apurado). */
  readonly leaks: boolean
  /** Esquema que necesita. */
  readonly schema: DbSchema
  /** Su migración deja la base en este esquema (v1.5.0 la cambia). */
  readonly migrates: DbSchema | null
  /** El código nuevo falla su health check (v1.5.0). */
  readonly broken: boolean
  readonly bytes: number
  readonly sha256: string
  readonly note: string
}

export const RELEASES: readonly Release[] = [
  {
    version: 'v1.4.2',
    validates: false,
    leaks: false,
    schema: 'v1',
    migrates: null,
    broken: false,
    bytes: 4_311_408,
    sha256: '9c41f0d2a7b3e85e1d06c2f4ab9370e5f1c88d2b6e4a07f3c91d5e2b8a46f017',
    note: 'current release; no input validation on POST /api/reservations',
  },
  {
    version: 'v1.4.3',
    validates: true,
    leaks: false,
    schema: 'v1',
    migrates: null,
    broken: false,
    bytes: 4_322_816,
    sha256: '3f9a6c2e8d1b47a05e9c3d72b1f6084ae2c5d9b07f13e6a48c2d1b95e7f0a364',
    note: 'validates request bodies (400 instead of a crash)',
  },
  {
    version: 'v1.4.4-hotfix',
    validates: true,
    leaks: true,
    schema: 'v1',
    migrates: null,
    broken: false,
    bytes: 4_330_112,
    sha256: 'b27e05d9c4a1f3e86d20b7c5a9e14f3d8c6b2a0e57d91f4c3b8a6e2d0f17c955',
    note: 'urgent hotfix: faster room search (untested under load)',
  },
  {
    version: 'v1.5.0',
    validates: true,
    leaks: false,
    schema: 'v2',
    migrates: 'v2',
    broken: true,
    bytes: 4_872_504,
    sha256: '61d3e9a8f2c0b5d47e1a9c36f8b2d05e4a7c13f96b0d2e85a4c7f1b39e6d2a08',
    note: 'renames reservations.guest -> guest_name (migration 0042)',
  },
]

/** Las versiones de siempre (compatibles con hub-cues y las vistas que ya las nombran). */
export const VERSIONS = {
  backup: 'v1.4.2',
  stable: 'v1.4.3',
  hotfix: 'v1.4.4-hotfix',
  broken: 'v1.5.0',
} as const

export const releaseOf = (version: string): Release | null => RELEASES.find((r) => r.version === version) ?? null

export const tarballOf = (version: string) => `reservas-api-${version}.tar.gz`

/** `reservas-api-v1.4.3.tar.gz` o una ruta que termine así → `v1.4.3`; `v1.4.3` tal cual. */
export function versionFromName(name: string): string | null {
  const base = name.split('/').pop() ?? name
  const match = /^reservas-api-(v\d+\.\d+\.\d+(?:-hotfix)?)\.tar\.gz$/.exec(base)
  const version = match?.[1] ?? base
  return releaseOf(version) ? version : null
}

/** Megabytes con un decimal, como scp y ls -h ("4.2MB", "4.1M"). */
export const megabytes = (bytes: number) => (bytes / 1_048_576).toFixed(1)

// --- La base de datos y sus respaldos ---

export const RESERVATIONS_AT_START = 1284
export const BACKUP_DIR = '/var/backups/postgres'
export const RELEASES_DIR = '/srv/releases'

/** Los respaldos nocturnos que ya existen (03:00 de hoy y de ayer, antes del turno). */
export const INITIAL_DUMPS: readonly DumpFile[] = [
  {
    name: 'reservas-2026-10-18_0300.dump',
    schema: 'v1',
    reservations: 1211,
    t: -((20 * 60 + 47) * 60_000 + 86_400_000),
  },
  { name: 'reservas-2026-10-19_0300.dump', schema: 'v1', reservations: 1279, t: -(20 * 60 + 47) * 60_000 },
]

/** Tamaño de un respaldo en bytes (crece con las reservas). */
export const dumpBytes = (dump: DumpFile) => 14_200_000 + dump.reservations * 3_100

// --- Archivos del PC (contrato §4.2) ---

/** Los tarballs que el jugador tiene en ~/builds del PC. */
export const PC_BUILDS: readonly string[] = ['v1.4.3', 'v1.4.4-hotfix', 'v1.5.0']
