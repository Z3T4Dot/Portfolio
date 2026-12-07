// Contrato de la ronda 5 §4.3: la consola local de srv-01 (el portátil del rack = tty1), un modo texto a
// pantalla completa, NO un escritorio. Arranca a un login con autologin de `ops` y su MOTD, y corre el
// shell (shell/ShellView) sobre la simulación del hub: los trabajos con tiempo se ven en vivo, Ctrl+C
// interrumpe lo que la realidad permite y `sudo systemctl edit` abre nano.
// - La pantalla sigue a la máquina: un reinicio muestra el apagado, el firmware y el arranque, y vuelve al
//   login; después de `sudo poweroff` queda apagada, con el botón de encendido del servidor.
// - Con el técnico trabajando sobre srv-01 (ops-ticket, servidor aislado) no hay consola: lo dice.
// - Al volver a la sala y regresar, la consola se engancha de nuevo al trabajo que sigue corriendo (un
//   restore, un reinicio): su avance vive en el store del hub.
import { useId } from 'react'
import { tr, type L10n, type Locale } from '../../core/types'
import type { Line } from '../shell/engine'
import { ShellView } from '../shell/ShellView'
import shell from '../shell/ShellView.module.css'
import { useHub } from '../state/HubProvider'
import { worldOf } from '../state/store'
import type { ServerSim } from './sim/types'
import styles from './ServerConsole.module.css'

export interface ServerConsoleProps {
  locale: Locale
  /** Volver a la sala (`exit` o el botón). */
  onExit: () => void
  focusOnMount?: boolean
}

const COPY = {
  log: { es: 'Salida de la consola de srv-01', en: 'srv-01 console output' },
  input: { es: 'Línea de comandos de srv-01', en: 'srv-01 command line' },
  simulated: { es: 'Entorno simulado', en: 'Simulated environment' },
  back: { es: 'Volver a la sala', en: 'Back to the room' },
  offTitle: { es: 'srv-01 está apagado', en: 'srv-01 is powered off' },
  offWhy: {
    es: 'Se apagó con poweroff (o se cortó). Mientras esté apagado nada contesta: ni la API, ni ssh, ni el ping.',
    en: 'It was shut down with poweroff. While it is off nothing answers: not the API, not ssh, not ping.',
  },
  powerOn: { es: 'Encender srv-01', en: 'Power on srv-01' },
  servicedTitle: { es: 'El técnico está trabajando en srv-01', en: 'The technician is working on srv-01' },
  servicedWhy: {
    es: 'Lo aisló de la red para revisarlo. Mira el avance desde el PC (ops-ticket status) o en el Monitor.',
    en: 'It was isolated from the network for inspection. Follow it from the PC (ops-ticket status) or the Monitor.',
  },
} satisfies Record<string, L10n>

/** El login de tty1 con su MOTD (al abrir y después de cada arranque). Sistema en inglés (G11). */
export function loginLines(hostname: string): Line[] {
  const line = (text: string, tone?: 'ok' | 'dim'): Line => (tone ? { kind: 'out', text, tone } : { kind: 'out', text })
  return [
    line(`OpsServer 1.0 ${hostname} tty1`),
    line(''),
    line(`${hostname} login: ops (autologin)`, 'dim'),
    line('Welcome to OpsServer 1.0 (simulated).', 'ok'),
    line("  eth0: 10.0.9.10/24  ·  gateway 10.0.9.1  ·  wired to the router (independent of the PC's wifi)", 'dim'),
    line('  Here run nginx, reservas-api, postgresql and redis-server. sudo needs no password (NOPASSWD).', 'dim'),
    line('  Type help for the commands, man <cmd> for one, or read the guide in the PC browser.', 'dim'),
    line(''),
  ]
}

/** ¿Qué muestra la pantalla del rack? */
export function powerOf(sim: Pick<ServerSim, 'host' | 'jobs'>): 'up' | 'booting' | 'off' | 'serviced' {
  if (sim.host !== 'down') return 'up'
  if (sim.jobs.some((job) => !job.done && job.kind === 'reboot')) return 'booting'
  if (sim.jobs.some((job) => !job.done && job.kind === 'ticket')) return 'serviced'
  return 'off'
}

export function ServerConsole({ locale, onExit, focusOnMount = true }: ServerConsoleProps) {
  const { snapshot, dispatch } = useHub()
  const hostname = worldOf(snapshot).hostname
  const power = powerOf(snapshot.sim)
  const t = (text: L10n) => tr(text, locale)
  const titleId = useId()

  const back = (
    <button type="button" className={shell.tag} onClick={onExit}>
      <span className={shell.tagText}>{t(COPY.back)}</span>
    </button>
  )
  const bar = (
    <>
      <span className={`${shell.tag} ${shell.tagStatic}`}>
        <span className={shell.tagText}>{t(COPY.simulated)}</span>
      </span>
      {back}
    </>
  )

  if (power === 'off' || power === 'serviced') {
    const off = power === 'off'
    return (
      <div className={shell.shell}>
        <div className={shell.bar}>
          <span className={shell.session} translate="no">
            {`OpsServer 1.0 · ${hostname} · tty1`}
          </span>
          <span className={shell.barEnd}>{bar}</span>
        </div>
        <section className={styles.dark} aria-labelledby={titleId}>
          <h2 id={titleId} className={styles.darkTitle}>
            {t(off ? COPY.offTitle : COPY.servicedTitle)}
          </h2>
          <p className={styles.darkText}>{t(off ? COPY.offWhy : COPY.servicedWhy)}</p>
          {off ? (
            <button
              type="button"
              className={styles.power}
              data-autofocus
              onClick={() => {
                dispatch({ type: 'sim', action: { type: 'job', spec: { kind: 'boot', owner: 'tty1' } } })
              }}
            >
              <span className={styles.powerIcon} aria-hidden="true">
                ⏻
              </span>
              {t(COPY.powerOn)}
            </button>
          ) : null}
        </section>
      </div>
    )
  }

  return (
    <ShellView
      locale={locale}
      machine="srv-01"
      user="ops"
      console="tty1"
      // Arrancando (reinicio o encendido): la pantalla muestra el arranque y después el login.
      boot={power === 'up' ? loginLines(hostname) : []}
      relogin={loginLines}
      title={`OpsServer 1.0 · ${hostname} · tty1`}
      barEnd={bar}
      labels={{ log: COPY.log, input: COPY.input }}
      onExit={onExit}
      focusOnMount={focusOnMount}
    />
  )
}
