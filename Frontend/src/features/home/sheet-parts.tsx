// Dirección M1 Cianotipo: piezas de hoja que solo dibujan las hojas diferidas (bajo el pliegue y las
// del caso destacado). Aparte de sheet.tsx para que viajen en esos chunks y no en el JS inicial de la
// Home (ADR-0013); comparten su CSS (sheet.module.css).
import type { SheetPlace } from './sheet'
import styles from './sheet.module.css'

interface SheetHeadProps {
  place: SheetPlace
  titleId: string
  title: string
  meta?: { strong: string; text: string } | undefined
}

/** Cabecera de una hoja: número y rótulo, título ancho y una nota de escala o de vista a la derecha. */
export function SheetHead({ place, titleId, title, meta }: SheetHeadProps) {
  return (
    <div className={styles.head}>
      <p className={styles.ztag}>
        <b aria-hidden="true">{String(place.number).padStart(2, '0')}</b> {place.label}
      </p>
      <h2 className={styles.title} id={titleId}>
        {title}
      </h2>
      {meta ? (
        <p className={styles.meta}>
          <b>{meta.strong}</b>
          {meta.text}
        </p>
      ) : null}
    </div>
  )
}

export type LineKind = 'real' | 'experiment' | 'planned' | 'sanitized'

/** Trazo del contrato de autenticidad (00): continuo, de trazos (Experimento) o fantasma (Planeado). */
export const lineClass = (kind: LineKind) =>
  [styles.lt, kind === 'experiment' && styles.exp, kind === 'planned' && styles.plan].filter(Boolean).join(' ')
