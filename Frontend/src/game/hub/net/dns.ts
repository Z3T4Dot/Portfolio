// DNS de la LAN ficticia de Cyber Ops: zona lab.test y direcciones RFC 1918, sin consultar internet.
import type { DnsRecord } from '../state/types'

export const DNS_BUILTINS: readonly DnsRecord[] = [
  { host: 'router.lab.test', address: '10.0.9.1', ttl: 300 },
  { host: 'srv-01.lab.test', address: '10.0.9.10', ttl: 300 },
]

/** Normaliza un registro A del laboratorio; solo acepta nombres lab.test e IPs privadas válidas. */
export function normalizeDnsRecord(record: DnsRecord): DnsRecord | null {
  const host = record.host.trim().toLowerCase().replace(/\.$/, '')
  const address = record.address.trim()
  if (host.length > 253 || !/^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+lab\.test$/.test(host))
    return null
  if (DNS_BUILTINS.some((entry) => entry.host === host)) return null
  if (!Number.isInteger(record.ttl) || record.ttl < 30 || record.ttl > 86400) return null
  const octets = address.split('.')
  if (octets.length !== 4 || octets.some((octet) => !/^(0|[1-9]\d{0,2})$/.test(octet) || Number(octet) > 255))
    return null
  const a = Number(octets[0])
  const b = Number(octets[1])
  const privateAddress = a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168)
  if (!privateAddress) return null
  return { host, address, ttl: record.ttl }
}

/** Resuelve primero la zona fija del router y después los registros configurados por el jugador. */
export function resolveDns(host: string, records: readonly DnsRecord[] = []): DnsRecord | null {
  const name = host.trim().toLowerCase().replace(/\.$/, '')
  const query = name.includes('.') ? name : `${name}.lab.test`
  return DNS_BUILTINS.find((record) => record.host === query) ?? records.find((record) => record.host === query) ?? null
}
