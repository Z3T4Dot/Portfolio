// Contrato de la ronda 5 (§5) y Blueprint 09 §12 (accesibilidad): piezas comunes de las páginas del
// navegador del PC.
// - SimLink: un enlace de verdad (<a>, se recorre con Tab y se anuncia como enlace) que navega DENTRO del
//   navegador simulado. Su href es "#" + la dirección simulada: así nunca apunta a una red real (abrirlo
//   en otra pestaña solo abre esta misma página del portafolio).
// - PageHeading: el título de cada página. Si la navegación lo pidió, toma el foco al montarse (también
//   cuando llega tarde, como el de la guía, que se carga aparte).
// - Explain: el recuadro "Qué significa", el modo aprendizaje del navegador.
import { createContext, useContext, useEffect, useRef, type ReactNode } from 'react'
import { tr, type Locale } from '../../core/types'
import { browserCopy } from './copy'
import styles from './BrowserApp.module.css'

export interface BrowserNav {
  /** Abre `url` en el navegador simulado (como un clic en un enlace: entra al historial). */
  navigate: (url: string) => void
  /** true una sola vez si la última navegación pidió llevar el foco al título de la página. */
  takeFocus: () => boolean
}

const NavContext = createContext<BrowserNav | null>(null)

export const NavProvider = NavContext

export function SimLink({ href, children, className }: { href: string; children: ReactNode; className?: string }) {
  const nav = useContext(NavContext)
  return (
    <a
      className={className ?? styles.link}
      href={`#${href}`}
      translate="no"
      onClick={(event) => {
        // También con Ctrl o Mayús: la dirección no existe fuera de la simulación.
        event.preventDefault()
        nav?.navigate(href)
      }}
    >
      {children}
    </a>
  )
}

export function PageHeading({ children, lang }: { children: ReactNode; lang?: string | undefined }) {
  const nav = useContext(NavContext)
  const ref = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    if (nav?.takeFocus()) ref.current?.focus({ preventScroll: false })
  }, [nav])
  return (
    <h3 ref={ref} className={styles.pageTitle} tabIndex={-1} lang={lang}>
      {children}
    </h3>
  )
}

export function Explain({ locale, children }: { locale: Locale; children: ReactNode }) {
  return (
    <aside className={styles.explain} aria-label={tr(browserCopy.explain, locale)}>
      <p className={styles.explainLabel} aria-hidden="true">
        {tr(browserCopy.explain, locale)}
      </p>
      {children}
    </aside>
  )
}
