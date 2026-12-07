// Blueprint 09 §3.4 y §6–§8 (reescritos 2026-10-19): la ventana Misión del escritorio del PC. Briefing →
// objetivos en vivo → debrief, todo DENTRO del juego. No sustituye la consola por botones: el jugador
// opera srv-01 desde la terminal y aquí ve el briefing, la lista de objetivos (que se marcan solos al
// leer la simulación) y, al terminar, el resumen con los puntos. Las decisiones de analista que no tienen
// comando propio (clasificar, causa raíz, postmortem) se eligen aquí. Reglas: sin `style` inline (CSP),
// controles nativos, foco al cambiar de fase, anuncios en role="status".
import { useCallback, useEffect, useMemo, useRef } from 'react'
import { tr, type Locale, type MissionId } from '../../core/types'
import { missionById } from '../missions'
import { useHub } from '../state/HubProvider'
import shared from '../apps/apps.module.css'
import { cx } from '../apps/cx'
import styles from './MissionApp.module.css'
import { missionUi as ui, fillMission as fill } from './content'
import { PLAYABLE_MISSIONS, engineFor, buildFirewallScenario, DETECTION_TIMELINE } from './engines'
import { missionStore } from './store'
import type { MissionExitLinks } from './types'
import { missionSeed, stageMission } from './sim-adapter'
import { useMissionRun } from './useMissionRun'
import type { ChoiceOption, MissionProgress, ObjectiveDef } from './types'

export interface MissionAppProps {
  locale: Locale
  /** Misión a mostrar si no hay una en curso (la que abrió «Jugar» o la terminal). */
  missionId?: MissionId
  /** Volver a la sala (lo da el integrador). */
  onExit?: (() => void) | undefined
  /** URLs del portafolio para las salidas «Lo real» (opcional). */
  realLinks?: MissionExitLinks | undefined
}

export function MissionApp({ locale, missionId, onExit, realLinks }: MissionAppProps) {
  const run = useMissionRun()
  const { snapshot, dispatch } = useHub()
  const active: MissionId | null = run?.id ?? missionId ?? null
  const engine = active ? engineFor(active) : null

  const progress = useMemo<MissionProgress | null>(
    () => (engine && run ? engine.check({ snapshot, run }) : null),
    [engine, run, snapshot],
  )

  // Al completarse los objetivos obligatorios: suma los puntos al hub una vez y pasa a debrief.
  useEffect(() => {
    if (!engine || run?.phase !== 'playing' || !progress?.complete) return
    const points = Math.min(engine.reward, progress.points)
    dispatch({ type: 'mission/completed', mission: engine.id, points })
    missionStore.complete({ points, breakdown: progress.breakdown, outcome: 'success' })
  }, [engine, run, progress, dispatch])

  const heading = useRef<HTMLHeadingElement>(null)
  const phase = run?.phase ?? 'briefing'
  // Foco al encabezado al cambiar de fase (lector de pantalla).
  useEffect(() => {
    heading.current?.focus()
  }, [phase, active])

  const begin = useCallback(() => {
    if (!engine) return
    const seed = missionSeed(snapshot, engine.id)
    missionStore.open(engine.id, seed)
    stageMission(dispatch, snapshot, engine.id, seed)
    missionStore.begin(snapshot.sim.now)
    dispatch({ type: 'mission/started', mission: engine.id })
  }, [engine, snapshot, dispatch])

  if (!engine || !active) {
    return (
      <div className={cx(shared.app, styles.app)}>
        <p className={shared.note}>{tr(ui.choose, locale)}</p>
      </div>
    )
  }

  const def = missionById(engine.id)
  const title = tr(def.name, locale)

  return (
    <div className={cx(shared.app, styles.app)}>
      <header className={styles.head}>
        <h3 className={styles.title} ref={heading} tabIndex={-1}>
          {title}
        </h3>
        <span className={shared.tag}>{tr(ui.simulated, locale)}</span>
      </header>

      {phase === 'briefing' ? (
        <Briefing locale={locale} engineId={engine.id} onStart={begin} onExit={onExit} />
      ) : phase === 'playing' && progress ? (
        <Playing locale={locale} engineId={engine.id} progress={progress} onExit={onExit} />
      ) : phase === 'debrief' ? (
        <Debrief locale={locale} engineId={engine.id} realLinks={realLinks} onExit={onExit} />
      ) : null}
    </div>
  )
}

// --- Fases ---

