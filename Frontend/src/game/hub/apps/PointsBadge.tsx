// Dirección de 2026-10-19: los puntos del PJ en la barra de tareas, como un marcador de arcade
// ("PTS 0350"). La cifra con ceros es solo visual; el lector de pantalla oye "350 puntos". Los
// puntos no son datos simulados del sistema ficticio: son el marcador del juego (§1.4 no aplica).
import { tr, type Locale } from '../../core/types'
import { appsCopy, pointsLabel } from './copy'
import { cx } from './cx'
import { PixelIcon } from './icons'
import styles from './PointsBadge.module.css'

export interface PointsBadgeProps {
  locale: Locale
  points: number
  className?: string
}

/** Cuatro cifras con ceros a la izquierda; desde 10 000, la cifra tal cual. */
export const scoreDigits = (points: number): string => {
  const value = Math.max(0, Math.floor(points))
  return value > 9999 ? String(value) : String(value).padStart(4, '0')
}

export function PointsBadge({ locale, points, className }: PointsBadgeProps) {
  const value = Math.max(0, Math.floor(points))
  return (
    <span className={cx(styles.badge, className)}>
      <PixelIcon art="points" size={16} />
      <span className={styles.digits} aria-hidden="true">
        {tr(appsCopy.points.short, locale)} {scoreDigits(value)}
      </span>
      <span className="visually-hidden">{pointsLabel(value, locale)}</span>
    </span>
  )
}
