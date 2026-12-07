// Dirección del hub de Cyber Ops (2026-10-19): lo que la sala deriva del estado del hub para dibujarlo y
// decirlo (state/types.ts: el PC y su instalador, el servidor del rack y su propia instalación).
import { isRouted, MISSION_IDS, type MissionId } from '../../core/types'
import type { MissionRecord, ServerSetup, ServerSnapshot, SetupPhase } from '../state/types'

/** El PC del escritorio, como lo recibe la sala. `progress` (0–1) solo mientras corre su instalador. */
export interface PcState {
  installed: boolean
  user: string | null
  progress: number | null
}

/** Sin instalación en el contrato, el servidor se considera listo (como antes). */
export const READY_SETUP: ServerSetup = { phase: 'ready', progress: 1, step: null, profile: null }

export const pcPhase = (pc: PcState): SetupPhase =>
  pc.installed ? 'ready' : pc.progress !== null ? 'installing' : 'none'

/** Porcentaje entero de una fracción 0–1. */
export const pct = (fraction: number) =>
  Number.isFinite(fraction) ? Math.round(Math.min(1, Math.max(0, fraction)) * 100) : 0

/** Un valor 0–100, entero y dentro del rango. */
export const percent = (value: number) => (Number.isFinite(value) ? Math.round(Math.min(100, Math.max(0, value))) : 0)

export const hostOf = (setup: ServerSetup) => setup.profile?.hostname ?? 'srv-01'

/** Alarma, humo y LEDs rojos: solo con el servidor instalado y caído. */
export const alarmOn = (setup: ServerSetup, server: ServerSnapshot) =>
  setup.phase === 'ready' && server.status === 'down'

/** Misiones del hub, como las recibe la sala. */
export type Missions = Readonly<Partial<Record<MissionId, MissionRecord>>>

/** El wifi de la casa, como lo recibe la sala (la nota del tablero y el estado de la red). */
export interface Wifi {
  ssid: string
  password: string
  connected: boolean
}

/**
 * Estado de una misión en el tablero: terminada (verde), empezada (amarillo) o sin terminar (rojo); las
 * que todavía no tienen página se marcan "próximamente".
 */
export type MissionStatus = 'done' | 'started' | 'todo' | 'soon'

export function missionStatus(id: MissionId, record: MissionRecord | undefined): MissionStatus {
  if (record?.completed) return 'done'
  if (record?.started) return 'started'
  return isRouted(id) ? 'todo' : 'soon'
}

export const completedCount = (missions: Missions) => MISSION_IDS.filter((id) => missions[id]?.completed).length
