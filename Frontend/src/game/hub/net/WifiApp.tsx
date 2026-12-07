// Dirección del hub de 2026-10-19 (para jugar hacen falta las dos máquinas y la red) y Blueprint 09
// §1.4 (todo simulado y etiquetado), §12 (accesibilidad): la ventana "Wifi" del escritorio. El PC ve la
// red de la casa (casa-lab) y dos vecinas de ambientación (una protegida y otra fuera de alcance, sin
// entrada). La clave está escrita en una nota del tablero de tareas de la sala: aquí nunca se muestra.
// - Lista de redes con radios reales; las que no se pueden usar van deshabilitadas y dicen por qué.
// - Campo de clave type=password con "Mostrar" (aria-pressed). "Conectar" despacha wifi/connect.
// - Clave incorrecta: el error queda enlazado al campo (aria-describedby), se anuncia en cada intento
//   (role="alert", se vuelve a montar) y el foco vuelve al campo. Acierto: "Conectado a casa-lab ·
//   10.0.9.2" en role="status", con el foco ahí; "Olvidar la red" desconecta.
// - Señal en barras (dibujo) y en texto. Sin style inline (CSP): las barras se encienden por clase.
import { useEffect, useId, useRef, useState, type SubmitEvent } from 'react'
import { tr, type L10n, type Locale } from '../../core/types'
import shared from '../apps/apps.module.css'
import { useHub } from '../state/HubProvider'
import { fill, wifiCopy as copy } from './copy'
import { NETWORKS, passwordMatches, PC_IP, SIGNAL_MAX, WIFI_SSID, type WifiNetwork } from './wifi'
import styles from './WifiApp.module.css'

export interface WifiAppProps {
  locale: Locale
}

const cx = (...names: ReadonlyArray<string | false | null | undefined>): string => names.filter(Boolean).join(' ')

