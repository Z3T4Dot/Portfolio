// Blueprint 08 §7.3 (≥ 1024 px: columna con <nav aria-label="Capítulos"> fija y el capítulo visible con
// aria-current="true"; cada entrada con su estado como texto pequeño; sin barra de progreso. < 1024 px:
// un <details> "En esta página"), 02 §Navegación dentro de la página y 11 §5 (el enlace lleva el foco a
// la sección; Escape cierra el desplegable y devuelve el foco a su resumen). Las dos formas están en el
// HTML y CSS muestra una: funcionan sin JavaScript.
import { useEffect, useRef } from 'react'
import { useActiveSection } from '../../hooks/useActiveSection'
import type { LabChapterAnchor, LabChapterStatus } from '../../content/schema'
import { StatusMark } from './StatusMark'
import styles from './ChapterNav.module.css'

export interface ChapterNavItem {
  id: LabChapterAnchor
  number: number
  title: string
  status: LabChapterStatus
}

interface ChapterNavProps {
  /** "Capítulos": nombre de la navegación y título en desktop. */
  label: string
  /** "En esta página": el resumen del desplegable en móvil. */
  summary: string
  items: readonly ChapterNavItem[]
  statusLabels: Readonly<Record<LabChapterStatus, string>>
}

export function ChapterNav({ label, summary, items, statusLabels }: ChapterNavProps) {
  const active = useActiveSection(items.map((item) => item.id))
  const detailsRef = useRef<HTMLDetailsElement>(null)
  const summaryRef = useRef<HTMLElement>(null)

  // Escape cierra el desplegable y devuelve el foco a su resumen. Escucha nativa: <details> no es un
  // control (lo es su <summary>).
  useEffect(() => {
    const details = detailsRef.current
    if (!details) return undefined
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || !details.open) return
      details.open = false
      summaryRef.current?.focus()
    }
    details.addEventListener('keydown', onKeyDown)
    return () => {
      details.removeEventListener('keydown', onKeyDown)
    }
  }, [])

  const closeMenu = () => {
    if (detailsRef.current) detailsRef.current.open = false
  }

  return (
    <>
      <nav className={styles.desktop} aria-label={label}>
        <p className={styles.heading} aria-hidden="true">
          {label}
        </p>
        <ChapterList items={items} active={active} statusLabels={statusLabels} />
      </nav>
      <nav className={styles.mobile} aria-label={label}>
        <details ref={detailsRef} className={styles.details}>
          <summary ref={summaryRef} className={styles.summary}>
            {summary}
          </summary>
          <ChapterList items={items} active={active} statusLabels={statusLabels} onPick={closeMenu} />
        </details>
      </nav>
    </>
  )
}

interface ChapterListProps {
  items: readonly ChapterNavItem[]
  active: string | null
  statusLabels: Readonly<Record<LabChapterStatus, string>>
  onPick?: () => void
}

function ChapterList({ items, active, statusLabels, onPick }: ChapterListProps) {
  return (
    <ol className={styles.list}>
      {items.map((item) => (
        <li key={item.id}>
          <a
            className={styles.link}
            href={`#${item.id}`}
            aria-current={active === item.id ? 'true' : undefined}
            onClick={() => {
              onPick?.()
              // El foco pasa a la sección (tabIndex -1), sin mover el scroll: lo hace el ancla.
              document.getElementById(item.id)?.focus({ preventScroll: true })
            }}
          >
            <span className={styles.number}>{item.number}</span>
            <span className={styles.title}>{item.title}</span>
            <StatusMark status={item.status}>{statusLabels[item.status]}</StatusMark>
          </a>
        </li>
      ))}
    </ol>
  )
}
