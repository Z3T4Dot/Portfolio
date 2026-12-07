// Blueprint 08 §7.2 (cabecera con lede, metadatos como pares etiqueta/valor y la línea de atribución; "En
// 30 segundos"; "Alcance" con tres listas al mismo peso; siete capítulos con qué hay, evidencia y qué no
// hay; "Lo que viene" aparte; "Siguiente paso"), §7.3 (índice de capítulos y enlace al siguiente, sin
// flechas), §7.5 (sin KPI, sin contadores, sin estética de consola: el texto lidera y la evidencia
// respalda) y §7.7 con 02 §CTAs (fin del lab: "Jugar Cyber Ops: misión 02" con el texto puente de 08 §8, y
// Contactar). Casos de uso (decisión de César, 2026-10-21): el ejecutado va en la parte ejecutada; los
// planeados, solo en "Lo que viene" (00, eje 1). 12 §HTML semántico: un h1, <article>, <section> con
// título, <dl>, <time>.
import { ButtonLink } from '../../components/ui/Button'
import { PageHeader } from '../../components/ui/PageHeader'
import { ClassificationTag, StatusTag } from '../../components/ui/Tag'
import { href, useLocale } from '../../i18n'
import { ChapterNav } from './ChapterNav'
import type { ChapterView, LabCopyView, LabPageData } from './data'
import { Inline } from './Inline'
import { LabEvidence } from './LabEvidence'
import { StatusMark } from './StatusMark'
import { UseCaseCard } from './UseCaseCard'
import styles from './LabPage.module.css'

/** Ancla del bloque "Lo que viene": fuera de las siete de los capítulos. */
const NEXT_ID = 'lab-next'

export function LabPage({ data }: { data: LabPageData }) {
  const { locale, t } = useLocale()
  const { copy } = data
  const hasNext = data.next.useCases.length + data.next.items.length > 0

  return (
    <article className={styles.lab}>
      <div className={styles.header}>
        <PageHeader title={data.title} lede={data.lede} />
        <dl className={styles.facts}>
          {data.facts.map((fact) => (
            <div key={fact.term} className={styles.fact}>
              <dt>{fact.term}</dt>
              <dd>{fact.detail}</dd>
            </div>
          ))}
          <div className={styles.fact}>
            <dt>{copy.facts.period}</dt>
            <dd>
              <time dateTime={data.period.dateTime}>{data.period.text}</time>
            </dd>
          </div>
          <div className={styles.fact}>
            <dt>{copy.facts.classification}</dt>
            <dd className={styles.tags}>
              <StatusTag state={data.existence}>{t(`existence.${data.existence}`)}</StatusTag>
              <ClassificationTag>{t(`confidentiality.${data.confidentiality}`)}</ClassificationTag>
            </dd>
          </div>
        </dl>
        <p className={styles.attribution}>
          <Inline text={data.attribution} />
        </p>
      </div>

      <div className={styles.navCol}>
        <ChapterNav label={copy.chapters} summary={copy.onThisPage} items={data.chapters} statusLabels={copy.status} />
      </div>

      <div className={styles.body}>
        <section className={styles.block} aria-labelledby="lab-summary">
          <h2 id="lab-summary">{copy.summary}</h2>
          <ul className={styles.summary}>
            {data.summary.map((text) => (
              <li key={text}>{text}</li>
            ))}
          </ul>
        </section>

        <section className={styles.block} aria-labelledby="lab-scope">
          <h2 id="lab-scope">{copy.scope.title}</h2>
          <div className={styles.scope}>
            <ScopeList title={copy.scope.executed} items={data.scope.executed} />
            <ScopeList title={copy.scope.methodologyOnly} items={data.scope.methodologyOnly} />
            <ScopeList title={copy.scope.notDone} items={data.scope.notDone} />
          </div>
        </section>

        {data.useCases.length > 0 ? (
          <section className={styles.block} aria-labelledby="lab-use-cases">
            <h2 id="lab-use-cases">{copy.useCases.title}</h2>
            <p className={styles.prose}>{copy.useCases.intro}</p>
            {data.useCases.map((item) => (
              <UseCaseCard key={item.id} item={item} copy={copy} />
            ))}
          </section>
        ) : null}

        {data.chapters.map((chapter) => (
          <Chapter key={chapter.id} chapter={chapter} copy={copy} nextBlock={hasNext ? NEXT_ID : null} />
        ))}

        {/* Lo PLANEADO va solo, con su etiqueta y la línea fantasma del plano (00, eje 1). */}
        {hasNext ? (
          <section id={NEXT_ID} className={`${styles.block} ${styles.planned}`} aria-labelledby="lab-next-title">
            <div className={styles.plannedHead}>
              <h2 id="lab-next-title">{copy.next}</h2>
              <StatusTag state="planned">{t('existence.planned')}</StatusTag>
            </div>
            <p className={styles.prose}>{data.next.intro}</p>
            {data.next.useCases.map((item) => (
              <UseCaseCard key={item.id} item={item} copy={copy} />
            ))}
            {data.next.items.length > 0 ? (
              <ul className={styles.plannedList}>
                {data.next.items.map((text) => (
                  <li key={text}>
                    <Inline text={text} />
                  </li>
                ))}
              </ul>
            ) : null}
          </section>
        ) : null}

        <section className={`${styles.block} ${styles.closing}`} aria-labelledby="lab-closing">
          <h2 id="lab-closing">{copy.closing}</h2>
          <p className={styles.prose}>{copy.bridge}</p>
          <div className={styles.ctas}>
            <ButtonLink to={href('cyberOpsHub', locale)}>{copy.cyberOpsCta}</ButtonLink>
            <ButtonLink to={href('contact', locale)} variant="secondary">
              {t('caseStudy.contact')}
            </ButtonLink>
          </div>
        </section>
      </div>
    </article>
  )
}

