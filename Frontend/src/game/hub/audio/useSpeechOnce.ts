// Dirección del hub de 2026-10-19: el PJ dice lo que le falta UNA vez al llegar a la sala y otra al
// entrar al PC sin sistema (speech.ts). Cada momento es un `id` ('arrive', 'pc'…): la primera vez que
// el componente lo pide con una línea, el PJ la susurra; después, aunque se vuelva a montar o cambie la
// línea, no se repite mientras viva el SoundProvider. `line` null = no hay nada que decir todavía.
// Sin SoundProvider no hace nada. Reemplaza a 09 G12 por pedido del dueño (ver synth.ts).
import { useEffect } from 'react'
import type { Locale } from '../../core/types'
import type { SpeechLine } from '../speech'
import { useSoundControls } from './SoundProvider'

export function useSpeechOnce(id: string, line: SpeechLine | null, locale: Locale): void {
  const controls = useSoundControls()

  useEffect(() => {
    if (!controls || line === null) return
    void controls.sayOnce(id, line, locale)
  }, [controls, id, line, locale])
}
