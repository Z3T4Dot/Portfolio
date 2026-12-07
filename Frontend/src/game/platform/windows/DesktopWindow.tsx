// Blueprint 09 (dirección del hub de 2026-10-19; §12 accesibilidad): una ventana del escritorio. Es una
// región con nombre (su título). La barra de título entera es el asa de mover: un botón que la cubre,
// enfocable, con las flechas (Mayús redimensiona, Alt da pasos largos) y el doble clic para maximizar.
// La esquina inferior derecha es el asa de redimensionar. Solo dibuja: el estado lo lleva Desktop.
import { memo, useId, type KeyboardEvent, type PointerEvent, type RefCallback } from 'react'
import styles from './Desktop.module.css'
import { Glyph } from './glyphs'
import type { Win } from './layout'
import type { DesktopStrings, WindowDef } from './types'

export type HandleKind = 'move' | 'resize'

export interface WindowActions {
  raise: () => void
  windowKey: (event: KeyboardEvent<HTMLElement>) => void
  handleKey: (event: KeyboardEvent<HTMLElement>, kind: HandleKind) => void
  startDrag: (event: PointerEvent<HTMLElement>, kind: HandleKind) => void
  moveDrag: (event: PointerEvent<HTMLElement>) => void
  endDrag: (event: PointerEvent<HTMLElement>) => void
  toggleMax: () => void
  minimize: () => void
  close: () => void
}

interface DesktopWindowProps {
  def: WindowDef
  win: Win
  active: boolean
  compact: boolean
  hidden: boolean
  strings: DesktopStrings
  hintId: string
  headingLevel: 2 | 3 | 4
  elRef: RefCallback<HTMLElement>
  on: WindowActions
}

// El cuerpo no se vuelve a renderizar al mover o apilar ventanas si la definición es la misma.
const Body = memo(function Body({ def }: { def: WindowDef }) {
  return def.render()
})

export function DesktopWindow({
  def,
  win,
  active,
  compact,
  hidden,
  strings,
  hintId,
  headingLevel,
  elRef,
  on,
}: DesktopWindowProps) {
  const titleId = useId()
  const Heading = `h${headingLevel}` as const
  const maximized = win.state === 'maximized'
  const drag = (kind: HandleKind) => ({
    onPointerDown: (event: PointerEvent<HTMLElement>) => {
      on.startDrag(event, kind)
    },
    onPointerMove: on.moveDrag,
    onPointerUp: on.endDrag,
    onPointerCancel: on.endDrag,
    onLostPointerCapture: on.endDrag,
    onKeyDown: (event: KeyboardEvent<HTMLElement>) => {
      on.handleKey(event, kind)
    },
  })

  return (
    // Delegación en la ventana: al tocarla o enfocar algo dentro sube al frente (WCAG 2.4.11: el foco
    // nunca queda tapado por otra ventana) y Escape restaura la maximizada. Corre después de los
    // controles internos, que pueden reservar Escape con preventDefault.
    // eslint-disable-next-line jsx-a11y-x/no-noninteractive-element-interactions
    <section
      ref={elRef}
      className={styles.window}
      aria-labelledby={titleId}
      data-window={def.id}
      data-state={win.state}
      data-active={active ? '' : undefined}
      hidden={hidden}
      tabIndex={-1}
      onPointerDown={on.raise}
      onFocus={on.raise}
      onKeyDown={on.windowKey}
    >
      <div className={styles.bar}>
        <span className={styles.barIcon}>{def.icon}</span>
        <Heading id={titleId} className={styles.title}>
          {def.title}
        </Heading>
        {compact ? null : (
          <button
            type="button"
            className={styles.grip}
            aria-label={strings.move(def.title)}
            aria-describedby={hintId}
            onDoubleClick={on.toggleMax}
            {...drag('move')}
          />
        )}
        <div className={styles.controls}>
          <button type="button" className={styles.ctl} aria-label={strings.minimize} onClick={on.minimize}>
            <Glyph name="minimize" />
          </button>
          {compact ? null : (
            <button
              type="button"
              className={styles.ctl}
              aria-label={maximized ? strings.restore : strings.maximize}
              onClick={on.toggleMax}
            >
              <Glyph name={maximized ? 'restore' : 'maximize'} />
            </button>
          )}
          <button
            type="button"
            className={`${styles.ctl} ${styles.close}`}
            aria-label={strings.close}
            onClick={on.close}
          >
            <Glyph name="close" />
          </button>
        </div>
      </div>
      <div className={styles.body}>
        <Body def={def} />
      </div>
      {compact ? null : (
        <div className={styles.foot}>
          <button
            type="button"
            className={styles.resize}
            aria-label={strings.resize(def.title)}
            aria-describedby={hintId}
            hidden={maximized}
            {...drag('resize')}
          >
            <Glyph name="grip" />
          </button>
        </div>
      )}
    </section>
  )
}
