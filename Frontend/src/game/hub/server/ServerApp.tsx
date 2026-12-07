// Dirección del hub de 2026-10-19: ventana "Servidor" del escritorio. El servidor propio del jugador
// (srv-01) en el rack, conectado a su PC: se prueba, se le envían cosas, se despliega, se carga y se
// opera; se puede dañar y el daño tiene consecuencias (misiones bloqueadas y puntos). Todo simulado
// (09 §1.4: etiqueta en texto y ningún número sin "simulado" cerca).
// - Estado con texto + icono + color (WCAG 1.4.1); salud y carga como role="meter" con su valor en
//   texto; el registro explica POR QUÉ pasó cada cosa (09 §1.3, lección de M03).
// - Caído: aviso role="alert" con lo que cuesta y el botón para restaurar.
// - Sin style inline (CSP): las barras son 20 celdas que se encienden por clase.
// - Instalación del rack (dirección de 2026-10-19): mientras srv-01 no tenga sistema, la ventana no
//   ofrece acciones: dice que hay que instalarlo desde el portátil del rack y, si se está instalando,
//   muestra el mismo avance que el portátil (role="progressbar", paso N de M y lo que está haciendo,
//   en inglés porque es salida del sistema, G11). El nombre es el elegido al instalar.
// - Wifi (dirección de 2026-10-19): el PC llega a srv-01 por la red. Sin wifi, la ventana no muestra
//   nada del servidor: dice que falta la red y dónde está la clave (el tablero de la sala).
import { useId } from 'react'
import { tr, type L10n, type Locale } from '../../core/types'
import { useHub } from '../state/HubProvider'
import { setupOf } from '../state/store'
import type { ServerEventId, ServerSnapshot, ServerStatus } from '../state/types'
import { SERVER_IP } from './engine'
import { monitorView } from './monitor'
import { setupView, type SetupView } from './setup/plan'
import styles from './ServerApp.module.css'
import { clockText, fill, SERVER_EVENTS, SERVICE_ROLE, serverCopy as copy, STATUS_TEXT } from './strings'

export interface ServerAppProps {
  locale: Locale
  /**
   * Sin sistema todavía: un botón lleva al portátil del rack (el instalador). Opcional: sin él, la
   * ventana solo lo explica.
   */
  onOpenInstaller?: () => void
  /** Sin red: un botón abre la app Wifi. Opcional: sin él, la ventana solo lo explica. */
  onOpenWifi?: () => void
  /**
   * Abre la guía en el navegador (capítulo de servicios). Es navegación, no una acción sobre srv-01: el
   * Monitor sigue siendo de solo lectura. Opcional: sin él, la pista queda en texto.
   */
  onOpenGuide?: () => void
}

/** Eventos visibles en el registro (el más reciente primero). */
export const LOG_SHOWN = 8
const CELLS = 20

const cx = (...names: ReadonlyArray<string | false | undefined>): string => names.filter(Boolean).join(' ')

const STATUS_ICON: Record<ServerStatus, string> = { ok: '●', degraded: '▲', down: '✕' }

/** Nombre de cada ataque (owner, 2026-10-19), traducido. */
const ATTACK_TEXT = {
  'port-scan': { es: 'escaneo de puertos', en: 'port scan' },
  'ssh-bruteforce': { es: 'fuerza bruta de SSH', en: 'SSH brute force' },
  'http-flood': { es: 'inundación HTTP', en: 'HTTP flood' },
  exploit: { es: 'intento de explotación', en: 'exploit attempt' },
} as const

type Tone = 'good' | 'warn' | 'bad'

const healthTone = (health: number): Tone => (health >= 60 ? 'good' : health >= 40 ? 'warn' : 'bad')
const loadTone = (load: number): Tone => (load < 70 ? 'good' : load < 90 ? 'warn' : 'bad')

