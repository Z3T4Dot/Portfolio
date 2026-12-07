// Blueprint 02 §Home (cómo pienso, seguridad y Cyber Ops, timeline compacto y contacto) y 00 (las
// convenciones del contrato de autenticidad). Dirección M1 Cianotipo: lo que queda bajo el pliegue, el
// pie de la hoja de inicio y las hojas siguientes. Es su propio chunk (ADR-0013: presupuesto de código
// propio de Home); el prerender lo incluye en el HTML y su CSS (HomePage.module.css) se enlaza desde el
// inicio, así que se ve sin esperar al script: solo su hidratación llega después.
import { ButtonLink } from '../../components/ui/Button'
import { DraftTag, PendingNotice } from '../../components/ui/DevMarks'
import { isPending } from '../../content/pending'
import { site } from '../../content/site'
import { BUILD_DATE } from '../../env'
import { href, useLocale } from '../../i18n'
import type { HomeData } from './data'
import styles from './HomePage.module.css'
import { SHEET_IDS } from './ids'
import { Sheet, sheetPlace, type SheetPlace } from './sheet'
import { lineClass, SheetHead, type LineKind } from './sheet-parts'
import sheet from './sheet.module.css'

export function LowerSheets({ data }: { data: HomeData }) {
  const place = (id: string) => sheetPlace(data.sheets, data.copy.sheet, id)
  return (
    <>
      {data.essays.length > 0 ? <Thinking data={data} place={place(SHEET_IDS.thinking)} /> : null}
      <Security data={data} place={place(SHEET_IDS.security)} />
      {data.timeline.length > 0 ? <Trajectory data={data} place={place(SHEET_IDS.timeline)} /> : null}
      <Contact data={data} place={place(SHEET_IDS.contact)} />
    </>
  )
}

interface SheetArgs {
  data: HomeData
  place: SheetPlace
}

const LINES: readonly LineKind[] = ['real', 'experiment', 'planned', 'sanitized']

/** Recuadro de la leyenda de convenciones: el contrato dibujado como contorno. */
function LegendBox({ kind }: { kind: LineKind }) {
  return (
    <svg className={sheet.box} viewBox="0 0 96 56" aria-hidden="true" focusable="false">
      {kind === 'sanitized' ? (
        <path className={sheet.lt} d="M1.5 54.5V1.5H94.5V54.5H56L52 44L44 64L40 54.5H1.5" />
      ) : (
        <rect className={lineClass(kind)} x="1.5" y="1.5" width="93" height="53" />
      )}
    </svg>
  )
}

