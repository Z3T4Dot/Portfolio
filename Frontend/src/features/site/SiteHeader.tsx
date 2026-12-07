// Blueprint 02 §Navegación (header: nombre → Home · Trabajo · Seguridad · Criterio · Sobre mí ·
// Contacto · idioma · tema; Seguridad lleva a Cyber Ops desde el 2026-10-19) y 03 §Componentes
// visuales (SiteHeader fijo).
import { Link, useLocation } from 'react-router'
import { site } from '../../content/site'
import { href, useLocale } from '../../i18n'
import { LanguageSwitch } from './LanguageSwitch'
import { MobileNav } from './MobileNav'
import { HEADER_ITEMS, currentState } from './nav-items'
import { NavLinks } from './NavLinks'
import styles from './SiteHeader.module.css'
import { ThemeToggle } from './ThemeToggle'

interface SiteHeaderProps {
  /** 404 estática (sin JS): sin selector de tema y con el menú móvil nativo. */
  staticPage: boolean
}

export function SiteHeader({ staticPage }: SiteHeaderProps) {
  const { locale, t } = useLocale()
  const { pathname } = useLocation()
  const home = href('home', locale)
  return (
    <header className={styles.header}>
      <div className={styles.bar}>
        <Link
          className={styles.name}
          to={home}
          prefetch="intent"
          viewTransition
          aria-current={currentState(pathname, home)}
        >
          {/* Marca M1: una hoja con su cajetín. */}
          <svg className={styles.mark} viewBox="0 0 28 28" aria-hidden="true" focusable="false">
            <path d="M1 1H27V27H1ZM1 19H27M17 19V27" />
          </svg>
          {site.name}
        </Link>
        <nav className={styles.nav} aria-label={t('nav.label')}>
          <NavLinks items={HEADER_ITEMS} className={styles.list} linkClassName={styles.link} />
        </nav>
        <div className={styles.controls}>
          <LanguageSwitch toHome={staticPage} />
          {staticPage ? null : <ThemeToggle />}
        </div>
        <MobileNav staticPage={staticPage} />
      </div>
    </header>
  )
}
