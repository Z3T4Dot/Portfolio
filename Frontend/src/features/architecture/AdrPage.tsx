// Blueprint 10 §Formato (ADR-NNNN: título; Estado, Fecha, Contexto, Decisión, Alternativas con su por qué
// no, Trade-offs, Consecuencias, Revisar si), 02 §Navegación (cierre de cada página profunda: el siguiente
// paso lógico y Contacto), 03 §Grid y layout (página estándar: contenido en columnas 1–8, notas en 10–12)
// y 12 §HTML semántico (<article>, <section> con título, <dl>, <time>). Los datos llegan resueltos en su
// idioma desde el loader (data.ts), también los rótulos (content/architecture/copy.ts: fuera del bundle
// de i18n, ADR-0013); los cambios respecto del blueprint se muestran con su fecha.
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { ButtonLink } from '../../components/ui/Button'
import { DraftTag } from '../../components/ui/DevMarks'
import { href, useLocale } from '../../i18n'
import { AdrStatusTag } from './AdrStatusTag'
import type { AdrData } from './data'
import { Inline } from './Inline'
import styles from './AdrPage.module.css'

export function AdrPage({ data }: { data: AdrData }) {
  const { locale } = useLocale()
  const { prose, related, copy } = data
  const label = copy.adr
  const hasRelated = related.adrs.length > 0 || related.docs.length > 0

  return (
    <article className={styles.adr}>
      <header className={styles.header}>
        <h1 className={styles.title}>
          ADR-{data.number}: {data.title}
          {data.draft ? <DraftTag /> : null}
        </h1>
        <p className={styles.lede}>{data.description}</p>
      </header>

      <dl className={styles.block}>
        <div className={styles.row}>
          <dt>{label.status}</dt>
          <dd>
            <AdrStatusTag status={data.status} labels={copy} supersededBy={data.supersededBy} />
          </dd>
        </div>
        <div className={styles.row}>
          <dt>{label.date}</dt>
          <dd>
            <time dateTime={data.date.dateTime}>{data.date.text}</time>
          </dd>
        </div>
        <div className={styles.row}>
          <dt>{label.updated}</dt>
          <dd>
            <time dateTime={data.updatedAt.dateTime}>{data.updatedAt.text}</time>
          </dd>
        </div>
      </dl>

      <div className={styles.body}>
        <Section id="context" title={label.context}>
          <Paragraphs items={prose.context} />
        </Section>

        <Section id="decision" title={label.decision} className={styles.decision}>
          <Paragraphs items={prose.decision} />
        </Section>

        <Section id="alternatives" title={label.alternatives}>
          <dl className={styles.alternatives}>
            {prose.alternatives.map((alternative) => (
              <div key={alternative.option} className={styles.alternative}>
                <dt>
                  <Inline text={alternative.option} />
                </dt>
                <dd>
                  <Inline text={alternative.whyNot} />
                </dd>
              </div>
            ))}
          </dl>
        </Section>

        <Section id="tradeoffs" title={label.tradeoffs}>
          <div className={styles.pair}>
            <div className={styles.side}>
              <h3>{label.gains}</h3>
              <List items={prose.tradeoffs.gains} />
            </div>
            <div className={styles.side}>
              <h3>{label.losses}</h3>
              <List items={prose.tradeoffs.losses} />
            </div>
          </div>
        </Section>

        <Section id="consequences" title={label.consequences}>
          <List items={prose.consequences} />
        </Section>

        <Section id="revisit" title={label.revisitIf}>
          <List items={prose.revisitIf} />
        </Section>

        {prose.changes.length > 0 ? (
          <Section id="changes" title={label.changes}>
            <ol className={styles.changes}>
              {prose.changes.map((change) => (
                <li key={`${change.date.dateTime}-${change.text}`}>
                  <time className={styles.changeDate} dateTime={change.date.dateTime}>
                    {change.date.text}
                  </time>
                  <p>
                    <Inline text={change.text} />
                  </p>
                </li>
              ))}
            </ol>
          </Section>
        ) : null}

        {hasRelated ? (
          <Section id="related" title={label.related}>
            {related.adrs.length > 0 ? (
              <div className={styles.side}>
                <h3>{label.relatedAdrs}</h3>
                <ul className={styles.links}>
                  {related.adrs.map((adr) => (
                    <li key={adr.number}>
                      <Link to={adr.href} prefetch="intent" viewTransition>
                        ADR-{adr.number}: {adr.title}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            {related.docs.length > 0 ? (
              <div className={styles.side}>
                <h3>{label.relatedDocs}</h3>
                <ul className={styles.links}>
                  {related.docs.map((doc) => (
                    <li key={doc.path}>
                      {doc.href ? <a href={doc.href}>{doc.label}</a> : doc.label}{' '}
                      <code className={styles.path} translate="no">
                        {doc.path}
                      </code>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </Section>
        ) : null}
      </div>

      <nav className={styles.closing} aria-label={label.closing}>
        {data.next ? (
          <ButtonLink to={data.next.href}>{label.next.replace('{number}', data.next.number)}</ButtonLink>
        ) : (
          <ButtonLink to={`${href('architecture', locale)}#decisions`}>{label.all}</ButtonLink>
        )}
        <ButtonLink to={href('contact', locale)} variant="secondary">
          {label.contact}
        </ButtonLink>
      </nav>
    </article>
  )
}

function Section({
  id,
  title,
  className,
  children,
}: {
  id: string
  title: string
  className?: string | undefined
  children: ReactNode
}) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className={[styles.section, className].filter(Boolean).join(' ')}>
      <h2 id={`${id}-title`}>{title}</h2>
      {children}
    </section>
  )
}

function Paragraphs({ items }: { items: readonly string[] }) {
  return (
    <>
      {items.map((text) => (
        <p key={text}>
          <Inline text={text} />
        </p>
      ))}
    </>
  )
}

function List({ items }: { items: readonly string[] }) {
  return (
    <ul className={styles.list}>
      {items.map((text) => (
        <li key={text}>
          <Inline text={text} />
        </li>
      ))}
    </ul>
  )
}