/** Pie de la hoja de inicio: las convenciones del contrato (00), el índice de hojas y el cajetín. */
export function HeroFoot({ data, place }: SheetArgs) {
  const { t } = useLocale()
  const { copy } = data
  return (
    <div className={styles.heroFoot}>
      <section className={styles.legend} aria-labelledby="home-legend">
        <h2 id="home-legend">{copy.legend.title}</h2>
        <ul>
          {LINES.map((kind) => (
            <li key={kind}>
              <LegendBox kind={kind} />
              <p>
                <b>{kind === 'sanitized' ? t('confidentiality.sanitized') : t(`existence.${kind}`)}</b>
                <span>{copy.legend[kind]}</span>
              </p>
            </li>
          ))}
        </ul>
        <p className={styles.legendFoot}>{copy.legend.foot}</p>
      </section>

      <nav className={styles.index} aria-labelledby="home-index">
        <h2 id="home-index">{copy.index}</h2>
        <ol>
          {data.sheets.map((item, i) => (
            <li key={item.id}>
              <a href={`#${item.id}`}>
                <span className={styles.t}>{item.title}</span>
                <span className={styles.dots} />
                <span className={styles.zref} aria-hidden="true">
                  {String(i + 1).padStart(2, '0')}
                </span>
              </a>
            </li>
          ))}
        </ol>
      </nav>

      <TitleBlock data={data} place={place} title={t('nav.home')} />
    </div>
  )
}
/** Cajetín: nombre, rol, hoja, fecha de la última revisión publicada, idioma y formato. */
function TitleBlock({ data, place, title }: SheetArgs & { title: string }) {
  const { locale, t } = useLocale()
  const { titleBlock } = data.copy
  return (
    <div className={styles.cajetin}>
      <div className={styles.cjTop}>
        <div>
          <p className={styles.cjName}>{site.name}</p>
          <p className={styles.cjRole}>{site.role[locale]}</p>
        </div>
        {/* Rectángulo raíz de 2: el formato A, construido con su diagonal y su arco. */}
        <svg className={styles.cjRoot} viewBox="0 0 44 62" aria-hidden="true" focusable="false">
          <rect className={styles.c} x="1" y="1" width="42" height="42" />
          <path className={styles.c} d="M1 43L43 1M1 43A59.4 59.4 0 0 0 43 60.4" />
          <rect className={styles.k} x="1" y="1" width="42" height="59.4" />
        </svg>
      </div>
      <dl className={styles.cjFields}>
        <div>
          <dt>{titleBlock.sheet}</dt>
          <dd>
            {place.label} · {title}
          </dd>
        </div>
        {BUILD_DATE ? (
          <div>
            <dt>{titleBlock.revision}</dt>
            <dd>
              <time dateTime={BUILD_DATE}>{BUILD_DATE}</time>
            </dd>
          </div>
        ) : null}
        <div>
          <dt>{titleBlock.language}</dt>
          <dd>{t(`language.${locale}`)}</dd>
        </div>
        <div>
          <dt>{titleBlock.format}</dt>
          <dd>{titleBlock.formatValue}</dd>
        </div>
      </dl>
    </div>
  )
}

/** Títulos de ensayos con su tesis en una línea. */
function Thinking({ data, place }: SheetArgs) {
  const { locale, t } = useLocale()
  return (
    <Sheet id={SHEET_IDS.thinking} tone={place.tone} labelledBy="home-thinking">
      <SheetHead place={place} titleId="home-thinking" title={t('home.thinking')} />
      <ol className={styles.rows}>
        {data.essays.map((item) => (
          <li key={item.slug} className={sheet.reveal}>
            <h3>
              {item.title}
              {item.draft ? <DraftTag /> : null}
            </h3>
            <p>{item.thesis}</p>
          </li>
        ))}
      </ol>
      <p className={styles.more}>
        <ButtonLink to={href('judgment', locale)} variant="secondary">
          {t('home.thinkingMore')}
        </ButtonLink>
      </p>
    </Sheet>
  )
}

/**
 * Cyber Ops primero, como la prueba principal de seguridad, y el Security Lab después, como el
 * laboratorio real detrás del juego (decisión de César del 2026-10-19; reemplaza a 09 §10.1).
 */
function Security({ data, place }: SheetArgs) {
  const { locale, t } = useLocale()
  const { security } = data.copy
  return (
    <Sheet id={SHEET_IDS.security} tone={place.tone} labelledBy="home-security">
      <SheetHead
        place={place}
        titleId="home-security"
        title={t('nav.security')}
        meta={{ strong: security.title, text: security.note }}
      />
      <div className={styles.split}>
        <section className={sheet.reveal} aria-labelledby="home-cyber-ops">
          <h3 className={`${sheet.cond} ${styles.leadName}`} id="home-cyber-ops">
            {t('nav.cyberOps')}
          </h3>
          <p className={styles.sub}>{security.gameSub}</p>
          <p className={styles.body}>{security.gameBody}</p>
          <p className={styles.more}>
            <ButtonLink to={href('cyberOpsHub', locale)}>{t('home.cyberOpsCta')}</ButtonLink>
          </p>
        </section>
        <section className={sheet.reveal} aria-labelledby="home-lab">
          <h3 className={`${sheet.wide} ${styles.nextName}`} id="home-lab">
            {security.labName}
          </h3>
          <p className={styles.sub}>{t('pages.securityLab.title')}</p>
          <p className={styles.body}>{security.labBody}</p>
          <p className={styles.more}>
            <ButtonLink to={href('securityLab', locale)} variant="secondary">
              {t('home.ctaLab')}
            </ButtonLink>
          </p>
        </section>
      </div>
    </Sheet>
  )
}

