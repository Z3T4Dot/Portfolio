// Blueprint 09 §1.4 (todo simulado y etiquetado), G10/G11 (interfaz traducida; texto de sistema en
// inglés), §12 (accesibilidad) y dirección del hub de 2026-10-19: el instalador del SO ficticio que
// corre la primera vez que el jugador entra al PC del escritorio, antes de que aparezca el escritorio.
// - Siete pasos: arranque, idioma, disco, red, usuario, instalación y listo. Cada paso es un <form>:
//   Enter avanza (también desde el título enfocado, un radio o la casilla), "Atrás" retrocede y
//   "Volver a la sala" sale sin instalar. Escape no se usa aquí (sin diálogos): sigue hacia la sala.
// - Al cambiar de paso, el foco va al título del paso (tabIndex -1).
// - Arranque: se escribe rápido (< 1 s) fuera de cualquier región viva; cualquier tecla o clic lo
//   salta y con "reducir movimiento" es instantáneo.
// - Instalación: 6–8 s en tiempo real con role="progressbar"; "Saltar" la termina ya y el mismo botón
//   pasa a "Continuar" (el foco no se pierde). Con "reducir movimiento" termina de un solo salto, sin
//   animación ni temporizadores. El fin se anuncia con role="status" (cortés). Es un indicador de
//   progreso con salida inmediata, no un límite de tiempo (WCAG 2.2.1 y 2.2.2).
// - El idioma de OpsOS (paso 2) solo cambia la voz del SO (osSays), marcada con lang; la interfaz
//   sigue en el idioma de la página.
// - Red (ronda 5, contrato §1): el PC instala sin red. El paso muestra lo que detecta un instalador real
//   (wlan0, sin conexión, sin IP, las redes wifi a la vista) y una sola opción posible, "Conectar más
//   tarde"; la de cable está desactivada y dice por qué. No pide la clave ni menciona el servidor.
import { useEffect, useId, useRef, useState, type KeyboardEvent, type SubmitEvent } from 'react'
import { useMediaQuery } from '../../../hooks/useMediaQuery'
import { tr, type Locale } from '../../core/types'
import { NETWORKS } from '../net/wifi'
import {
  BOOT_LINES,
  fill,
  IFACE_STATE,
  LANGUAGE_NAMES,
  listChars,
  LOG_MARK,
  OS_VALUES,
  osCopy,
  osSays,
  type Tone,
} from './copy'
import {
  checkUser,
  defaultKeyboard,
  DISK_GB,
  diskBlocks,
  diskLayout,
  installPlan,
  KEYBOARDS,
  LOCALES,
  NET_CHOICES,
  netChoiceAvailable,
  PC_NET,
  planMs,
  progressAt,
  STEPS,
  USER_DEFAULT,
  type DiskMode,
  type KeyboardId,
  type StepId,
  type UserError,
} from './model'
import styles from './OsInstaller.module.css'

export interface OsInstallerProps {
  locale: Locale
  /** Termina la instalación: el integrador guarda `os.installed` y muestra el escritorio. */
  onInstalled: (user: string) => void
  /** "Volver a la sala" sin instalar. */
  onCancel: () => void
  /**
   * Enfoca el título del primer paso al montar (por defecto sí: el instalador aparece porque el jugador
   * entró al PC). No se llama autoFocus: jsx-a11y-x/no-autofocus marcaría cada uso.
   */
  focusOnMount?: boolean
  /**
   * Avance de la instalación (0–1) mientras corre, o null si no se está instalando: las tres pantallas
   * del PC en la sala lo muestran (dirección de 2026-10-19). Debe ser estable (useCallback).
   */
  onProgress?: (progress: number | null) => void
}

const REDUCE = '(prefers-reduced-motion: reduce)'
// Arranque: ~0.8 s para todo el texto.
const TYPE_TICK_MS = 16
const CHARS_PER_TICK = 4
const INSTALL_TICK_MS = 100
/** Bloques de la barra de progreso (5 % cada uno). */
const CELLS = 20

