// Blueprint 09 §3.3 (reescrito 2026-10-19): lista de las nueve misiones con separadores, no rejilla
// (anti-cliché de 03). «Jugar» ya NO es un enlace: inicia la misión DENTRO del juego (onStart(id)); no
// hay navegación ni páginas de misión. Las que tienen motor (PLAYABLE_MISSIONS) llevan «Jugar»; las demás
// dicen «Próximamente». Sin candados (G9): la única traba es una consecuencia del juego (sin sistema, sin
// wifi, servidor sin instalar o caído), que se explica con texto y la lista de lo que falta. Mismos
// colores que el tablero: completada verde, en progreso amarillo, sin completar rojo.
import { tr, type Locale, type MissionId } from '../../core/types'
import { MISSIONS, isPlayable } from '../missions'
import type { HubConsequences, MissionRecord, Missing } from '../state/types'
import shared from './apps.module.css'
import { appsCopy, fill, formatNumber, missingCopy } from './copy'
import { cx } from './cx'
import { PixelIcon } from './icons'
import type { ArtId } from './pixels'
import styles from './MissionsApp.module.css'

export interface MissionsAppProps {
  locale: Locale
  /** Misiones terminadas y sus puntos (estado del hub). */
  records: Readonly<Partial<Record<MissionId, MissionRecord>>>
  /** Puntos acumulados. */
  points: number
  /** Falta algo para jugar (sistema, wifi o servidor): no se puede iniciar ninguna misión. */
  locked: boolean
  /** Por qué (HubConsequences.reason), lo primero que falta. Por defecto, el servidor caído. */
  lockReason?: HubConsequences['reason']
  /** Todo lo que falta, en orden (HubConsequences.missing): se lista con dónde encontrar cada cosa. */
  missing?: readonly Missing[] | undefined
  /** Al pulsar «Jugar»: inicia la misión dentro del juego (el integrador abre la ventana Misión). */
  onStart: (id: MissionId) => void
}

type MissionState = 'completed' | 'started' | 'notPlayed' | 'soon'

const copy = appsCopy.missions

const STATE_CLASS: Readonly<Record<MissionState, string | undefined>> = {
  completed: styles.stateCompleted,
  started: styles.stateStarted,
  notPlayed: styles.stateTodo,
  soon: styles.stateSoon,
}

const LOCK_COPY = {
  'no-os': copy.lockedNoOs,
  'no-wifi': copy.lockedNoWifi,
  'no-server': copy.lockedNoServer,
  down: copy.locked,
} as const

/** Insignia de cada misión: los dibujos se llaman como la misión (pixels.ts). */
const badgeOf = (id: MissionId): ArtId => id

const stateOf = (id: MissionId, record: MissionRecord | undefined): MissionState =>
  record?.completed ? 'completed' : !isPlayable(id) ? 'soon' : record?.started ? 'started' : 'notPlayed'

export function MissionsApp({ locale, records, points, locked, lockReason, missing, onStart }: MissionsAppProps) {
  const pts = (n: number) => fill(tr(appsCopy.points.value, locale), { n: formatNumber(n, locale) })
  // El botón principal va en la primera misión jugable que aún no se completó (§3.3).
  const next = MISSIONS.find((mission) => isPlayable(mission.id) && !records[mission.id]?.completed)?.id

  return (
    <div className={cx(shared.app, styles.app)}>
      <div className={styles.header}>
        <p className={styles.total}>
          <PixelIcon art="points" size={16} />
          {fill(tr(copy.total, locale), { n: formatNumber(points, locale) })}
        </p>
        <p className={shared.note}>{tr(copy.rewardsSoon, locale)}</p>
      </div>

      {locked ? (
        <div className={styles.locked}>
          <PixelIcon art="srvDown" size={32} />
          <p>{tr(LOCK_COPY[lockReason ?? 'down'], locale)}</p>
          {missing && missing.length > 1 ? (
            <>
              <p className={styles.missingTitle}>{tr(copy.missingTitle, locale)}</p>
              <ul className={styles.missing}>
                {missing.map((item) => (
                  <li key={item}>{tr(missingCopy[item], locale)}</li>
                ))}
              </ul>
            </>
          ) : null}
        </div>
      ) : null}

      <ol className={styles.list}>
        {MISSIONS.map((mission) => {
          const title = `${tr(copy.mission, locale)} ${mission.number} · ${tr(mission.name, locale)}`
          const record = records[mission.id]
          const state = stateOf(mission.id, record)
          return (
            <li key={mission.id} className={cx(styles.item, state === 'soon' && styles.upcoming)}>
              <span className={styles.badge}>
                <PixelIcon art={badgeOf(mission.id)} size={32} />
              </span>
              <h3 className={styles.title}>{title}</h3>
              <p className={styles.summary}>{tr(mission.summary, locale)}</p>
              <p className={styles.meta}>
                <span className={styles.reward}>
                  <span className="visually-hidden">{tr(copy.reward, locale)} </span>
                  {fill(tr(copy.rewardValue, locale), { n: formatNumber(mission.reward, locale) })}
                </span>
                <span className={cx(styles.status, STATE_CLASS[state])}>
                  {state === 'completed' ? (
                    <PixelIcon art="stateOk" size={16} />
                  ) : (
                    <span className={styles.statusMark} aria-hidden="true" />
                  )}
                  {state === 'completed'
                    ? fill(tr(copy.completed, locale), { points: pts(record?.points ?? 0) })
                    : tr(copy[state], locale)}
                </span>
              </p>
              {isPlayable(mission.id) && !locked ? (
                <button
                  type="button"
                  className={cx(shared.button, mission.id === next && shared.primary, styles.play)}
                  onClick={() => {
                    onStart(mission.id)
                  }}
                >
                  {tr(copy.play, locale)} <span className="visually-hidden">{title}</span>
                </button>
              ) : null}
            </li>
          )
        })}
      </ol>
      <p className={cx(shared.note, styles.footer)}>{tr(copy.note, locale)}</p>
    </div>
  )
}
