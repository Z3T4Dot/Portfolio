// La flecha fija de abajo al centro. Baja a la siguiente zona de la página (elementos con
// `data-zone`) o, si la página no tiene zonas, una pantalla. Al final de la página se voltea y vuelve
// arriba. El aria-label nombra la acción. Respeta "reducir movimiento" (salto sin animación).
import { useEffect, useState } from 'react'
import { useLocale } from '../../i18n'
import styles from './ScrollCue.module.css'

/** Margen bajo el header fijo: una zona que empieza más abajo todavía no es la actual. */
const AHEAD = 96

export function ScrollCue() {
  const { t } = useLocale()
  // En el prerender no se conoce el scroll: se empieza "no al final" en el servidor y en el cliente.
  const [atEnd, setAtEnd] = useState(false)

  useEffect(() => {
    let frame = 0
    const check = () => {
      frame = 0
      const page = document.documentElement
      setAtEnd(page.scrollHeight > window.innerHeight && window.scrollY + window.innerHeight >= page.scrollHeight - 8)
    }
    const schedule = () => {
      frame ||= requestAnimationFrame(check)
    }
    check()
    window.addEventListener('scroll', schedule, { passive: true })
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('scroll', schedule)
    }
  }, [])

  const go = () => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const behavior: ScrollBehavior = reduce ? 'auto' : 'smooth'
    if (atEnd) {
      window.scrollTo({ top: 0, behavior })
      return
    }
    const zones = [...document.querySelectorAll<HTMLElement>('[data-zone]')]
    const next = zones.find((zone) => zone.getBoundingClientRect().top > AHEAD)
    if (next) next.scrollIntoView({ behavior, block: 'start' })
    else window.scrollBy({ top: window.innerHeight * 0.8, behavior })
  }

  return (
    <button
      type="button"
      className={styles.cue}
      data-up={atEnd || undefined}
      aria-label={t(atEnd ? 'scroll.top' : 'scroll.down')}
      onClick={go}
    >
      <svg className={styles.icon} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <path d="M12 4v15M6 13l6 6 6-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="square" />
      </svg>
    </button>
  )
}