const BOOT_TOTAL = BOOT_LINES.reduce((sum, line) => sum + line.text.length, 0)

const TONE: Readonly<Record<Tone, string | undefined>> = {
  dim: styles.dim,
  ok: styles.ok,
  accent: styles.accent,
}

// Píxeles de la marca de "listo" (8×8) y del logo de la barra.
const CHECK: ReadonlyArray<readonly [number, number]> = [
  [6, 1],
  [5, 2],
  [6, 2],
  [1, 3],
  [4, 3],
  [5, 3],
  [1, 4],
  [2, 4],
  [3, 4],
  [4, 4],
  [2, 5],
  [3, 5],
]

const cx = (...names: ReadonlyArray<string | false | null | undefined>): string => names.filter(Boolean).join(' ')

/** Cuánto se ve de cada línea con `typed` caracteres escritos; null = todavía no empieza. */
function typewriter(texts: readonly string[], typed: number): Array<{ shown: string; typing: boolean } | null> {
  let end = 0
  return texts.map((text) => {
    const from = end
    end += text.length
    if (typed >= end) return { shown: text, typing: false }
    if (typed < from) return null
    return { shown: text.slice(0, typed - from), typing: true }
  })
}

function userErrorText(error: UserError, locale: Locale): string {
  switch (error.kind) {
    case 'empty':
      return tr(osCopy.user.errEmpty, locale)
    case 'short':
      return tr(osCopy.user.errShort, locale)
    case 'long':
      return tr(osCopy.user.errLong, locale)
    case 'chars':
      return fill(tr(osCopy.user.errChars, locale), { chars: listChars(error.chars, locale) })
  }
}

