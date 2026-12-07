// Dirección del hub de 2026-10-19 y Blueprint 09 §2 G5 (RNG con semilla), §1.4 regla 4 (solo RFC 1918):
// el wifi de la casa del PJ. TS puro, sin React ni DOM. La clave está escrita en una nota del tablero
// de tareas de la sala; después de instalar el sistema del PC hay que escribirla para conectarse.
// - Una clave por jugador: la genera el store al leer lo guardado (ya en el cliente, nunca en el
//   prerender) con una semilla de crypto.getRandomValues, y se guarda con el resto del estado.
// - Memorable y solo ASCII: dos palabras cortas y cuatro dígitos ("noche-rack-4721").
// - Todo simulado: no hay ninguna red real detrás.
import { rngInt } from '../../core/rng'
import type { WifiState } from '../state/types'

/** La red de la casa; el PC queda en la red del laboratorio (10.0.9.0/24). */
export const WIFI_SSID = 'casa-lab'
export const PC_IP = '10.0.9.2'
export const PC_PREFIX = 24

const FIRST = ['noche', 'luna', 'faro', 'nube', 'brisa', 'lago', 'pino', 'roca'] as const
const SECOND = ['rack', 'cable', 'nodo', 'disco', 'puerto', 'antena', 'fibra', 'modem'] as const

/** Forma de toda clave generada (la validación de lo guardado la usa). */
export const PASSWORD_PATTERN = /^[a-z]+-[a-z]+-\d{4}$/
const SSID_MAX = 32

/** La red de la casa con la clave que sale de `seed` (misma semilla, misma clave). Desconectada. */
export function createWifi(seed: number): WifiState {
  const [a, s1] = rngInt(seed | 0, FIRST.length)
  const [b, s2] = rngInt(s1, SECOND.length)
  const [n] = rngInt(s2, 9000)
  const password = `${FIRST[a] ?? FIRST[0]}-${SECOND[b] ?? SECOND[0]}-${String(1000 + n)}`
  return { ssid: WIFI_SSID, password, connected: false, failures: 0 }
}

/** Semilla de 32 bits para la clave (navegador). Sin crypto (muy raro), la hora: no es un reducer. */
export function randomSeed(): number {
  try {
    const value = new Uint32Array(1)
    crypto.getRandomValues(value)
    return (value[0] ?? 0) | 0
  } catch {
    return Date.now() | 0
  }
}

/** ¿Es la clave? Exacta, sin los espacios de los bordes. Sin clave todavía, nada coincide. */
export const passwordMatches = (wifi: WifiState | undefined, input: string): boolean =>
  wifi !== undefined && wifi.password !== '' && input.trim() === wifi.password

/** Un WifiState guardado, copiado limpio, o null si no cumple. */
export function toWifi(value: unknown): WifiState | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null
  const { ssid, password, connected, failures } = value as Record<string, unknown>
  if (typeof ssid !== 'string' || ssid === '' || ssid.length > SSID_MAX) return null
  if (typeof password !== 'string' || !PASSWORD_PATTERN.test(password)) return null
  if (typeof connected !== 'boolean') return null
  if (typeof failures !== 'number' || !Number.isSafeInteger(failures) || failures < 0) return null
  return { ssid, password, connected, failures }
}

/** Intensidad de la señal, de 0 a SIGNAL_MAX barras. */
export const SIGNAL_MAX = 4

export interface WifiNetwork {
  readonly ssid: string
  readonly signal: number
  /** 'home' = la de la casa; las otras son ambientación: no se puede entrar. */
  readonly kind: 'home' | 'locked' | 'out-of-range'
}

/** Lo que ve el PC al buscar redes: la de la casa y dos vecinas (ambientación). */
export const NETWORKS: readonly WifiNetwork[] = [
  { ssid: WIFI_SSID, signal: 3, kind: 'home' },
  { ssid: 'vecino-5G', signal: 1, kind: 'locked' },
  { ssid: 'cafe-invitados', signal: 0, kind: 'out-of-range' },
]
