// Dirección del hub de Cyber Ops (2026-10-19), 09 §12 (teclado completo, 1.4.1): la vista del tablero de
// misiones, dentro de la sala (como la noche por la ventana), al tocar el tablero de la pared izquierda.
// Muestra las nueve misiones con su estado en color y en texto (terminada en verde, empezada en amarillo,
// sin terminar en rojo, próximamente si todavía no tiene página), lo que le falta al jugador para poder
// jugarlas diciendo DÓNDE encontrar cada cosa (sin llevarlo ahí) y la nota del wifi con su clave.
// Escape o "Volver a la sala" la cierran; HubScene devuelve el foco al tablero.
import { useId, useRef } from 'react'
import { MISSION_IDS, tr, type L10n, type Locale } from '../../core/types'
import { missionById } from '../missions'
import type { Missing } from '../state/types'
import styles from './BoardView.module.css'
import { boardCopy } from './copy'
import { useDialog } from './overlay'
import { missionStatus, type Missions, type Wifi } from './status'

export interface BoardViewProps {
  locale: Locale
  missions: Missions
  /** Lo que falta para jugar, en orden. */
  missing: readonly Missing[]
  /** El wifi de la casa; sin él, la nota dice "—". */
  wifi: Wifi | undefined
  onClose: () => void
}

export function BoardView({ locale, missions, missing, wifi, onClose }: BoardViewProps) {
  const t = (text: L10n) => tr(text, locale)
  const titleId = useId()
  const root = useRef<HTMLDivElement>(null)
  useDialog(root, onClose)

  return (
    <div ref={root} className={styles.overlay} role="dialog" aria-labelledby={titleId} tabIndex={-1} data-board="">
      <div className={styles.head}>
        <p id={titleId} className={styles.title}>
          {t(boardCopy.title)}
        </p>
        <button
          type="button"
          className={styles.button}
          onClick={() => {
            onClose()
          }}
        >
          {t(boardCopy.close)}
        </button>
      </div>

      <div className={styles.body}>
        <ol className={styles.list} aria-label={t(boardCopy.missions)}>
          {MISSION_IDS.map((id) => {
            const status = missionStatus(id, missions[id])
            const def = missionById(id)
            return (
              <li key={id} className={styles.mission} data-mission={id} data-status={status}>
                <span className={styles.chip} aria-hidden="true" />
                <span className={styles.number}>{def.number}</span>
                <span className={styles.name}>{t(def.name)}</span>
                <span className={styles.label}>{t(boardCopy.status[status])}</span>
              </li>
            )
          })}
        </ol>

        <div className={styles.side}>
          <div className={styles.missing}>
            {missing.length > 0 ? (
              <>
                <p className={styles.subtitle}>{t(boardCopy.missingTitle)}</p>
                <ul className={styles.checklist}>
                  {missing.map((item) => (
                    <li key={item} data-missing={item}>
                      {t(boardCopy.missing[item])}
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <p className={styles.ready}>{t(boardCopy.ready)}</p>
            )}
          </div>

          <div className={styles.note} data-wifi-note="">
            <p className={styles.noteTitle}>{t(boardCopy.wifiTitle)}</p>
            <p>
              {t(boardCopy.network)}: <span translate="no">{wifi?.ssid ?? '—'}</span>
            </p>
            <p>
              {t(boardCopy.password)}: <span translate="no">{wifi?.password ?? '—'}</span>
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}
