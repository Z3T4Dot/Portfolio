// Dirección del hub de Cyber Ops (2026-10-19): lo que muestran las pantallas del cuarto, siempre el estado
// real y en texto de verdad (no imágenes), dentro del dibujo aria-hidden (el estado accesible va en los
// nombres de los botones y en la descripción de HubScene).
// - Los tres monitores del PC: sin sistema, el firmware ("no se encontró un sistema operativo") y "sin
//   señal" a los lados; instalando, el instalador con su porcentaje y sus pasos; instalado, un escritorio
//   mínimo: terminal con el usuario real y la línea del servidor, misiones y el Monitor de srv-01. Sin wifi
//   el PC no tiene red (contrato de la ronda 5, §1): ni la terminal ni el Monitor saben nada del servidor.
// - El portátil del rack es la consola local de srv-01 (tty1, §4.3): sin sistema, el aviso; instalando, el
//   avance y el paso; instalado, una consola de texto con el login y `systemctl is-system-running`
//   (running o degraded, y las unidades caídas), con color solo junto al texto. El texto del sistema va en
//   inglés, como en el servidor de verdad.
// Las barras son SVG con su ancho como atributo: nunca un style inline (CSP).
import type { ReactNode } from 'react'
import { MISSION_IDS, tr, type L10n, type Locale, type MissionId } from '../../core/types'
import type { ServerSetup, ServerSnapshot, ServiceId } from '../state/types'
import { fill, sceneCopy, screenCopy } from './copy'
import styles from './Screens.module.css'
import { hostOf, pct, pcPhase, percent, type PcState } from './status'

type Tone = 'ok' | 'warn' | 'threat' | 'sky'

const TONE: Readonly<Record<ServerSnapshot['status'], Tone>> = { ok: 'ok', degraded: 'warn', down: 'threat' }

function Bar({ value, tone }: { value: number; tone: Tone }) {
  return (
    <svg className={styles.bar} viewBox="0 0 100 4" preserveAspectRatio="none" data-tone={tone}>
      <rect className={styles.track} width="100" height="4" />
      <rect className={styles.fill} width={percent(value)} height="4" />
    </svg>
  )
}

/** Una línea con el estado del servidor (la usan la terminal del PC y su app de servidor). */
export function serverLine(locale: Locale, setup: ServerSetup, server: ServerSnapshot): string {
  const t = (text: L10n) => tr(text, locale)
  const host = hostOf(setup)
  if (setup.phase === 'none') return fill(t(screenCopy.serverLineNone), { host })
  if (setup.phase === 'installing') return fill(t(screenCopy.serverLineInstalling), { host, pct: pct(setup.progress) })
  return fill(t(screenCopy.serverLineReady), {
    host,
    state: t(sceneCopy.server[server.status]),
    health: percent(server.health),
    load: percent(server.load),
  })
}

export interface PcScreenProps {
  which: 'left' | 'center' | 'right'
  locale: Locale
  pc: PcState
  server: ServerSnapshot
  setup: ServerSetup
  completed: ReadonlySet<MissionId>
  /** ¿El PC tiene red (wifi conectado)? Sin ella, el escritorio lo dice y dónde está la clave. */
  net: boolean
}

export function PcScreen({ which, locale, pc, server, setup, completed, net }: PcScreenProps) {
  const t = (text: L10n) => tr(text, locale)
  const phase = pcPhase(pc)
  const mode = phase === 'none' ? 'firmware' : phase === 'installing' ? 'installer' : 'desktop'

  let body: ReactNode
  if (phase === 'none') {
    body =
      which === 'center' ? (
        <>
          <p className={styles.dim}>OpsBIOS v1.0</p>
          <p className={styles.warn}>{t(screenCopy.noOs)}</p>
          <p>
            {t(screenCopy.insertMedia)}
            <span className={styles.cursor}>_</span>
          </p>
        </>
      ) : (
        <p className={styles.center}>{t(screenCopy.noSignal)}</p>
      )
  } else if (phase === 'installing') {
    const value = pct(pc.progress ?? 0)
    if (which === 'center') {
      body = (
        <>
          <p className={styles.title}>OpsOS</p>
          <p>{fill(t(screenCopy.installingOs), { pct: value })}</p>
          <Bar value={value} tone="sky" />
          <p className={styles.dim}>{t(screenCopy.dontTurnOff)}</p>
        </>
      )
    } else if (which === 'left') {
      body = (
        <ul className={styles.list}>
          {screenCopy.osSteps.map((step, i) => {
            const done = value >= ((i + 1) / screenCopy.osSteps.length) * 100
            return (
              <li key={step.es} data-done={done || undefined}>
                {done ? '✓ ' : '· '}
                {t(step)}
              </li>
            )
          })}
        </ul>
      )
    } else {
      body = <p className={styles.big}>{value} %</p>
    }
  } else if (which === 'center') {
    const user = pc.user ?? 'ops'
    const prompt = `${user}@ops-pc:~$`
    body = (
      <>
        <p className={styles.window}>terminal</p>
        {net ? null : (
          <p className={styles.warn} data-offline="">
            {t(screenCopy.noNetwork)}
          </p>
        )}
        <p>
          <span className={styles.prompt}>{prompt}</span> status
        </p>
        {net ? (
          <p className={styles[TONE[server.status]]}>{serverLine(locale, setup, server)}</p>
        ) : (
          <p className={styles.dim}>{fill(t(screenCopy.serverLineOffline), { host: hostOf(setup) })}</p>
        )}
        <p>
          <span className={styles.prompt}>{prompt}</span>
          <span className={styles.cursor}>▌</span>
        </p>
        <p className={styles.taskbar}>
          <span>OpsOS</span>
          <span>{t(net ? screenCopy.online : screenCopy.offline)}</span>
          <span>{user}</span>
          <span>23:47</span>
        </p>
      </>
    )
  } else if (which === 'left') {
    const done = MISSION_IDS.filter((id) => completed.has(id)).length
    body = (
      <>
        <p className={styles.window}>{fill(t(screenCopy.missions), { done, total: MISSION_IDS.length })}</p>
        <ol className={styles.grid}>
          {MISSION_IDS.map((id, i) => (
            <li key={id} data-done={completed.has(id) || undefined}>
              {String(i + 1).padStart(2, '0')}
            </li>
          ))}
        </ol>
      </>
    )
  } else if (net) {
    body = <ServerPanel locale={locale} setup={setup} server={server} title={t(screenCopy.monitor)} />
  } else {
    body = (
      <>
        <p className={styles.window}>{t(screenCopy.monitor)}</p>
        <p className={styles.warn}>{t(screenCopy.noData)}</p>
      </>
    )
  }

  return (
    <div className={styles.screen} data-screen={which} data-mode={mode}>
      {body}
    </div>
  )
}