export function OsInstaller({ locale, onInstalled, onCancel, focusOnMount = true, onProgress }: OsInstallerProps) {
  const id = useId()
  const ids = {
    frame: `${id}-frame`,
    heading: `${id}-heading`,
    langHint: `${id}-lang-hint`,
    keyboard: `${id}-keyboard`,
    keyboardHint: `${id}-keyboard-hint`,
    disk: `${id}-disk`,
    encrypt: `${id}-encrypt`,
    encryptHint: `${id}-encrypt-hint`,
    net: `${id}-net`,
    user: `${id}-user`,
    userHint: `${id}-user-hint`,
    userError: `${id}-user-error`,
    progress: `${id}-progress`,
    wait: `${id}-wait`,
    log: `${id}-log`,
  }
  const formRef = useRef<HTMLFormElement>(null)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const focusedStep = useRef<StepId | null>(null)

  const reduce = useMediaQuery(REDUCE)
  const [step, setStep] = useState<StepId>('boot')
  const [typed, setTyped] = useState(0)
  const [typingSkipped, setTypingSkipped] = useState(false)
  const [osLocale, setOsLocale] = useState<Locale>(locale)
  const [keyboard, setKeyboard] = useState<KeyboardId>(() => defaultKeyboard(locale))
  const [diskMode, setDiskMode] = useState<DiskMode>('all')
  const [encrypt, setEncrypt] = useState(true)
  const [userValue, setUserValue] = useState(USER_DEFAULT)
  const [userError, setUserError] = useState<UserError | null>(null)
  const [validated, setValidated] = useState(false)
  const [user, setUser] = useState(USER_DEFAULT)
  const [elapsed, setElapsed] = useState(0)
  const [finished, setFinished] = useState(false)

  const index = STEPS.indexOf(step)
  const typingDone = reduce || typingSkipped || typed >= BOOT_TOTAL
  const plan = installPlan(encrypt)
  const installDone = finished || reduce || elapsed >= planMs(plan)
  const progress = progressAt(plan, installDone ? Number.POSITIVE_INFINITY : elapsed)
  const osLang = osLocale === locale ? undefined : osLocale
  const systemLang = locale === 'en' ? undefined : 'en'

  // El avance que ven las pantallas de la sala: en porcentaje entero, así no se informa en cada tick.
  const reported = step === 'install' ? progress.percent / 100 : step === 'done' ? 1 : null
  useEffect(() => {
    onProgress?.(reported)
  }, [onProgress, reported])
  // Al cerrar el instalador (terminado o no), la sala deja de mostrar la instalación.
  useEffect(
    () => () => {
      onProgress?.(null)
    },
    [onProgress],
  )

  // Arranque escrito a máquina: una sola vez (al volver con "Atrás" ya está escrito).
  const typing = step === 'boot' && !typingDone
  useEffect(() => {
    if (!typing) return undefined
    const timer = setInterval(() => {
      setTyped((n) => (n + CHARS_PER_TICK >= BOOT_TOTAL ? Number.POSITIVE_INFINITY : n + CHARS_PER_TICK))
    }, TYPE_TICK_MS)
    return () => {
      clearInterval(timer)
    }
  }, [typing])

  // Instalación en tiempo real; se detiene al terminar, al saltarla o con movimiento reducido.
  const installing = step === 'install' && !installDone
  useEffect(() => {
    if (!installing) return undefined
    const timer = setInterval(() => {
      setElapsed((ms) => ms + INSTALL_TICK_MS)
    }, INSTALL_TICK_MS)
    return () => {
      clearInterval(timer)
    }
  }, [installing])

  // Foco al título de cada paso nuevo (y al del primero al montar, salvo que se pida lo contrario).
  useEffect(() => {
    if (focusedStep.current === step) return
    const first = focusedStep.current === null
    focusedStep.current = step
    if (first && !focusOnMount) return
    headingRef.current?.focus({ preventScroll: first })
  }, [step, focusOnMount])

  const onUserChange = (value: string) => {
    setUserValue(value)
    if (!validated) return
    const check = checkUser(value)
    setUserError(check.ok ? null : check.error)
  }

  const goBack = () => {
    const previous = STEPS[index - 1]
    if (previous) setStep(previous)
  }

  const onSubmit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault()
    switch (step) {
      case 'boot':
        setTypingSkipped(true)
        setStep('welcome')
        return
      case 'welcome':
        setStep('disk')
        return
      case 'disk':
        setStep('network')
        return
      case 'network':
        setStep('user')
        return
      case 'user': {
        const check = checkUser(userValue)
        setValidated(true)
        if (!check.ok) {
          setUserError(check.error)
          inputRef.current?.focus()
          return
        }
        setUserError(null)
        setUser(check.user)
        setElapsed(0)
        // Con movimiento reducido, la instalación entra ya terminada (un solo salto).
        setFinished(reduce)
        setStep('install')
        return
      }
      case 'install':
        if (installDone) setStep('done')
        else setFinished(true)
        return
      case 'done':
        onInstalled(user)
        return
    }
  }

  // Delegación en el marco: cualquier tecla salta la escritura del arranque, y Enter avanza desde lo que
  // no tiene su propio Enter (el título enfocado, un radio, la casilla). Botones, enlaces y la lista
  // conservan el suyo; en un campo de texto, Enter ya envía el formulario. Escape no se toca.
  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.defaultPrevented || event.nativeEvent.isComposing) return
    if (typing) {
      setTypingSkipped(true)
      return
    }
    if (event.key !== 'Enter' || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
    const form = formRef.current
    const target = event.target
    if (!form || !(target instanceof Element) || !form.contains(target)) return
    if (target.closest('button, a, select, textarea')) return
    if (target instanceof HTMLInputElement && target.type !== 'radio' && target.type !== 'checkbox') return
    event.preventDefault()
    form.requestSubmit()
  }

  const onPointerDown = () => {
    if (typing) setTypingSkipped(true)
  }

  const percent = new Intl.NumberFormat(locale, { style: 'percent' }).format(progress.percent / 100)
  const filled = Math.floor((progress.percent / 100) * CELLS)
  const layout = diskLayout(diskMode)
  const trimmed = userValue.trim()

  function body() {
    switch (step) {
      case 'boot': {
        const shown = typewriter(
          BOOT_LINES.map((line) => line.text),
          typingDone ? BOOT_TOTAL : typed,
        )
        return (
          <>
            <div className={styles.post} lang={systemLang} translate="no">
              {BOOT_LINES.map((line, i) => {
                const part = shown[i]
                if (!part) return null
                return (
                  <p key={line.text} className={cx(styles.postLine, line.tone && TONE[line.tone])}>
                    {part.shown}
                    {part.typing && <span className={styles.typing} aria-hidden="true" />}
                  </p>
                )
              })}
            </div>
            {typingDone && <p className={styles.press}>{tr(osCopy.boot.prompt, locale)}</p>}
          </>
        )
      }

      case 'welcome':
        return (
          <>
            <p className={styles.lede}>{tr(osCopy.welcome.lede, locale)}</p>
            <fieldset className={styles.group} aria-describedby={ids.langHint}>
              <legend className={styles.label}>{tr(osCopy.welcome.language, locale)}</legend>
              <p id={ids.langHint} className={styles.hint}>
                {tr(osCopy.welcome.languageHint, locale)}
              </p>
              <div className={styles.choices}>
                {LOCALES.map((option) => (
                  <label key={option} className={styles.choice}>
                    <input
                      type="radio"
                      name={`${id}-os-lang`}
                      value={option}
                      checked={osLocale === option}
                      onChange={() => {
                        setOsLocale(option)
                      }}
                    />
                    <span lang={option === locale ? undefined : option}>{LANGUAGE_NAMES[option]}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            <p className={styles.say}>
              <span className={styles.sayLabel}>{tr(osCopy.welcome.preview, locale)}</span>{' '}
              <q lang={osLang}>{tr(osSays.hello, osLocale)}</q>
            </p>
            <div className={styles.group}>
              <label htmlFor={ids.keyboard} className={styles.label}>
                {tr(osCopy.welcome.keyboard, locale)}
              </label>
              <select
                id={ids.keyboard}
                className={styles.select}
                value={keyboard}
                aria-describedby={ids.keyboardHint}
                onChange={(event) => {
                  const value = KEYBOARDS.find((option) => option === event.currentTarget.value)
                  if (value) setKeyboard(value)
                }}
              >
                {KEYBOARDS.map((option) => (
                  <option key={option} value={option}>
                    {tr(osCopy.welcome.keyboards[option], locale)}
                  </option>
                ))}
              </select>
              <p id={ids.keyboardHint} className={styles.hint}>
                {tr(osCopy.welcome.keyboardHint, locale)}
              </p>
            </div>
          </>
        )

      case 'disk':
        return (
          <>
            <p id={ids.disk} className={styles.lede}>
              {fill(tr(osCopy.disk.caption, locale), { size: DISK_GB })}
            </p>
            {/* El dibujo repite lo que dice la leyenda (texto), así que se oculta al lector. */}
            <div className={styles.disk} aria-hidden="true">
              {diskBlocks(layout).map((part, i) => (
                <span
                  key={i}
                  className={styles.block}
                  data-part={part}
                  data-locked={encrypt && part !== 'free' ? '' : undefined}
                />
              ))}
            </div>
            <ul className={styles.legend} aria-labelledby={ids.disk}>
              {layout.map((part) => (
                <li key={part.id} className={styles.legendItem}>
                  <span className={styles.swatch} data-part={part.id} aria-hidden="true" />
                  {tr(osCopy.disk.parts[part.id], locale)} · {part.gb} GB
                  {encrypt && part.id !== 'free' && ` · ${tr(osCopy.disk.encrypted, locale)}`}
                </li>
              ))}
            </ul>
            <fieldset className={styles.group}>
              <legend className={styles.label}>{tr(osCopy.disk.mode, locale)}</legend>
              <div className={styles.choices}>
                {(['all', 'keep'] as const).map((mode) => (
                  <div key={mode} className={styles.choice}>
                    <input
                      id={`${ids.disk}-${mode}`}
                      type="radio"
                      name={`${id}-disk-mode`}
                      value={mode}
                      checked={diskMode === mode}
                      aria-describedby={`${ids.disk}-${mode}-hint`}
                      onChange={() => {
                        setDiskMode(mode)
                      }}
                    />
                    <label htmlFor={`${ids.disk}-${mode}`}>{tr(osCopy.disk[mode], locale)}</label>
                    <span id={`${ids.disk}-${mode}-hint`} className={styles.choiceHint}>
                      {tr(mode === 'all' ? osCopy.disk.allHint : osCopy.disk.keepHint, locale)}
                    </span>
                  </div>
                ))}
              </div>
            </fieldset>
            <div className={styles.group}>
              <div className={styles.switchRow}>
                <input
                  id={ids.encrypt}
                  className={styles.switchInput}
                  type="checkbox"
                  role="switch"
                  checked={encrypt}
                  aria-describedby={ids.encryptHint}
                  onChange={(event) => {
                    setEncrypt(event.currentTarget.checked)
                  }}
                />
                <span className={styles.switchTrack} aria-hidden="true">
                  <span className={styles.switchThumb} />
                </span>
                <label htmlFor={ids.encrypt} className={styles.switchLabel}>
                  {tr(osCopy.disk.encrypt, locale)}
                </label>
              </div>
              <p id={ids.encryptHint} className={styles.hint}>
                {tr(osCopy.disk.encryptHint, locale)}
              </p>
            </div>
          </>
        )

      case 'network':
        return (
          <>
            <p className={styles.lede}>{tr(osCopy.network.lede, locale)}</p>
            <dl className={styles.facts}>
              <div className={styles.fact}>
                <dt>{tr(osCopy.network.iface, locale)}</dt>
                <dd>
                  <span translate="no">{PC_NET.iface}</span> ({tr(osCopy.network.ifaceKind, locale)})
                </dd>
              </div>
              <div className={styles.fact}>
                <dt>{tr(osCopy.network.state, locale)}</dt>
                <dd className={styles.offline}>
                  {tr(osCopy.network.stateValue, locale)}{' '}
                  <span className={styles.dimCode} lang={systemLang} translate="no">
                    ({IFACE_STATE})
                  </span>
                </dd>
              </div>
              <div className={styles.fact}>
                <dt>{tr(osCopy.network.address, locale)}</dt>
                <dd>{tr(osCopy.network.addressValue, locale)}</dd>
              </div>
              <div className={styles.fact}>
                <dt>{tr(osCopy.network.seen, locale)}</dt>
                <dd translate="no">
                  {NETWORKS.filter((network) => network.signal > 0)
                    .map((network) => network.ssid)
                    .join(', ')}
                </dd>
              </div>
            </dl>
            <fieldset className={styles.group}>
              <legend className={styles.label}>{tr(osCopy.network.choice, locale)}</legend>
              <div className={styles.choices}>
                {NET_CHOICES.map((choice) => {
                  const available = netChoiceAvailable(choice)
                  return (
                    <div key={choice} className={styles.choice} data-disabled={available ? undefined : ''}>
                      <input
                        id={`${ids.net}-${choice}`}
                        type="radio"
                        name={`${id}-net`}
                        value={choice}
                        defaultChecked={available}
                        disabled={!available}
                        aria-describedby={`${ids.net}-${choice}-hint`}
                      />
                      <label htmlFor={`${ids.net}-${choice}`}>{tr(osCopy.network.choices[choice], locale)}</label>
                      <span id={`${ids.net}-${choice}-hint`} className={styles.choiceHint}>
                        {tr(osCopy.network.choiceHints[choice], locale)}
                      </span>
                    </div>
                  )
                })}
              </div>
            </fieldset>
            <p className={styles.callout}>{tr(osCopy.network.note, locale)}</p>
          </>
        )

      case 'user':
        return (
          <>
            <p className={styles.lede}>{tr(osCopy.user.lede, locale)}</p>
            <div className={styles.group}>
              <label htmlFor={ids.user} className={styles.label}>
                {tr(osCopy.user.label, locale)}
              </label>
              <input
                ref={inputRef}
                id={ids.user}
                className={styles.input}
                type="text"
                value={userValue}
                onChange={(event) => {
                  onUserChange(event.currentTarget.value)
                }}
                aria-invalid={userError ? true : undefined}
                aria-describedby={userError ? `${ids.userError} ${ids.userHint}` : ids.userHint}
                autoComplete="off"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                enterKeyHint="go"
                translate="no"
              />
              {userError && (
                <p id={ids.userError} className={styles.error}>
                  {userErrorText(userError, locale)}
                </p>
              )}
              <p id={ids.userHint} className={styles.hint}>
                {tr(osCopy.user.hint, locale)}
              </p>
            </div>
            <p className={styles.say}>
              <span className={styles.sayLabel}>{tr(osCopy.user.prompt, locale)}</span>{' '}
              <code className={styles.code} translate="no">
                {trimmed}@{PC_NET.hostname}:~$
              </code>
            </p>
          </>
        )

      case 'install': {
        const tasks = plan.slice(0, progress.done ? plan.length : progress.current + 1)
        return (
          <>
            <p id={ids.progress} className={styles.label}>
              {tr(osCopy.install.progress, locale)}
            </p>
            <div className={styles.progressRow}>
              <div
                className={styles.progress}
                role="progressbar"
                aria-labelledby={ids.progress}
                aria-describedby={ids.wait}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={progress.percent}
                aria-valuetext={percent}
                data-done={progress.done ? '' : undefined}
              >
                {Array.from({ length: CELLS }, (_, i) => (
                  <span key={i} className={styles.cell} data-on={i < filled ? '' : undefined} />
                ))}
              </div>
              <span className={styles.percent} aria-hidden="true">
                {percent}
              </span>
            </div>
            <p id={ids.wait} className={styles.hint}>
              {tr(installDone ? osCopy.install.complete : osCopy.install.wait, locale)}
            </p>
            <p id={ids.log} className={styles.label}>
              {tr(osCopy.install.log, locale)}
            </p>
            <ol className={styles.log} aria-labelledby={ids.log}>
              {tasks.map((task, i) => {
                const running = !progress.done && i === progress.current
                return (
                  <li key={task.id} className={styles.logLine}>
                    <span
                      className={running ? styles.run : styles.ok}
                      lang={systemLang}
                      translate="no"
                      aria-hidden="true"
                    >
                      {running ? LOG_MARK.run : LOG_MARK.done}
                    </span>{' '}
                    <span lang={osLang}>{fill(tr(osSays.tasks[task.id], osLocale), { ...OS_VALUES, user })}</span>
                  </li>
                )
              })}
            </ol>
          </>
        )
      }

      case 'done':
        return (
          <>
            <div className={styles.doneRow}>
              <svg
                className={styles.check}
                viewBox="0 0 8 8"
                shapeRendering="crispEdges"
                aria-hidden="true"
                focusable="false"
              >
                {CHECK.map(([x, y]) => (
                  <rect key={`${x}-${y}`} x={x} y={y} width={1} height={1} />
                ))}
              </svg>
              <p className={styles.osLine} lang={osLang}>
                {fill(tr(osSays.finished, osLocale), { user })}
              </p>
            </div>
            <h3 className={styles.subheading}>{tr(osCopy.done.summary, locale)}</h3>
            <dl className={styles.facts}>
              <div className={styles.fact}>
                <dt>{tr(osCopy.done.user, locale)}</dt>
                <dd translate="no">{user}</dd>
              </div>
              <div className={styles.fact}>
                <dt>{tr(osCopy.done.language, locale)}</dt>
                <dd lang={osLang}>{LANGUAGE_NAMES[osLocale]}</dd>
              </div>
              <div className={styles.fact}>
                <dt>{tr(osCopy.done.keyboard, locale)}</dt>
                <dd>{tr(osCopy.welcome.keyboards[keyboard], locale)}</dd>
              </div>
              <div className={styles.fact}>
                <dt>{tr(osCopy.done.disk, locale)}</dt>
                <dd>
                  {fill(tr(encrypt ? osCopy.done.diskEncrypted : osCopy.done.diskPlain, locale), { size: DISK_GB })}
                </dd>
              </div>
              <div className={styles.fact}>
                <dt>{tr(osCopy.done.network, locale)}</dt>
                <dd>{fill(tr(osCopy.done.networkValue, locale), OS_VALUES)}</dd>
              </div>
            </dl>
            <p className={styles.hint}>{tr(osCopy.done.lede, locale)}</p>
          </>
        )
    }
  }

  const primary = ((): string => {
    switch (step) {
      case 'boot':
      case 'user':
        return tr(osCopy.actions.install, locale)
      case 'welcome':
      case 'disk':
      case 'network':
        return tr(osCopy.actions.next, locale)
      case 'install':
        return tr(installDone ? osCopy.actions.continue : osCopy.actions.skip, locale)
      case 'done':
        return tr(osCopy.actions.restart, locale)
    }
  })()
  const canGoBack = step === 'welcome' || step === 'disk' || step === 'network' || step === 'user'

  return (
    // Delegación de teclado y puntero en el marco (ver onKeyDown): los controles de dentro siguen siendo
    // botones, radios y campos nativos.
    // eslint-disable-next-line jsx-a11y-x/no-noninteractive-element-interactions
    <section
      className={styles.installer}
      aria-labelledby={ids.frame}
      data-step={step}
      onKeyDown={onKeyDown}
      onPointerDown={onPointerDown}
    >
      <header className={styles.bar}>
        <svg className={styles.logo} viewBox="0 0 8 8" shapeRendering="crispEdges" aria-hidden="true" focusable="false">
          <rect x={0} y={0} width={3} height={3} />
          <rect x={4} y={0} width={3} height={3} />
          <rect x={0} y={4} width={3} height={3} />
          <rect x={4} y={4} width={3} height={3} />
        </svg>
        <p id={ids.frame} className={styles.frameTitle}>
          {tr(osCopy.frame, locale)}
        </p>
        <p className={styles.tag}>
          {tr(osCopy.simulated, locale)}
          <span className="visually-hidden">: {tr(osCopy.simulatedMore, locale)}</span>
        </p>
        <button type="button" className={styles.cancel} onClick={onCancel}>
          {tr(osCopy.cancel, locale)}
        </button>
      </header>

      <div className={styles.stepper}>
        <p className={styles.stepCount}>{fill(tr(osCopy.stepOf, locale), { n: index + 1, total: STEPS.length })}</p>
        <ol className={styles.steps} aria-label={tr(osCopy.stepsLabel, locale)}>
          {STEPS.map((item, i) => (
            <li
              key={item}
              className={styles.stepItem}
              data-state={i < index ? 'done' : i === index ? 'current' : 'todo'}
              aria-current={i === index ? 'step' : undefined}
            >
              <span className={styles.stepDot} aria-hidden="true">
                {i + 1}
              </span>
              <span className={styles.stepName}>
                {tr(osCopy.steps[item], locale)}
                {i < index && <span className="visually-hidden"> ({tr(osCopy.stepDone, locale)})</span>}
              </span>
            </li>
          ))}
        </ol>
      </div>

      <div className={styles.main}>
        <form
          key={step}
          ref={formRef}
          className={cx(styles.panel, step === 'boot' && styles.bios)}
          aria-labelledby={ids.heading}
          noValidate
          onSubmit={onSubmit}
        >
          <h2 ref={headingRef} id={ids.heading} className={styles.heading} tabIndex={-1}>
            {tr(osCopy.titles[step], locale)}
          </h2>
          {body()}
          <div className={styles.nav}>
            {canGoBack && (
              <button type="button" className={styles.button} onClick={goBack}>
                {tr(osCopy.actions.back, locale)}
              </button>
            )}
            <button type="submit" className={cx(styles.button, styles.primary)}>
              {primary}
            </button>
          </div>
        </form>
      </div>

      <p role="status" className="visually-hidden">
        {step === 'install' && installDone ? tr(osCopy.install.complete, locale) : ''}
      </p>
    </section>
  )
}
