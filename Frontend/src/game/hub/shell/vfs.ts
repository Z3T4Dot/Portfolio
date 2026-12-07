// Contrato de la ronda 5 §4.1–4.3: el sistema de archivos virtual de las dos máquinas, de solo lectura.
// Los archivos "vivos" (journal/syslog, access.log, releases, respaldos, drop-ins) salen de la
// simulación; los fijos (README, payloads, builds, unidades) están aquí. `ls` y `cat` y las tuberías
// leen de aquí. Todo simulado: no hay disco real.
import {
  BACKUP_DIR,
  dumpBytes,
  megabytes,
  PC_BUILDS,
  RELEASES_DIR,
  releaseOf,
  SERVER_USER,
  tarballOf,
} from '../server/sim/catalog'
import { accessLines, journalLine, nginxErrorLines } from '../server/sim/journal'
import type { JournalEntry, ServerSim, UnitId } from '../server/sim/types'
import { OVERRIDE_PATH, unitFileText } from '../server/sim/units'

export type Machine = 'ops-pc' | 'srv-01'

export interface VfsContext {
  readonly machine: Machine
  readonly sim: ServerSim
  readonly hostname: string
  /** Usuario de la sesión (para ~ y los prompts). */
  readonly user: string
}

export interface DirEntry {
  readonly name: string
  readonly dir: boolean
  /** Bytes (para `ls -l`/`-h`). */
  readonly size: number
}

/** Los cuerpos de ejemplo del PC (~/payloads), que el jugador puede `cat` y mandar con curl -d @. */
export const PC_PAYLOADS: Readonly<Record<string, string>> = {
  'valid.json': '{"room":12,"nights":2,"guest":"A. Pérez"}\n',
  'malformed.json': '{"room":12,"nights":2,}\n',
  'wrong-types.json': '{"room":"doce","nights":"two","guest":""}\n',
  'sqli.json': '{"room":"12\'; DROP TABLE reservations;--","nights":1,"guest":"x"}\n',
}

const PC_README = `OpsOS — primeros pasos (simulado)

Tu PC (ops-pc) y tu servidor del rack (srv-01) son dos máquinas distintas.
El PC no tiene red hasta conectar el wifi: la clave está en el tablero de la sala.

  nmcli device wifi connect casa-lab password <clave>   # conecta el wifi
  ping -c 4 srv-01                                       # ¿responde el servidor?
  curl http://10.0.9.10/api/health                       # ¿funciona la API?
  ssh ops@10.0.9.10                                       # entra al servidor (consola)

Carpetas:
  ~/builds/     releases de la API para desplegar (scp + ops-deploy en el servidor)
  ~/payloads/   cuerpos JSON de ejemplo para probar la API (curl -d @payloads/valid.json ...)

La guía completa está en el navegador: file:///usr/share/doc/opsos/index.html
Todo es simulado: nada se instala, sube ni ejecuta de verdad.
`

const SRV_MOTD = (host: string) => `OpsServer 1.0 (simulated) — ${host}
  eth0: 10.0.9.10/24   gateway 10.0.9.1   (cable al router, independiente del wifi del PC)
  Aquí corren nginx, reservas-api, postgresql y redis-server.
  sudo sin contraseña para ops en este laboratorio (NOPASSWD), para no inventar una clave.
  help lista los comandos · man <cmd> explica uno · la guía está en el navegador del PC.
`

/** auth.log: lo que el journal tiene de sshd, sudo, logind y las cuentas (sesiones, contraseñas fallidas, useradd). */
export const AUTH_IDS: ReadonlySet<string> = new Set(['sshd', 'sudo', 'systemd-logind', 'useradd', 'usermod', 'passwd'])

export const isAuthEntry = (entry: JournalEntry): boolean => AUTH_IDS.has(entry.id)

/** ~/.ssh/config del PC: el usuario de srv-01 es ops (por eso `ssh srv-01` basta). */
const SSH_CONFIG = `Host srv-01 10.0.9.10
    HostName 10.0.9.10
    User ops
    IdentityFile ~/.ssh/id_ed25519
`

const home = (ctx: VfsContext) => (ctx.machine === 'ops-pc' ? `/home/${ctx.user}` : `/home/${SERVER_USER}`)