/** Tono de cada evento en el registro (el título ya dice qué fue). */
const EVENT_TONE: Record<ServerEventId, Tone> = {
  pong: 'good',
  accepted: 'good',
  deployed: 'good',
  restored: 'good',
  recovered: 'good',
  restarted: 'warn',
  degraded: 'warn',
  overloaded: 'warn',
  rejected: 'warn',
  timeout: 'bad',
  crashed: 'bad',
  'deploy-failed': 'bad',
  'attack-blocked': 'good',
  'attack-detected': 'bad',
  irreparable: 'bad',
  'technician-called': 'warn',
  'technician-arrived': 'good',
  'restore-started': 'warn',
  'defense-changed': 'good',
}

/** Claves estables para el registro: el mismo evento en el mismo minuto se numera. */
function keyed(events: ServerSnapshot['events']): Array<{ key: string; id: ServerEventId; at: number }> {
  const seen = new Map<string, number>()
  return events.map(({ id, at }) => {
    const base = `${String(at)}-${id}`
    const n = seen.get(base) ?? 0
    seen.set(base, n + 1)
    return { key: `${base}-${String(n)}`, id, at }
  })
}

export function ServerApp({ locale, onOpenInstaller, onOpenWifi, onOpenGuide }: ServerAppProps) {
  const { snapshot, consequences } = useHub()
  const server = snapshot.server
  const view = monitorView(snapshot)
  const id = useId()
  const t = (text: L10n) => tr(text, locale)
  const setup = setupView(setupOf(snapshot))
  const host = setup.hostname
  const recent = keyed(server.events).slice(-LOG_SHOWN).reverse()
  const latest = server.events.at(-1)
  const down = server.status === 'down'
  const meterText = (value: number) => fill(t(copy.meterText), { value })
  const title = (event: ServerEventId) => fill(t(SERVER_EVENTS[event].title), { host })

  const header = (
    <p className={styles.header}>
      <span className={styles.host} translate="no">
        {host} · {SERVER_IP}
      </span>{' '}
      · <span className={styles.tag}>{t(copy.simulated)}</span>
    </p>
  )

  // Lo primero es la red: sin ella el PC no sabe nada de srv-01.
  if (consequences.missing?.includes('wifi')) {
    return (
      <div className={styles.app}>
        {header}
        <section className={styles.setup} aria-labelledby={`${id}-net`}>
          <h3 id={`${id}-net`} className={styles.setupTitle}>
            <span className={styles.setupIcon} aria-hidden="true">
              ✕
            </span>
            {t(copy.noNetwork)}
          </h3>
          <p className={styles.note}>{fill(t(copy.noNetworkWhy), { host })}</p>
          {onOpenWifi ? (
            <div className={styles.buttons}>
              <button type="button" className={cx(styles.button, styles.primary)} onClick={onOpenWifi}>
                {t(copy.openWifi)}
              </button>
            </div>
          ) : null}
        </section>
      </div>
    )
  }

  if (setup.phase !== 'ready') {
    return (
      <div className={styles.app}>
        {header}
        <SetupNotice locale={locale} setup={setup} onOpenInstaller={onOpenInstaller} />
      </div>
    )
  }

  return (
    <div className={styles.app}>
      {header}

      {down ? (
        <div role="alert" className={styles.banner}>
          <p className={styles.bannerText}>
            <span className={styles.bannerIcon} aria-hidden="true">
              {STATUS_ICON.down}
            </span>
            {t(copy.downBanner)}
            {consequences.lastPenalty > 0 ? ` ${fill(t(copy.penalty), { points: consequences.lastPenalty })}` : null}
          </p>
          <p className={styles.note}>{t(view.irreparable ? copy.technicianHint : copy.consoleHint)}</p>
        </div>
      ) : null}

      {view.attack ? (
        <p role="status" className={cx(styles.banner, styles.attack)}>
          <span className={styles.bannerIcon} aria-hidden="true">
            ▲
          </span>
          {fill(t(copy.underAttack), { kind: t(ATTACK_TEXT[view.attack.kind]), source: view.attack.source })}
        </p>
      ) : null}

      {view.work ? (
        <section className={styles.setup} aria-live="polite" aria-label={t(copy.operation)}>
          <h3 className={styles.setupTitle}>
            {t(view.work.kind === 'technician' ? copy.technicianProgress : copy.restoreProgress)}
          </h3>
          <Meter
            role="progressbar"
            label={t(copy.operation)}
            value={Math.floor((view.work.elapsedMs / view.work.durationMs) * 100)}
            tone="warn"
            text={(value) => fill(t(copy.meterText), { value })}
          />
          <p className={styles.note}>
            {fill(t(copy.remaining), { seconds: Math.ceil((view.work.durationMs - view.work.elapsedMs) / 1000) })}
          </p>
        </section>
      ) : null}

      <div className={styles.grid}>
        <section className={styles.state} aria-labelledby={`${id}-state`}>
          <h3 id={`${id}-state`} className="visually-hidden">
            {t(copy.status)}
          </h3>
          <dl className={styles.summary}>
            <div>
              <dt>{t(copy.status)}</dt>
              <dd className={cx(styles.status, styles[server.status])}>
                <span className={styles.statusIcon} aria-hidden="true">
                  {STATUS_ICON[server.status]}
                </span>
                {t(STATUS_TEXT[server.status])}
              </dd>
            </div>
            <div>
              <dt>{t(copy.version)}</dt>
              <dd className={styles.mono} translate="no">
                {server.version}
              </dd>
            </div>
            <div>
              <dt>{t(copy.crashes)}</dt>
              <dd className={styles.mono}>{server.crashes}</dd>
            </div>
            <div>
              <dt>{t(copy.firewall)}</dt>
              <dd className={styles.mono}>{t(view.firewall ? copy.enabled : copy.disabled)}</dd>
            </div>
            <div>
              <dt>{t(copy.points)}</dt>
              <dd className={styles.mono}>{snapshot.points}</dd>
            </div>
          </dl>

          <Meter label={t(copy.health)} value={server.health} tone={healthTone(server.health)} text={meterText} />
          <Meter label={t(copy.load)} value={server.load} tone={loadTone(server.load)} text={meterText} />

          <h4 id={`${id}-services`} className={styles.subhead}>
            {t(copy.services)}
          </h4>
          <ul className={styles.services} aria-labelledby={`${id}-services`}>
            {server.services.map((service) => (
              <li key={service.id} className={cx(styles.service, service.up ? styles.good : styles.bad)}>
                <span className={styles.serviceIcon} aria-hidden="true">
                  {service.up ? STATUS_ICON.ok : STATUS_ICON.down}
                </span>
                <span className={styles.mono} translate="no">
                  {service.id}
                </span>
                <span className={styles.serviceState}>{t(service.up ? copy.up : copy.down)}</span>
                <span className={styles.role}>{t(SERVICE_ROLE[service.id])}</span>
                {/* Política de reinicio (autocuración): salida del sistema, en inglés (G11). */}
                <span className={styles.policy} translate="no">
                  Restart={view.restart[service.id].policy}
                  {view.restart[service.id].watchdog ? ' +watchdog' : ''}
                </span>
              </li>
            ))}
          </ul>
        </section>

        <section className={styles.actions} aria-labelledby={`${id}-actions`}>
          <h3 id={`${id}-actions`} className={styles.subhead}>
            {t(copy.operations)}
          </h3>
          <p className={styles.note}>{t(view.irreparable ? copy.technicianHint : copy.consoleHint)}</p>
          <p className={styles.mono} translate="no">
            {view.irreparable ? 'ops-ticket open' : 'ssh ops@10.0.9.10 · ufw · systemctl · ops-restore'}
          </p>
          {onOpenGuide ? (
            <div className={styles.buttons}>
              <button type="button" className={styles.button} onClick={onOpenGuide}>
                {t(copy.openGuide)}
              </button>
            </div>
          ) : null}
        </section>
      </div>

      <section className={styles.log} aria-labelledby={`${id}-log`}>
        <h3 id={`${id}-log`} className={styles.subhead}>
          {fill(t(copy.log), { host })}
        </h3>
        {recent.length === 0 ? (
          <p className={styles.note}>{t(copy.logEmpty)}</p>
        ) : (
          <ol className={styles.entries} aria-labelledby={`${id}-log`}>
            {recent.map((event) => (
              <li key={event.key} className={styles.entry}>
                <p className={styles.entryHead}>
                  <span className={styles.time}>{clockText(event.at, locale)}</span>{' '}
                  <span className={styles[EVENT_TONE[event.id]]}>{title(event.id)}</span>
                </p>
                <p className={styles.why}>
                  <span className="visually-hidden">{t(copy.why)}: </span>
                  {t(SERVER_EVENTS[event.id].why)}
                </p>
              </li>
            ))}
          </ol>
        )}
        {/* Lo último que pasó, para el lector de pantalla (los ticks también pueden producir eventos). */}
        <p role="status" className="visually-hidden">
          {latest ? `${title(latest.id)}. ${t(SERVER_EVENTS[latest.id].why)}` : ''}
        </p>
      </section>
    </div>
  )
}

