// Dirección del hub de Cyber Ops (2026-10-19), 09 §12 (teclado completo, 2.2.2, 4.1.3) y §12.3 (movimiento):
// la vista de la noche al tocar la ventana. Cubre la sala con el cielo en grande (estrellas, luna, ciudad
// y a ratos una estrella fugaz) y un mensaje que cambia cada ROTATE_MS. El cambio solo se detiene con el
// puntero o el foco sobre los mensajes, con la pestaña oculta y siempre con "reducir movimiento" (ahí solo
// se cambia con los botones). Escape o "Volver a la sala" la cierran; HubScene devuelve el foco a la
// ventana. Como en un carrusel (APG): mientras cambia solo, no se anuncia (aria-live off); detenido (foco o
// puntero en los mensajes, o "reducir movimiento"), lo que pide la persona se anuncia (polite).
import { memo, useEffect, useId, useRef, useState } from 'react'
import { tr, type L10n, type Locale } from '../../core/types'
import { fill, NIGHT_MESSAGES, nightCopy } from './copy'
import styles from './NightView.module.css'
import { useDialog } from './overlay'
import type { Ink, Px } from './pixels'
import { SKY, SKY_LAYERS, type SkyPart } from './sky'

/** Cada cuánto cambia el mensaje solo. */
export const ROTATE_MS = 7000

const INK: Readonly<Record<Ink, string | undefined>> = {
  night: styles.night,
  wall: styles.wall,
  deep: styles.deep,
  prussian: styles.prussian,
  cobalt: styles.cobalt,
  sky: styles.sky,
  mist: styles.mist,
  white: styles.white,
  lamp: styles.lamp,
  lampSoft: styles.lampSoft,
  ok: styles.ok,
  threat: styles.threat,
  skin: undefined,
  skinShade: undefined,
  hair: undefined,
}

const PART: Readonly<Record<SkyPart, string | undefined>> = {
  base: undefined,
  twinkleA: styles.twinkleA,
  twinkleB: styles.twinkleB,
  twinkleC: styles.twinkleC,
  glow: styles.glow,
  winA: styles.winA,
  winB: styles.winB,
  beacon: styles.beacon,
  shoot: styles.shoot,
}

function Rects({ px }: { px: readonly Px[] }) {
  return px.map((p, i) => <rect key={i} x={p.x} y={p.y} width={p.w} height={p.h} className={INK[p.ink]} />)
}

const Sky = memo(function Sky() {
  return (
    <svg
      className={styles.backdrop}
      viewBox={`0 0 ${String(SKY.w)} ${String(SKY.h)}`}
      preserveAspectRatio="xMidYMid slice"
      shapeRendering="crispEdges"
      aria-hidden="true"
      focusable="false"
    >
      {SKY_LAYERS.map((layer, i) =>
        layer.part === 'base' ? (
          <Rects key={i} px={layer.px} />
        ) : (
          <g key={i} className={PART[layer.part]} data-sky={layer.part}>
            <Rects px={layer.px} />
          </g>
        ),
      )}
    </svg>
  )
})

export interface NightViewProps {
  locale: Locale
  /** "Reducir movimiento": sin cambio automático de mensaje (el cielo queda quieto por CSS). */
  reduce: boolean
  onClose: () => void
  /** Mensajes a mostrar (por defecto, los de copy.ts). */
  messages?: readonly L10n[]
}

export function NightView({ locale, reduce, onClose, messages = NIGHT_MESSAGES }: NightViewProps) {
  const t = (text: L10n) => tr(text, locale)
  const titleId = useId()
  const root = useRef<HTMLDivElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const [index, setIndex] = useState(0)
  const [hovered, setHovered] = useState(false)
  const [focused, setFocused] = useState(false)
  const [hidden, setHidden] = useState(false)
  const total = messages.length

  // Al abrir, el foco entra a la vista; Escape la cierra desde cualquier punto de ella.
  useDialog(root, onClose)

  // Con el puntero o el foco sobre los mensajes, el cambio espera (también al tocar los botones en táctil).
  useEffect(() => {
    const el = panel.current
    if (!el) return undefined
    const enter = () => {
      setHovered(true)
    }
    const leave = () => {
      setHovered(false)
    }
    const focusIn = () => {
      setFocused(true)
    }
    const focusOut = (event: FocusEvent) => {
      setFocused(event.relatedTarget instanceof Node && el.contains(event.relatedTarget))
    }
    el.addEventListener('pointerenter', enter)
    el.addEventListener('pointerleave', leave)
    el.addEventListener('focusin', focusIn)
    el.addEventListener('focusout', focusOut)
    return () => {
      el.removeEventListener('pointerenter', enter)
      el.removeEventListener('pointerleave', leave)
      el.removeEventListener('focusin', focusIn)
      el.removeEventListener('focusout', focusOut)
    }
  }, [])

  // Con la pestaña oculta no hay a quién mostrarle el cambio.
  useEffect(() => {
    const sync = () => {
      setHidden(document.visibilityState === 'hidden')
    }
    sync()
    document.addEventListener('visibilitychange', sync)
    return () => {
      document.removeEventListener('visibilitychange', sync)
    }
  }, [])

  const paused = reduce || hovered || focused || hidden || total < 2
  useEffect(() => {
    if (paused) return undefined
    // Un temporizador por mensaje: cambiar a mano también reinicia la cuenta.
    const timer = window.setTimeout(() => {
      setIndex((i) => (i + 1) % total)
    }, ROTATE_MS)
    return () => {
      window.clearTimeout(timer)
    }
  }, [paused, index, total])

  const step = (delta: number) => {
    setIndex((i) => (i + delta + total) % total)
  }

  const message = messages[index] ?? messages[0]

  return (
    <div ref={root} className={styles.overlay} role="dialog" aria-labelledby={titleId} tabIndex={-1} data-night="">
      <Sky />
      <button
        type="button"
        className={`${styles.button ?? ''} ${styles.close ?? ''}`}
        onClick={() => {
          onClose()
        }}
      >
        {t(nightCopy.close)}
      </button>
      <div
        ref={panel}
        className={styles.panel}
        role="group"
        aria-label={t(nightCopy.messages)}
        data-paused={paused || undefined}
      >
        <p id={titleId} className={styles.title}>
          {t(nightCopy.title)}
        </p>
        <p className={styles.message} aria-live={paused ? 'polite' : 'off'} aria-atomic="true">
          <span key={index} className={styles.line}>
            {message ? t(message) : ''}
          </span>
        </p>
        <div className={styles.controls}>
          <button
            type="button"
            className={styles.button}
            onClick={() => {
              step(-1)
            }}
          >
            <span aria-hidden="true">‹ </span>
            {t(nightCopy.previous)}
          </button>
          <p className={styles.count}>
            <span aria-hidden="true">
              {index + 1} / {total}
            </span>
            <span className="visually-hidden">{fill(t(nightCopy.counter), { n: index + 1, total })}</span>
          </p>
          <button
            type="button"
            className={styles.button}
            onClick={() => {
              step(1)
            }}
          >
            {t(nightCopy.next)}
            <span aria-hidden="true"> ›</span>
          </button>
        </div>
      </div>
    </div>
  )
}