/** Normaliza una ruta: ~ → home, relativa → bajo home, resuelve . y .. */
export function resolvePath(ctx: VfsContext, raw: string, cwd: string): string {
  let path = raw.trim()
  if (path === '' || path === '~') return home(ctx)
  if (path.startsWith('~/')) path = `${home(ctx)}/${path.slice(2)}`
  if (!path.startsWith('/')) path = `${cwd}/${path}`
  const parts: string[] = []
  for (const part of path.split('/')) {
    if (part === '' || part === '.') continue
    if (part === '..') parts.pop()
    else parts.push(part)
  }
  return `/${parts.join('/')}`
}

// --- srv-01 ---

const UNIT_PATHS: Readonly<Record<string, UnitId>> = {
  '/etc/systemd/system/reservas-api.service': 'api',
  '/usr/lib/systemd/system/nginx.service': 'web',
  '/usr/lib/systemd/system/postgresql.service': 'db',
  '/usr/lib/systemd/system/redis-server.service': 'cache',
}

const UNITS: readonly UnitId[] = ['web', 'api', 'db', 'cache']

function srvFile(ctx: VfsContext, path: string): string[] | null {
  const { sim } = ctx
  if (path === '/var/log/syslog') return sim.journal.map((entry) => journalLine(entry, ctx.hostname))
  if (path === '/var/log/auth.log')
    return sim.journal.filter(isAuthEntry).map((entry) => journalLine(entry, ctx.hostname))
  if (path === '/var/log/nginx/access.log') return accessLines(sim.access)
  if (path === '/var/log/nginx/error.log') return nginxErrorLines(sim.access)
  if (path === '/etc/motd') return SRV_MOTD(ctx.hostname).split('\n')
  if (path === `${home(ctx)}/README` || path === `${home(ctx)}/README.txt`) {
    return ['srv-01 is operated from this console. Type help, or read the guide in the PC browser.']
  }
  const unit = UNIT_PATHS[path]
  if (unit) return unitFileText(unit).split('\n')
  for (const id of UNITS) {
    if (path === OVERRIDE_PATH(id)) {
      const dropIn = sim.units[id].dropIn
      return dropIn === null ? null : dropIn.split('\n')
    }
  }
  const release = sim.releases.find((candidate) => candidate === path)
  if (release) return [`(binary release tarball, ${megabytes(releaseOf(versionOfTarball(path))?.bytes ?? 0)} MB)`]
  const dump = sim.dumps.find((candidate) => `${BACKUP_DIR}/${candidate.name}` === path)
  if (dump) return [`(PostgreSQL custom-format dump, schema ${dump.schema}, ${String(dump.reservations)} reservations)`]
  return null
}

const versionOfTarball = (path: string): string => /reservas-api-(v[\d.]+(?:-hotfix)?)\.tar\.gz$/.exec(path)?.[1] ?? ''

function srvDir(ctx: VfsContext, path: string): DirEntry[] | null {
  const { sim } = ctx
  const dir = (name: string): DirEntry => ({ name, dir: true, size: 4096 })
  const file = (name: string, size: number): DirEntry => ({ name, dir: false, size })
  switch (path) {
    case home(ctx):
      return [dir('.'), dir('..'), file('README.txt', 64)]
    case '/':
      return ['etc', 'home', 'srv', 'usr', 'var'].map(dir)
    case '/var':
      return [dir('.'), dir('..'), dir('backups'), dir('log')]
    case '/var/log':
      return [
        dir('.'),
        dir('..'),
        file('auth.log', sim.journal.filter(isAuthEntry).length * 110),
        dir('nginx'),
        file('syslog', sim.journal.length * 120),
      ]
    case '/var/log/nginx':
      return [
        dir('.'),
        dir('..'),
        file('access.log', accessLines(sim.access).length * 110),
        file('error.log', nginxErrorLines(sim.access).length * 180),
      ]
    case '/etc/systemd/system':
      return [
        dir('.'),
        dir('..'),
        file('reservas-api.service', 420),
        ...UNITS.filter((id) => sim.units[id].dropIn !== null).map((id) => dir(`${unitFileName(id)}.d`)),
      ]
    case RELEASES_DIR:
      return [
        dir('.'),
        dir('..'),
        ...sim.releases.map((p) => file(p.split('/').pop() ?? p, releaseOf(versionOfTarball(p))?.bytes ?? 0)),
      ]
    case BACKUP_DIR:
      return [dir('.'), dir('..'), ...sim.dumps.map((d) => file(d.name, dumpBytes(d)))]
    default: {
      for (const id of UNITS) {
        if (path === `/etc/systemd/system/${unitFileName(id)}.d`) {
          const dropIn = sim.units[id].dropIn
          return dropIn === null ? [dir('.'), dir('..')] : [dir('.'), dir('..'), file('override.conf', dropIn.length)]
        }
      }
      return null
    }
  }
}

