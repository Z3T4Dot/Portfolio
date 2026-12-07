// Owner (2026-10-19, vía el integrador): defender srv-01 desde la consola. El firewall es ufw, como en
// Ubuntu: activo, el tráfico entrante se niega salvo lo que permiten sus reglas; las reglas se leen en
// orden y gana la primera que coincide (origen y puerto). `limit` permite pero corta a un origen que
// abre más de 6 conexiones en 30 s (frena la fuerza bruta de ssh). El perfil de instalación decide solo
// el estado inicial (activo con 22/80/443, o inactivo). Puro: el motor y la consola lo comparten.
import type { Ufw, UfwRule } from './types'

/** Lo que dejó el instalador: activo con 22, 80 y 443 abiertos, o inactivo y sin reglas. */
export const initialUfw = (firewall: boolean): Ufw =>
  firewall
    ? {
        enabled: true,
        rules: [
          { action: 'allow', port: 22, from: null },
          { action: 'allow', port: 80, from: null },
          { action: 'allow', port: 443, from: null },
        ],
      }
    : { enabled: false, rules: [] }

const toInt = (ip: string): number | null => {
  const parts = ip.split('.')
  if (parts.length !== 4 || parts.some((part) => !/^\d{1,3}$/.test(part) || Number(part) > 255)) return null
  return parts.reduce((acc, part) => acc * 256 + Number(part), 0)
}

/** ¿`ip` está en `cidr` (o es esa IP)? */
export function inCidr(ip: string, cidr: string): boolean {
  const [base = '', bitsText] = cidr.split('/')
  const bits = bitsText === undefined ? 32 : Number(bitsText)
  const a = toInt(ip)
  const b = toInt(base)
  if (a === null || b === null || !Number.isInteger(bits) || bits < 0 || bits > 32) return false
  if (bits === 0) return true
  const size = 2 ** (32 - bits)
  return Math.floor(a / size) === Math.floor(b / size)
}

/** ¿Es una IP o red válida para una regla? */
export const isSource = (text: string): boolean => {
  const [ip = '', bits] = text.split('/')
  return toInt(ip) !== null && (bits === undefined || (/^\d{1,2}$/.test(bits) && Number(bits) <= 32))
}

export type UfwVerdict = 'allow' | 'limit' | 'deny'

/** Qué hace ufw con una conexión entrante desde `src` al puerto `port`. */
export function ufwVerdict(ufw: Ufw, src: string, port: number): UfwVerdict {
  if (!ufw.enabled) return 'allow'
  for (const rule of ufw.rules) {
    if (rule.port !== null && rule.port !== port) continue
    if (rule.from !== null && !inCidr(src, rule.from)) continue
    return rule.action
  }
  return 'deny'
}

/** `22/tcp`, `Anywhere`, `203.0.113.0/24`… como lo imprime `ufw status` (`numbered` dice "ALLOW IN"). */
export function ruleText(rule: UfwRule, numbered = false): { to: string; action: string; from: string } {
  const action = rule.action.toUpperCase()
  return {
    to: rule.port === null ? 'Anywhere' : `${String(rule.port)}/tcp`,
    action: numbered ? `${action} IN` : action,
    from: rule.from ?? 'Anywhere',
  }
}

/** La salida de `ufw status` (con `numbered`, cada regla lleva su número). */
export function ufwStatus(ufw: Ufw, numbered: boolean, verbose: boolean): string[] {
  if (!ufw.enabled) return ['Status: inactive']
  const lines = ['Status: active']
  if (verbose)
    lines.push(
      'Logging: on (low)',
      'Default: deny (incoming), allow (outgoing), disabled (routed)',
      'New profiles: skip',
    )
  lines.push('')
  if (ufw.rules.length === 0) return lines
  lines.push(
    `${numbered ? '     ' : ''}To                         Action      From`,
    `${numbered ? '     ' : ''}--                         ------      ----`,
  )
  ufw.rules.forEach((rule, i) => {
    const text = ruleText(rule, numbered)
    const prefix = numbered ? `[${String(i + 1).padStart(2)}] ` : ''
    lines.push(`${prefix}${text.to.padEnd(27)}${text.action.padEnd(12)}${text.from}`)
  })
  return lines
}

/** Agrega una regla (sin repetir una igual). Devuelve el ufw nuevo y si ya existía. */
export function addRule(ufw: Ufw, rule: UfwRule): { ufw: Ufw; existed: boolean } {
  const existed = ufw.rules.some((r) => r.action === rule.action && r.port === rule.port && r.from === rule.from)
  if (existed) return { ufw, existed }
  // Como ufw, las reglas "deny from" de un origen van antes que los "allow" generales.
  const rules = rule.action === 'deny' && rule.from !== null ? [rule, ...ufw.rules] : [...ufw.rules, rule]
  return { ufw: { ...ufw, rules }, existed }
}
