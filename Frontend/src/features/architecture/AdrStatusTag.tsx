// Blueprint 10 §Formato (Estado: propuesto | aceptado | reemplazado por ADR-XXXX) y 03 §Color (el estado
// es texto visible; la forma del borde lo refuerza, nunca el color solo): aceptado con borde continuo,
// propuesto con borde de trazos y reemplazado en --muted, con el ADR que lo reemplaza. Los rótulos llegan
// con los datos del loader (content/architecture/copy.ts), no por i18n (ADR-0013).
import { Link } from 'react-router'
import type { AdrStatus } from '../../content/schema'
import type { AdrStatusLabels } from './data'
import styles from './AdrStatusTag.module.css'

interface AdrStatusTagProps {
  status: AdrStatus
  labels: AdrStatusLabels
  supersededBy?: { number: string; href: string | null } | null | undefined
}

export function AdrStatusTag({ status, labels, supersededBy }: AdrStatusTagProps) {
  if (status === 'superseded' && supersededBy) {
    const label = labels.supersededBy.replace('{number}', supersededBy.number)
    return (
      <span className={styles.tag} data-status={status}>
        {supersededBy.href ? <Link to={supersededBy.href}>{label}</Link> : label}
      </span>
    )
  }
  return (
    <span className={styles.tag} data-status={status}>
      {labels.status[status]}
    </span>
  )
}
