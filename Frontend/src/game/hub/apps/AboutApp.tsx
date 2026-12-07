// Blueprint 09 §3.3 ("¿Qué significa?", texto literal en hubCopy.simulated) y §1.4 (contrato de
// autenticidad): qué es simulado en Cyber Ops, de dónde sale cada misión (César, 2026-10-21) y dónde
// está lo real. Las URLs las da quien integra.
import { useId } from 'react'
import { Link } from 'react-router'
import { ROUTED_MISSIONS, tr, type Locale } from '../../core/types'
import { hubCopy } from '../content'
import { missionById } from '../missions'
import shared from './apps.module.css'
import { appsCopy, missionOrigins } from './copy'
import { cx } from './cx'
import styles from './AboutApp.module.css'

export interface RealLink {
  label: string
  href: string
}

export interface AboutAppProps {
  locale: Locale
  /** Salidas a lo real (Security Lab, casos de estudio), ya localizadas. */
  realLinks: readonly RealLink[]
}

const copy = appsCopy.about

export function AboutApp({ locale, realLinks }: AboutAppProps) {
  const realId = useId()
  const originsId = useId()
  return (
    <div className={cx(shared.app, styles.app)}>
      <p className={styles.lede}>{tr(hubCopy.simulated, locale)}</p>
      <p className={shared.note}>{tr(copy.system, locale)}</p>
      <section className={styles.origins} aria-labelledby={originsId}>
        <h3 id={originsId} className={styles.realTitle}>
          {tr(copy.originsTitle, locale)}
        </h3>
        <p className={styles.realLead}>{tr(hubCopy.origin, locale)}</p>
        <dl className={styles.originList}>
          {ROUTED_MISSIONS.map((id) => {
            const mission = missionById(id)
            return (
              <div key={id} className={styles.origin}>
                <dt className={styles.originName}>
                  {mission.number} · {tr(mission.name, locale)}
                </dt>
                <dd className={styles.originText}>{tr(missionOrigins[id], locale)}</dd>
              </div>
            )
          })}
        </dl>
      </section>
      {realLinks.length > 0 ? (
        <section className={styles.real} aria-labelledby={realId}>
          <h3 id={realId} className={styles.realTitle}>
            {tr(hubCopy.realTitle, locale)}
          </h3>
          <p className={styles.realLead}>{tr(copy.realLead, locale)}</p>
          <ul className={styles.links}>
            {realLinks.map((link) => (
              <li key={link.href}>
                <Link className={styles.link} to={link.href} prefetch="intent">
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  )
}