/**
 * Trayectoria dibujada a escala: una cota por etapa sobre un eje de meses. Las posiciones son atributos
 * SVG en porcentaje (sin estilos en línea, CSP); el texto accesible va aparte, oculto a la vista.
 */
function Trajectory({ data, place }: SheetArgs) {
  const { locale, t } = useLocale()
  const { timeline } = data.copy
  const month = data.months.length > 0 ? 100 / data.months.length : 0
  // La formación va primero (es lo más antiguo) y dice qué es en la línea del periodo.
  const { education } = data
  const rows = [
    ...(education
      ? [
          {
            slug: 'education',
            title: education.title,
            label: `${t('about.education')}: ${education.full}`,
            dateTime: education.dateTime,
            period: `${t('about.education')} · ${education.period}`,
            bar: education.bar,
            draft: false,
          },
        ]
      : []),
    ...data.timeline.map((stage) => ({ ...stage, label: stage.title })),
  ]
  return (
    <Sheet id={SHEET_IDS.timeline} tone={place.tone} labelledBy="home-timeline">
      <SheetHead
        place={place}
        titleId="home-timeline"
        title={t('timeline.title')}
        meta={{ strong: t('nav.about'), text: timeline.drawn }}
      />
      <div className={styles.tl}>
        <svg className={styles.defs} aria-hidden="true" focusable="false">
          <defs>
            <marker
              id="home-tl-a"
              viewBox="0 0 13 10"
              refX="13"
              refY="5"
              markerWidth="13"
              markerHeight="10"
              orient="auto-start-reverse"
              markerUnits="userSpaceOnUse"
            >
              <path className={styles.head} d="M0 0L13 5L0 10Z" />
            </marker>
            <marker
              id="home-tl-o"
              viewBox="0 0 12 12"
              refX="11"
              refY="6"
              markerWidth="12"
              markerHeight="12"
              orient="auto"
              markerUnits="userSpaceOnUse"
            >
              <path className={styles.open} d="M5 1L11 6L5 11" />
            </marker>
          </defs>
        </svg>
        <div className={styles.plot}>
          <div className={styles.tlGrid} aria-hidden="true">
            {data.months.map((m, i) => (
              <span key={`${m.label}-${String(i)}`} />
            ))}
          </div>
          <ol className={styles.dims}>
            {rows.map((stage) => {
              const start = stage.bar.start
              const end = start + stage.bar.width
              const left = start < 50
              return (
                <li key={stage.slug} className={sheet.reveal}>
                  <span className="visually-hidden">
                    {stage.label}, <time dateTime={stage.dateTime}>{stage.period}</time>
                  </span>
                  {stage.draft ? <DraftTag /> : null}
                  <svg className={styles.dim} aria-hidden="true" focusable="false">
                    <text
                      x={`${String(left ? start : end)}%`}
                      dx={left ? 8 : -8}
                      y="20"
                      textAnchor={left ? 'start' : 'end'}
                    >
                      <tspan className={styles.dimTitle}>{stage.title}</tspan>
                      <tspan
                        className={styles.dimPeriod}
                        x={`${String(left ? start : end)}%`}
                        dx={left ? 8 : -8}
                        dy="20"
                      >
                        {stage.period}
                      </tspan>
                    </text>
                    <line className={styles.ext} x1={`${String(start)}%`} x2={`${String(start)}%`} y1="44" y2="68" />
                    {stage.bar.open ? null : (
                      <line className={styles.ext} x1={`${String(end)}%`} x2={`${String(end)}%`} y1="44" y2="68" />
                    )}
                    <line
                      className={styles.dl}
                      x1={`${String(start)}%`}
                      x2={`${String(end)}%`}
                      y1="56"
                      y2="56"
                      markerStart="url(#home-tl-a)"
                      markerEnd={stage.bar.open ? 'url(#home-tl-o)' : 'url(#home-tl-a)'}
                    />
                  </svg>
                </li>
              )
            })}
          </ol>
          <svg className={styles.axis} aria-hidden="true" focusable="false">
            <line x1="0" x2="100%" y1="1.5" y2="1.5" />
          </svg>
          <ol className={styles.months} aria-hidden="true">
            {data.months.map((m, i) => (
              <li key={`${m.label}-${String(i)}`} data-year={m.year ? '' : undefined}>
                {m.label}
                {m.year ? <span>{m.year}</span> : null}
              </li>
            ))}
          </ol>
        </div>
        <p className={styles.scale}>
          <svg className={styles.scaleBar} aria-hidden="true" focusable="false">
            <path className={styles.ext} d="M1 0V9" />
            <line className={styles.ext} x1="1" x2={`${String(month)}%`} y1="9" y2="9" />
            <line className={styles.ext} x1={`${String(month)}%`} x2={`${String(month)}%`} y1="0" y2="9" />
          </svg>
          {timeline.scale}
        </p>
        <ul className={styles.key}>
          <li>
            <svg viewBox="0 0 44 12" aria-hidden="true" focusable="false">
              <path className={styles.ext} d="M1 1V11M1 6H43M43 1V11" />
            </svg>
            {timeline.closed}
          </li>
          <li>
            <svg viewBox="0 0 44 12" aria-hidden="true" focusable="false">
              <path className={styles.ext} d="M1 1V11M1 6H43M38 2L43 6L38 10" />
            </svg>
            {timeline.open}
          </li>
        </ul>
      </div>
      <p className={styles.more}>
        <ButtonLink to={`${href('about', locale)}#timeline`} variant="secondary">
          {t('timeline.more')}
        </ButtonLink>
      </p>
    </Sheet>
  )
}

