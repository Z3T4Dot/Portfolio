// Dirección M1 Cianotipo: el primer caso visible, abierto en tres hojas. Trabajo (la planta del sistema
// sin escala, su cota principal, las demás cotas con su fuente y la lista de materiales), Criterio (el
// corte A–A de la planta por una decisión: la ruta de una petición, la decisión y la que no repetiría)
// y Modos de falla (el cuadro). Chunk diferido: solo se pide si hay un caso visible (ADR-0013).
import { Link } from 'react-router'
import { Diagram } from '../../components/diagram/Diagram'
import { ButtonLink } from '../../components/ui/Button'
import { DraftTag } from '../../components/ui/DevMarks'
import { useLocale } from '../../i18n'
import type { DiagramView, HomeData, Spotlight, SpotlightMetric } from './data'
import { SHEET_IDS } from './ids'
import { Sheet, sheetPlace } from './sheet'
import { lineClass, SheetHead, type LineKind } from './sheet-parts'
import styles from './SpotlightSheets.module.css'

/** Muestra de línea del contrato de autenticidad (00): continua, de trazos, fantasma o interrumpida. */
function LineSample({ kind }: { kind: LineKind }) {
  return (
    <svg className={styles.sample} viewBox="0 0 56 16" aria-hidden="true" focusable="false">
      <path className={lineClass(kind)} d={kind === 'sanitized' ? 'M0 8H22L25 1L31 15L34 8H56' : 'M0 8H56'} />
    </svg>
  )
}

/** Línea de rotura de lo sanitizado, a todo el ancho de la hoja, con su nota. */
function BreakLine({ strong, note }: { strong: string; note: string }) {
  return (
    <div className={styles.brkWrap}>
      <div className={styles.brk} aria-hidden="true">
        <span />
        <svg viewBox="0 0 34 30" focusable="false">
          <path d="M0 15H10L13.5 2L20.5 28L24 15H34" />
        </svg>
        <span />
      </div>
      <p className={styles.brkNote}>
        <b>{strong}.</b> {note}
      </p>
    </div>
  )
}

interface Props {
  data: HomeData
  spotlight: Spotlight
}

export function SpotlightSheets({ data, spotlight }: Props) {
  const place = (id: string) => sheetPlace(data.sheets, data.copy.sheet, id)
  return (
    <>
      <Work data={data} spot={spotlight} place={place(SHEET_IDS.work)} />
      {spotlight.decision ? <Judgment data={data} spot={spotlight} place={place(SHEET_IDS.judgment)} /> : null}
      {spotlight.failures.length > 0 ? (
        <Failures data={data} spot={spotlight} place={place(SHEET_IDS.failures)} />
      ) : null}
    </>
  )
}

interface SheetArgs {
  data: HomeData
  spot: Spotlight
  place: ReturnType<typeof sheetPlace>
}

function PlanFigure({ view }: { view: DiagramView }) {
  const { t } = useLocale()
  return (
    <Diagram
      graph={{ ...view, nodes: view.nodes.map((node) => ({ ...node, kindLabel: t(`diagram.kinds.${node.kind}`) })) }}
      strings={{
        textAlternative: t('diagram.textAlternative'),
        components: t('diagram.components'),
        connections: t('diagram.connections'),
        boundaries: t('diagram.boundaries'),
        controls: t('diagram.controls'),
        hint: t('diagram.hint'),
        note: t('diagram.note'),
        tourPause: t('diagram.tourPause'),
        tourPlay: t('diagram.tourPlay'),
        edge: (from, to) => t('diagram.edge', { from, to }),
      }}
    />
  )
}

function Source({ metric }: { metric: SpotlightMetric }) {
  const { t } = useLocale()
  return (
    <p className={styles.src}>
      <b>{t(`metricSource.${metric.kind}`)}</b>, {metric.source}
    </p>
  )
}

