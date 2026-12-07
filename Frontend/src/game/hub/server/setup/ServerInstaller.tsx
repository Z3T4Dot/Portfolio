// Dirección del hub de 2026-10-19 ("el rack de servidor tiene una instalación diferente a la del
// computador, y la pantalla debe mostrar el cambio que se está haciendo"), Blueprint 09 §1.4 (todo
// simulado y etiquetado), G10/G11 (interfaz traducida; salida del sistema en inglés) y §12
// (accesibilidad): el instalador de srv-01 en el portátil que hace de consola del rack.
// - Modo texto (TUI), a propósito distinto del instalador gráfico del PC (os/): monoespaciada, panel
//   con borde doble, barra de selección invertida y botones "< Siguiente >".
// - Flujo: arranque → nombre de host (srv-01 por defecto, validado) → rol → RAID → SSH → firewall →
//   revisión → "Instalar" despacha server/setup-start con el perfil. Cada opción dice en una línea por
//   qué importa; lo recomendado se marca en texto.
// - La instalación NO vive aquí: corre en el estado del hub (HubProvider la avanza en segundo plano).
//   Esta vista solo muestra lo que dice el store (lo mismo que ven las pantallas de la sala): avance,
//   paso en curso y registro de lo terminado. "Volver a la sala" sale y la instalación sigue.
// - Teclado: debajo hay radios y botones reales. ↑ ↓ mueven la selección (también desde el título del
//   paso), Enter confirma (desde el título, un radio o el campo), Tab recorre. Al cambiar de pantalla,
//   el foco va al título (tabIndex -1); si la pantalla cambia sola (terminó la instalación), solo lo
//   recoge si el foco estaba dentro del instalador o se perdió. Escape no se usa: sigue hacia la sala.
// - Cada paso nuevo de la instalación se anuncia en role="status" (unos diez en ~40 s), no cada punto
//   de avance. Es un indicador de progreso que no exige nada: no hay límite de tiempo (WCAG 2.2.1).
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode, type SubmitEvent } from 'react'
import { tr, type L10n, type Locale } from '../../../core/types'
import { useHub } from '../../state/HubProvider'
import { setupOf } from '../../state/store'
import type { ServerProfile } from '../../state/types'
import { SERVER_IP } from '../engine'
import {
  ADDRESS_TEXT,
  BOOT_LINES,
  fill,
  LOG_MARK,
  OPTIONS,
  RECOMMENDED,
  RISKY,
  SETUP_NAME,
  setupCopy as copy,
  type ChoiceStep,
  type OptionId,
} from './copy'
import {
  checkHostname,
  DEFAULT_PROFILE,
  LAB_DOMAIN,
  RAIDS,
  ROLES,
  setupView,
  type HostnameError,
  type SetupStep,
} from './plan'
import styles from './ServerInstaller.module.css'

export interface ServerInstallerProps {
  locale: Locale
  /** "Volver a la sala". No cancela nada: si srv-01 se está instalando, sigue en segundo plano. */
  onExit: () => void
  /** srv-01 listo: "Abrir el panel del servidor" (el integrador muestra la app Servidor). */
  onOpenPanel: () => void
  /**
   * Enfoca el título de la pantalla al montar (por defecto sí: el instalador aparece porque el jugador
   * fue al rack). No se llama autoFocus: jsx-a11y-x/no-autofocus marcaría cada uso.
   */
  focusOnMount?: boolean
}

type WizardStep = 'boot' | 'hostname' | ChoiceStep | 'review'
const WIZARD: readonly WizardStep[] = ['boot', 'hostname', 'role', 'raid', 'ssh', 'firewall', 'review']
/** Pasos numerados: el arranque no cuenta. */
const NUMBERED = WIZARD.length - 1

type Screen = WizardStep | 'installing' | 'ready'

const CHOICES: Readonly<Record<ChoiceStep, readonly OptionId[]>> = {
  role: ['all-in-one', 'web', 'api'],
  raid: ['raid1', 'none'],
  ssh: ['keys', 'password'],
  firewall: ['on', 'off'],
}
const CHOICE_STEPS: readonly ChoiceStep[] = ['role', 'raid', 'ssh', 'firewall']