function Briefing({
  locale,
  engineId,
  onStart,
  onExit,
}: {
  locale: Locale
  engineId: MissionId
  onStart: () => void
  onExit?: (() => void) | undefined
}) {
  const engine = engineFor(engineId)
  if (!engine) return null
  return (
    <div className={styles.section}>
      <h4 className={styles.h4}>{tr(ui.briefingTitle, locale)}</h4>
      {engine.briefing.situation.map((line, i) => (
        <p key={i} className={styles.para}>
          {tr(line, locale)}
        </p>
      ))}
      <p className={cx(shared.note, styles.sim)}>{tr(engine.briefing.simulated, locale)}</p>
      <h4 className={styles.h4}>{tr(ui.objectivesTitle, locale)}</h4>
      <ul className={styles.objList}>
        {engine.objectives.map((obj) => (
          <li key={obj.id} className={styles.objPreview}>
            <span className={styles.objName}>{tr(obj.label, locale)}</span>{' '}
            <span className={styles.flag}>
              {obj.required ? tr(ui.required, locale) : tr(ui.optional, locale)} · {obj.points} pts
            </span>
          </li>
        ))}
      </ul>
      <p className={shared.note}>{tr(ui.toolsHint, locale)}</p>
      <p className={styles.reward}>{fill(tr(ui.reward, locale), { n: engine.reward })}</p>
      <div className={styles.actions}>
        <button type="button" className={cx(shared.button, shared.primary)} onClick={onStart}>
          {tr(ui.start, locale)}
        </button>
        {onExit ? (
          <button type="button" className={shared.button} onClick={onExit}>
            {tr(ui.backToRoom, locale)}
          </button>
        ) : null}
      </div>
    </div>
  )
}

function Playing({
  locale,
  engineId,
  progress,
  onExit,
}: {
  locale: Locale
  engineId: MissionId
  progress: MissionProgress
  onExit?: (() => void) | undefined
}) {
  const engine = engineFor(engineId)
  const run = useMissionRun()
  if (!engine || !run) return null
  const statusOf = (id: string) => progress.statuses.find((s) => s.id === id)
  const doneCount = progress.statuses.filter((s) => s.done).length

  return (
    <div className={styles.section}>
      <p className={styles.points}>{fill(tr(ui.progress, locale), { n: progress.points, total: engine.reward })}</p>
      {/* Anuncio de avance para lector de pantalla */}
      <p className="visually-hidden" role="status">
        {fill(tr(ui.progress, locale), { n: progress.points, total: engine.reward })} · {doneCount}/
        {progress.statuses.length}
      </p>

      <ScenarioPanel locale={locale} engineId={engineId} seed={run.seed} />

      <ol className={styles.objList}>
        {engine.objectives.map((obj) => {
          const status = statusOf(obj.id)
          const done = status?.done ?? false
          return (
            <li key={obj.id} className={cx(styles.obj, done && styles.objDone)}>
              <p className={styles.objHead}>
                <span className={cx(styles.mark, done ? styles.markDone : styles.markTodo)} aria-hidden="true" />
                <span className={styles.objName}>{tr(obj.label, locale)}</span>
                <span className={cx(styles.state, done ? styles.stateOk : styles.stateTodo)}>
                  {done ? tr(ui.done, locale) : tr(ui.pending, locale)} · {status?.points ?? 0}/{obj.points}
                </span>
              </p>
              {obj.detail ? <p className={styles.detail}>{tr(obj.detail, locale)}</p> : null}
              {obj.choice ? <ChoiceControl locale={locale} objectiveId={obj.id} choice={obj.choice} run={run} /> : null}
              {obj.hint ? (
                <details
                  className={styles.hintBox}
                  onToggle={(e) => {
                    if (e.currentTarget.open) missionStore.openHint(obj.id)
                  }}
                >
                  <summary>{tr(ui.hint, locale)}</summary>
                  <p className={styles.detail}>{tr(obj.hint, locale)}</p>
                </details>
              ) : null}
            </li>
          )
        })}
      </ol>

      <div className={styles.actions}>
        <button
          type="button"
          className={shared.button}
          onClick={() => {
            missionStore.abandon()
          }}
        >
          {tr(ui.abandon, locale)}
        </button>
        {onExit ? (
          <button type="button" className={shared.button} onClick={onExit}>
            {tr(ui.backToRoom, locale)}
          </button>
        ) : null}
      </div>
    </div>
  )
}

