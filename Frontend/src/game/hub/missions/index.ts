// Superficie pública de las misiones (09 §3.4, reescrito 2026-10-19). Lo que el integrador monta:
// - MissionApp: la ventana del escritorio (lazy; tira de los motores → de la simulación).
// - MissionToast: el aviso de éxito, para HubPage.
// - missionStore / useMissionRun: el estado de la misión en curso.
// - PLAYABLE_MISSIONS / isPlayable: qué misiones tienen motor (reemplazan a ROUTED_MISSIONS).
export { MissionApp, type MissionAppProps } from './MissionApp'
export { MissionToast, type MissionToastProps } from './MissionToast'
export { missionStore, createMissionStore, createMemoryMissionStore, type MissionStore } from './store'
export { useMissionRun } from './useMissionRun'
export { missionSeed, stageMission } from './sim-adapter'
export { engineFor, MISSION_ENGINES, PLAYABLE_MISSIONS, isPlayable } from './engines'
export type { MissionEngine, MissionRun, MissionProgress } from './types'
