// Abajo al centro, fijo, un parche angosto de vidrio sobre el plano que se desintegra hacia arriba,
// con la flecha para bajar dentro. Angosto a propósito: no tapa el contenido de las hojas. El dibujo
// del plano son dos SVG estáticos de public/blueprint/ usados como máscaras CSS (sin data: URIs, CSP).
import { ScrollCue } from './ScrollCue'
import styles from './ScrollDock.module.css'

export function ScrollDock() {
  return (
    <div className={styles.dock}>
      <div className={styles.patch} aria-hidden="true">
        <div className={styles.blur} />
        <div className={styles.tint} />
        <div className={styles.blueprint} />
      </div>
      <ScrollCue />
    </div>
  )
}
