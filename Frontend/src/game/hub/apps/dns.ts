// Ampliación de la ronda 5 (DNS del laboratorio): lo puro de la app DNS. Valida lo que se escribe en el
// formulario campo por campo (para decir QUÉ está mal) y consulta un nombre con el MISMO resolvedor que
// nslookup, dig, curl y el Navegador (`resolveName` de server/sim/net.ts sobre `worldOf(snapshot)`), así
// las cuatro vistas siempre coinciden. El registro final pasa por `normalizeDnsRecord` (net/dns.ts), la
// misma regla que aplica el store en `dns/upsert`.
import { DNS_BUILTINS, normalizeDnsRecord, resolveDns } from '../net/dns'
import { resolveName } from '../server/sim/net'
import { worldOf } from '../state/store'
import type { DnsRecord, HubSnapshot } from '../state/types'

export const ZONE = 'lab.test'
/** El router guarda como mucho tantos registros del jugador (el store lo respeta igual). */
export const RECORDS_MAX = 32
export const TTL_MIN = 30
export const TTL_MAX = 86_400

export type FieldError = 'empty' | 'name' | 'reserved' | 'ipv4' | 'private' | 'ttl'

export interface RecordInput {
  readonly host: string
  readonly address: string
  readonly ttl: string
}

export type RecordCheck =
  | { readonly ok: true; readonly record: DnsRecord }
  | {
      readonly ok: false
      readonly errors: Readonly<Partial<Record<keyof RecordInput, FieldError>>>
    }

const LABEL = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/

/** El nombre completo dentro de la zona: "api" → "api.lab.test"; sin espacios ni punto final. */
export const fqdnOf = (raw: string): string => {
  const name = raw.trim().toLowerCase().replace(/\.$/, '')
  return name.includes('.') ? name : `${name}.${ZONE}`
}

/** Una IPv4 bien escrita (cuatro números de 0 a 255, sin ceros a la izquierda). */
export const isIpv4 = (text: string): boolean => {
  const parts = text.split('.')
  return parts.length === 4 && parts.every((part) => /^(0|[1-9]\d{0,2})$/.test(part) && Number(part) <= 255)
}

/** Las direcciones privadas (RFC 1918): las únicas que admite la zona de la casa. */
export function isPrivateIpv4(text: string): boolean {
  if (!isIpv4(text)) return false
  const [a = 0, b = 0] = text.split('.').map(Number)
  return a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168)
}

export const isBuiltin = (host: string): boolean => DNS_BUILTINS.some((record) => record.host === host)

/** Valida el formulario; si todo está bien, el registro normalizado que se guarda. */
export function checkRecord(input: RecordInput): RecordCheck {
  const errors: Partial<Record<keyof RecordInput, FieldError>> = {}
  const raw = input.host.trim()
  const host = fqdnOf(raw)
  if (raw === '') errors.host = 'empty'
  else if (
    !host.endsWith(`.${ZONE}`) ||
    !host
      .slice(0, -ZONE.length - 1)
      .split('.')
      .every((label) => LABEL.test(label))
  )
    errors.host = 'name'
  else if (isBuiltin(host)) errors.host = 'reserved'

  const address = input.address.trim()
  if (!isIpv4(address)) errors.address = 'ipv4'
  else if (!isPrivateIpv4(address)) errors.address = 'private'

  const ttl = Number(input.ttl.trim())
  if (input.ttl.trim() === '' || !Number.isInteger(ttl) || ttl < TTL_MIN || ttl > TTL_MAX) errors.ttl = 'ttl'

  if (Object.keys(errors).length > 0) return { ok: false, errors }
  const record = normalizeDnsRecord({ host, address, ttl })
  // Las mismas reglas que net/dns.ts: si algo se escapó, se marca el nombre.
  return record ? { ok: true, record } : { ok: false, errors: { host: 'name' } }
}

export type Lookup =
  | { readonly found: true; readonly name: string; readonly address: string; readonly ttl: number | null }
  | { readonly found: false; readonly name: string }

/**
 * Lo que contestaría nslookup desde el PC: el resolvedor de la simulación (con la zona, los nombres de la
 * casa y los sitios .example) y, si el nombre es de la zona, su TTL.
 */
export function lookupName(snapshot: HubSnapshot, raw: string): Lookup {
  const name = raw.trim().toLowerCase().replace(/\.$/, '')
  const resolved = resolveName(name, 'ops-pc', worldOf(snapshot))
  if (!resolved) return { found: false, name }
  const zone = name.includes('.') && !name.endsWith(`.${ZONE}`) ? null : resolveDns(name, snapshot.dnsRecords ?? [])
  return { found: true, name: zone?.host ?? name, address: resolved.ip, ttl: zone?.ttl ?? null }
}
