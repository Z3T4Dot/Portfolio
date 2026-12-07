// Ficha de caso de uso de detección al estilo SOC (decisión de César, 2026-10-21): id, nombre, objetivo,
// fuente de telemetría, lógica de detección, qué ve el analista, respuesta, estado y evidencia. La misma
// ficha sirve para lo ejecutado y para lo planeado, pero nunca en el mismo bloque (00, eje 1): la
// planeada lleva la línea fantasma del plano y la etiqueta PLANEADO, y no tiene enlaces a evidencia.
// 03 §Componentes visuales (StatusTag; lista de definición, sin tarjetas con sombra) y 12 §HTML
// semántico (<article> con su título, <dl>).
import { StatusTag } from '../../components/ui/Tag'
import { useLocale } from '../../i18n'
import type { LabCopyView, PlannedUseCaseView, UseCaseView } from './data'
import { Inline } from './Inline'
import { StatusMark } from './StatusMark'
import styles from './UseCaseCard.module.css'

interface UseCaseCardProps {
  item: UseCaseView | PlannedUseCaseView
  copy: LabCopyView
  /** Nivel del título de la ficha dentro de su sección. */
  level?: 3 | 4
}

export function UseCaseCard({ item, copy, level = 3 }: UseCaseCardProps) {
  const { t } = useLocale()
  const labels = copy.useCase
  const planned = item.existence === 'planned'
  const titleId = `use-case-${item.id.toLowerCase()}`
  const Heading = level === 3 ? 'h3' : 'h4'
  const fields: Array<[string, string]> = [
    [labels.objective, item.objective],
    [labels.telemetry, item.telemetry],
    [labels.logic, item.logic],
    [planned ? labels.analystPlanned : labels.analyst, item.analyst],
    [labels.response, item.response],
  ]

  return (
    <article className={styles.card} data-existence={item.existence} aria-labelledby={titleId}>
      <header className={styles.head}>
        <Heading id={titleId} className={styles.title}>
          <span className={styles.id}>{item.id}</span> {item.name}
        </Heading>
        <StatusTag state={item.existence}>{t(`existence.${item.existence}`)}</StatusTag>
      </header>
      <dl className={styles.fields}>
        {fields.map(([term, detail]) => (
          <div key={term} className={styles.field}>
            <dt>{term}</dt>
            <dd>
              <Inline text={detail} />
            </dd>
          </div>
        ))}
        <div className={styles.field}>
          <dt>{labels.status}</dt>
          <dd>
            {item.existence === 'real' ? (
              <StatusMark status="executed">{item.status}</StatusMark>
            ) : (
              t('existence.planned')
            )}
          </dd>
        </div>
        <div className={styles.field}>
          <dt>{labels.evidence}</dt>
          <dd>
            <Inline text={item.evidence} />
            {item.existence === 'real' && item.chapters.length > 0 ? (
              <span className={styles.chapters}>
                {' '}
                {labels.chapters}:{' '}
                {item.chapters.map((chapter, i) => (
                  <span key={chapter.id}>
                    {i > 0 ? ', ' : null}
                    <a href={`#${chapter.id}`}>{chapter.title}</a>
                  </span>
                ))}
                .
              </span>
            ) : null}
          </dd>
        </div>
      </dl>
    </article>
  )
}
