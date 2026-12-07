// Blueprint 09 §9 (reescrito 2026-10-19): el estado de una misión en curso vive en SU PROPIO store
// persistido (localStorage `cyber-ops.mission`), separado del store del hub (`cyber-ops.hub`): así las
// misiones no tocan state/. Un solo run a la vez. SSR-safe como el store del hub: `getServerSnapshot`
// devuelve null (el prerender no tiene estado de misión) y lo guardado se lee en un efecto (load()).
import { createSafeStorage, safeLocal, type SafeStorage } from '../../../lib/storage'
import { MISSION_IDS, type MissionId } from '../../core/types'
import type { BreakdownEntry, MissionAnswers, MissionPhase, MissionRun } from './types'

export const MISSION_STORAGE_KEY = 'cyber-ops.mission'
export const MISSION_STORAGE_VERSION = 1

const PHASES: readonly MissionPhase[] = ['briefing', 'playing', 'debrief']

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
const isMissionId = (value: unknown): value is MissionId =>
  typeof value === 'string' && (MISSION_IDS as readonly string[]).includes(value)
const isStringArray = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((item) => typeof item === 'string')

/** Valida un run guardado (datos escritos por el visitante o de otra versión); null si no cumple. */
export function parseRun(raw: string): MissionRun | null {
  let data: unknown
  try {
    data = JSON.parse(raw)
  } catch {
    return null
  }
  if (!isRecord(data) || data.v !== MISSION_STORAGE_VERSION) return null
  const run = data.run
  if (run === null) return null
  if (!isRecord(run)) return null
  if (!isMissionId(run.id)) return null
  if (typeof run.phase !== 'string' || !PHASES.includes(run.phase as MissionPhase)) return null
  if (typeof run.seed !== 'number' || !Number.isFinite(run.seed)) return null
  if (typeof run.startedAt !== 'number' || !Number.isFinite(run.startedAt)) return null
  if (!isRecord(run.answers)) return null
  const answers: Record<string, readonly string[]> = {}
  for (const [key, value] of Object.entries(run.answers)) {
    if (!isStringArray(value)) return null
    answers[key] = value
  }
  if (!isStringArray(run.hintsUsed)) return null
  const base: MissionRun = {
    id: run.id,
    phase: run.phase as MissionPhase,
    seed: run.seed,
    startedAt: run.startedAt,
    answers,
    hintsUsed: run.hintsUsed,
  }
  if (isRecord(run.result) && typeof run.result.points === 'number' && Array.isArray(run.result.breakdown)) {
    const breakdown: BreakdownEntry[] = []
    let ok = true
    for (const entry of run.result.breakdown as unknown[]) {
      if (
        !isRecord(entry) ||
        typeof entry.id !== 'string' ||
        typeof entry.points !== 'number' ||
        !isRecord(entry.label) ||
        typeof entry.label.es !== 'string' ||
        typeof entry.label.en !== 'string'
      ) {
        ok = false
        break
      }
      breakdown.push({ id: entry.id, label: { es: entry.label.es, en: entry.label.en }, points: entry.points })
    }
    const outcome = run.result.outcome === 'success' ? 'success' : 'partial'
    if (ok) return { ...base, result: { points: run.result.points, breakdown, outcome } }
  }
  return base
}

// Propiedades función (no métodos) para que useSyncExternalStore pueda recibir getSnapshot/subscribe sin
// disparar unbound-method (igual que HubStoreHandle).
export interface MissionStore {
  getSnapshot: () => MissionRun | null
  getServerSnapshot: () => null
  subscribe: (listener: () => void) => () => void
  /** Empieza (o reemplaza) una misión en fase briefing. */
  open: (id: MissionId, seed: number) => void
  /** Pasa a playing y fija el instante de montaje (sim.now). */
  begin: (startedAt: number) => void
  setPhase: (phase: MissionPhase) => void
  answer: (objectiveId: string, values: readonly string[]) => void
  openHint: (objectiveId: string) => void
  complete: (result: NonNullable<MissionRun['result']>) => void
  /** Deja la misión (vuelve a null; el tablero ya la marcó empezada en el hub). */
  abandon: () => void
  /** Lee lo guardado una vez (en un efecto, ya en el cliente). */
  load: () => void
}

export function createMissionStore(storage: SafeStorage = safeLocal): MissionStore {
  let run: MissionRun | null = null
  let loaded = false
  const listeners = new Set<() => void>()

  const emit = () => {
    for (const listener of [...listeners]) listener()
  }
  const save = () => {
    storage.write(MISSION_STORAGE_KEY, JSON.stringify({ v: MISSION_STORAGE_VERSION, run }))
  }
  const set = (next: MissionRun | null) => {
    run = next
    if (loaded) save()
    emit()
  }

  return {
    getSnapshot: () => run,
    getServerSnapshot: () => null,
    subscribe(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    open(id, seed) {
      set({ id, phase: 'briefing', seed, startedAt: 0, answers: {}, hintsUsed: [] })
    },
    begin(startedAt) {
      if (!run) return
      set({ ...run, phase: 'playing', startedAt })
    },
    setPhase(phase) {
      if (!run || run.phase === phase) return
      set({ ...run, phase })
    },
    answer(objectiveId, values) {
      if (!run) return
      const answers: MissionAnswers = { ...run.answers, [objectiveId]: [...values] }
      set({ ...run, answers })
    },
    openHint(objectiveId) {
      if (!run || run.hintsUsed.includes(objectiveId)) return
      set({ ...run, hintsUsed: [...run.hintsUsed, objectiveId] })
    },
    complete(result) {
      if (!run) return
      set({ ...run, phase: 'debrief', result })
    },
    abandon() {
      if (run === null) return
      set(null)
    },
    load() {
      if (loaded) return
      loaded = true
      const raw = storage.read(MISSION_STORAGE_KEY, (value): value is string => typeof value === 'string')
      const saved = raw === null ? null : parseRun(raw)
      // Un storage vacío no borra un run creado en esta sesión antes de cargar (tests / navegación rápida).
      if (saved !== null && saved !== run) {
        run = saved
        emit()
      }
    },
  }
}

/** Store singleton: lo comparten la ventana Misión y el aviso de éxito (MissionToast). */
export const missionStore = createMissionStore()

/** Store sin persistencia (tests). */
export const createMemoryMissionStore = (): MissionStore => createMissionStore(createSafeStorage(() => undefined))