function ServerPanel({
  locale,
  setup,
  server,
  title,
}: {
  locale: Locale
  setup: ServerSetup
  server: ServerSnapshot
  title?: string
}) {
  const t = (text: L10n) => tr(text, locale)
  const host = hostOf(setup)
  if (setup.phase === 'none') {
    return (
      <>
        {title ? <p className={styles.window}>{title}</p> : null}
        <p>{fill(t(screenCopy.laptopNone), { host })}</p>
        <p className={styles.dim}>
          {t(screenCopy.connectConsole)}
          <span className={styles.cursor}>_</span>
        </p>
      </>
    )
  }
  if (setup.phase === 'installing') {
    const value = pct(setup.progress)
    return (
      <>
        {title ? <p className={styles.window}>{title}</p> : null}
        <p>{fill(t(screenCopy.installingServer), { pct: value })}</p>
        <Bar value={value} tone="sky" />
        {setup.step ? <p className={styles.dim}>{setup.step}</p> : null}
      </>
    )
  }
  const tone = TONE[server.status]
  return (
    <>
      {title ? <p className={styles.window}>{title}</p> : null}
      <p>
        {host} · <span className={styles[tone]}>{t(sceneCopy.server[server.status])}</span>
      </p>
      <p className={styles.metric}>
        <span>{t(screenCopy.health)}</span>
        <Bar value={server.health} tone={tone} />
        <span>{percent(server.health)} %</span>
      </p>
      <p className={styles.metric}>
        <span>{t(screenCopy.load)}</span>
        <Bar value={server.load} tone={server.load > 80 ? 'warn' : 'sky'} />
        <span>{percent(server.load)} %</span>
      </p>
      <p className={styles.dim}>{server.version}</p>
    </>
  )
}

/** Unidades de systemd de srv-01 por servicio (contrato de la ronda 5, §2). */
export const UNITS: Readonly<Record<ServiceId, string>> = {
  web: 'nginx.service',
  api: 'reservas-api.service',
  db: 'postgresql.service',
  cache: 'redis-server.service',
}

/**
 * Lo que respondería `systemctl is-system-running` en srv-01: 'running' con todo en pie y 'degraded' con
 * alguna unidad caída (o el servidor caído), con las unidades que fallaron.
 */
export function systemState(server: ServerSnapshot): { state: 'running' | 'degraded'; failed: readonly string[] } {
  const failed = server.services.filter((service) => !service.up).map((service) => UNITS[service.id])
  return { state: failed.length > 0 || server.status === 'down' ? 'degraded' : 'running', failed }
}

/** Unidades caídas que caben en la pantalla (con el punto rojo de systemd); el resto, en una línea. */
const FAILED_SHOWN = 2

/** La pantalla del portátil del rack: la consola local de srv-01 (tty1). */
export function LaptopScreen({
  locale,
  setup,
  server,
}: {
  locale: Locale
  setup: ServerSetup
  server: ServerSnapshot
}) {
  if (setup.phase !== 'ready') {
    return (
      <div className={styles.screen} data-screen="laptop" data-mode={setup.phase}>
        <ServerPanel locale={locale} setup={setup} server={server} />
      </div>
    )
  }
  const host = hostOf(setup)
  const prompt = `ops@${host}:~$`
  const { state, failed } = systemState(server)
  const tone: Tone = state === 'running' ? 'ok' : server.status === 'down' ? 'threat' : 'warn'
  return (
    <div className={styles.screen} data-screen="laptop" data-mode="tty">
      <p className={styles.dim}>{`OpsServer 1.0 ${host} tty1`}</p>
      <p>{`${host} login: ops`}</p>
      <p>
        <span className={styles.prompt}>{prompt}</span> systemctl is-system-running
      </p>
      <p className={styles[tone]} data-system={state}>
        {state}
      </p>
      {failed.slice(0, FAILED_SHOWN).map((unit) => (
        <p key={unit} className={styles.threat}>{`● ${unit}`}</p>
      ))}
      {failed.length > FAILED_SHOWN ? (
        <p className={styles.threat}>{`(+${String(failed.length - FAILED_SHOWN)} more)`}</p>
      ) : null}
      <p>
        <span className={styles.prompt}>{prompt}</span>
        <span className={styles.cursor}>▌</span>
      </p>
    </div>
  )
}