const isChoice = (screen: Screen): screen is ChoiceStep => CHOICE_STEPS.some((step) => step === screen)

/** Celdas de la barra de texto "[####....]". */
const BAR_CELLS = 24

const cx = (...names: ReadonlyArray<string | false | null | undefined>): string => names.filter(Boolean).join(' ')

function selectedOption(step: ChoiceStep, profile: ServerProfile): OptionId {
  switch (step) {
    case 'role':
      return profile.role
    case 'raid':
      return profile.raid
    case 'ssh':
      return profile.sshKeys ? 'keys' : 'password'
    case 'firewall':
      return profile.firewall ? 'on' : 'off'
  }
}

function choose(step: ChoiceStep, profile: ServerProfile, option: OptionId): ServerProfile {
  switch (step) {
    case 'role': {
      const role = ROLES.find((id) => id === option)
      return role ? { ...profile, role } : profile
    }
    case 'raid': {
      const raid = RAIDS.find((id) => id === option)
      return raid ? { ...profile, raid } : profile
    }
    case 'ssh':
      return { ...profile, sshKeys: option === 'keys' }
    case 'firewall':
      return { ...profile, firewall: option === 'on' }
  }
}

const bar = (percent: number): string => {
  const lit = Math.round((percent / 100) * BAR_CELLS)
  return `[${'#'.repeat(lit)}${'.'.repeat(BAR_CELLS - lit)}]`
}