function Debrief({
  locale,
  engineId,
  realLinks,
  onExit,
}: {
  locale: Locale
  engineId: MissionId
  realLinks?: MissionExitLinks | undefined
  onExit?: (() => void) | undefined
}) {
  const engine = engineFor(engineId)
  const run = useMissionRun()
  const { snapshot } = useHub()
  if (!engine || !run?.result) return null
  const result = run.result
  const next = PLAYABLE_MISSIONS.find((id) => id !== engineId && !snapshot.missions[id]?.completed)

  const openNext = () => {
    if (!next) return
    missionStore.open(next, missionSeed(snapshot, next))
  }

  return (
    <div className={styles.section}>
      <p className={styles.completed} role="status">
        {tr(ui.completed, locale)}
      </p>
      <ul className={styles.breakdown}>
        {result.breakdown.map((entry) => (
          <li key={entry.id}>
            <span>{tr(entry.label, locale)}</span>
            <span className={styles.bpts}>{fill(tr(ui.pts, locale), { n: entry.points })}</span>
          </li>
        ))}
      </ul>
      <p className={styles.total}>{fill(tr(ui.total, locale), { n: result.points })}</p>

      <h4 className={styles.h4}>{tr(ui.whatHappened, locale)}</h4>
      {engine.debrief.what.map((line, i) => (
        <p key={i} className={styles.para}>
          {tr(line, locale)}
        </p>
      ))}
      <h4 className={styles.h4}>{tr(ui.idea, locale)}</h4>
      <p className={styles.idea}>{tr(engine.debrief.idea, locale)}</p>
      <h4 className={styles.h4}>{tr(ui.nextUp, locale)}</h4>
      <p className={styles.para}>{tr(engine.debrief.transition, locale)}</p>

      {realLinks && engine.exits.length > 0 ? (
        <>
          <h4 className={styles.h4}>{tr(ui.real, locale)}</h4>
          <ul className={styles.exits}>
            {engine.exits.map((exit) => (
              <li key={exit.route}>
                <a
                  className={styles.exit}
                  href={exit.hash ? `${realLinks[exit.route]}#${exit.hash}` : realLinks[exit.route]}
                >
                  {tr(exit.label, locale)}
                </a>
                <span className={shared.note}> — {tr(exit.note, locale)}</span>
              </li>
            ))}
          </ul>
        </>
      ) : null}

      <div className={styles.actions}>
        {next ? (
          <button type="button" className={cx(shared.button, shared.primary)} onClick={openNext}>
            {tr(ui.next, locale)}
          </button>
        ) : null}
        {onExit ? (
          <button type="button" className={shared.button} onClick={onExit}>
            {tr(ui.backToRoom, locale)}
          </button>
        ) : null}
      </div>
    </div>
  )
}

// --- Piezas ---

function ChoiceControl({
  locale,
  objectiveId,
  choice,
  run,
}: {
  locale: Locale
  objectiveId: string
  choice: NonNullable<ObjectiveDef['choice']>
  run: { answers: Readonly<Record<string, readonly string[]>> }
}) {
  const selected = run.answers[objectiveId] ?? []
  const toggle = (optId: string) => {
    if (choice.kind === 'single') {
      missionStore.answer(objectiveId, [optId])
    } else {
      const set = new Set(selected)
      if (set.has(optId)) set.delete(optId)
      else set.add(optId)
      missionStore.answer(objectiveId, [...set])
    }
  }
  const name = `cx-mission-${objectiveId}`
  const selectionLimit = objectiveId === 'postmortem' && choice.kind === 'multi' ? 3 : null
  return (
    <fieldset className={styles.choice}>
      <legend className={styles.legend}>{tr(choice.prompt, locale)}</legend>
      {choice.options.map((opt: ChoiceOption) => {
        const checked = selected.includes(opt.id)
        const limitReached = selectionLimit !== null && selected.length >= selectionLimit && !checked
        return (
          <label key={opt.id} className={styles.option}>
            <input
              type={choice.kind === 'single' ? 'radio' : 'checkbox'}
              name={name}
              value={opt.id}
              checked={checked}
              disabled={limitReached}
              onChange={() => {
                toggle(opt.id)
              }}
            />
            <span>
              {tr(opt.label, locale)}
              {opt.note ? <span className={styles.optNote}> — {tr(opt.note, locale)}</span> : null}
            </span>
          </label>
        )
      })}
    </fieldset>
  )
}

function ScenarioPanel({ locale, engineId, seed }: { locale: Locale; engineId: MissionId; seed: number }) {
  if (engineId === 'firewall') {
    const scenario = buildFirewallScenario(seed)
    return (
      <div className={styles.scenario}>
        <p className={styles.scTitle}>{tr(ui.scenarioWave, locale)}</p>
        <ul className={styles.log}>
          {scenario.attackers.map((a) => (
            <li key={a.ip}>
              <code translate="no">{a.ip}</code> <code translate="no">{a.request}</code>
            </li>
          ))}
        </ul>
        <p className={styles.scTitle}>{tr(ui.scenarioLegit, locale)}</p>
        <ul className={styles.log}>
          {scenario.legit.map((l) => (
            <li key={l.ip}>
              <code translate="no">{l.ip}</code> <code translate="no">{l.request}</code>
            </li>
          ))}
        </ul>
        <p className={shared.note}>{tr(ui.scenarioNote, locale)}</p>
      </div>
    )
  }
  if (engineId === 'detection') {
    return (
      <div className={styles.scenario}>
        <p className={styles.scTitle}>{tr(ui.scenarioAuth, locale)}</p>
        <ul className={styles.log}>
          {DETECTION_TIMELINE.map((line, i) => (
            <li key={i}>
              <code translate="no">{line}</code>
            </li>
          ))}
        </ul>
        <p className={shared.note}>{tr(ui.scenarioAuthNote, locale)}</p>
      </div>
    )
  }
  return null
}
