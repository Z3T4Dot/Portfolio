// Blueprint 02 §Navegación (footer: Contacto, Security Lab, Cómo está hecho este sitio, idioma y
// fecha de la última actualización; Cyber Ops pasó al header el 2026-10-19), al final de cada página. Dentro va también la flecha fija para
// bajar (ScrollDock), que necesita script y por eso no está en la 404 estática.
import { BUILD_DATE } from '../../env'
import { useLocale } from '../../i18n'
import { formatDate } from '../../lib/date'
import { LanguageSwitch } from './LanguageSwitch'
import { FOOTER_ITEMS } from './nav-items'
import { NavLinks } from './NavLinks'
import { ScrollDock } from './ScrollDock'
import styles from './SiteFooter.module.css'

interface SiteFooterProps {
  staticPage: boolean
}

export function SiteFooter({ staticPage }: SiteFooterProps) {
  const { locale, t } = useLocale()
  return (
    <footer className={styles.footer}>
      <div className={styles.inner}>
        <nav aria-label={t('footer.label')}>
          <NavLinks items={FOOTER_ITEMS} className={styles.list} linkClassName={styles.link} />
        </nav>
        <LanguageSwitch toHome={staticPage} />
        {/* Fecha del commit desplegado (13: VITE_BUILD_DATE). Sin ella no se muestra ninguna. */}
        {BUILD_DATE ? (
          <p className={styles.updated}>
            <time dateTime={BUILD_DATE}>{t('footer.updated', { date: formatDate(BUILD_DATE, locale) })}</time>
          </p>
        ) : null}
      </div>
      {staticPage ? null : <ScrollDock />}
    </footer>
  )
}
