// Dirección del hub de Cyber Ops (2026-10-19), 09 §12 (teclado completo; las teclas solo valen con el foco
// en la sala, 2.1.4) y §13 (táctil: la página se sigue desplazando): la cámara en primera persona sobre el
// DOM. La vista vive aquí, fuera de React (G7): cada cambio se escribe con setProperty en --cam-x, --cam-y,
// --cam-z, --cam-yaw y --cam-pitch del escenario (un solo elemento con transform), y el CSS de HubScene
// decide la transición según data-motion.
//
// Entradas:
// - arrastre (ratón, dedo o lápiz): mirar alrededor, como si se tomara la imagen; en táctil la página
//   conserva el gesto vertical (touch-action: pan-y);
// - teclado: W A S D o flechas caminan (Mayús, más rápido), Q / E giran, R / F miran arriba o abajo, 0
//   vuelve a la vista inicial. Un toque da un paso; mantener camina de forma continua;
// - Ctrl/⌘ + rueda: adelante y atrás (la rueda sola nunca se toma: desplaza la página);
// - cruceta en pantalla (HubScene): walk() por clic y hold() mientras se mantiene apretada.
// Un arrastre no termina en clic. Caminar nunca atraviesa paredes ni muebles (camera.ts).
import {
  HOME,
  inView,
  isHome,
  lookAt,
  LOOK_STEP,
  turn,
  TURN_STEP,
  walk as stepWalk,
  WALK_STEP,
  type View,
} from './camera'
import type { Vec3 } from './space'

/** Cómo llega la cámara a la vista nueva. Con "reducir movimiento" el CSS no anima ninguna. */
export type Motion = 'ease' | 'wheel' | 'drag' | 'fly' | 'snap'

export type Walk = 'forward' | 'back' | 'left' | 'right'

export interface RigParts {
  /** Recibe las teclas: el marco, los objetos y los controles de la cámara. */
  root: HTMLElement
  /** El marco: puntero y rueda. */
  viewport: HTMLElement
  /** El escenario: su transform es la cámara. */
  stage: HTMLElement
  reset: HTMLButtonElement
}

export interface FlyOptions {
  /** Destello de encendido del monitor al llegar. */
  power?: boolean
  /** Al llegar, la sala vuelve sin animación a la vista anterior (para cuando se regrese). */
  snapBack?: boolean
}

/** Duración del vuelo hacia un objeto (HubScene.module.css usa la misma). */
export const FLY_MS = 760
/** Movimiento mínimo, en px, para que una pulsación sea arrastre y no clic. */
const DRAG_SLOP = 6
/** Grados por ancho (yaw) y por alto (pitch) del marco arrastrado. */
const DRAG_YAW = 100
const DRAG_PITCH = 60
/** Tras el primer paso, mantener la tecla camina de forma continua. */
export const HOLD_MS = 220
/** Velocidades del andar continuo: u/s y grados/s. */
const WALK_SPEED = 70
const TURN_SPEED = 80
const LOOK_SPEED = 50

export interface CameraRig {
  /** Conecta la cámara a sus elementos; devuelve la limpieza. */
  attach(parts: RigParts): () => void
  /** Un paso en esa dirección (cruceta). */
  walk(direction: Walk): void
  /** Mientras se mantiene la cruceta: caminar de forma continua en esa dirección (null para parar). */
  hold(direction: Walk | null): void
  reset(): void
  /** Si el punto no se ve, la cámara lo mira desde donde está (WCAG 2.4.11). */
  reveal(point: Vec3): void
  /** Vuela hacia `target` y llama a `done` al llegar. */
  fly(target: View, options: FlyOptions, done: () => void): void
  /** Vuelve, con transición, a la vista de antes del último vuelo que no volvió solo. */
  back(): void
  /** Bloqueada (p. ej. con la vista de la noche abierta), la cámara ignora toda entrada. */
  lock(locked: boolean): void
  /** Mientras vuela, la cámara ignora toda entrada. */
  readonly busy: boolean
  readonly view: View
}

/** Teclas de movimiento: cuánto adelante, a la derecha, de giro y de mirada aporta cada una. */
type Axis = 'forward' | 'strafe' | 'turn' | 'look'
const KEYS: Readonly<Record<string, readonly [Axis, number]>> = {
  w: ['forward', 1],
  arrowup: ['forward', 1],
  s: ['forward', -1],
  arrowdown: ['forward', -1],
  a: ['strafe', -1],
  arrowleft: ['strafe', -1],
  d: ['strafe', 1],
  arrowright: ['strafe', 1],
  q: ['turn', -1],
  e: ['turn', 1],
  r: ['look', 1],
  f: ['look', -1],
}

const PAD: Readonly<Record<Walk, string>> = { forward: 'w', back: 's', left: 'a', right: 'd' }

type Point = Readonly<{ x: number; y: number }>
const gap = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)