function ScopeList({ title, items }: { title: string; items: readonly string[] }) {
  return (
    <div className={styles.scopeList}>
      <h3 className={styles.scopeTitle}>{title}</h3>
      <ul>
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </div>
  )
}

function Chapter({ chapter, copy, nextBlock }: { chapter: ChapterView; copy: LabCopyView; nextBlock: string | null }) {
  const titleId = `${chapter.id}-title`
  return (
    // tabIndex -1: el índice de capítulos lleva el foco al ancla (11 §5).
    <section id={chapter.id} tabIndex={-1} className={styles.chapter} aria-labelledby={titleId}>
      <header className={styles.chapterHead}>
        <h2 id={titleId}>
          <span className={styles.number}>{chapter.number}</span> {chapter.title}
        </h2>
        <StatusMark status={chapter.status}>{copy.status[chapter.status]}</StatusMark>
      </header>

      <div className={styles.part}>
        <h3 className={styles.partTitle}>{copy.what}</h3>
        {chapter.body.map((text) => (
          <p key={text} className={styles.prose}>
            <Inline text={text} />
          </p>
        ))}
        {chapter.points.length > 0 ? (
          <ol className={styles.points}>
            {chapter.points.map((point) => (
              <li key={point.title}>
                <h4 className={styles.pointTitle}>{point.title}</h4>
                <p>
                  <Inline text={point.text} />
                </p>
              </li>
            ))}
          </ol>
        ) : null}
      </div>

      <div className={styles.part}>
        <h3 className={styles.partTitle}>{copy.evidence}</h3>
        {chapter.evidence.map((item) => (
          <LabEvidence key={item.id} item={item} copy={copy} />
        ))}
      </div>

      <div className={styles.part}>
        <h3 className={styles.partTitle}>{copy.limits}</h3>
        <ul className={styles.limits}>
          {chapter.limits.map((text) => (
            <li key={text}>
              <Inline text={text} />
            </li>
          ))}
        </ul>
      </div>

      {chapter.next ? (
        <p className={styles.nextLink}>
          <a href={`#${chapter.next.id}`}>{copy.nextChapter.replace('{title}', chapter.next.title)}</a>
        </p>
      ) : nextBlock ? (
        <p className={styles.nextLink}>
          <a href={`#${nextBlock}`}>{copy.nextBlock}</a>
        </p>
      ) : null}
    </section>
  )
}
