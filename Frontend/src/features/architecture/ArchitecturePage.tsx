// Blueprint 02 §Architecture (este sitio): diagrama del sistema estático, resumen de decisiones con enlace
// a cada ADR (número, título y estado), evidencia de calidad medida con fecha (11 §10), los chequeos y
// el pipeline, "Lo que viene" (PLANEADO, etiquetado y en su propio bloque: 00, eje 1) y el enlace al
// repositorio. 03 §Componentes visuales (PageHeader, Diagram, Metric, StatusTag) y 12 §HTML semántico
// (tablas reales con <caption> y <th scope>). Sin evidencia publicada, ese bloque no se renderiza; con el
// repositorio sin confirmar, en desarrollo se ve el aviso y en producción no aparece (16 §Contenido).
// Los rótulos propios llegan con los datos del loader (content/architecture/copy.ts), no por el bundle
// de i18n, que viaja en todas las páginas (ADR-0013); los de i18n son los compartidos con otras páginas.
import { Link } from 'react-router'
import { Diagram } from '../../components/diagram/Diagram'
import { DraftTag, PendingNotice } from '../../components/ui/DevMarks'
import { Metric } from '../../components/ui/Metric'
import { PageHeader } from '../../components/ui/PageHeader'
import { StatusTag } from '../../components/ui/Tag'
import { isPending } from '../../content/pending'
import { useLocale } from '../../i18n'
import { AdrStatusTag } from './AdrStatusTag'
import type { ArchitectureData, MetricView } from './data'
import { Inline } from './Inline'
import styles from './ArchitecturePage.module.css'

export function ArchitecturePage({ data }: { data: ArchitectureData }) {
  const { t } = useLocale()
  const label = data.copy.page
  const hasEvidence = data.evidence.length > 0 || data.counts.length > 0
  const repository = data.repository.url
  const graph = {
    ...data.diagram,
    nodes: data.diagram.nodes.map((node) => ({ ...node, kindLabel: t(`diagram.kinds.${node.kind}`) })),
  }

  return (
    <div className={styles.page}>
      <PageHeader title={t('pages.architecture.title')} lede={data.lede} />

      <section className={styles.section} aria-labelledby="architecture-system">
        <h2 id="architecture-system">{label.system}</h2>
        {data.system.map((text) => (
          <p key={text} className={styles.prose}>
            <Inline text={text} />
          </p>
        ))}
        <div className={styles.wide}>
          <Diagram
            graph={graph}
            strings={{
              textAlternative: t('diagram.textAlternative'),
              components: t('diagram.components'),
              connections: t('diagram.connections'),
              boundaries: t('diagram.boundaries'),
              controls: t('diagram.controls'),
              hint: t('diagram.hint'),
              note: label.diagramNote,
              tourPause: t('diagram.tourPause'),
              tourPlay: t('diagram.tourPlay'),
              edge: (from, to) => t('diagram.edge', { from, to }),
            }}
          />
        </div>
      </section>

      <section id="decisions" className={styles.section} aria-labelledby="architecture-decisions">
        <h2 id="architecture-decisions">{label.decisions}</h2>
        {data.decisions.length > 0 ? (
          <>
            <p className={styles.prose}>{data.decisionsIntro}</p>
            <div className={styles.tableWrap}>
              <table className={`${styles.table} ${styles.decisionsTable}`}>
                <caption className={styles.caption}>{label.decisionsCaption}</caption>
                <thead>
                  <tr>
                    <th scope="col">{label.columns.number}</th>
                    <th scope="col">{label.columns.title}</th>
                    <th scope="col">{label.columns.status}</th>
                    <th scope="col">{label.columns.date}</th>
                  </tr>
                </thead>
                <tbody>
                  {data.decisions.map((adr) => (
                    <tr key={adr.slug}>
                      <td className={styles.number}>{adr.number}</td>
                      <th scope="row" className={styles.adrTitle}>
                        <Link to={adr.href} prefetch="intent" viewTransition>
                          {adr.title}
                        </Link>
                        {adr.draft ? <DraftTag /> : null}
                      </th>
                      <td>
                        <AdrStatusTag status={adr.status} labels={data.copy} />
                      </td>
                      <td className={styles.date}>
                        <time dateTime={adr.date.dateTime}>{adr.date.text}</time>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        ) : (
          <p className={styles.note}>{label.noDecisions}</p>
        )}
      </section>

      {hasEvidence ? (
        <section className={styles.section} aria-labelledby="architecture-evidence">
          <h2 id="architecture-evidence">{label.evidence}</h2>
          <MetricList metrics={data.evidence} stale={label.stale} />
          <MetricList metrics={data.counts} stale={label.stale} />
        </section>
      ) : null}

      <section className={styles.section} aria-labelledby="architecture-checks">
        <h2 id="architecture-checks">{label.checks}</h2>
        {data.checks.intro.map((text) => (
          <p key={text} className={styles.prose}>
            <Inline text={text} />
          </p>
        ))}
        <div className={styles.tableWrap}>
          <table className={`${styles.table} ${styles.checksTable}`}>
            <caption className={styles.caption}>{label.checksCaption}</caption>
            <thead>
              <tr>
                <th scope="col">{label.checkColumns.command}</th>
                <th scope="col">{label.checkColumns.catches}</th>
              </tr>
            </thead>
            <tbody>
              {data.checks.items.map((item) => (
                <tr key={item.command}>
                  <th scope="row" className={styles.command}>
                    <code translate="no">{item.command}</code>
                  </th>
                  <td>
                    <Inline text={item.catches} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Lo PLANEADO va solo, con su etiqueta y la línea fantasma del plano (00, eje 1). */}
      <section className={`${styles.section} ${styles.planned}`} aria-labelledby="architecture-next">
        <div className={styles.plannedHead}>
          <h2 id="architecture-next">{label.next}</h2>
          <StatusTag state="planned">{t('existence.planned')}</StatusTag>
        </div>
        <ul className={styles.plannedList}>
          {data.next.map((text) => (
            <li key={text}>{text}</li>
          ))}
        </ul>
      </section>

      {isPending(repository) ? (
        import.meta.env.DEV ? (
          <section className={styles.section} aria-labelledby="architecture-repository">
            <h2 id="architecture-repository">{label.repository}</h2>
            <PendingNotice>{repository.pending}</PendingNotice>
          </section>
        ) : null
      ) : (
        <section className={styles.section} aria-labelledby="architecture-repository">
          <h2 id="architecture-repository">{label.repository}</h2>
          <p className={styles.prose}>{data.repository.text}</p>
          <p>
            <a href={repository}>{label.repositoryLink}</a>
          </p>
        </section>
      )}
    </div>
  )
}

function MetricList({ metrics, stale }: { metrics: readonly MetricView[]; stale: string }) {
  const { t } = useLocale()
  if (metrics.length === 0) return null
  return (
    <ul className={styles.metrics}>
      {metrics.map((metric) => (
        <li key={metric.id}>
          <Metric
            value={metric.value}
            label={metric.label}
            kind={metric.kind}
            kindLabel={t(`metricSource.${metric.kind}`)}
            source={metric.source}
          />
          {metric.stale ? <span className={styles.stale}>{stale}</span> : null}
        </li>
      ))}
    </ul>
  )
}
