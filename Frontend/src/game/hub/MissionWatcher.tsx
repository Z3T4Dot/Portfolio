// Blueprint 09 §3.4 (misiones dentro del juego, 2026-10-19): la misión en curso se cumple aunque el jugador
// no esté mirando su ventana. Si bloquea al atacante o despliega el arreglo desde la consola del rack, la
// comprobación corre aquí (los mismos motores que la ventana Misión) y el aviso de éxito (MissionToast)
// lo anuncia en la sala. HubPage lo monta solo mientras el escritorio NO está abierto (allí lo hace la
// ventana Misión), así los puntos se suman una sola vez. Chunk aparte: los motores no viajan con la sala.
import { useEffect, useMemo } from 'react'
import { engineFor } from './missions/engines'
import { missionStore } from './missions/store'
import { useMissionRun } from './missions/useMissionRun'
import { useHub } from './state/HubProvider'

export function MissionWatcher() {
  const run = useMissionRun()
  const { snapshot, dispatch } = useHub()
  const engine = run ? engineFor(run.id) : null
  const progress = useMemo(
    () => (engine && run?.phase === 'playing' ? engine.check({ snapshot, run }) : null),
    [engine, run, snapshot],
  )

  useEffect(() => {
    // Se lee el estado del momento (no el de la pintura): una sola suma de puntos por misión.
    if (!engine || !progress?.complete || missionStore.getSnapshot()?.phase !== 'playing') return
    const points = Math.min(engine.reward, progress.points)
    dispatch({ type: 'mission/completed', mission: engine.id, points })
    missionStore.complete({ points, breakdown: progress.breakdown, outcome: 'success' })
  }, [engine, progress, dispatch])

  return null
}
