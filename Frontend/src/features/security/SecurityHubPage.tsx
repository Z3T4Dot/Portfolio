// Blueprint 08 §7.1 (hub corto: orienta, no impresiona) con el orden del 2026-10-19 (02 §Navegación: Cyber
// Ops es el escenario principal y el lab, el laboratorio real detrás): encabezado y un párrafo; Cyber Ops
// con su botón principal y la etiqueta de datos simulados; el Wazuh SOC Lab como entrada de lista (no
// tarjeta con sombra) con REAL, PÚBLICO y su alcance; la seguridad de cada caso visible; los ensayos que
// respalda el lab; y "Lo que viene", solo PLANEADO y en su propio bloque (00, eje 1). Un caso `draft`
// solo aparece en la vista previa de desarrollo, marcado (05, verificación 10).
import { Link } from 'react-router'
import { ButtonLink } from '../../components/ui/Button'
import { DraftTag } from '../../components/ui/DevMarks'
import { PageHeader } from '../../components/ui/PageHeader'
import { ClassificationTag, StatusTag } from '../../components/ui/Tag'
import { href, useLocale } from '../../i18n'
import type { SecurityHubData } from './data'
import styles from './SecurityHubPage.module.css'

export function SecurityHubPage({ data }: { data: SecurityHubData }) {
  const { locale, t } = useLocale()
  const { copy } = data
  return (
    <div className={styles.page}>
      <PageHeader title={t('pages.securityHub.title')} lede={copy.lede} />

      <section className={styles.section} aria-labelledby="security-cyber-ops">
        <div className={styles.head}>
          <h2 id="security-cyber-ops">{copy.cyberOps.title}</h2>
          <ClassificationTag>{copy.cyberOps.tag}</ClassificationTag>
        </div>
        <p className={styles.prose}>{copy.cyberOps.body}</p>
        <p>
          <ButtonLink to={href('cyberOpsHub', locale)}>{t('home.cyberOpsCta')}</ButtonLink>
        </p>
      </section>

      <section className={styles.section} aria-labelledby="security-lab">
        <h2 id="security-lab">{copy.lab.title}</h2>
        <ul className={styles.rows}>
          <li className={styles.row}>
            <h3 className={styles.rowTitle}>
              <Link className={styles.rowLink} to={data.lab.href} prefetch="intent" viewTransition>
                {data.lab.title}
              </Link>
            </h3>
            <p className={styles.line}>{data.lab.line}</p>
            <dl className={styles.meta}>
              <div>
                <dt>{copy.lab.scope}</dt>
                <dd>{data.lab.scope}</dd>
              </div>
            </dl>
            <div className={styles.tags}>
              <StatusTag state={data.lab.existence}>{t(`existence.${data.lab.existence}`)}</StatusTag>
              <ClassificationTag>{t(`confidentiality.${data.lab.confidentiality}`)}</ClassificationTag>
            </div>
          </li>
        </ul>
      </section>

      {data.cases.length > 0 ? (
        <section className={styles.section} aria-labelledby="security-cases">
          <h2 id="security-cases">{copy.cases.title}</h2>
          <p className={styles.prose}>{copy.cases.intro}</p>
          <ul className={styles.links}>
            {data.cases.map((item) => (
              <li key={item.slug}>
                <Link to={item.href} prefetch="intent" viewTransition>
                  {item.title}
                </Link>
                {item.draft ? <DraftTag /> : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {data.essays.length > 0 ? (
        <section className={styles.section} aria-labelledby="security-essays">
          <h2 id="security-essays">{copy.essays.title}</h2>
          <ul className={styles.essays}>
            {data.essays.map((item) => (
              <li key={item.slug}>
                <h3 className={styles.essayTitle}>
                  <Link to={item.href} prefetch="intent" viewTransition>
                    {item.title}
                  </Link>
                  {item.draft ? <DraftTag /> : null}
                </h3>
                <p className={styles.thesis}>{item.thesis}</p>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {/* Lo PLANEADO va solo, con su etiqueta y la línea fantasma del plano (00, eje 1). */}
      {data.next.length > 0 ? (
        <section className={`${styles.section} ${styles.planned}`} aria-labelledby="security-next">
          <div className={styles.head}>
            <h2 id="security-next">{copy.next}</h2>
            <StatusTag state="planned">{t('existence.planned')}</StatusTag>
          </div>
          <ul className={styles.plannedList}>
            {data.next.map((text) => (
              <li key={text}>{text}</li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  )
}
