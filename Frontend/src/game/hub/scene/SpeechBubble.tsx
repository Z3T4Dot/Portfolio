// Dirección del hub de Cyber Ops (2026-10-19): el PJ susurra lo que le falta. Un globo de pixel art sobre
// su cabeza, en el cuarto 3D (sigue a la cabeza al caminar), donde el texto aparece palabra por palabra y
// se desvanece LINGER_MS después de la última. Es solo visual (aria-hidden): el hub anuncia la frase en su
// región en vivo. Con "reducir movimiento" se ve la frase entera de una vez y desaparece sin fundido.
// HubScene lo monta con una key por frase: una frase nueva empieza de cero.
import { useEffect, useMemo, useState } from 'react'
import styles from './SpeechBubble.module.css'

/** Una palabra cada WORD_MS, como en voz baja. */
export const WORD_MS = 280
/** Lo que queda a la vista después de la última palabra. */
export const LINGER_MS = 2500
/** El fundido final (SpeechBubble.module.css usa el mismo). */
export const FADE_MS = 600

type Phase = 'speak' | 'fade' | 'gone'

export function SpeechBubble({ text, reduce }: { text: string; reduce: boolean }) {
  const words = useMemo(() => text.split(/\s+/).filter(Boolean), [text])
  const [shown, setShown] = useState(() => (reduce ? words.length : Math.min(1, words.length)))
  const [phase, setPhase] = useState<Phase>('speak')

  useEffect(() => {
    if (phase === 'gone') return undefined
    let delay: number
    let next: () => void
    if (phase === 'speak' && shown < words.length) {
      delay = WORD_MS
      next = () => {
        setShown((count) => count + 1)
      }
    } else if (phase === 'speak') {
      // Sin animación, el tiempo de lectura es el mismo que con ella.
      delay = reduce ? words.length * WORD_MS + LINGER_MS : LINGER_MS
      next = () => {
        setPhase(reduce ? 'gone' : 'fade')
      }
    } else {
      delay = FADE_MS
      next = () => {
        setPhase('gone')
      }
    }
    const timer = window.setTimeout(next, delay)
    return () => {
      window.clearTimeout(timer)
    }
  }, [phase, shown, words.length, reduce])

  if (phase === 'gone' || words.length === 0) return null

  return (
    <div className={styles.anchor} aria-hidden="true" data-speech="" data-phase={phase}>
      <p className={styles.bubble}>
        {words.map((word, i) => (
          <span key={i} className={styles.word} data-shown={i < shown || undefined}>
            {`${word} `}
          </span>
        ))}
      </p>
    </div>
  )
}