export function ServerInstaller({ locale, onExit, onOpenPanel, focusOnMount = true }: ServerInstallerProps) {
  const { snapshot, dispatch } = useHub()
  const id = useId()
  const ids = {
    heading: `${id}-heading`,
    host: `${id}-host`,
    hostHint: `${id}-host-hint`,
    hostError: `${id}-host-error`,
    note: `${id}-note`,
    progress: `${id}-progress`,
    log: `${id}-log`,
    risky: `${id}-risky`,
  }
  const rootRef = useRef<HTMLDivElement>(null)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const formRef = useRef<HTMLFormElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const shown = useRef<Screen | null>(null)

  const [step, setStep] = useState<WizardStep>('boot')
  const [profile, setProfile] = useState<ServerProfile>(DEFAULT_PROFILE)
  const [hostValue, setHostValue] = useState(DEFAULT_PROFILE.hostname)
  const [hostError, setHostError] = useState<HostnameError | null>(null)
  const [validated, setValidated] = useState(false)

  const view = setupView(setupOf(snapshot))
  // El asistente solo existe mientras srv-01 no tiene sistema; después manda el store.
  const screen: Screen = view.phase === 'none' ? step : view.phase
  const index = WIZARD.indexOf(step)
  const host = view.hostname
  const t = (text: L10n) => tr(text, locale)
  const systemLang = locale === 'en' ? undefined : 'en'
  const percentText = fill(t(copy.installing.percent), { percent: view.percent })

  useEffect(() => {
    if (shown.current === screen) return
    const first = shown.current === null
    shown.current = screen
    if (first) {
      if (focusOnMount) headingRef.current?.focus({ preventScroll: true })
      return
    }
    // La pantalla anterior ya se desmontó (va con key): si el foco estaba en ella, quedó en el body.
    const active = document.activeElement
    const lost = active === null || active === document.body
    if (lost || (active instanceof Node && rootRef.current?.contains(active))) headingRef.current?.focus()
  }, [screen, focusOnMount])

  const onHostChange = (value: string) => {
    setHostValue(value)
    if (!validated) return
    const check = checkHostname(value)
    setHostError(check.ok ? null : check.error)
  }

  const goBack = () => {
    const previous = WIZARD[index - 1]
    if (previous) setStep(previous)
  }

  const onSubmit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (step === 'review') {
      dispatch({ type: 'server/setup-start', profile })
      return
    }
    if (step === 'hostname') {
      const check = checkHostname(hostValue)
      setValidated(true)
      if (!check.ok) {
        setHostError(check.error)
        inputRef.current?.focus()
        return
      }
      setHostError(null)
      setHostValue(check.hostname)
      setProfile((current) => ({ ...current, hostname: check.hostname }))
    }
    const next = WIZARD[index + 1]
    if (next) setStep(next)
  }

  // Delegación en el formulario: ↑ ↓ desde el título mueven la selección como en un instalador de
  // texto (en un radio ya lo hace el navegador), y Enter confirma desde lo que no tiene su propio Enter
  // (el título enfocado o un radio). Botones y el campo de texto conservan el suyo.
  const onKeyDown = (event: KeyboardEvent<HTMLFormElement>) => {
    if (event.defaultPrevented || event.nativeEvent.isComposing) return
    if (event.altKey || event.ctrlKey || event.metaKey) return
    const form = formRef.current
    const target = event.target
    if (!form || !(target instanceof Element)) return

    if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && isChoice(screen) && target === headingRef.current) {
      event.preventDefault()
      const options = CHOICES[screen]
      const at = options.indexOf(selectedOption(screen, profile))
      const next = options[(at + (event.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length]
      if (!next) return
      setProfile((current) => choose(screen, current, next))
      form.querySelector<HTMLInputElement>(`input[type="radio"][value="${next}"]`)?.focus()
      return
    }

    if (event.key !== 'Enter' || event.shiftKey) return
    if (target.closest('button, a, select, textarea')) return
    if (target instanceof HTMLInputElement && target.type !== 'radio') return
    event.preventDefault()
    form.requestSubmit()
  }

  const heading = (text: string) => (
    <h2 ref={headingRef} id={ids.heading} tabIndex={-1} className={styles.heading}>
      {text}
    </h2>
  )

  const stepOf =
    index > 0 ? <p className={styles.stepOf}>{fill(t(copy.stepOf), { n: index, total: NUMBERED })}</p> : null

  const exitButton = (
    <button type="button" className={styles.button} onClick={onExit}>
      {t(copy.exit)}
    </button>
  )

  const wizardActions = (
    <div className={styles.actions}>
      <button type="submit" className={cx(styles.button, styles.primary)}>
        {t(step === 'boot' ? copy.boot.start : step === 'review' ? copy.review.install : copy.next)}
      </button>
      {index > 0 ? (
        <button type="button" className={styles.button} onClick={goBack}>
          {t(copy.back)}
        </button>
      ) : null}
      {exitButton}
    </div>
  )

  const form = (children: ReactNode) => (
    // Delegación de teclado (ver onKeyDown): los controles de dentro siguen siendo los nativos.
    // eslint-disable-next-line jsx-a11y-x/no-noninteractive-element-interactions
    <form ref={formRef} className={styles.form} onSubmit={onSubmit} onKeyDown={onKeyDown} noValidate>
      {children}
      {wizardActions}
    </form>
  )

  function body(): ReactNode {
    switch (screen) {
      case 'boot':
        return form(
          <>
            {heading(t(copy.boot.title))}
            <div className={styles.post} lang={systemLang} translate="no">
              {BOOT_LINES.map((line) => (
                <p key={line} className={styles.postLine}>
                  {line}
                </p>
              ))}
            </div>
            <p className={styles.lede}>{t(copy.boot.lede)}</p>
          </>,
        )

      case 'hostname': {
        const check = checkHostname(hostValue)
        const describedBy = [ids.hostHint, hostError ? ids.hostError : null].filter(Boolean).join(' ')
        return form(
          <>
            {heading(t(copy.hostname.title))}
            {stepOf}
            <div className={styles.field}>
              <label htmlFor={ids.host} className={styles.label}>
                {t(copy.hostname.label)}
              </label>
              <div className={styles.inputRow}>
                <span className={styles.prompt} aria-hidden="true">
                  &gt;
                </span>
                <input
                  ref={inputRef}
                  id={ids.host}
                  className={styles.input}
                  type="text"
                  value={hostValue}
                  onChange={(event) => {
                    onHostChange(event.currentTarget.value)
                  }}
                  aria-describedby={describedBy}
                  aria-invalid={hostError ? true : undefined}
                  autoComplete="off"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  maxLength={32}
                  translate="no"
                />
              </div>
              <p id={ids.hostHint} className={styles.hint}>
                {t(copy.hostname.hint)}
              </p>
              {check.ok ? (
                <p className={styles.fqdn} aria-hidden="true">
                  {fill(t(copy.hostname.fqdn), { host: check.hostname, domain: LAB_DOMAIN })}
                </p>
              ) : null}
              {hostError ? (
                <p id={ids.hostError} className={styles.error}>
                  <span aria-hidden="true">! </span>
                  {t(copy.hostname.errors[hostError])}
                </p>
              ) : null}
            </div>
          </>,
        )
      }

      case 'role':
      case 'raid':
      case 'ssh':
      case 'firewall': {
        const choice = screen
        const selected = selectedOption(choice, profile)
        return form(
          <>
            {heading(t(copy[choice].title))}
            {stepOf}
            <p id={ids.note} className={styles.note}>
              {t(copy[choice].note)}
            </p>
            <fieldset className={styles.choices} aria-labelledby={ids.heading} aria-describedby={ids.note}>
              {CHOICES[choice].map((option) => {
                const checked = option === selected
                const labelId = `${id}-${option}-label`
                const whyId = `${id}-${option}-why`
                return (
                  <label key={option} className={cx(styles.option, checked && styles.selected)}>
                    <input
                      className={styles.radio}
                      type="radio"
                      name={`${id}-${choice}`}
                      value={option}
                      checked={checked}
                      onChange={() => {
                        setProfile((current) => choose(choice, current, option))
                      }}
                      aria-labelledby={labelId}
                      aria-describedby={whyId}
                    />
                    <span className={styles.mark} aria-hidden="true">
                      {checked ? '(*)' : '( )'}
                    </span>
                    <span id={labelId} className={styles.optionLabel}>
                      {t(OPTIONS[option].label)}
                      {RECOMMENDED.has(option) ? ` · ${t(copy.recommended)}` : ''}
                    </span>
                    <span id={whyId} className={styles.why}>
                      {t(OPTIONS[option].why)}
                    </span>
                  </label>
                )
              })}
            </fieldset>
          </>,
        )
      }

      case 'review': {
        const risky = CHOICE_STEPS.map((choice) => selectedOption(choice, profile)).filter((option) =>
          RISKY.has(option),
        )
        return form(
          <>
            {heading(t(copy.review.title))}
            {stepOf}
            <p className={styles.lede}>{t(copy.review.lede)}</p>
            <dl className={styles.summary}>
              <div className={styles.summaryRow}>
                <dt>{t(copy.review.hostname)}</dt>
                <dd translate="no">
                  {profile.hostname}.{LAB_DOMAIN}
                </dd>
              </div>
              <div className={styles.summaryRow}>
                <dt>{t(copy.review.address)}</dt>
                <dd lang={systemLang} translate="no">
                  {ADDRESS_TEXT}
                </dd>
              </div>
              {CHOICE_STEPS.map((choice) => {
                const option = selectedOption(choice, profile)
                return (
                  <div key={choice} className={styles.summaryRow}>
                    <dt>{t(copy.review[choice])}</dt>
                    <dd className={cx(RISKY.has(option) && styles.risk)}>
                      {RISKY.has(option) ? (
                        <span className={styles.riskMark} aria-hidden="true">
                          !{' '}
                        </span>
                      ) : null}
                      {t(OPTIONS[option].label)}
                    </dd>
                  </div>
                )
              })}
            </dl>
            {risky.length > 0 ? (
              <div className={styles.warning}>
                <p id={ids.risky} className={styles.warningTitle}>
                  {t(copy.review.risky)}
                </p>
                <ul className={styles.warningList} aria-labelledby={ids.risky}>
                  {risky.map((option) => (
                    <li key={option}>
                      <span className={styles.riskMark} aria-hidden="true">
                        !{' '}
                      </span>
                      {t(OPTIONS[option].label)}: {t(OPTIONS[option].why)}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </>,
        )
      }

      case 'installing':
        return (
          <>
            {heading(fill(t(copy.installing.title), { host }))}
            <div className={styles.progressRow}>
              <span id={ids.progress} className={styles.label}>
                {t(copy.installing.progress)}
              </span>
              <div
                role="progressbar"
                aria-labelledby={ids.progress}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={view.percent}
                aria-valuetext={view.current ? `${percentText} · ${view.current.text}` : percentText}
                className={styles.bar}
              >
                <span aria-hidden="true">{bar(view.percent)}</span>
              </div>
              <span className={styles.percent} aria-hidden="true">
                {percentText}
              </span>
            </div>
            {view.current ? (
              <p className={styles.current}>
                <span className={styles.dim}>{fill(t(copy.stepOf), { n: view.number, total: view.total })}:</span>{' '}
                <span lang={systemLang} translate="no">
                  {view.current.text}
                </span>
                <span className={styles.cursor} aria-hidden="true" />
              </p>
            ) : null}
            <InstallLog
              id={ids.log}
              locale={locale}
              title={t(copy.installing.log)}
              done={view.done}
              current={view.current}
            />
            <p className={styles.note}>{t(copy.installing.background)}</p>
            <div className={styles.actions}>{exitButton}</div>
          </>
        )

      case 'ready':
        return (
          <>
            {heading(fill(t(copy.ready.title), { host }))}
            <p className={styles.lede}>{fill(t(copy.ready.lede), { host, ip: SERVER_IP })}</p>
            <InstallLog id={ids.log} locale={locale} title={t(copy.installing.log)} done={view.done} current={null} />
            <div className={styles.actions}>
              <button type="button" className={cx(styles.button, styles.primary)} onClick={onOpenPanel}>
                {t(copy.ready.openPanel)}
              </button>
              {exitButton}
            </div>
          </>
        )
    }
  }

  // Lo que se anuncia: cada paso nuevo de la instalación y el final (no cada punto de avance).
  const announcement =
    screen === 'installing' && view.current
      ? `${fill(t(copy.stepOf), { n: view.number, total: view.total })}: ${view.current.text}`
      : screen === 'ready'
        ? fill(t(copy.ready.title), { host })
        : ''

  return (
    <div ref={rootRef} className={styles.console}>
      <div className={styles.screen}>
        <p className={styles.titlebar}>
          <span translate="no">{SETUP_NAME}</span>
          <span aria-hidden="true"> · </span>
          <span>{fill(t(copy.frame), { host })}</span>
          <span aria-hidden="true"> · </span>
          <span className={styles.tag}>
            {t(copy.simulated)}
            <span className="visually-hidden"> ({t(copy.simulatedMore)})</span>
          </span>
        </p>
        {/* Una pantalla nueva desmonta la anterior entera: el foco no queda en un botón reciclado. */}
        <div key={screen} className={styles.body}>
          {body()}
        </div>
        {/* Las teclas solo hacen falta mientras hay algo que elegir. */}
        {view.phase === 'none' ? <p className={styles.keys}>{t(copy.keys)}</p> : null}
      </div>
      <p role="status" className="visually-hidden">
        {announcement}
      </p>
    </div>
  )
}

/** Registro de la instalación: lo terminado con [  OK  ] y lo que corre ahora (salida del sistema). */
function InstallLog({
  id,
  locale,
  title,
  done,
  current,
}: {
  id: string
  locale: Locale
  title: string
  done: readonly SetupStep[]
  current: SetupStep | null
}) {
  const systemLang = locale === 'en' ? undefined : 'en'
  return (
    <section className={styles.logBox} aria-labelledby={id}>
      <h3 id={id} className={styles.logTitle}>
        {title}
      </h3>
      <ol className={styles.log}>
        {done.map((step) => (
          <li key={step.id} className={styles.logLine}>
            <span className={styles.ok} aria-hidden="true">
              {LOG_MARK.done}
            </span>{' '}
            <span className="visually-hidden">{tr(copy.installing.done, locale)}: </span>
            <span lang={systemLang} translate="no">
              {step.text}
            </span>
          </li>
        ))}
        {current ? (
          <li key={current.id} className={styles.logLine}>
            <span className={styles.run} aria-hidden="true">
              {LOG_MARK.run}
            </span>{' '}
            <span className="visually-hidden">{tr(copy.installing.running, locale)}: </span>
            <span lang={systemLang} translate="no">
              {current.text}
            </span>
          </li>
        ) : null}
      </ol>
    </section>
  )
}