/**
 * srv-01 sin sistema (o instalándose): qué pasa, el avance (los mismos datos que el portátil del rack)
 * y, si quien monta la ventana lo ofrece, el camino al instalador.
 */
function SetupNotice({
  locale,
  setup,
  onOpenInstaller,
}: {
  locale: Locale
  setup: SetupView
  onOpenInstaller: (() => void) | undefined
}) {
  const titleId = useId()
  const t = (text: L10n) => tr(text, locale)
  const installing = setup.phase === 'installing'
  return (
    <section className={styles.setup} aria-labelledby={titleId}>
      <h3 id={titleId} className={styles.setupTitle}>
        <span className={styles.setupIcon} aria-hidden="true">
          {installing ? '◐' : '○'}
        </span>
        {fill(t(installing ? copy.installing : copy.noSystem), { host: setup.hostname })}
      </h3>
      {installing ? (
        <>
          <Meter
            role="progressbar"
            label={t(copy.setupProgress)}
            value={setup.percent}
            tone="warn"
            text={(percent) => fill(t(copy.setupPercent), { percent })}
          />
          {/* Anuncia cada paso nuevo (unos diez en toda la instalación), no cada punto de avance. */}
          <p role="status" className={styles.setupStep}>
            {setup.current ? (
              <>
                {fill(t(copy.setupStep), { n: setup.number, total: setup.total })}{' '}
                <span className={styles.mono} lang={locale === 'en' ? undefined : 'en'} translate="no">
                  {setup.current.text}
                </span>
              </>
            ) : null}
          </p>
        </>
      ) : null}
      <p className={styles.note}>{t(copy.setupLocked)}</p>
      {onOpenInstaller ? (
        <div className={styles.buttons}>
          <button type="button" className={cx(styles.button, styles.primary)} onClick={onOpenInstaller}>
            {t(copy.openInstaller)}
          </button>
        </div>
      ) : null}
    </section>
  )
}

function Meter({
  role = 'meter',
  label,
  value,
  tone,
  text,
}: {
  role?: 'meter' | 'progressbar'
  label: string
  value: number
  tone: Tone
  text: (value: number) => string
}) {
  const labelId = useId()
  const lit = Math.round((value / 100) * CELLS)
  return (
    <div className={styles.meterRow}>
      <span id={labelId} className={styles.meterLabel}>
        {label}
      </span>
      <div
        role={role}
        aria-labelledby={labelId}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={value}
        aria-valuetext={text(value)}
        className={cx(styles.meter, styles[tone])}
      >
        {Array.from({ length: CELLS }, (_, i) => (
          <span key={i} className={cx(styles.cell, i < lit && styles.lit)} />
        ))}
      </div>
      <span className={styles.meterValue} aria-hidden="true">
        {value}
      </span>
    </div>
  )
}