export function createCameraRig(): CameraRig {
  let parts: RigParts | null = null
  let view = HOME
  let busy = false
  let locked = false
  let timer: number | undefined
  /** Vista de antes del último vuelo que se quedó en su destino. */
  let saved: View | null = null

  // Arrastre.
  let pointer: { id: number; start: Point; last: Point } | null = null
  let dragging = false
  let swallowClick = false

  // Andar continuo: teclas (o cruceta) apretadas, con Mayús, y el bucle de cuadros.
  const held = new Set<string>()
  let fast = false
  let holdTimer: number | undefined
  let frame: number | undefined
  let lastFrame = 0

  const idle = () => !busy && !locked

  const apply = (next: View, motion: Motion) => {
    view = next
    if (!parts) return
    const { viewport, stage, reset } = parts
    viewport.dataset.motion = motion
    stage.style.setProperty('--cam-x', String(next.x))
    stage.style.setProperty('--cam-y', String(next.y))
    stage.style.setProperty('--cam-z', String(next.z))
    stage.style.setProperty('--cam-yaw', String(next.yaw))
    stage.style.setProperty('--cam-pitch', String(next.pitch))
    reset.setAttribute('aria-disabled', String(isHome(next)))
  }

  /** Aplica a la vista lo que aportan las teclas apretadas, escalado por `k` (pasos o segundos). */
  const advance = (from: View, k: number, units: { walk: number; turn: number; look: number }) => {
    let forward = 0
    let strafe = 0
    let yaw = 0
    let pitch = 0
    for (const key of held) {
      const entry = KEYS[key]
      if (!entry) continue
      const [axis, sign] = entry
      if (axis === 'forward') forward += sign
      else if (axis === 'strafe') strafe += sign
      else if (axis === 'turn') yaw += sign
      else pitch += sign
    }
    const speed = fast ? 2 : 1
    let next = from
    if (yaw || pitch) next = turn(next, yaw * units.turn * k, pitch * units.look * k)
    if (forward || strafe) next = stepWalk(next, forward * units.walk * speed * k, strafe * units.walk * speed * k)
    return next
  }

  const stopLoop = () => {
    window.clearTimeout(holdTimer)
    holdTimer = undefined
    if (frame !== undefined) window.cancelAnimationFrame(frame)
    frame = undefined
  }

  const tick = (now: number) => {
    frame = undefined
    if (!parts || held.size === 0 || !idle()) return
    const dt = Math.min(0.05, Math.max(0, (now - lastFrame) / 1000))
    lastFrame = now
    apply(advance(view, dt, { walk: WALK_SPEED, turn: TURN_SPEED, look: LOOK_SPEED }), 'drag')
    frame = window.requestAnimationFrame(tick)
  }

  const startLoop = () => {
    if (frame !== undefined) return
    lastFrame = performance.now()
    frame = window.requestAnimationFrame(tick)
  }

  /** Un paso con lo apretado ahora y, si se mantiene, el andar continuo. */
  const press = (key: string) => {
    held.add(key)
    apply(advance(view, 1, { walk: WALK_STEP, turn: TURN_STEP, look: LOOK_STEP }), 'ease')
    window.clearTimeout(holdTimer)
    holdTimer = window.setTimeout(startLoop, HOLD_MS)
  }

  const release = (key: string) => {
    held.delete(key)
    if (held.size === 0) stopLoop()
  }

  const releaseAll = () => {
    held.clear()
    stopLoop()
  }

  /** Caja del marco, o null si no tiene tamaño (todavía sin layout). */
  const box = () => {
    const rect = parts?.viewport.getBoundingClientRect()
    return rect && rect.width > 0 && rect.height > 0 ? rect : null
  }

  const onPointerDown = (event: PointerEvent) => {
    if (!idle() || pointer || (event.pointerType === 'mouse' && event.button !== 0)) return
    const at = { x: event.clientX, y: event.clientY }
    pointer = { id: event.pointerId, start: at, last: at }
    dragging = false
    swallowClick = false
  }

  const onPointerMove = (event: PointerEvent) => {
    const rect = box()
    if (pointer?.id !== event.pointerId || !rect || !idle()) return
    const now = { x: event.clientX, y: event.clientY }
    if (!dragging) {
      if (gap(now, pointer.start) < DRAG_SLOP) return
      dragging = true
      try {
        parts?.viewport.setPointerCapture(event.pointerId)
      } catch {
        // Sin captura (puntero ya suelto o entorno sin soporte): el gesto sigue con los eventos que lleguen.
      }
    }
    // Se toma la imagen: arrastrar a la derecha mira a la izquierda; hacia abajo, mira arriba.
    const dx = (now.x - pointer.last.x) / rect.width
    const dy = (now.y - pointer.last.y) / rect.height
    pointer = { ...pointer, last: now }
    apply(turn(view, -dx * DRAG_YAW, dy * DRAG_PITCH), 'drag')
  }

  const onPointerEnd = (event: PointerEvent) => {
    if (pointer?.id !== event.pointerId) return
    if (dragging && event.type === 'pointerup') {
      // El clic que sigue a un arrastre no activa el objeto bajo el puntero. Se suelta en la tarea
      // siguiente por si el clic no llega (soltar fuera del marco).
      swallowClick = true
      window.setTimeout(() => {
        swallowClick = false
      }, 0)
    }
    pointer = null
    dragging = false
  }

  const onClick = (event: MouseEvent) => {
    if (!swallowClick) return
    swallowClick = false
    event.preventDefault()
    event.stopPropagation()
  }

  const onWheel = (event: WheelEvent) => {
    // La rueda sola desplaza la página; solo Ctrl/⌘ + rueda camina.
    if (!event.ctrlKey && !event.metaKey) return
    event.preventDefault()
    if (!idle()) return
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 400 : 1
    const distance = Math.max(-WALK_STEP * 2, Math.min(WALK_STEP * 2, -event.deltaY * unit * 0.15))
    apply(stepWalk(view, distance, 0), 'wheel')
  }

  const onKeyDown = (event: KeyboardEvent) => {
    // Con Ctrl, Alt o ⌘ son del navegador.
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || locked) return
    const key = event.key.toLowerCase()
    if (key === '0' || key === 'home') {
      event.preventDefault()
      if (busy) return
      releaseAll()
      apply(HOME, 'ease')
      return
    }
    if (!(key in KEYS)) return
    event.preventDefault()
    fast = event.shiftKey
    if (busy || event.repeat || held.has(key)) return
    press(key)
  }

  const onKeyUp = (event: KeyboardEvent) => {
    fast = event.shiftKey
    release(event.key.toLowerCase())
  }

  return {
    attach(next) {
      parts = next
      apply(view, 'snap')
      const { root, viewport } = next
      viewport.addEventListener('pointerdown', onPointerDown)
      viewport.addEventListener('pointermove', onPointerMove)
      viewport.addEventListener('pointerup', onPointerEnd)
      viewport.addEventListener('pointercancel', onPointerEnd)
      viewport.addEventListener('wheel', onWheel, { passive: false })
      viewport.addEventListener('click', onClick, true)
      root.addEventListener('keydown', onKeyDown)
      root.addEventListener('keyup', onKeyUp)
      // Si el foco sale de la sala con una tecla apretada, no se queda caminando.
      root.addEventListener('focusout', releaseAll)
      return () => {
        viewport.removeEventListener('pointerdown', onPointerDown)
        viewport.removeEventListener('pointermove', onPointerMove)
        viewport.removeEventListener('pointerup', onPointerEnd)
        viewport.removeEventListener('pointercancel', onPointerEnd)
        viewport.removeEventListener('wheel', onWheel)
        viewport.removeEventListener('click', onClick, true)
        root.removeEventListener('keydown', onKeyDown)
        root.removeEventListener('keyup', onKeyUp)
        root.removeEventListener('focusout', releaseAll)
        // Un vuelo cortado por el desmontaje no avisa: la sala ya no está.
        window.clearTimeout(timer)
        releaseAll()
        root.removeAttribute('data-busy')
        viewport.removeAttribute('data-power')
        busy = false
        pointer = null
        parts = null
      }
    },

    walk(direction) {
      if (!idle()) return
      const key = PAD[direction]
      const already = held.has(key)
      held.add(key)
      apply(advance(view, 1, { walk: WALK_STEP, turn: TURN_STEP, look: LOOK_STEP }), 'ease')
      if (!already) held.delete(key)
    },

    hold(direction) {
      for (const key of Object.values(PAD)) held.delete(key)
      if (direction && idle()) {
        held.add(PAD[direction])
        startLoop()
      } else if (held.size === 0) stopLoop()
    },

    reset() {
      if (!idle()) return
      releaseAll()
      apply(HOME, 'ease')
    },

    reveal(point) {
      if (!idle() || inView(view, point)) return
      apply(lookAt(view, point), 'ease')
    },

    fly(target, { power = false, snapBack = false }, done) {
      if (!idle()) return
      if (!parts) {
        done()
        return
      }
      releaseAll()
      busy = true
      const before = view
      saved = null
      parts.root.setAttribute('data-busy', '')
      if (power) parts.viewport.setAttribute('data-power', '')
      apply(target, 'fly')
      timer = window.setTimeout(() => {
        busy = false
        parts?.root.removeAttribute('data-busy')
        parts?.viewport.removeAttribute('data-power')
        if (snapBack) apply(before, 'snap')
        else saved = before
        done()
      }, FLY_MS)
    },

    back() {
      if (!saved || busy) return
      const previous = saved
      saved = null
      apply(previous, 'ease')
    },

    lock(next) {
      locked = next
      if (next) releaseAll()
      parts?.root.toggleAttribute('data-locked', next)
    },

    get busy() {
      return busy
    },

    get view() {
      return view
    },
  }
}