/** Hoja de trabajo: cabecera del caso, su estado en el contrato (00), la planta y las cotas. */
function Work({ data, spot, place }: SheetArgs) {
  const { t } = useLocale()
  const { copy } = data
  const sanitized = spot.confidentiality === 'sanitized'
  const others = data.featured.filter((item) => item.slug !== spot.slug)
  return (
    <Sheet id={SHEET_IDS.work} tone={place.tone} labelledBy="home-featured">
      <SheetHead
        place={place}
        titleId="home-featured"
        title={t('home.featured')}
        meta={{ strong: copy.plan.scale, text: copy.plan.level }}
      />
      <article aria-labelledby="home-case">
        <div className={`${styles.caseHead} ${styles.reveal}`}>
          <h3 className={styles.caseName} id="home-case">
            <Link to={spot.href} prefetch="intent" viewTransition>
              {spot.title}
            </Link>
            {spot.draft ? <DraftTag /> : null}
          </h3>
          <p className={styles.caseSub}>{spot.kind}</p>
        </div>
        <dl className={`${styles.status} ${styles.reveal}`}>
          <div>
            <dt>{copy.status.existence}</dt>
            <dd>
              <LineSample kind={spot.existence} />
              {t(`existence.${spot.existence}`)}
            </dd>
          </div>
          <div>
            <dt>{copy.status.kind}</dt>
            <dd className={styles.cap}>{t(`projectKind.${spot.projectKind}`)}</dd>
          </div>
          <div>
            <dt>{copy.status.confidentiality}</dt>
            <dd>
              {sanitized ? <LineSample kind="sanitized" /> : null}
              {t(`confidentiality.${spot.confidentiality}`)}
            </dd>
          </div>
          <div>
            <dt>{t('caseStudy.meta.period')}</dt>
            <dd>
              <time dateTime={spot.period.dateTime}>{spot.period.text}</time>
            </dd>
          </div>
        </dl>
        <dl className={`${styles.facts} ${styles.reveal}`}>
          <div>
            <dt>{t('caseStudy.meta.role')}</dt>
            <dd>{spot.role}</dd>
          </div>
          <div>
            <dt>{t('caseStudy.sections.problem')}</dt>
            <dd>{spot.problem}</dd>
          </div>
          <div>
            <dt>{t('nav.judgment')}</dt>
            <dd>{spot.highlight}</dd>
          </div>
        </dl>

        {spot.diagram ? (
          <div className={`${styles.plan} ${styles.reveal}`}>
            <PlanFigure view={spot.diagram} />
            {spot.dimension ? (
              <>
                <div className={styles.dim15}>
                  <div className={styles.dl} aria-hidden="true" />
                  <p>
                    <span className={styles.v}>{spot.dimension.value}</span>{' '}
                    <span className={styles.l}>{spot.dimension.label}</span>
                  </p>
                </div>
                <div className={styles.dimSrc}>
                  <Source metric={spot.dimension} />
                </div>
              </>
            ) : null}
          </div>
        ) : null}

        <div className={styles.cotas}>
          {spot.cotas.map((metric) => (
            <div key={metric.id} className={`${styles.cota} ${styles.reveal}`}>
              <span className={styles.v}>{metric.value}</span>
              <span className={styles.l}>{metric.label}</span>
              <Source metric={metric} />
            </div>
          ))}
          {spot.stack.length > 0 ? (
            <div className={`${styles.bom} ${styles.reveal}`}>
              <table>
                <caption>{t('caseStudy.meta.stack')}</caption>
                <tbody>
                  {spot.stack.map((item, i) => (
                    <tr key={item}>
                      <td>{i + 1}</td>
                      <td>{item}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
        </div>
        <p className={styles.more}>
          <ButtonLink to={spot.href}>{t('home.caseCta', { title: spot.title })}</ButtonLink>
        </p>
      </article>

      {others.length > 0 ? (
        <ul className={styles.others}>
          {others.map((item) => (
            <li key={item.slug} className={styles.reveal}>
              <h3>
                <Link to={item.href} prefetch="intent" viewTransition>
                  {item.title}
                </Link>
                {item.draft ? <DraftTag /> : null}
              </h3>
              <p>{item.problem}</p>
              <p className={styles.tags}>
                <LineSample kind={item.existence} />
                {t(`existence.${item.existence}`)} · {t(`confidentiality.${item.confidentiality}`)}
              </p>
            </li>
          ))}
        </ul>
      ) : null}

      {sanitized ? <BreakLine strong={t('confidentiality.sanitized')} note={copy.sanitizedNote} /> : null}
    </Sheet>
  )
}

/** Cuántos procesos dibujar como cuadros: solo si la cota es un entero razonable. */
const countOf = (metric: SpotlightMetric | null) => {
  const n = metric ? Number(metric.value) : Number.NaN
  return Number.isInteger(n) && n > 0 && n <= 40 ? n : 0
}

/** Hoja de criterio: la decisión, el corte de la ruta de una petición y la decisión que no repetiría. */
function Judgment({ data, spot, place }: SheetArgs) {
  const { t } = useLocale()
  const { copy } = data
  const decision = spot.decision
  if (!decision) return null
  const revisit = spot.revisit
  const boxes = countOf(spot.dimension)
  return (
    <Sheet id={SHEET_IDS.judgment} tone={place.tone} labelledBy="home-judgment">
      <SheetHead
        place={place}
        titleId="home-judgment"
        title={t('nav.judgment')}
        meta={{ strong: copy.cut.title, text: spot.route?.title ?? spot.title }}
      />
      <article aria-labelledby="home-decision">
        <span className={styles.kicker}>
          {copy.cut.decision} · {spot.title}
        </span>
        <h3 className={`${styles.statement} ${styles.reveal}`} id="home-decision">
          {decision.title}
        </h3>
        {spot.route ? (
          <div className={`${styles.cut} ${styles.reveal}`}>
            <PlanFigure view={spot.route} />
          </div>
        ) : null}
        <dl className={`${styles.facts} ${styles.reveal}`}>
          <div>
            <dt>{t('caseStudy.decision.context')}</dt>
            <dd>{decision.context}</dd>
          </div>
          <div>
            <dt>{t('caseStudy.decision.choice')}</dt>
            <dd>{decision.choice}</dd>
          </div>
          <div>
            <dt>{t('caseStudy.decision.cost')}</dt>
            <dd>{decision.cost}</dd>
          </div>
        </dl>
      </article>
      {revisit ? (
        <article className={`${styles.dec2} ${styles.reveal}`} aria-labelledby="home-revisit">
          <span className={styles.kicker}>{copy.cut.revisit}</span>
          <h3 id="home-revisit">{revisit.title}</h3>
          {boxes > 0 && spot.dimension ? (
            <>
              <div className={styles.procs} aria-hidden="true">
                {Array.from({ length: boxes }, (_, i) => (
                  <i key={i} />
                ))}
              </div>
              <div className={styles.procsDim} aria-hidden="true" />
              <p className={styles.src}>
                <b>{spot.dimension.value}</b> {spot.dimension.label} · {t(`metricSource.${spot.dimension.kind}`)}
              </p>
            </>
          ) : null}
          <dl>
            <dt>{t('caseStudy.decision.repeat')}</dt>
            <dd>
              {revisit.headline ? <b>{revisit.headline}</b> : <b>{t(`caseStudy.repeat.${revisit.answer}`)}.</b>}{' '}
              {revisit.reason}
            </dd>
          </dl>
        </article>
      ) : null}
    </Sheet>
  )
}

/** Hoja de modos de falla: el cuadro, con el enlace a los demás en el caso. */
function Failures({ data, spot, place }: SheetArgs) {
  const { t } = useLocale()
  const columns = ['detection', 'impact', 'mitigation', 'residual'] as const
  return (
    <Sheet id={SHEET_IDS.failures} tone={place.tone} labelledBy="home-failures">
      <SheetHead
        place={place}
        titleId="home-failures"
        title={`${t('caseStudy.sections.failure-modes')} · ${spot.title}`}
        meta={{ strong: data.copy.failures.title, text: data.copy.failures.note }}
      />
      <table className={`${styles.fm} ${styles.reveal}`}>
        <caption className="visually-hidden">{t('caseStudy.failureModes.caption')}</caption>
        <thead>
          <tr>
            <th scope="col">{t('caseStudy.failureModes.failure')}</th>
            {columns.map((column) => (
              <th key={column} scope="col">
                {t(`caseStudy.failureModes.${column}`)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {spot.failures.map((mode, i) => (
            <tr key={mode.id}>
              <th scope="row">
                <span className={styles.no} aria-hidden="true">
                  {i + 1}
                </span>
                {mode.failure}
              </th>
              {columns.map((column) => (
                <td key={column} data-label={t(`caseStudy.failureModes.${column}`)}>
                  {mode[column]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <p className={styles.more}>
        <ButtonLink to={`${spot.href}#failure-modes`} variant="secondary">
          {t('home.caseCta', { title: spot.title })}
        </ButtonLink>
      </p>
    </Sheet>
  )
}
