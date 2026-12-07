// Blueprint 09 (dirección del hub de 2026-10-19; §12 accesibilidad, §13 responsive y táctil): el
// escritorio de ventanas del monitor del PJ. Genérico: no sabe qué hay en cada ventana.
//
// - Estado (layout.ts, puro) en unidades de un escritorio de 1280×720; posición, tamaño y apilado se
//   escriben como variables CSS sobre refs (G7), nunca con style inline (CSP).
// - Prerender determinista desde `initial`: lo guardado se lee en un efecto y después se aplica.
// - Teclado: la barra de título es el asa de mover (flechas 16 px, Mayús redimensiona, Alt 64 px);
//   Escape restaura una maximizada. Abrir lleva el foco a la ventana; cerrar, a su ícono.
// - Puntero: arrastre por la barra y redimensionado por la esquina, con captura y un rAF por cuadro.
//   Alternativas sin arrastre (WCAG 2.5.7): maximizar/restaurar, minimizar, barra de tareas, ordenar.
// - Contenedor < 760 px: sin arrastre libre; una sola ventana visible a todo lo ancho, elegida desde la
//   barra de tareas.
import {
  useEffect,
  useEffectEvent,
  useId,
  useImperativeHandle,
  useLayoutEffect,
  useReducer,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from 'react'
import styles from './Desktop.module.css'
import { DesktopWindow, type HandleKind, type WindowActions } from './DesktopWindow'
import {
  COMPACT_MAX,
  DEFAULT_MIN,
  activeId,
  fromPx,
  initLayout,
  measured,
  movePx,
  reduce,
  resizePx,
  toPx,
  type Layout,
  type Rect,
  type Size,
} from './layout'
import { loadLayout, saveLayout } from './persist'
import type { DesktopProps, WindowDef } from './types'

const STEP = 16
const BIG_STEP = 64
/** Umbral antes de arrastrar: un clic o un doble clic sobre la barra no mueve la ventana. */
const DRAG_SLOP = 3

const ARROWS: Readonly<Partial<Record<string, readonly [number, number]>>> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
}

interface FocusTarget {
  kind: 'window' | 'icon' | 'task'
  id: string
}

interface Drag {
  id: string
  kind: HandleKind
  pointerId: number
  /** Puntero al empezar, en px de pantalla. */
  px: number
  py: number
  /** Borde izquierdo del escritorio en pantalla. */
  left: number
  /** Pantalla / escritorio: el integrador puede escalar el monitor con transform. */
  scale: number
  min: Size
  start: Rect
  live: Rect | null
  /** Empezó maximizada: al moverse se restaura bajo el puntero. */
  maxed: boolean
  frame: number
}

interface Els {
  windows: Map<string, HTMLElement>
  icons: Map<string, HTMLElement>
  tasks: Map<string, HTMLElement>
}

const minOf = (def: WindowDef): Size => def.min ?? DEFAULT_MIN

function writeRect(el: HTMLElement, rect: Rect) {
  el.style.setProperty('--wx', `${rect.x}px`)
  el.style.setProperty('--wy', `${rect.y}px`)
  el.style.setProperty('--ww', `${rect.w}px`)
  el.style.setProperty('--wh', `${rect.h}px`)
}

/** G7: escribe posición, tamaño y apilado de todas las ventanas montadas. */
function paint(els: Els, layout: Layout, defs: readonly WindowDef[], size: Size, drag: Drag | null) {
  for (const def of defs) {
    const el = els.windows.get(def.id)
    const win = layout[def.id]
    if (!el || !win) continue
    writeRect(el, drag?.id === def.id && drag.live ? drag.live : toPx(win, size, minOf(def)))
    el.style.setProperty('--wz', String(win.z))
  }
}

function resolve(target: FocusTarget, els: Els): HTMLElement | null {
  switch (target.kind) {
    case 'window': {
      const el = els.windows.get(target.id)
      return el?.querySelector<HTMLElement>('[data-autofocus]') ?? el ?? null
    }
    case 'icon':
      return els.icons.get(target.id) ?? null
    case 'task':
      return els.tasks.get(target.id) ?? null
  }
}

const shown = (el: HTMLElement | null): el is HTMLElement => el !== null && el.isConnected && !el.closest('[hidden]')

