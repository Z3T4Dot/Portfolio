// Blueprint 02 §Home (identidad, trabajo seleccionado, cómo pienso, seguridad y Cyber Ops, timeline
// compacto y contacto; CTAs de 02 §CTAs), 01 §Los primeros 30 segundos y 00 (contrato de
// autenticidad). Desde el 2026-10-19 (decisión de César) el CTA secundario es el juego y la nota bajo
// los CTAs, el Security Lab. Dirección visual M1 Cianotipo: la Home es un juego de hojas de plano, una por zona
// (`data-zone`, la usa la flecha fija). Los rótulos de las hojas llegan por el loader (data.copy). Las
// hojas que listan contenido no se dibujan si están vacías: en producción, sin casos publicados, tampoco
// aparecen las del caso destacado.
import { Suspense, lazy } from 'react'
import { Link } from 'react-router'
import { ButtonLink } from '../../components/ui/Button'
import { site } from '../../content/site'
import { href, useLocale } from '../../i18n'
import type { HomeData } from './data'
import styles from './HomePage.module.css'
import { SHEET_IDS } from './ids'
import { Sheet, sheetPlace, type SheetPlace } from './sheet'

// Chunks diferidos (ADR-0013: presupuesto de código propio de Home), creados una sola vez a nivel de
// módulo, como la prosa de routes/case.tsx. Las hojas del caso destacado (con el motor de layout del
// diagrama) solo se piden si hay un caso visible, que en producción hoy no existe (todos son draft).
// Lo que queda bajo el pliegue (el pie de la hoja de inicio y las hojas siguientes) sale en el HTML
// prerenderizado, con su CSS, y se hidrata cuando llega su chunk.
const SpotlightSheets = lazy(() => import('./SpotlightSheets').then((module) => ({ default: module.SpotlightSheets })))
const HeroFoot = lazy(() => import('./LowerSheets').then((module) => ({ default: module.HeroFoot })))
const LowerSheets = lazy(() => import('./LowerSheets').then((module) => ({ default: module.LowerSheets })))

export function HomePage({ data }: { data: HomeData }) {
  return (
    <div data-bleed>
      <Hero data={data} place={sheetPlace(data.sheets, data.copy.sheet, SHEET_IDS.start)} />
      {data.spotlight ? (
        <Suspense fallback={null}>
          <SpotlightSheets data={data} spotlight={data.spotlight} />
        </Suspense>
      ) : null}
      <Suspense fallback={null}>
        <LowerSheets data={data} />
      </Suspense>
    </div>
  )
}

/** Hoja 1: quién es y a dónde ir (01); al pie, las convenciones, el índice de hojas y el cajetín. */
function Hero({ data, place }: { data: HomeData; place: SheetPlace }) {
  const { locale, t } = useLocale()
  const { copy } = data
  const name = (
    <>
      <span className={styles.w}>{site.givenName}</span> <span className={styles.w}>{site.familyName}</span>
    </>
  )
  return (
    <Sheet id={SHEET_IDS.start} tone={place.tone} labelledBy="home-name" className={styles.hero}>
      <div className={styles.heroIn}>
        <p className={styles.heroMeta}>
          {place.label} · {t('nav.home')}
        </p>
        <div className={styles.nameWrap}>
          <p className={styles.nameTrace} aria-hidden="true">
            {name}
          </p>
          <h1 className={styles.name} id="home-name">
            {name}
          </h1>
          <div className={styles.cons} aria-hidden="true">
            <span className={`${styles.cl} ${styles.clCap}`}>
              <em>{copy.construction.cap}</em>
            </span>
            <span className={`${styles.cl} ${styles.clX}`}>
              <em>{copy.construction.xHeight}</em>
            </span>
            <span className={`${styles.cl} ${styles.clBase}`}>
              <em>{copy.construction.baseline}</em>
            </span>
          </div>
        </div>
        <div className={styles.callout}>
          <svg className={styles.leader} aria-hidden="true" focusable="false">
            <line className={styles.ld} pathLength="1" x1="100%" y1="0" x2="86%" y2="100%" />
            <line className={`${styles.ld} ${styles.ld2}`} pathLength="1" x1="86%" y1="100%" x2="0" y2="100%" />
            <circle className={styles.dot} cx="100%" cy="0" r="6" />
          </svg>
          <p className={styles.role}>{site.role[locale]}</p>
          <p className={styles.pos}>{site.positioning[locale]}</p>
        </div>
        <div className={styles.ctas}>
          <ButtonLink to={href('work', locale)}>{t('home.ctaWork')}</ButtonLink>
          <ButtonLink to={href('cyberOpsHub', locale)} variant="secondary">
            {t('home.cyberOpsCta')}
          </ButtonLink>
          <p className={styles.ctaNote}>
            {copy.alsoLab.lead}:{' '}
            <Link to={href('securityLab', locale)} prefetch="intent" viewTransition>
              {t('nav.securityLab')}
            </Link>
            , {copy.alsoLab.text}
          </p>
        </div>
        <Suspense fallback={null}>
          <HeroFoot data={data} place={place} />
        </Suspense>
      </div>
    </Sheet>
  )
}
