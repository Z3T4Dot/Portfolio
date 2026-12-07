// Blueprint 09 §3.3 (hub), §4.3 (los objetos operables son botones HTML, no <g> clicables), §12 (teclado
// completo, 2.2.2, 2.4.11, movimiento) y §13 (responsive y táctil), con la dirección del hub de 2026-10-19:
// el dormitorio y estudio del PJ, un cuarto 3D que se recorre en primera persona (rig.ts: arrastrar para
// mirar, WASD o flechas para caminar, cruceta en pantalla, Ctrl/⌘ + rueda). Los objetos son botones que
// viven en 3D delante de su objeto. Activar uno hace volar la cámara hasta quedar frente a él y, al llegar:
// - el PC y el rack avisan al hub (onActivate), que muestra el escritorio (el rack abre el Servidor);
// - el tablero abre aquí mismo su vista (BoardView): misiones, lo que falta y la nota del wifi;
// - la ventana abre aquí mismo la vista de la noche (NightView);
// - la lámpara y la estación de sonido se alternan sin vuelo (el sonido lo maneja el hub).
// El PJ susurra lo que le falta en un globo (SpeechBubble; el hub lo anuncia en su región en vivo). Las
// pantallas muestran el estado real del PC, la red y el servidor; ese estado también va en el nombre de
// cada botón y en la descripción. Con "reducir movimiento" no hay vuelos ni transiciones: todo es inmediato.
import { useEffect, useId, useRef, useState, type FocusEvent } from 'react'
import { useMediaQuery } from '../../../hooks/useMediaQuery'
import { MISSION_IDS, tr, type L10n, type Locale } from '../../core/types'
import type { SpeechLine } from '../speech'
import type { Missing, ServerSetup, ServerSnapshot } from '../state/types'
import { BoardView } from './BoardView'
import { viewFrom } from './camera'
import { fill, sceneCopy } from './copy'
import styles from './HubScene.module.css'
import { NightView } from './NightView'
import { createCameraRig, type Walk } from './rig'
import { Room } from './Room'
import { FLIGHTS, SPOT_ORDER, spotCenter, type FlightSpot, type Spot } from './solids'
import { SpeechBubble } from './SpeechBubble'
import {
  completedCount,
  hostOf,
  pct,
  pcPhase,
  percent,
  READY_SETUP,
  type Missions,
  type PcState,
  type Wifi,
} from './status'

/** Objetos que llevan al escritorio: 'monitor' es el PC (escritorio, monitores, torre y PJ). */
export type SceneHotspot = 'monitor' | 'rack'

export interface HubSceneProps {
  locale: Locale
  /** El PC del escritorio: sistema instalado, usuario y avance de su instalador (0–1, o null). */
  pc: PcState
  /** Estado del servidor propio del rack. */
  server: ServerSnapshot
  /** Su instalación, que muestra el portátil del rack (sin ella, el servidor se considera listo). */
  serverSetup: ServerSetup | undefined
  /** Misiones del hub: el tablero pinta cada una según esté terminada, empezada o no. */
  missions: Missions
  /** Lo que falta para jugar, en orden: el tablero dice dónde encontrar cada cosa. */
  missing: readonly Missing[]
  /** El wifi de la casa: su clave va en la nota del tablero; conectado, la red está arriba. */
  wifi: Wifi | undefined
  /** Puntos acumulados: se ven en el marcador bajo el reloj. */
  points: number
  /** Sonido de la página (lo maneja el hub; por defecto activado). */
  sound: boolean
  onToggleSound(): void
  /** Lo que el PJ susurra ahora (texto ya en el idioma de la página), o null. */
  speech: { line: SpeechLine; text: string } | null
  /** Al terminar el vuelo hacia el PC o el rack (de inmediato con "reducir movimiento"). */
  onActivate(hotspot: SceneHotspot): void
}

const REDUCE = '(prefers-reduced-motion: reduce)'

const DPAD: ReadonlyArray<readonly [Walk, L10n, string]> = [
  ['forward', sceneCopy.forward, '▲'],
  ['left', sceneCopy.left, '◀'],
  ['back', sceneCopy.back, '▼'],
  ['right', sceneCopy.right, '▶'],
]

/** Mantener apretada la cruceta camina de forma continua después de este tiempo. */
const PAD_HOLD_MS = 300

type Overlay = 'night' | 'board'

