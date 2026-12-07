// Dirección del hub de 2026-10-19 (sonido; reemplaza a 09 G12): el teclado mecánico del PJ. Cada
// tecla dentro del elemento (la entrada de la terminal, por ejemplo) suena como un clic; las teclas
// sostenidas (auto-repetición) y los modificadores solos no suenan. Sin SoundProvider, nada.
import { useEffect, type RefObject } from 'react'
import { useSoundControls } from './SoundProvider'

const SILENT_KEYS: ReadonlySet<string> = new Set(['Shift', 'Control', 'Alt', 'Meta', 'CapsLock', 'AltGraph', 'Fn'])

export function useKeyClicks(ref: RefObject<HTMLElement | null>): void {
  const controls = useSoundControls()

  useEffect(() => {
    const element = ref.current
    if (!element || !controls) return undefined
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.repeat || event.isComposing || SILENT_KEYS.has(event.key)) return
      controls.play('key')
    }
    element.addEventListener('keydown', onKeyDown)
    return () => {
      element.removeEventListener('keydown', onKeyDown)
    }
  }, [ref, controls])
}
