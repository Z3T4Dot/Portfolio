// Contrato de la ronda 5 §4.4: la app Logs es el JOURNAL de srv-01 reenviado al PC (un log forwarder),
// de solo lectura. Es la misma fuente que `journalctl` y el Monitor (server/sim/journal.ts): no hay un
// generador aparte. Sin wifi, el reenvío se detiene, lo dice y muestra la última línea que llegó
// (dirección del owner: sin red, en el PC no "sigue funcionando" nada de srv-01). srv-01 caído: dice que
// no responde y hace cuánto fue el último dato. role="log" sin aria-live (anunciar cada línea sería
// inusable, §12.2); solo se anuncia la cuenta del filtro.
import { useMemo, useRef, useState, useLayoutEffect } from 'react'
import { tr, type Locale } from '../../core/types'
import { useHub } from '../state/HubProvider'
import { minutesSince } from '../server/monitor'
import { shippedJournal } from '../server/sim/journal'
import { clockTime } from '../server/sim/catalog'
import type { JournalEntry } from '../server/sim/types'
import shared from './apps.module.css'
import { appsCopy, fill, formatNumber } from './copy'
import { cx } from './cx'
import styles from './LogsApp.module.css'

export interface LogsAppProps {
  locale: Locale
}

const copy = appsCopy.logs

/** Nivel visible (como journalctl): err/crit/… → ERROR, warning → WARN, info/notice → INFO, debug → DEBUG. */
function levelOf(entry: JournalEntry): { label: string; className: string | undefined } {
  if (entry.p <= 3) return { label: 'ERROR', className: styles.error }
  if (entry.p === 4) return { label: 'WARN', className: styles.warn }
  if (entry.p === 7) return { label: 'DEBUG', className: styles.debug }
  return { label: 'INFO', className: styles.info }
}

const identOf = (entry: JournalEntry): string => (entry.pid > 0 ? `${entry.id}[${String(entry.pid)}]` : entry.id)

export function LogsApp({ locale }: LogsAppProps) {
  const { snapshot } = useHub()
  const sim = snapshot.sim
  const online = snapshot.os.installed && snapshot.wifi?.connected === true
  const reachable = sim.host === 'up'
  const [filter, setFilter] = useState('')
  const [announcement, setAnnouncement] = useState('')
  const scrollRef = useRef<HTMLDivElement>(null)
  const stickRef = useRef(true)

  // Lo que llegó al PC por el reenvío (hasta el cursor pc.shipped). Sin red, no llega nada nuevo.
  const received = useMemo(() => shippedJournal(sim), [sim])
  const needle = filter.trim().toLowerCase()
  const shown = useMemo(
    () =>
      needle
        ? received.filter(
            (entry) =>
              `${identOf(entry)} ${entry.m}`.toLowerCase().includes(needle) ||
              levelOf(entry).label.toLowerCase().includes(needle),
          )
        : received,
    [received, needle],
  )
  const lastSeq = shown.at(-1)?.n ?? -1

  useLayoutEffect(() => {
    const scroller = scrollRef.current
    if (scroller && stickRef.current) scroller.scrollTop = scroller.scrollHeight
  }, [lastSeq, shown.length])

  const t = (value: { es: string; en: string }) => tr(value, locale)

  // Estado del reenvío: sin red, srv-01 caído, o en vivo.
  const live = online && reachable
  const status = !online
    ? copy.offline
    : !reachable
      ? fill(t(copy.unreachable), { n: minutesSince(snapshot, sim.now) })
      : copy.live
  const statusText = typeof status === 'string' ? status : t(status)

  const total = formatNumber(received.length, locale)
  const count = needle
    ? fill(t(copy.countFiltered), { shown: formatNumber(shown.length, locale), total })
    : fill(t(copy.count), { n: total })

  const lastLine = received.at(-1)

  return (
    <div className={cx(shared.app, styles.app)}>
      <div className={styles.toolbar}>
        <label className={styles.filter}>
          <span className={styles.filterLabel}>{t(copy.filter)}</span>
          <input
            className={styles.input}
            type="search"
            value={filter}
            placeholder={t(copy.filterPlaceholder)}
            spellCheck={false}
            autoComplete="off"
            onChange={(event) => {
              const value = event.target.value
              setFilter(value)
              const low = value.trim().toLowerCase()
              const n = low
                ? received.filter((entry) => `${identOf(entry)} ${entry.m}`.toLowerCase().includes(low)).length
                : received.length
              setAnnouncement(fill(t(copy.announceMatches), { n: formatNumber(n, locale) }))
            }}
          />
        </label>
      </div>

      <p className={styles.meta}>
        <span className={cx(styles.state, live && styles.stateLive)}>
          <span className={styles.stateMark} aria-hidden="true" />
          {statusText}
        </span>
        <span className={styles.count}>{count}</span>
        <span className={shared.tag}>{t(appsCopy.simulated)}</span>
      </p>

      {!online ? <p className={cx(shared.note, styles.empty)}>{t(copy.offlineWhy)}</p> : null}
      {online && !reachable && received.length === 0 ? (
        <p className={cx(shared.note, styles.empty)}>{t(copy.waiting)}</p>
      ) : null}

      <div
        ref={scrollRef}
        className={styles.scroller}
        role="log"
        aria-live="off"
        aria-label={t(copy.region)}
        // eslint-disable-next-line jsx-a11y-x/no-noninteractive-tabindex -- región desplazable, recorrible con teclado (2.1.1)
        tabIndex={0}
        onScroll={(event) => {
          const el = event.currentTarget
          stickRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 16
        }}
      >
        {shown.length > 0 ? (
          <ol className={styles.lines} translate="no">
            {shown.map((entry) => {
              const level = levelOf(entry)
              return (
                <li key={entry.n} className={cx(styles.line, level.className)}>
                  <span className={styles.time}>{clockTime(entry.t)}</span>{' '}
                  <span className={styles.source}>{identOf(entry)}</span>{' '}
                  <span className={styles.level}>{level.label}</span> <span>{entry.m}</span>
                </li>
              )
            })}
          </ol>
        ) : (
          <p className={cx(shared.note, styles.empty)}>{t(needle ? copy.noMatch : copy.empty)}</p>
        )}
      </div>

      {/* Sin red o sin respuesta: la última línea que llegó, para no inventar actividad. */}
      {!live && lastLine ? (
        <p className={styles.meta}>
          <span className={styles.source}>{t(copy.lastReceived)}</span>{' '}
          <span className={styles.time} translate="no">
            {clockTime(lastLine.t)} {identOf(lastLine)}: {lastLine.m}
          </span>
        </p>
      ) : null}

      <p className={cx(shared.note)}>{t(copy.terminalHint)}</p>

      <p className="visually-hidden" role="status">
        {announcement}
      </p>
    </div>
  )
}
