// Blueprint 09 G10 (ES y EN lado a lado) y G11 (nombres de red y de interfaz son sistema: no se
// traducen), dirección del hub de 2026-10-19: textos de la app Wifi del escritorio. Ningún texto lleva
// la clave: todos dicen dónde está (la nota del tablero de tareas de la sala). Todo simulado (§1.4).
import type { L10n } from '../../core/types'

/** Rellena `{clave}` en un texto ya traducido; una clave sin valor queda a la vista. */
export function fill(text: string, values: Readonly<Record<string, string | number>>): string {
  return text.replace(/\{(\w+)\}/g, (match, key: string) => {
    const value = values[key]
    return value === undefined ? match : String(value)
  })
}

export const wifiCopy = {
  /** Título de la ventana (para quien la monta en el escritorio). */
  title: { es: 'Wifi', en: 'Wifi' },
  simulated: { es: 'simulado', en: 'simulated' },
  networks: { es: 'Redes disponibles', en: 'Available networks' },
  signal: { es: 'Señal: {n} de {max}', en: 'Signal: {n} of {max}' },
  home: { es: 'Protegida · tu red', en: 'Protected · your network' },
  homeConnected: { es: 'Conectada', en: 'Connected' },
  locked: { es: 'Protegida · no es tu red', en: 'Protected · not your network' },
  outOfRange: { es: 'Fuera de alcance', en: 'Out of range' },
  password: { es: 'Clave de {ssid}', en: '{ssid} password' },
  passwordHint: {
    es: 'Escríbela tal cual: minúsculas, guiones y números.',
    en: 'Type it exactly: lowercase letters, hyphens and numbers.',
  },
  show: { es: 'Mostrar', en: 'Show' },
  connect: { es: 'Conectar', en: 'Connect' },
  wrong: {
    es: 'Clave incorrecta. Está escrita en el tablero de tareas de la sala.',
    en: "Wrong password. It's written on the room's task board.",
  },
  failures: { es: 'Intentos fallidos: {n}.', en: 'Failed attempts: {n}.' },
  connected: { es: 'Conectado a {ssid} · {ip}', en: 'Connected to {ssid} · {ip}' },
  connectedNote: {
    es: 'Tu PC ya está en la red del laboratorio: llega a srv-01 (10.0.9.10).',
    en: 'Your PC is now on the lab network: it can reach srv-01 (10.0.9.10).',
  },
  forget: { es: 'Olvidar la red', en: 'Forget network' },
} satisfies Record<string, L10n>
