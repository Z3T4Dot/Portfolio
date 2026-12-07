// Dirección del hub de 2026-10-19 (sonido; reemplaza a 09 G12): el estado del hub suena. Va dentro
// de HubProvider y de SoundProvider; sin alguno de los dos no hace nada.
// - Se suscribe directo al store (09 §4.5) en vez de leer useHub(): cada dispatch se compara con el
//   anterior, aunque React junte varios en un solo render, y nada se vuelve a pintar.
// - No repite la historia: la línea base se toma en una microtarea, después de que HubProvider lea lo
//   guardado (su efecto corre después del de los hijos). Montar o recargar con el servidor caído pone
//   la alarma de fondo, sin el error.
import { useEffect } from 'react'
import { useHubStore } from '../state/HubProvider'
import type { HubSnapshot } from '../state/types'
import { ambientFor, hubSoundStep } from './hub-cues'
import { useSoundControls } from './SoundProvider'

export function useHubSounds(): void {
  const store = useHubStore()
  const controls = useSoundControls()

  useEffect(() => {
    if (!store || !controls) return undefined
    let prev: HubSnapshot | null = null
    let active = true

    const unsubscribe = store.subscribe(() => {
      if (prev === null) return
      const next = store.getSnapshot()
      if (next === prev) return
      const step = hubSoundStep(prev, next)
      prev = next
      if (step.ambient) controls.setAmbient(step.ambient)
      if (step.cue) controls.play(step.cue)
    })

    queueMicrotask(() => {
      if (!active) return
      prev = store.getSnapshot()
      controls.setAmbient(ambientFor(prev))
    })

    return () => {
      active = false
      unsubscribe()
      controls.setAmbient('room')
    }
  }, [store, controls])
}
