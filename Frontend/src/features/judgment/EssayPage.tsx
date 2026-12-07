// Blueprint 02 §Engineering Judgment (cada ensayo: la afirmación, el contexto en que la aprendí, cuándo
// estaría equivocada y la evidencia que la respalda, enlazada) y §CTAs (el caso, el capítulo o el ADR
// que lo respalda, y Contactar), 03 §Grid y layout (página estándar; prosa de 68ch como máximo) y
// §Componentes visuales (PageHeader, con su entrada al cargar), 12 §HTML semántico (<article>,
// <section> con título, <dl>, <time>) y 05 (BORRADOR solo en la vista previa de desarrollo). Los rótulos
// llegan en data.copy, desde el loader (ADR-0013: no viajan en el bundle de i18n).
import { Link } from 'react-router'
import { ButtonLink } from '../../components/ui/Button'
import { DraftTag } from '../../components/ui/DevMarks'
import { PageHeader } from '../../components/ui/PageHeader'
import { href, useLocale } from '../../i18n'
import type { BackingView, EssayData } from './data'
import { InlineText } from './InlineText'
import styles from './EssayPage.module.css'

export function EssayPage({ data }: { data: EssayData }) {
  const { locale } = useLocale()
  const { copy } = data
  return (
    <article className={styles.essay}>
      <PageHeader title={data.title} lede={data.thesis} />

      <div className={styles.facts}>
        <dl className={styles.meta}>
          <div>
            <dt>{copy.pillars}</dt>
            <dd>{data.pillars.join(', ')}</dd>
          </div>
          <div>
            <dt>{copy.updated}</dt>
            <dd>
              <time dateTime={data.updatedAt.dateTime}>{data.updatedAt.text}</time>
            </dd>
          </div>
          <div>
            <dt>{copy.reading}</dt>
            <dd>{data.readingTime}</dd>
          </div>
        </dl>
        {data.draft ? <DraftTag /> : null}
      </div>

      {data.parts.map((part) => (
        <section
          key={part.id}
          id={part.id}
          aria-labelledby={`essay-${part.id}`}
          // "Cuándo estaría equivocada" es lo que demuestra criterio (02): lleva una regla lateral.
          className={part.id === 'wrong' ? `${styles.part} ${styles.counter}` : styles.part}
        >
          <h2 id={`essay-${part.id}`} className={styles.partTitle}>
            {part.title}
          </h2>
          {part.paragraphs.map((text) => (
            <p key={text}>
              <InlineText text={text} nowrap={styles.nowrap} />
            </p>
          ))}
          {part.id === 'evidence' ? <BackingList title={copy.backedBy} items={data.backing} /> : null}
        </section>
      ))}

      <nav className={styles.closing} aria-label={copy.closing}>
        <ButtonLink to={data.primary.href}>{data.primary.label}</ButtonLink>
        <ButtonLink to={href('contact', locale)} variant="secondary">
          {copy.contact}
        </ButtonLink>
      </nav>
    </article>
  )
}

/** Lo que respalda el ensayo: cada referencia con su tipo; lo que no es visible va como texto. */
function BackingList({ title, items }: { title: string; items: readonly BackingView[] }) {
  return (
    <div className={styles.backing}>
      <h3 className={styles.backingTitle}>{title}</h3>
      <ul className={styles.backingList}>
        {items.map((item) => (
          <li key={`${item.kind}:${item.href ?? item.label}`}>
            <span className={styles.kind}>{item.kindLabel}</span>
            <span>
              {item.href ? (
                <Link to={item.href} prefetch="intent" viewTransition>
                  {item.label}
                </Link>
              ) : (
                item.label
              )}
              {item.draft ? <DraftTag /> : null}
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}