export function WifiApp({ locale }: WifiAppProps) {
  const { snapshot, dispatch } = useHub()
  const id = useId()
  const ids = {
    networks: `${id}-networks`,
    input: `${id}-input`,
    hint: `${id}-hint`,
    error: `${id}-error`,
  }
  const t = (text: L10n) => tr(text, locale)
  const wifi = snapshot.wifi
  const ssid = wifi?.ssid ?? WIFI_SSID
  const connected = wifi?.connected === true

  const inputRef = useRef<HTMLInputElement>(null)
  const statusRef = useRef<HTMLParagraphElement>(null)
  const [selected, setSelected] = useState(ssid)
  const [value, setValue] = useState('')
  const [show, setShow] = useState(false)
  /** Intentos fallidos en esta ventana (la clave del error se monta de nuevo en cada uno). */
  const [wrong, setWrong] = useState(0)

  // Al conectar, el foco va al aviso; al olvidar la red, al campo (que vuelve a aparecer).
  const wasConnected = useRef(connected)
  useEffect(() => {
    if (wasConnected.current === connected) return
    wasConnected.current = connected
    if (connected) statusRef.current?.focus()
    else inputRef.current?.focus()
  }, [connected])

  const onSubmit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault()
    // La misma comprobación que el store: el resultado se sabe antes de pintar.
    const joined = passwordMatches(wifi, value)
    dispatch({ type: 'wifi/connect', password: value })
    if (joined) {
      setWrong(0)
      setValue('')
      setShow(false)
    } else {
      setWrong((n) => n + 1)
      inputRef.current?.focus()
    }
  }

  const detail = (network: WifiNetwork): string => {
    switch (network.kind) {
      case 'home':
        return t(connected ? copy.homeConnected : copy.home)
      case 'locked':
        return t(copy.locked)
      case 'out-of-range':
        return t(copy.outOfRange)
    }
  }

  const describedBy = [ids.hint, wrong > 0 ? ids.error : null].filter(Boolean).join(' ')
  const failures = wifi?.failures ?? 0

  return (
    <div className={cx(shared.app, styles.app)}>
      <p className={styles.header}>
        <span className={styles.iface} translate="no">
          wlan0
        </span>{' '}
        · <span className={shared.tag}>{t(copy.simulated)}</span>
      </p>

      {/* Siempre montado: el cambio a "conectado" se anuncia. */}
      <div role="status" className={styles.statusArea}>
        {connected ? (
          <p ref={statusRef} tabIndex={-1} className={styles.connected}>
            <span className={styles.okMark} aria-hidden="true">
              ●{' '}
            </span>
            {fill(t(copy.connected), { ssid, ip: PC_IP })}
          </p>
        ) : null}
      </div>
      {connected ? (
        <>
          <p className={shared.note}>{t(copy.connectedNote)}</p>
          <div className={styles.actions}>
            <button
              type="button"
              className={shared.button}
              onClick={() => {
                dispatch({ type: 'wifi/forget' })
              }}
            >
              {t(copy.forget)}
            </button>
          </div>
        </>
      ) : null}

      <fieldset className={styles.networks}>
        <legend id={ids.networks} className={styles.legend}>
          {t(copy.networks)}
        </legend>
        {NETWORKS.map((network) => {
          const usable = network.kind === 'home'
          const name = usable ? ssid : network.ssid
          const detailId = `${id}-${network.ssid}-detail`
          const nameId = `${id}-${network.ssid}-name`
          const signalId = `${id}-${network.ssid}-signal`
          const checked = usable && selected === name
          return (
            <label
              key={network.ssid}
              className={cx(styles.network, checked && styles.selected, !usable && styles.unavailable)}
            >
              <input
                className={styles.radio}
                type="radio"
                name={`${id}-network`}
                value={name}
                checked={checked}
                disabled={!usable}
                onChange={() => {
                  setSelected(name)
                }}
                // Nombre: la red y su señal; descripción: si se puede usar.
                aria-labelledby={`${nameId} ${signalId}`}
                aria-describedby={detailId}
              />
              <span id={nameId} className={styles.ssid} translate="no">
                {name}
              </span>
              <Signal
                id={signalId}
                level={network.signal}
                label={fill(t(copy.signal), { n: network.signal, max: SIGNAL_MAX })}
              />
              <span id={detailId} className={styles.detail}>
                {detail(network)}
              </span>
            </label>
          )
        })}
      </fieldset>

      {!connected && selected === ssid ? (
        <form className={styles.form} onSubmit={onSubmit} noValidate>
          <label htmlFor={ids.input} className={styles.label}>
            {fill(t(copy.password), { ssid })}
          </label>
          <div className={styles.inputRow}>
            <input
              ref={inputRef}
              id={ids.input}
              className={styles.input}
              type={show ? 'text' : 'password'}
              value={value}
              onChange={(event) => {
                setValue(event.currentTarget.value)
              }}
              aria-describedby={describedBy}
              aria-invalid={wrong > 0 ? true : undefined}
              // Simulado: que el navegador no ofrezca guardarla ni sugerir una.
              autoComplete="off"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              translate="no"
              maxLength={64}
            />
            <button
              type="button"
              className={shared.button}
              aria-pressed={show}
              aria-controls={ids.input}
              onClick={() => {
                setShow((current) => !current)
              }}
            >
              {t(copy.show)}
            </button>
          </div>
          <p id={ids.hint} className={shared.note}>
            {t(copy.passwordHint)}
          </p>
          {wrong > 0 ? (
            <p key={wrong} id={ids.error} role="alert" className={styles.error}>
              <span aria-hidden="true">✕ </span>
              {t(copy.wrong)}
              {failures > 1 ? ` ${fill(t(copy.failures), { n: failures })}` : ''}
            </p>
          ) : null}
          <div className={styles.actions}>
            <button type="submit" className={cx(shared.button, shared.primary)}>
              {t(copy.connect)}
            </button>
          </div>
        </form>
      ) : null}
    </div>
  )
}

/** Barras de señal: el dibujo se oculta y el texto lo dice. */
function Signal({ id, level, label }: { id: string; level: number; label: string }) {
  return (
    <span className={styles.signal}>
      <span className={styles.bars} aria-hidden="true">
        {Array.from({ length: SIGNAL_MAX }, (_, i) => (
          <span key={i} className={cx(styles.bar, i < level && styles.lit)} />
        ))}
      </span>
      <span id={id} className="visually-hidden">
        {label}
      </span>
    </span>
  )
}
