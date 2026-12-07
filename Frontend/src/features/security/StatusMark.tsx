// Blueprint 08 §7.3 y §7.5 (el estado de un capítulo o de una fase como texto pequeño; --ok, --warn solo
// para ese estado, nunca para decorar) y 03 §Color (el color nunca es la única señal: la marca cambia de
// forma y el texto siempre está).
import type { LabChapterStatus } from '../../content/schema'
import styles from './StatusMark.module.css'

export function StatusMark({ status, children }: { status: LabChapterStatus; children: string }) {
  return (
    <span className={styles.status} data-status={status}>
      {children}
    </span>
  )
}
