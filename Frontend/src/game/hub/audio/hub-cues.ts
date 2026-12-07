// Dirección del hub de 2026-10-19 (sonido de la página; reemplaza a 09 G12): qué suena cuando cambia
// el estado del hub. Puro: compara dos snapshots y devuelve la señal y el ambiente que tocan.
// - Servidor caído: error y la alarma de fondo. Reparado: logro y vuelve la sala.
// - Eventos nuevos del servidor: rejected / crashed / deploy-failed → error; restored y deployed
//   (solo el build estable) → logro.
// - Misión terminada, sistema operativo del PC instalado o srv-01 instalado (setup 'ready') → logro.
// - Si en un mismo paso hay error y logro, gana el error (algo salió mal).
// - Nunca repite la historia: si el registro de eventos fue reemplazado (lectura de lo guardado,
//   reset), no suena nada; solo se sincroniza el ambiente.
import { MISSION_IDS } from '../../core/types'
import { VERSIONS } from '../server/engine'
import { isServerReady } from '../state/store'
import type { HubSnapshot, ServerEventId, ServerSnapshot } from '../state/types'
import type { AmbientMode, Cue } from './synth'

/**
 * Una acción del hub agrega pocos eventos (como mucho 4 hoy). Más que esto de una vez no es un paso:
 * es un registro cargado entero.
 */
export const MAX_STEP_EVENTS = 6

const ERROR_EVENTS: ReadonlySet<ServerEventId> = new Set(['rejected', 'crashed', 'deploy-failed'])

type ServerEvent = ServerSnapshot['events'][number]

export const ambientFor = (snapshot: HubSnapshot): AmbientMode => (snapshot.server.status === 'down' ? 'alarm' : 'room')

/**
 * Los eventos agregados entre `prev` y `next`, o `null` si el registro fue reemplazado. El motor del
 * servidor agrega al final conservando las entradas anteriores (`[...antes, ...nuevos]`, recortado a
 * 50), así que se busca la última entrada vista ({id, at}, la misma entrada) y lo nuevo es lo que
 * viene después. Por identidad y no por valor: dos `rejected` en el mismo minuto son dos eventos.
 */
export function freshEvents(prev: readonly ServerEvent[], next: readonly ServerEvent[]): readonly ServerEvent[] | null {
  if (prev === next) return []
  const last = prev.at(-1)
  let fresh = next
  if (last !== undefined) {
    const index = next.lastIndexOf(last)
    if (index === -1) return null
    fresh = next.slice(index + 1)
  }
  return fresh.length <= MAX_STEP_EVENTS ? fresh : null
}

export interface HubSoundStep {
  cue: Extract<Cue, 'success' | 'error'> | null
  /** El ambiente nuevo, o `null` si no cambia. */
  ambient: AmbientMode | null
}

export function hubSoundStep(prev: HubSnapshot, next: HubSnapshot): HubSoundStep {
  const ambient = ambientFor(prev) === ambientFor(next) ? null : ambientFor(next)
  const fresh = freshEvents(prev.server.events, next.server.events)
  if (fresh === null) return { cue: null, ambient }

  const wentDown = prev.server.status !== 'down' && next.server.status === 'down'
  const cameBack = prev.server.status === 'down' && next.server.status !== 'down'
  const error = wentDown || fresh.some((event) => ERROR_EVENTS.has(event.id))
  const success =
    cameBack ||
    fresh.some(
      (event) => event.id === 'restored' || (event.id === 'deployed' && next.server.version === VERSIONS.stable),
    ) ||
    (!prev.os.installed && next.os.installed) ||
    (!isServerReady(prev) && isServerReady(next)) ||
    MISSION_IDS.some((id) => next.missions[id]?.completed === true && prev.missions[id]?.completed !== true)

  return { cue: error ? 'error' : success ? 'success' : null, ambient }
}