/** Última hoja: los canales que existen (C4: ninguno todavía), la página de contacto y el cajetín. */
function Contact({ data, place }: SheetArgs) {
  const { locale, t } = useLocale()
  const { email, linkedin, github, cv } = site.contact
  const links = [
    isPending(email) ? null : { label: t('contact.email'), url: `mailto:${email}` },
    isPending(linkedin) ? null : { label: 'LinkedIn', url: linkedin },
    isPending(github) ? null : { label: 'GitHub', url: github },
    isPending(cv[locale]) ? null : { label: t('contact.cv'), url: cv[locale] },
  ].filter((link): link is { label: string; url: string } => link !== null)
  return (
    <Sheet id={SHEET_IDS.contact} tone={place.tone} labelledBy="home-contact" className={styles.foot}>
      <SheetHead
        place={place}
        titleId="home-contact"
        title={t('nav.contact')}
        meta={{ strong: data.copy.last.title, text: data.copy.last.note }}
      />
      <div className={styles.footGrid}>
        <div className={sheet.reveal}>
          {links.length > 0 ? (
            <ul className={styles.contact}>
              {links.map((link) => (
                <li key={link.label}>
                  <a href={link.url}>{link.label}</a>
                </li>
              ))}
            </ul>
          ) : (
            <PendingNotice>{isPending(email) ? email.pending : null}</PendingNotice>
          )}
          <p className={styles.more}>
            <ButtonLink to={href('contact', locale)}>{t('home.contactCta')}</ButtonLink>
          </p>
        </div>
        <TitleBlock data={data} place={place} title={t('nav.contact')} />
      </div>
    </Sheet>
  )
}
