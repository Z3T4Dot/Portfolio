// Dirección M1 Cianotipo, a sangre: cada hoja de plano ocupa todo el ancho de la página, con su retícula
// y su grano, sin marco alrededor; el contenido va en una columna centrada. Cada hoja es una zona de la
// Home (`data-zone`: la flecha fija baja de una a la siguiente). Lo comparten HomePage y las hojas
// diferidas.
import type { ReactNode } from 'react'
import styles from './sheet.module.css'

/** a y b alternan cianotipo y copia diazo (el tema decide cuál es cuál); c es la hoja de cierre. */
export type SheetTone = 'a' | 'b' | 'c'

export interface SheetPlace {
  /** 1…N, en el orden de la Home. */
  number: number
  /** "Hoja n de N". */
  label: string
  tone: SheetTone
}

/** Número, rótulo y tinta de una hoja según su lugar: alternan a y b, y la última es la de cierre. */
export function sheetPlace(sheets: ReadonlyArray<{ id: string }>, pattern: string, id: string): SheetPlace {
  const index = Math.max(
    0,
    sheets.findIndex((sheet) => sheet.id === id),
  )
  const total = sheets.length
  return {
    number: index + 1,
    label: pattern.replace('{n}', String(index + 1)).replace('{total}', String(total)),
    tone: index === total - 1 ? 'c' : index % 2 === 0 ? 'a' : 'b',
  }
}

interface SheetProps {
  id: string
  tone: SheetTone
  labelledBy: string
  className?: string | undefined
  children: ReactNode
}

export function Sheet({ id, tone, labelledBy, className, children }: SheetProps) {
  return (
    <section
      id={id}
      data-zone
      className={[styles.sheet, styles[tone], className].filter(Boolean).join(' ')}
      aria-labelledby={labelledBy}
    >
      <div className={styles.inner}>{children}</div>
    </section>
  )
}