export function HubScene(props: HubSceneProps) {
  const { locale, pc, server, missions, missing, wifi, points, sound, speech } = props
  const setup = props.serverSetup ?? READY_SETUP
  const t = (text: L10n) => tr(text, locale)
  const uid = useId()
  const descId = `${uid}-desc`
  const statusId = `${uid}-status`
  const keysId = `${uid}-keys`
  const reduce = useMediaQuery(REDUCE)
  const [lampOn, setLampOn] = useState(true)
  const [overlay, setOverlay] = useState<Overlay | null>(null)
  const [rig] = useState(createCameraRig)

  const root = useRef<HTMLDivElement>(null)
  const viewport = useRef<HTMLDivElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const reset = useRef<HTMLButtonElement>(null)
  const spotRefs = useRef<Partial<Record<Spot, HTMLButtonElement | null>>>({})
  const padTimer = useRef<number | undefined>(undefined)
  /** Tras mantener la cruceta, el clic de soltarla no da otro paso. */
  const padHeld = useRef(false)
  /** Al cerrar una vista, el foco vuelve a su objeto (cuando la sala deja de estar inerte). */
  const returnFocus = useRef<Spot | null>(null)

  // El aviso llega al terminar el vuelo: se llama al onActivate vigente entonces, no al del clic.
  const latest = useRef(props)
  useEffect(() => {
    latest.current = props
  })

  useEffect(() => {
    const parts = { root: root.current, viewport: viewport.current, stage: stage.current, reset: reset.current }
    const { root: r, viewport: v, stage: s, reset: rs } = parts
    if (!r || !v || !s || !rs) return undefined
    return rig.attach({ root: r, viewport: v, stage: s, reset: rs })
  }, [rig])

  useEffect(() => {
    if (overlay || !returnFocus.current) return
    const spot = returnFocus.current
    returnFocus.current = null
    spotRefs.current[spot]?.focus()
  }, [overlay])

  useEffect(
    () => () => {
      window.clearTimeout(padTimer.current)
    },
    [],
  )

  const open = (view: Overlay) => () => {
    rig.lock(true)
    setOverlay(view)
  }

  const close = () => {
    returnFocus.current = overlay === 'board' ? 'board' : 'window'
    rig.lock(false)
    setOverlay(null)
    rig.back()
  }

  const activate = (spot: FlightSpot) => {
    if (rig.busy) return
    let done: () => void
    if (spot === 'window') done = open('night')
    else if (spot === 'board') done = open('board')
    else
      done = () => {
        latest.current.onActivate(spot)
      }
    if (window.matchMedia(REDUCE).matches) {
      done()
      return
    }
    // El PC "se enciende" al llegar y la sala vuelve sola a como estaba; los demás se quedan frente al objeto.
    const flight = FLIGHTS[spot]
    rig.fly(viewFrom(flight.from, flight.to), { power: spot === 'monitor', snapBack: spot === 'monitor' }, done)
  }

  const press = (spot: Spot) => {
    if (spot === 'lamp') {
      if (!rig.busy) setLampOn((on) => !on)
    } else if (spot === 'sound') {
      if (!rig.busy) latest.current.onToggleSound()
    } else activate(spot)
  }

  // Un objeto que recibe el foco por teclado fuera de la vista: la cámara lo mira.
  const onSpotFocus = (spot: Spot) => (event: FocusEvent<HTMLButtonElement>) => {
    if (event.currentTarget.matches(':focus-visible')) rig.reveal(spotCenter(spot))
  }

  // Cruceta: un clic da un paso; mantenerla apretada camina hasta soltarla.
  const padDown = (direction: Walk) => () => {
    window.clearTimeout(padTimer.current)
    padHeld.current = false
    padTimer.current = window.setTimeout(() => {
      padHeld.current = true
      rig.hold(direction)
    }, PAD_HOLD_MS)
  }
  const padUp = () => {
    window.clearTimeout(padTimer.current)
    rig.hold(null)
  }

  // Estado en texto: nombres de los botones y línea de estado.
  const health = percent(server.health)
  const load = percent(server.load)
  const state = t(sceneCopy.server[server.status])
  const host = hostOf(setup)
  const done = completedCount(missions)
  const total = MISSION_IDS.length
  const pcNow = pcPhase(pc)
  const pcPct = pct(pc.progress ?? 0)
  const setupPct = pct(setup.progress)
  const s = sceneCopy.spots
  const names: Readonly<Record<Spot, string>> = {
    board: fill(t(s.board), { done, total }),
    window: t(s.window),
    sound: t(sound ? s.soundOn : s.soundOff),
    lamp: t(sceneCopy.lamp),
    monitor:
      pcNow === 'ready' ? t(s.pcReady) : pcNow === 'installing' ? fill(t(s.pcInstalling), { pct: pcPct }) : t(s.pcNone),
    rack:
      setup.phase === 'ready'
        ? fill(t(s.rackReady), { state, health })
        : setup.phase === 'installing'
          ? fill(t(s.rackInstalling), { pct: setupPct })
          : t(s.rackNone),
  }
  const st = sceneCopy.status
  const pcLine =
    pcNow === 'ready'
      ? `${pc.user ? fill(t(st.pcReady), { user: pc.user }) : t(st.pcReadyAnon)}${wifi?.connected ? '' : ` ${t(st.pcOffline)}`}`
      : pcNow === 'installing'
        ? fill(t(st.pcInstalling), { pct: pcPct })
        : t(st.pcNone)
  const serverText =
    setup.phase === 'ready'
      ? `${fill(t(st.serverReady), { host, state, health, load })} ${t(sceneCopy.statusMood[server.status])}`
      : setup.phase === 'installing'
        ? fill(t(st.serverInstalling), { host, pct: setupPct })
        : fill(t(st.serverNone), { host })
  const status = `${pcLine} ${serverText} ${fill(t(st.progress), { points: Math.max(0, Math.floor(points)), done, total })}`

  return (
    <div ref={root} className={styles.root}>
      <div className={styles.frame}>
        {/* Enfocable para que las teclas tengan dónde actuar sin elegir un objeto (09 §12.1). */}
        <div
          ref={viewport}
          className={styles.viewport}
          role="group"
          // eslint-disable-next-line jsx-a11y-x/no-noninteractive-tabindex -- vista que se recorre con el teclado
          tabIndex={0}
          aria-label={t(sceneCopy.name)}
          aria-describedby={`${descId} ${statusId} ${keysId}`}
          inert={overlay !== null}
        >
          <div ref={stage} className={styles.stage} data-stage="">
            <Room
              locale={locale}
              lampOn={lampOn}
              sound={sound}
              pc={pc}
              server={server}
              setup={setup}
              missions={missions}
              wifi={wifi}
              points={points}
            />
            {speech ? <SpeechBubble key={`${speech.line}|${speech.text}`} text={speech.text} reduce={reduce} /> : null}
            {SPOT_ORDER.map((spot) => (
              <button
                key={spot}
                ref={(el) => {
                  spotRefs.current[spot] = el
                }}
                type="button"
                className={styles.spot}
                data-spot={spot}
                data-state={spot === 'rack' ? (setup.phase === 'ready' ? server.status : setup.phase) : undefined}
                aria-pressed={spot === 'lamp' ? lampOn : spot === 'sound' ? sound : undefined}
                onFocus={onSpotFocus(spot)}
                onClick={() => {
                  press(spot)
                }}
              >
                <span className={styles.tag}>{names[spot]}</span>
              </button>
            ))}
          </div>
          <div className={styles.flash} aria-hidden="true" />
        </div>
        {overlay === 'night' ? <NightView locale={locale} reduce={reduce} onClose={close} /> : null}
        {overlay === 'board' ? (
          <BoardView locale={locale} missions={missions} missing={missing} wifi={wifi} onClose={close} />
        ) : null}
      </div>

      <div className={styles.bar} inert={overlay !== null}>
        <div className={styles.pad} role="group" aria-label={t(sceneCopy.walk)}>
          {DPAD.map(([direction, label, glyph]) => (
            <button
              key={direction}
              type="button"
              className={styles.tool}
              data-pad={direction}
              onClick={() => {
                if (padHeld.current) padHeld.current = false
                else rig.walk(direction)
              }}
              onPointerDown={padDown(direction)}
              onPointerUp={padUp}
              onPointerCancel={padUp}
              onPointerLeave={padUp}
            >
              <span aria-hidden="true">{glyph}</span>
              <span className="visually-hidden">{t(label)}</span>
            </button>
          ))}
        </div>
        <div className={styles.tools} role="group" aria-label={t(sceneCopy.camera)}>
          <button
            ref={reset}
            type="button"
            className={`${styles.tool ?? ''} ${styles.toolText ?? ''}`}
            onClick={() => {
              rig.reset()
            }}
          >
            {t(sceneCopy.reset)}
          </button>
        </div>
        <p className={styles.hint}>{t(sceneCopy.hint)}</p>
      </div>

      <p id={descId} className="visually-hidden">
        {t(sceneCopy.description)}
      </p>
      <p id={statusId} className="visually-hidden">
        {status}
      </p>
      <p id={keysId} className="visually-hidden">
        {t(sceneCopy.keys)}
      </p>
    </div>
  )
}
