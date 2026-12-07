// Contrato de la ronda 5 §2 y §4.4: el journal de srv-01 es UNA sola fuente. journalctl lo filtra, el
// archivo /var/log/syslog lo muestra en formato syslog, la app Logs del PC lo recibe por la red (el
// reenvío se corta sin wifi) y el Monitor saca de ahí los eventos recientes. Funciones puras de lectura.
import { accessTime, syslogTime, UNIT_DEFS, unitByName, wall } from './catalog'
import type { AccessEntry, JournalEntry, Priority, ServerSim, UnitId } from './types'

/** `Oct 19 23:52:14 srv-01 systemd[1]: Started …` (journalctl -o short, syslog). */
export function journalLine(entry: JournalEntry, hostname: string): string {
  const who = entry.pid > 0 ? `${entry.id}[${String(entry.pid)}]` : entry.id
  return `${syslogTime(entry.t)} ${hostname} ${who}: ${entry.m}`
}

export const PRIORITY_NAMES = ['emerg', 'alert', 'crit', 'err', 'warning', 'notice', 'info', 'debug'] as const

/** `-p err`, `-p 3`, `-p warning..err`: la prioridad máxima que se muestra, o null si no se entiende. */
export function parsePriority(raw: string): Priority | null {
  const text = raw.split('..').pop()?.trim().toLowerCase() ?? ''
  if (/^[0-7]$/.test(text)) return Number(text) as Priority
  const aliases: Record<string, string> = { error: 'err', warn: 'warning', critical: 'crit', panic: 'emerg' }
  const name = aliases[text] ?? text
  const index = PRIORITY_NAMES.indexOf(name as (typeof PRIORITY_NAMES)[number])
  return index === -1 ? null : (index as Priority)
}

export interface JournalQuery {
  /** `-u`: nombre de unidad (también el identificador, como ops-deploy). */
  readonly unit?: string | null
  /** `-p`: prioridad máxima. */
  readonly priority?: Priority | null
  /** Solo líneas del arranque actual (`-b`). */
  readonly boot?: boolean
  /** `-n`: las últimas N. */
  readonly lines?: number | null
}

/** ¿La entrada es de esa unidad? `-u nginx`, `-u nginx.service`, `-u web`, `-u ops-deploy`. */
export function matchesUnit(entry: JournalEntry, name: string): boolean {
  const unit: UnitId | null = unitByName(name)
  if (unit !== null) return entry.u === unit
  const clean = name.replace(/\.service$/, '')
  return entry.id === clean
}

export function queryJournal(sim: Pick<ServerSim, 'journal' | 'bootAt'>, query: JournalQuery = {}): JournalEntry[] {
  let entries = sim.journal.filter((entry) => {
    if (query.unit && !matchesUnit(entry, query.unit)) return false
    if (query.priority !== undefined && query.priority !== null && entry.p > query.priority) return false
    if (query.boot && entry.t < sim.bootAt) return false
    return true
  })
  if (query.lines !== undefined && query.lines !== null)
    entries = entries.slice(Math.max(0, entries.length - query.lines))
  return entries
}

/** Lo que ya llegó al PC por el reenvío de logs (hasta el cursor `shipped`). */
export const shippedJournal = (sim: Pick<ServerSim, 'journal' | 'pc'>): JournalEntry[] =>
  sim.journal.filter((entry) => entry.n <= sim.pc.shipped)

/** Las líneas de access.log (las tandas de ab se expanden, con un tope). */
export function accessLines(entries: readonly AccessEntry[], max = 2000): string[] {
  const lines: string[] = []
  for (const entry of entries) {
    const line = `${entry.ip} - - [${accessTime(entry.t)}] "${entry.method} ${entry.path} HTTP/1.1" ${String(entry.status)} ${String(entry.bytes)} "-" "${entry.ua}"`
    for (let i = 0; i < entry.count; i += 1) lines.push(line)
  }
  return lines.length > max ? lines.slice(lines.length - max) : lines
}

/** El error.log de nginx: los 502 y 504 que vio (sale del mismo access.log). */
export function nginxErrorLines(entries: readonly AccessEntry[]): string[] {
  return entries
    .filter((entry) => entry.status === 502 || entry.status === 504)
    .map((entry) => {
      const w = wall(entry.t)
      const p = (n: number) => String(n).padStart(2, '0')
      const date = `${String(w.year)}/${p(w.month + 1)}/${p(w.day)} ${p(w.h)}:${p(w.m)}:${p(w.s)}`
      const reason =
        entry.status === 502
          ? 'connect() failed (111: Connection refused) while connecting to upstream'
          : 'upstream timed out (110: Connection timed out) while reading response header from upstream'
      return `${date} [error] 812#812: *${String(entry.t % 997)} ${reason}, client: ${entry.ip}, server: _, request: "${entry.method} ${entry.path} HTTP/1.1", upstream: "http://127.0.0.1:8080${entry.path}"`
    })
}

/** Nombre de unidad para mostrar a partir del id corto. */
export const unitLabel = (u: UnitId) => UNIT_DEFS[u].unit