const unitFileName = (id: UnitId): string =>
  ({ web: 'nginx.service', api: 'reservas-api.service', db: 'postgresql.service', cache: 'redis-server.service' })[id]

// --- PC ---

function pcFile(ctx: VfsContext, path: string): string[] | null {
  const h = home(ctx)
  if (path === `${h}/README.txt`) return PC_README.split('\n')
  if (path === `${h}/.ssh/config`) return SSH_CONFIG.replace(/\n$/, '').split('\n')
  if (path === `${h}/.ssh/known_hosts`)
    return ctx.sim.pc.knownHost
      ? ['10.0.9.10 ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIK3Yq0bW1sC8pV9xF2nL7mR4tH6jD5gA0eZ1uQ8iO3wE']
      : null
  if (path === `${h}/.ssh/id_ed25519.pub`)
    return ['ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIGp7Qm2xL0wq9cR4tY8uV3nB5zK1sD6fH2jW0eA7iO4p ops-pc']
  if (path.startsWith(`${h}/payloads/`)) {
    const body = PC_PAYLOADS[path.slice(`${h}/payloads/`.length)]
    return body === undefined ? null : body.replace(/\n$/, '').split('\n')
  }
  if (path.startsWith(`${h}/builds/`)) {
    const version = versionOfTarball(path)
    return version ? [`(release tarball for ${version}, simulated)`] : null
  }
  return null
}

function pcDir(ctx: VfsContext, path: string): DirEntry[] | null {
  const h = home(ctx)
  const dir = (name: string): DirEntry => ({ name, dir: true, size: 4096 })
  const file = (name: string, size: number): DirEntry => ({ name, dir: false, size })
  switch (path) {
    case h:
      return [dir('.'), dir('..'), dir('.ssh'), dir('builds'), dir('payloads'), file('README.txt', PC_README.length)]
    case `${h}/.ssh`:
      return [
        dir('.'),
        dir('..'),
        file('config', SSH_CONFIG.length),
        file('id_ed25519.pub', 92),
        ...(ctx.sim.pc.knownHost ? [file('known_hosts', 142)] : []),
      ]
    case '/':
      return ['home', 'usr'].map(dir)
    case `${h}/builds`:
      return [dir('.'), dir('..'), ...PC_BUILDS.map((v) => file(tarballOf(v), releaseOf(v)?.bytes ?? 0))]
    case `${h}/payloads`:
      return [dir('.'), dir('..'), ...Object.entries(PC_PAYLOADS).map(([name, body]) => file(name, body.length))]
    default:
      return null
  }
}

/** Contenido de un archivo (líneas), o null si no existe / es un directorio. */
export function readFile(ctx: VfsContext, path: string): string[] | null {
  return ctx.machine === 'srv-01' ? srvFile(ctx, path) : pcFile(ctx, path)
}

/** Entradas de un directorio, o null si no existe / es un archivo. */
export function listDir(ctx: VfsContext, path: string): DirEntry[] | null {
  return ctx.machine === 'srv-01' ? srvDir(ctx, path) : pcDir(ctx, path)
}

export const isDir = (ctx: VfsContext, path: string): boolean => listDir(ctx, path) !== null

/** Rutas para completar con Tab bajo un directorio (nombres + '/' en los directorios). */
export function completePath(ctx: VfsContext, cwd: string, prefix: string): string[] {
  const slash = prefix.lastIndexOf('/')
  const dirPart = slash === -1 ? '.' : prefix.slice(0, slash + 1) || '/'
  const namePart = slash === -1 ? prefix : prefix.slice(slash + 1)
  const entries = listDir(ctx, resolvePath(ctx, dirPart, cwd))
  if (!entries) return []
  return entries
    .filter((entry) => entry.name !== '.' && entry.name !== '..' && entry.name.startsWith(namePart))
    .map((entry) => `${dirPart === '.' ? '' : dirPart}${entry.name}${entry.dir ? '/' : ''}`)
}