function capture(el: Element, pointerId: number) {
  try {
    el.setPointerCapture(pointerId)
  } catch {
    // Sin captura (jsdom, o el puntero ya se soltó): el arrastre sigue mientras el puntero esté encima.
  }
}

function release(el: Element, pointerId: number) {
  try {
    if (el.hasPointerCapture(pointerId)) el.releasePointerCapture(pointerId)
  } catch {
    // Ídem.
  }
}

const nextFrame = (callback: () => void): number => {
  if (typeof requestAnimationFrame === 'function') return requestAnimationFrame(callback)
  callback()
  return 0
}

/** Registra un elemento en un mapa por id (callback ref de React 19, con limpieza). */
function track(map: Map<string, HTMLElement>, id: string, el: HTMLElement | null) {
  if (el) map.set(id, el)
  return () => {
    if (map.get(id) === el) map.delete(id)
  }
}

export function Desktop({
  windows,
  initiallyOpen,
  strings,
  storageKey,
  taskbarStart,
  taskbarEnd,
  headingLevel = 2,
  ref,
}: DesktopProps) {
  const hintId = `${useId()}hint`
  const [layout, dispatch] = useReducer(reduce, { windows, initiallyOpen }, (seed) =>
    initLayout(seed.windows, seed.initiallyOpen),
  )
  // Sin medir (prerender y primer render del cliente): escritorio ancho y ventanas ocultas hasta
  // tener posición, para que la hidratación coincida.
  const [view, setView] = useState({ ready: false, compact: false })
  const { compact } = view
  const rootRef = useRef<HTMLDivElement>(null)
  const areaRef = useRef<HTMLDivElement>(null)
  const sizeRef = useRef<Size>(measured(0, 0))
  const elsRef = useRef<Els>({ windows: new Map(), icons: new Map(), tasks: new Map() })
  const latestRef = useRef({ layout, windows })
  const firstLayoutRef = useRef(layout)
  const pendingRef = useRef<FocusTarget | null>(null)
  const dragRef = useRef<Drag | null>(null)

  const active = activeId(layout)
  const defOf = (id: string) => windows.find((def) => def.id === id)

  // Después de cada render: variables CSS al día y el foco pendiente, ya con el DOM nuevo.
  useLayoutEffect(() => {
    latestRef.current = { layout, windows }
    paint(elsRef.current, layout, windows, sizeRef.current, dragRef.current)
    const target = pendingRef.current
    pendingRef.current = null
    if (target) {
      const el = resolve(target, elsRef.current)
      if (shown(el)) el.focus()
    }
  })

  // Medida del escritorio: escala las ventanas y decide el modo compacto (ResizeObserver si existe).
  useLayoutEffect(() => {
    const root = rootRef.current
    const area = areaRef.current
    if (!root || !area) return
    const resize = () => {
      sizeRef.current = measured(area.clientWidth, area.clientHeight)
      const { layout: current, windows: defs } = latestRef.current
      paint(elsRef.current, current, defs, sizeRef.current, dragRef.current)
    }
    const sync = () => {
      resize()
      const isCompact = root.clientWidth > 0 && root.clientWidth < COMPACT_MAX
      setView((v) => (v.ready && v.compact === isCompact ? v : { ready: true, compact: isCompact }))
    }
    resize()
    if (typeof ResizeObserver === 'undefined') {
      queueMicrotask(sync)
      window.addEventListener('resize', sync)
      return () => {
        window.removeEventListener('resize', sync)
      }
    }
    const observer = new ResizeObserver(sync)
    observer.observe(root)
    observer.observe(area)
    return () => {
      observer.disconnect()
    }
  }, [])

  // Disposición guardada: se lee en un efecto (nunca en el render) y se aplica antes de pintar.
  const restore = useEffectEvent(() => {
    const saved = loadLayout(
      storageKey,
      windows.map((def) => def.id),
    )
    if (saved) dispatch({ type: 'restore', saved })
  })
  useLayoutEffect(() => {
    restore()
  }, [storageKey])

  useEffect(() => {
    if (layout !== firstLayoutRef.current) saveLayout(storageKey, layout)
  }, [layout, storageKey])

  /** Enfoca ya si el destino está a la vista; si no, después del próximo commit. */
  function focusSoon(target: FocusTarget) {
    const el = resolve(target, elsRef.current)
    if (shown(el)) {
      pendingRef.current = null
      el.focus()
    } else {
      pendingRef.current = target
    }
  }

  const hasFocus = (id: string) => {
    const el = elsRef.current.windows.get(id)
    return el?.contains(el.ownerDocument.activeElement) ?? false
  }

  function openWin(id: string) {
    const def = defOf(id)
    if (!def) return
    dispatch({ type: 'open', id, initial: def.initial })
    focusSoon({ kind: 'window', id })
  }

  /** Restaura si está minimizada y la trae al frente; una cerrada no se abre. */
  function showWin(id: string) {
    const state = layout[id]?.state
    if (state === undefined || state === 'closed') return
    dispatch({ type: 'show', id })
    focusSoon({ kind: 'window', id })
  }

  function closeWin(id: string) {
    const had = hasFocus(id)
    dispatch({ type: 'close', id })
    if (had) focusSoon({ kind: 'icon', id })
  }

  function minimizeWin(id: string) {
    const had = hasFocus(id)
    dispatch({ type: 'minimize', id })
    if (had) focusSoon({ kind: 'task', id })
  }

  useImperativeHandle(ref, () => ({ open: openWin, close: closeWin, focus: showWin }))

  function place(id: string, rect: Rect) {
    dispatch({ type: 'place', id, rect: fromPx(rect, sizeRef.current) })
  }

  function handleKey(event: KeyboardEvent<HTMLElement>, id: string, kind: HandleKind) {
    const delta = ARROWS[event.key]
    const def = defOf(id)
    const win = layout[id]
    if (!delta || !def || !win || compact || event.ctrlKey || event.metaKey) return
    event.preventDefault()
    const step = event.altKey ? BIG_STEP : STEP
    const [dx, dy] = [delta[0] * step, delta[1] * step]
    const size = sizeRef.current
    // Una maximizada parte de su tamaño guardado: la primera flecha la restaura y la mueve.
    const current = toPx(win, size, minOf(def))
    const resizing = kind === 'resize' || event.shiftKey
    place(id, resizing ? resizePx(current, dx, dy, size, minOf(def)) : movePx(current, dx, dy, size, minOf(def)))
  }

  function startDrag(event: PointerEvent<HTMLElement>, id: string, kind: HandleKind) {
    const def = defOf(id)
    const win = layout[id]
    const area = areaRef.current
    if (compact || event.button !== 0 || !event.isPrimary || !def || !win || !area) return
    const box = area.getBoundingClientRect()
    const size = sizeRef.current
    const maxed = win.state === 'maximized'
    dragRef.current = {
      id,
      kind,
      pointerId: event.pointerId,
      px: event.clientX,
      py: event.clientY,
      left: box.left,
      scale: area.clientWidth > 0 && box.width > 0 ? box.width / area.clientWidth : 1,
      min: minOf(def),
      start: maxed ? { x: 0, y: 0, w: size.w, h: size.h } : toPx(win, size, minOf(def)),
      live: null,
      maxed,
      frame: 0,
    }
    capture(event.currentTarget, event.pointerId)
  }

  function moveDrag(event: PointerEvent<HTMLElement>) {
    const drag = dragRef.current
    if (drag?.pointerId !== event.pointerId) return
    const dx = (event.clientX - drag.px) / drag.scale
    const dy = (event.clientY - drag.py) / drag.scale
    if (!drag.live && Math.hypot(dx, dy) < DRAG_SLOP) return
    const size = sizeRef.current
    const el = elsRef.current.windows.get(drag.id)
    if (drag.maxed) {
      // Como en un SO de escritorio: la ventana recupera su tamaño y queda bajo el puntero, en la misma
      // proporción de la barra.
      const win = layout[drag.id]
      const restored = win ? toPx(win, size, drag.min) : drag.start
      const pointerX = (drag.px - drag.left) / drag.scale
      drag.start = { ...restored, x: pointerX - restored.w * (pointerX / size.w), y: 0 }
      drag.maxed = false
      dispatch({ type: 'unmax', id: drag.id })
    }
    drag.live =
      drag.kind === 'move' ? movePx(drag.start, dx, dy, size, drag.min) : resizePx(drag.start, dx, dy, size, drag.min)
    el?.setAttribute('data-dragging', '')
    if (drag.frame) return
    drag.frame = nextFrame(() => {
      drag.frame = 0
      if (el && drag.live && dragRef.current === drag) writeRect(el, drag.live)
    })
  }

  function endDrag(event: PointerEvent<HTMLElement>) {
    const drag = dragRef.current
    if (drag?.pointerId !== event.pointerId) return
    dragRef.current = null
    if (drag.frame) cancelAnimationFrame(drag.frame)
    release(event.currentTarget, event.pointerId)
    elsRef.current.windows.get(drag.id)?.removeAttribute('data-dragging')
    if (drag.live) place(drag.id, drag.live)
  }

  function actionsFor(id: string): WindowActions {
    return {
      raise: () => {
        dispatch({ type: 'raise', id })
      },
      windowKey: (event) => {
        if (event.key !== 'Escape' || event.isDefaultPrevented() || compact) return
        if (layout[id]?.state !== 'maximized') return
        event.preventDefault()
        dispatch({ type: 'unmax', id })
      },
      handleKey: (event, kind) => {
        handleKey(event, id, kind)
      },
      startDrag: (event, kind) => {
        startDrag(event, id, kind)
      },
      moveDrag,
      endDrag,
      toggleMax: () => {
        dispatch({ type: 'toggleMax', id })
      },
      minimize: () => {
        minimizeWin(id)
      },
      close: () => {
        closeWin(id)
      },
    }
  }

  const visible = windows.filter((def) => {
    const state = layout[def.id]?.state
    return state !== undefined && state !== 'closed'
  })

  return (
    <div
      ref={rootRef}
      className={styles.desktop}
      data-compact={compact ? '' : undefined}
      data-ready={view.ready ? '' : undefined}
    >
      <div ref={areaRef} className={styles.area}>
        <ul className={styles.icons}>
          {windows.map((def) => (
            <li key={def.id}>
              <button
                ref={(el) => track(elsRef.current.icons, def.id, el)}
                type="button"
                className={styles.icon}
                aria-label={strings.open(def.title)}
                onClick={() => {
                  openWin(def.id)
                }}
              >
                <span className={styles.iconGlyph}>{def.icon}</span>
                <span className={styles.iconLabel}>{def.title}</span>
              </button>
            </li>
          ))}
        </ul>
        {visible.map((def) => {
          const win = layout[def.id]
          if (!win) return null
          return (
            <DesktopWindow
              key={def.id}
              def={def}
              win={win}
              active={def.id === active}
              compact={compact}
              hidden={win.state === 'minimized' || (compact && def.id !== active)}
              strings={strings}
              hintId={hintId}
              headingLevel={headingLevel}
              elRef={(el) => track(elsRef.current.windows, def.id, el)}
              on={actionsFor(def.id)}
            />
          )
        })}
      </div>
      <div className={styles.taskbar}>
        {taskbarStart ? <div className={styles.slot}>{taskbarStart}</div> : null}
        <nav className={styles.tasks} aria-label={strings.taskbar}>
          <ul>
            {visible.map((def) => {
              const win = layout[def.id]
              const pressed = def.id === active
              return (
                <li key={def.id}>
                  <button
                    ref={(el) => track(elsRef.current.tasks, def.id, el)}
                    type="button"
                    className={styles.task}
                    aria-pressed={pressed}
                    data-state={win?.state}
                    onClick={() => {
                      // Como en una barra de tareas: la activa se minimiza; cualquier otra pasa al frente.
                      if (pressed) minimizeWin(def.id)
                      else showWin(def.id)
                    }}
                  >
                    <span className={styles.taskIcon}>{def.icon}</span>
                    <span className={styles.taskLabel}>{def.title}</span>
                  </button>
                </li>
              )
            })}
          </ul>
        </nav>
        <button
          type="button"
          className={styles.reset}
          onClick={() => {
            dispatch({ type: 'reset', seeds: windows })
          }}
        >
          {strings.resetLayout}
        </button>
        {taskbarEnd ? <div className={styles.slot}>{taskbarEnd}</div> : null}
      </div>
      <p id={hintId} className={styles.hint} hidden={compact}>
        {strings.hint}
      </p>
    </div>
  )
}
