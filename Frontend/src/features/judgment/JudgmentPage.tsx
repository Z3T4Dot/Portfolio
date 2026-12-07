// Blueprint 02 §Engineering Judgment (índice con la tesis de cada ensayo en una línea; separado de los
// ADRs) y 03 §Componentes visuales (PageHeader; filas como CaseRow: toda la fila es un enlace y el hover
// cambia el fondo a --surface-2) y "Qué evitar" (lista, no rejilla de tarjetas). Cada fila dice qué
// respalda al ensayo, en etiquetas de texto. BORRADOR solo en la vista previa de desarrollo (05). Los
// rótulos propios llegan en data.copy, desde el loader (ADR-0013: no viajan en el bundle de i18n).
import { useId } from 'react'
import { Link } from 'react-router'
import { DraftTag } from '../../components/ui/DevMarks'
import { PageHeader } from '../../components/ui/PageHeader'
import { useLocale } from '../../i18n'
import type { EssayRow, JudgmentData } from './data'
import styles from './JudgmentPage.module.css'

export function JudgmentPage({ data }: { data: JudgmentData }) {
  const { t } = useLocale()
  return (
    <div className={styles.page}>
      <PageHeader title={t('pages.judgment.title')} lede={t('pages.judgment.description')} />
      {data.essays.length > 0 ? (
        <ul className={styles.rows} aria-label={data.copy.list}>
          {data.essays.map((item) => (
            <Row key={item.slug} item={item} backedBy={data.copy.backedBy} />
          ))}
        </ul>
      ) : (
        <p className={styles.note}>{t('page.underConstruction')}</p>
      )}
    </div>
  )
}

function Row({ item, backedBy }: { item: EssayRow; backedBy: string }) {
  const backingId = useId()
  return (
    <li className={styles.row}>
      <h2 className={styles.rowTitle}>
        <Link className={styles.rowLink} to={item.href} prefetch="intent" viewTransition>
          {item.title}
        </Link>
        {item.draft ? <DraftTag /> : null}
      </h2>
      <p className={styles.thesis}>{item.thesis}</p>
      <div className={styles.backing}>
        <span id={backingId} className={styles.backingLabel}>
          {backedBy}
        </span>
        <ul className={styles.tags} aria-labelledby={backingId}>
          {item.tags.map((tag) => (
            <li key={tag} className={styles.tag}>
              {tag}
            </li>
          ))}
        </ul>
      </div>
    </li>
  )
}
