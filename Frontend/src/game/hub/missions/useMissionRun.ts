// Hook sobre el store de misiones (useSyncExternalStore, SSR-safe como el hub). Devuelve el run actual
// (o null) y carga lo guardado una sola vez en un efecto, ya en el cliente (09 §4.6).
import { useEffect, useSyncExternalStore } from 'react'
import { missionStore } from './store'
import type { MissionRun } from './types'

export function useMissionRun(): MissionRun | null {
  const run = useSyncExternalStore(missionStore.subscribe, missionStore.getSnapshot, missionStore.getServerSnapshot)
  useEffect(() => {
    missionStore.load()
  }, [])
  return run
}
