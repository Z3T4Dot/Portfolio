// Dirección del hub de Cyber Ops (2026-10-19), 09 §12 y §15.2: el cuarto 3D nombra sus objetos con el
// estado real (PC, red, servidor, sonido, misiones), sus pantallas muestran ese estado, el PJ, los muebles
// y la decoración son ortoedros de CSS, el rack solo tiene las luces de sus equipos, se camina con WASD o
// flechas (solo con el foco dentro) y con la cruceta, se mira arrastrando, Ctrl + rueda camina (la rueda
// sola nunca se toma), el PC y el rack vuelan y avisan al llegar (de inmediato con "reducir movimiento"),
// el tablero y la ventana abren su vista en la sala, y el PJ susurra en un globo.
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ServerSetup, ServerSnapshot, ServerStatus } from '../../state/types'
import { HOME, WALK_STEP } from '../camera'
import { NIGHT_MESSAGES } from '../copy'
import { HubScene, type HubSceneProps } from '../HubScene'
import { ROTATE_MS } from '../NightView'
import { FLY_MS, HOLD_MS } from '../rig'
import { FADE_MS, LINGER_MS, WORD_MS } from '../SpeechBubble'
import type { Missions } from '../status'

const media =
  (reduce: boolean) =>
  (query: string): MediaQueryList => ({
    matches: reduce && query.includes('reduce'),
    media: query,
    onchange: null,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    addListener: () => undefined,
    removeListener: () => undefined,
    dispatchEvent: () => false,
  })

const server = (status: ServerStatus = 'ok', health = 100, load = 20): ServerSnapshot => ({
  status,
  health,
  load,
  services: [
    { id: 'web', up: status !== 'down' },
    { id: 'api', up: status !== 'down' },
    { id: 'db', up: true },
    { id: 'cache', up: status === 'ok' },
  ],
  version: 'v1.4.2',
  events: [],
  crashes: 0,
})

const READY_PC = { installed: true, user: 'ana', progress: null }
const WIFI = { ssid: 'casa-lab', password: 'k3y-1234', connected: true }
const message = (i: number) => NIGHT_MESSAGES[i]?.es ?? ''
const SOME: Missions = {
  firewall: { completed: true, points: 100 },
  detection: { completed: false, points: 0, started: true },
  backup: { completed: true, points: 200 },
}

function setup(props: Partial<HubSceneProps> = {}) {
  const onActivate = vi.fn<HubSceneProps['onActivate']>()
  const onToggleSound = vi.fn<HubSceneProps['onToggleSound']>()
  const all: HubSceneProps = {
    locale: 'es',
    pc: READY_PC,
    server: server(),
    serverSetup: undefined,
    missions: {},
    missing: [],
    wifi: WIFI,
    points: 0,
    sound: true,
    onToggleSound,
    speech: null,
    onActivate,
    ...props,
  }
  const view = render(<HubScene {...all} />)
  const stage = view.container.querySelector<HTMLElement>('[data-stage]')
  const room = view.container.querySelector<HTMLElement>('[data-lamp]')
  if (!stage || !room) throw new Error('falta el escenario o el cuarto')
  const viewport = screen.getByRole('group', { name: props.locale === 'en' ? 'Room view' : 'Vista de la sala' })
  const read = (name: string) => Number(stage.style.getPropertyValue(`--cam-${name}`))
  const cam = () => ({ x: read('x'), y: read('y'), z: read('z'), yaw: read('yaw'), pitch: read('pitch') })
  const button = (name: string | RegExp) => screen.getByRole('button', { name })
  const q = (selector: string) => view.container.querySelector(selector)
  const rerender = (next: Partial<HubSceneProps>) => {
    Object.assign(all, next)
    view.rerender(<HubScene {...all} />)
  }
  return { onActivate, onToggleSound, view, stage, room, viewport, cam, button, q, rerender }
}

/** Abre una vista de la sala tocando su objeto (con vuelo si no hay "reducir movimiento" y relojes falsos). */
function openView(button: (name: string | RegExp) => HTMLElement, spot: string | RegExp, dialog: string, fly: boolean) {
  fireEvent.click(button(spot))
  if (fly) {
    act(() => {
      vi.advanceTimersByTime(FLY_MS)
    })
  }
  return screen.getByRole('dialog', { name: dialog })
}

const openNight = (button: (name: string | RegExp) => HTMLElement, fly: boolean) =>
  openView(button, 'Ventana: la noche', 'La noche desde la ventana', fly)

const screenOf = (container: HTMLElement, which: string) =>
  container.querySelector<HTMLElement>(`[data-screen="${which}"]`) ?? document.createElement('div')

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('HubScene: el cuarto', () => {
  it('nombra cada objeto con su estado y describe la sala; el cuarto queda fuera del árbol accesible', () => {
    const { viewport, view, button, room } = setup()
    for (const name of [
      'Tablero: 0 de 9 misiones',
      'Ventana: la noche',
      'Estación de sonido: sonido activado',
      'PC: entrar al escritorio',
      'Tu servidor: en línea (100 %)',
    ]) {
      expect(button(name)).toBeInTheDocument()
    }
    expect(button('Lámpara')).toHaveAttribute('aria-pressed', 'true')
    expect(button('Estación de sonido: sonido activado')).toHaveAttribute('aria-pressed', 'true')
    expect(room).toHaveAttribute('aria-hidden', 'true')
    expect(viewport).toHaveAttribute('tabindex', '0')
    expect(viewport).toHaveAccessibleDescription(expect.stringContaining('el dormitorio y estudio de alguien'))
    expect(viewport).toHaveAccessibleDescription(expect.stringContaining('El PC tiene OpsOS, con la sesión de ana.'))
    expect(viewport).toHaveAccessibleDescription(
      expect.stringContaining('Tu servidor srv-01 está en línea, con 100 % de salud y 20 % de carga.'),
    )
    expect(viewport).toHaveAccessibleDescription(expect.stringContaining('W, A, S, D o las flechas para caminar'))
    expect(screen.getByText('Arrastra para mirar · WASD o flechas para caminar · toca un objeto')).toBeInTheDocument()
    const order = [...view.container.querySelectorAll('[data-spot]')].map((el) => el.getAttribute('data-spot'))
    expect(order).toEqual(['board', 'window', 'sound', 'lamp', 'monitor', 'rack'])
  })

  it('los muebles y el PJ son ortoedros de CSS (sin sprites), con tres monitores y la torre tipo pecera', () => {
    const { view, q } = setup()
    const person = q('[data-person]')
    expect(person?.querySelector('svg, img')).toBeNull()
    // El tronco (torso, cabeza y brazos) va en su grupo para respirar y echarse atrás.
    const upper = person?.querySelector('[data-group="upper"]')
    for (const part of ['torso', 'head', 'upper', 'fore', 'hand', 'band', 'cup-l']) {
      expect(upper?.querySelector(`[data-solid="${part}"] [data-face]`), part).toBeInTheDocument()
    }
    for (const part of ['shin-l', 'shoe-r', 'thigh-l']) {
      expect(person?.querySelector(`[data-solid="${part}"] [data-face]`), part).toBeInTheDocument()
    }
    expect(view.container.querySelectorAll('[data-solid="mon-body"]')).toHaveLength(3)
    const tower = q('[data-group="tower"]')
    expect(tower?.querySelectorAll('[data-solid="case"] > [data-face]')).toHaveLength(6)
    for (const part of ['tray', 'gpu', 'cooler', 'fans', 'light']) {
      expect(tower?.querySelector(`[data-solid="${part}"]`), part).toBeInTheDocument()
    }
  })

  it('la decoración de un dormitorio de alguien de sistemas: cama, mesa de noche, biblioteca, pósters y más', () => {
    const { q, view } = setup()
    for (const part of [
      'bed-head',
      'mattress',
      'pillow',
      'blanket',
      'nightstand',
      'night-lamp',
      'book',
      'shelf-back',
      'router',
      'antenna-a',
      'poster-net',
      'poster-calm',
      'fplant-leaves',
      'splant-leaves',
      'hp-band',
      'hook',
      'peg',
      'jacket-hood',
      'jacket',
      'sleeve-a',
      'sleeve-b',
      'beacon-base',
      'beacon-lens',
      'beacon-dome',
      'cart-leg-bl',
      'cart-leg-br',
      'raceway',
      'cable-tray',
    ]) {
      expect(q(`[data-solid="${part}"] [data-face]`), part).toBeInTheDocument()
    }
    const spines = [...view.container.querySelectorAll('[data-solid^="book-"] [data-face="left"]')].map(
      (face) => face.textContent,
    )
    expect(spines).toEqual(expect.arrayContaining(['Redes', 'Linux', 'Seguridad', 'Algoritmos', 'SRE']))
    expect(q('[data-solid="poster-calm"]')).toHaveTextContent('Mantén la calma y revisa los logs')
    expect(q('[data-solid="poster-net"]')).toHaveTextContent('Red de casa')
  })

  it('el rack de 42U solo tiene las luces de sus equipos, y siguen el estado de la red y del servidor', () => {
    const none: ServerSetup = { phase: 'none', progress: 0, step: null, profile: null }
    const { q, room, rerender } = setup({ wifi: { ...WIFI, connected: false }, serverSetup: none })
    const leds = (selector: string) =>
      [...(q(selector)?.querySelectorAll('[data-led]') ?? [])].map((led) => led.getAttribute('data-led'))
    expect(leds('[data-solid="rack"]')).toEqual(['link', 'power', 'ups'])
    expect(leds('[data-solid="server"]')).toEqual(['drive', 'srv-power', 'health'])
    expect(q('[data-solid="rack"] > [data-face="left"]')?.childElementCount).toBe(0)
    expect(room).toHaveAttribute('data-net', 'down')
    expect(room).toHaveAttribute('data-setup', 'none')
    rerender({ wifi: WIFI, serverSetup: { phase: 'ready', progress: 1, step: null, profile: null } })
    expect(room).toHaveAttribute('data-net', 'up')
    expect(room).toHaveAttribute('data-setup', 'ready')
    expect(leds('[data-solid="router"]')).toEqual(['power', 'internet', 'wifi'])
  })

  it('el tablero de la pared pinta cada misión según su estado y lleva la nota del wifi', () => {
    const { q, view, button, viewport, rerender } = setup({ missions: SOME, points: 350 })
    const notes = [...view.container.querySelectorAll('[data-solid="board"] [data-face="right"] [data-note]')]
    expect(notes).toHaveLength(9)
    expect(notes.map((note) => note.getAttribute('data-status'))).toEqual([
      'done',
      'started',
      'todo',
      'soon',
      'soon',
      'soon',
      'done',
      'soon',
      'soon',
    ])
    expect(button('Tablero: 2 de 9 misiones')).toHaveAttribute('data-spot', 'board')
    expect(q('[data-wifi-note]')).toHaveTextContent('WiFi casa-lab · clave: k3y-1234')
    expect(q('[data-points="0350"]')).toHaveTextContent('PTS 0350')
    expect(viewport).toHaveAccessibleDescription(expect.stringContaining('Llevas 350 puntos y 2 de 9 misiones'))
    rerender({ wifi: undefined })
    expect(q('[data-wifi-note]')).toHaveTextContent('WiFi — · clave: —')
  })

  it('la estación de sonido alterna el sonido de la página (lo maneja el hub) y lo muestra', () => {
    const { button, onToggleSound, onActivate, room, rerender } = setup()
    fireEvent.click(button('Estación de sonido: sonido activado'))
    expect(onToggleSound).toHaveBeenCalledOnce()
    expect(onActivate).not.toHaveBeenCalled()
    rerender({ sound: false })
    expect(button('Estación de sonido: sonido desactivado')).toHaveAttribute('aria-pressed', 'false')
    expect(room).toHaveAttribute('data-sound', 'off')
  })

  it('la lámpara se apaga y se enciende sin avisar al hub', () => {
    const { button, room, onActivate } = setup()
    fireEvent.click(button('Lámpara'))
    expect(button('Lámpara')).toHaveAttribute('aria-pressed', 'false')
    expect(room).toHaveAttribute('data-lamp', 'off')
    fireEvent.click(button('Lámpara'))
    expect(room).toHaveAttribute('data-lamp', 'on')
    expect(onActivate).not.toHaveBeenCalled()
  })
})

describe('HubScene: el PJ susurra', () => {
  const speech = { line: 'wifi' as const, text: 'Tengo sistema, pero no tengo red.' }

  it('el globo muestra la frase palabra por palabra y se desvanece después de la última', () => {
    vi.useFakeTimers()
    const { q, rerender } = setup({ speech })
    const bubble = () => q('[data-speech]')
    const shown = () =>
      [...(bubble()?.querySelectorAll('[data-shown]') ?? [])].map((word) => word.textContent.trim()).join(' ')
    expect(bubble()).toHaveAttribute('aria-hidden', 'true')
    // Cada palabra programa la siguiente: se avanza de a una.
    const step = (words: number) => {
      for (let i = 0; i < words; i++) {
        act(() => {
          vi.advanceTimersByTime(WORD_MS)
        })
      }
    }
    expect(shown()).toBe('Tengo')
    step(2)
    expect(shown()).toBe('Tengo sistema, pero')
    step(3)
    expect(shown()).toBe('Tengo sistema, pero no tengo red.')
    act(() => {
      vi.advanceTimersByTime(LINGER_MS)
    })
    expect(bubble()).toHaveAttribute('data-phase', 'fade')
    act(() => {
      vi.advanceTimersByTime(FADE_MS)
    })
    expect(bubble()).toBeNull()

    // Una frase nueva empieza de cero; null la quita.
    rerender({ speech: { line: 'pc-os', text: 'No tengo sistema operativo.' } })
    expect(shown()).toBe('No')
    rerender({ speech: null })
    expect(bubble()).toBeNull()
  })

  it('con "reducir movimiento", la frase aparece entera de una vez y se va sin fundido', () => {
    vi.useFakeTimers()
    vi.stubGlobal('matchMedia', media(true))
    const { q } = setup({ speech })
    expect(q('[data-speech]')?.querySelectorAll('[data-shown]')).toHaveLength(6)
    act(() => {
      vi.advanceTimersByTime(6 * WORD_MS + LINGER_MS)
    })
    expect(q('[data-speech]')).toBeNull()
  })
})

describe('HubScene: las pantallas muestran el estado real', () => {
  it('PC sin sistema: el firmware al centro y "sin señal" a los lados', () => {
    const { view, button, viewport } = setup({ pc: { installed: false, user: null, progress: null } })
    expect(button('PC: sin sistema operativo')).toBeInTheDocument()
    expect(screenOf(view.container, 'center')).toHaveTextContent('No se encontró un sistema operativo')
    expect(screenOf(view.container, 'left')).toHaveTextContent('Sin señal')
    expect(screenOf(view.container, 'right')).toHaveTextContent('Sin señal')
    expect(viewport).toHaveAccessibleDescription(expect.stringContaining('El PC no tiene sistema operativo.'))
  })

  it('PC instalando: el instalador con su porcentaje real, su barra y sus pasos', () => {
    const { view, button } = setup({ pc: { installed: false, user: null, progress: 0.45 } })
    expect(button('PC: instalando, 45 %')).toBeInTheDocument()
    const center = screenOf(view.container, 'center')
    expect(center).toHaveTextContent('Instalando OpsOS… 45 %')
    expect(center.querySelector('rect:last-of-type')).toHaveAttribute('width', '45')
    const steps = [...screenOf(view.container, 'left').querySelectorAll('li')]
    expect(steps.filter((step) => step.hasAttribute('data-done')).map((step) => step.textContent)).toEqual([
      '✓ Particiones',
    ])
  })

  it('PC instalado con red: terminal con el usuario real y la línea del servidor, misiones y servidor', () => {
    const { view } = setup({ missions: SOME, server: server('degraded', 62, 85) })
    const center = screenOf(view.container, 'center')
    expect(center).toHaveAttribute('data-mode', 'desktop')
    expect(center).toHaveTextContent('ana@ops-pc:~$ status')
    expect(center).toHaveTextContent('srv-01: degradado · salud 62 % · carga 85 %')
    expect(center.querySelector('[data-offline]')).toBeNull()
    expect(screenOf(view.container, 'left')).toHaveTextContent('Misiones 2/9')
    expect(screenOf(view.container, 'right')).toHaveTextContent('Monitor')
    expect(screenOf(view.container, 'right')).toHaveTextContent('degradado')
  })

  it('PC instalado sin red: el escritorio lo dice y dónde está la clave; ni la terminal ni el Monitor saben del servidor', () => {
    const { view, viewport } = setup({ wifi: { ...WIFI, connected: false }, server: server('down', 0, 0) })
    const center = screenOf(view.container, 'center')
    expect(center).toHaveTextContent('Sin red · conecta el wifi (la clave está en el tablero)')
    expect(center).toHaveTextContent('srv-01: sin datos (el PC no tiene red)')
    expect(center).not.toHaveTextContent('caído')
    const monitor = screenOf(view.container, 'right')
    expect(monitor).toHaveTextContent('Sin datos: el PC no tiene red')
    expect(monitor).not.toHaveTextContent('caído')
    expect(viewport).toHaveAccessibleDescription(
      expect.stringContaining('El PC no tiene red: la clave del wifi está en el tablero.'),
    )
  })

  it('el portátil del rack es la consola del servidor: sin sistema, instalando y en vivo', () => {
    const none: ServerSetup = { phase: 'none', progress: 0, step: null, profile: null }
    const { view, button, room, rerender, q } = setup({ serverSetup: none })
    const laptop = () => screenOf(view.container, 'laptop')
    expect(button('Tu servidor: consola, sin sistema')).toBeInTheDocument()
    expect(laptop()).toHaveTextContent('srv-01 · sin sistema')
    expect(laptop()).toHaveTextContent('Conecta la consola para instalar')
    expect(screenOf(view.container, 'center')).toHaveTextContent('srv-01: sin sistema')

    rerender({
      serverSetup: {
        phase: 'installing',
        progress: 0.45,
        step: 'raid1 · sda/sdb',
        profile: { hostname: 'srv-07', role: 'web', raid: 'raid1', sshKeys: true, firewall: true },
      },
    })
    expect(button('Tu servidor: instalando, 45 %')).toBeInTheDocument()
    expect(laptop()).toHaveTextContent('Instalando OpsServer… 45 %')
    expect(laptop()).toHaveTextContent('raid1 · sda/sdb')
    expect(room).toHaveAttribute('data-setup', 'installing')

    // Instalado: la consola local de srv-01 (tty1), en texto, con `systemctl is-system-running`.
    rerender({ serverSetup: { phase: 'ready', progress: 1, step: null, profile: null }, server: server() })
    expect(laptop()).toHaveAttribute('data-mode', 'tty')
    expect(laptop()).toHaveTextContent('OpsServer 1.0 srv-01 tty1')
    expect(laptop()).toHaveTextContent('srv-01 login: ops')
    expect(laptop()).toHaveTextContent('ops@srv-01:~$ systemctl is-system-running')
    expect(q('[data-system]')).toHaveTextContent(/^running$/)
    expect(laptop()).not.toHaveTextContent('●')

    // Degradado: una unidad caída, con su nombre de systemd (el color va junto al texto).
    rerender({ server: server('degraded', 62) })
    expect(q('[data-system]')).toHaveTextContent(/^degraded$/)
    expect(laptop()).toHaveTextContent('● redis-server.service')

    rerender({ server: server('down', 0, 0) })
    expect(button('Tu servidor: caído (0 %)')).toHaveAttribute('data-state', 'down')
    expect(q('[data-system]')).toHaveTextContent(/^degraded$/)
    expect(laptop()).toHaveTextContent('● nginx.service')
    expect(laptop()).toHaveTextContent('● reservas-api.service')
    expect(laptop()).toHaveTextContent('(+1 more)')
    expect(room).toHaveAttribute('data-alarm')
    expect(room).toHaveAttribute('data-pose', 'panic')
    expect(q('[data-smoke]')).toBeInTheDocument()
  })

  it('en inglés, los mismos estados con sus textos', () => {
    setup({ locale: 'en', pc: { installed: false, user: null, progress: 0.2 }, server: server('degraded', 62) })
    expect(screen.getByRole('button', { name: 'PC: installing, 20%' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Your server: degraded (62%)' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Board: 0 of 9 missions' })).toBeInTheDocument()
    expect(screen.getByText('Drag to look · WASD or arrows to walk · tap an object')).toBeInTheDocument()
  })
})

describe('HubScene: caminar y mirar', () => {
  it('WASD y las flechas caminan solo con el foco dentro; Q/E giran, R/F miran; 0 vuelve a la vista inicial', () => {
    const { viewport, cam, button } = setup()
    fireEvent.keyDown(document.body, { key: 'w' })
    expect(cam()).toEqual(HOME)
    viewport.focus()
    expect(fireEvent.keyDown(viewport, { key: 'w' })).toBe(false)
    fireEvent.keyUp(viewport, { key: 'w' })
    expect(cam().z).toBe(HOME.z - WALK_STEP)
    fireEvent.keyDown(viewport, { key: 'ArrowUp' })
    fireEvent.keyUp(viewport, { key: 'ArrowUp' })
    expect(cam().z).toBe(HOME.z - 2 * WALK_STEP)
    fireEvent.keyDown(viewport, { key: 'D', shiftKey: true })
    fireEvent.keyUp(viewport, { key: 'D', shiftKey: true })
    expect(cam().x).toBe(HOME.x + 2 * WALK_STEP)
    fireEvent.keyDown(viewport, { key: 'ArrowLeft' })
    fireEvent.keyUp(viewport, { key: 'ArrowLeft' })
    expect(cam().x).toBe(HOME.x + WALK_STEP)
    expect(fireEvent.keyDown(viewport, { key: 'w', ctrlKey: true })).toBe(true)
    fireEvent.keyDown(button(/^Tu servidor/), { key: 's' })
    fireEvent.keyUp(button(/^Tu servidor/), { key: 's' })
    expect(cam().z).toBe(HOME.z - WALK_STEP)
    fireEvent.keyDown(viewport, { key: 'q' })
    fireEvent.keyUp(viewport, { key: 'q' })
    expect(cam().yaw).toBe(-6)
    fireEvent.keyDown(viewport, { key: 'r' })
    fireEvent.keyUp(viewport, { key: 'r' })
    expect(cam().pitch).toBe(HOME.pitch + 4)
    fireEvent.keyDown(button('Vista inicial'), { key: '0' })
    expect(cam()).toEqual(HOME)
    expect(button('Vista inicial')).toHaveAttribute('aria-disabled', 'true')
  })

  it('caminando no se atraviesan los muebles: frente a la silla, se detiene', () => {
    const { viewport, cam } = setup()
    viewport.focus()
    for (let i = 0; i < 30; i++) {
      fireEvent.keyDown(viewport, { key: 'w' })
      fireEvent.keyUp(viewport, { key: 'w' })
    }
    expect(cam().z).toBeGreaterThan(100)
    expect(cam().z).toBeLessThan(HOME.z)
  })

  it('mantener una tecla camina de forma continua hasta soltarla', () => {
    vi.useFakeTimers({
      toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame', 'performance'],
    })
    const { viewport, cam } = setup()
    viewport.focus()
    fireEvent.keyDown(viewport, { key: 'w' })
    act(() => {
      vi.advanceTimersByTime(HOLD_MS + 500)
    })
    const walked = cam().z
    expect(walked).toBeLessThan(HOME.z - WALK_STEP - 10)
    fireEvent.keyUp(viewport, { key: 'w' })
    act(() => {
      vi.advanceTimersByTime(500)
    })
    expect(cam().z).toBe(walked)
  })

  it('la cruceta camina un paso por clic y de forma continua mientras se mantiene', () => {
    vi.useFakeTimers({
      toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame', 'performance'],
    })
    const { cam, button } = setup()
    const pad = within(screen.getByRole('group', { name: 'Caminar' }))
    fireEvent.click(pad.getByRole('button', { name: 'Adelante' }))
    expect(cam().z).toBe(HOME.z - WALK_STEP)
    fireEvent.click(pad.getByRole('button', { name: 'Derecha' }))
    expect(cam().x).toBe(HOME.x + WALK_STEP)
    const back = pad.getByRole('button', { name: 'Atrás' })
    fireEvent.click(button('Vista inicial'))
    fireEvent.click(pad.getByRole('button', { name: 'Adelante' }))
    const start = cam().z
    fireEvent.pointerDown(back, { pointerId: 3, pointerType: 'touch' })
    act(() => {
      vi.advanceTimersByTime(800)
    })
    fireEvent.pointerUp(back, { pointerId: 3, pointerType: 'touch' })
    fireEvent.click(back)
    const held = cam().z
    expect(held).toBeGreaterThan(start + 10)
    act(() => {
      vi.advanceTimersByTime(500)
    })
    expect(cam().z).toBe(held)
  })

  it('arrastrar mira alrededor (como si se tomara la imagen) y no activa el objeto bajo el puntero', () => {
    vi.stubGlobal('matchMedia', media(true))
    const { viewport, cam, button, onActivate } = setup()
    vi.spyOn(viewport, 'getBoundingClientRect').mockReturnValue(
      DOMRect.fromRect({ x: 0, y: 0, width: 320, height: 180 }),
    )
    const monitor = button('PC: entrar al escritorio')
    const pointer = { pointerId: 1, pointerType: 'mouse', button: 0 }
    fireEvent.pointerDown(monitor, { ...pointer, clientX: 100, clientY: 100 })
    fireEvent.pointerMove(monitor, { ...pointer, clientX: 132, clientY: 100 })
    expect(cam()).toEqual({ ...HOME, yaw: -10 })
    fireEvent.pointerMove(monitor, { ...pointer, clientX: 132, clientY: 118 })
    expect(cam().pitch).toBe(HOME.pitch + 6)
    fireEvent.pointerUp(monitor, { ...pointer, clientX: 132, clientY: 118 })
    fireEvent.click(monitor)
    expect(onActivate).not.toHaveBeenCalled()
    fireEvent.pointerDown(monitor, { ...pointer, clientX: 100, clientY: 100 })
    fireEvent.pointerUp(monitor, { ...pointer, clientX: 101, clientY: 100 })
    fireEvent.click(monitor)
    expect(onActivate).toHaveBeenCalledExactlyOnceWith('monitor')
  })

  it('Ctrl o ⌘ + rueda camina; la rueda sola no se toma', () => {
    const { viewport, cam } = setup()
    expect(fireEvent.wheel(viewport, { deltaY: -100 })).toBe(true)
    expect(cam()).toEqual(HOME)
    expect(fireEvent.wheel(viewport, { deltaY: -100, ctrlKey: true })).toBe(false)
    expect(cam().z).toBeLessThan(HOME.z)
  })

  it('un objeto fuera de la vista que recibe el foco por teclado entra a la vista (2.4.11)', () => {
    const { cam, button } = setup()
    const board = button('Tablero: 0 de 9 misiones')
    const matches = board.matches.bind(board)
    vi.spyOn(board, 'matches').mockImplementation((selector) => selector === ':focus-visible' || matches(selector))
    act(() => {
      board.focus()
    })
    expect(cam().yaw).toBeLessThan(-20)
    expect(cam()).toMatchObject({ x: HOME.x, z: HOME.z })
  })
})

describe('HubScene: activar objetos', () => {
  it('con "reducir movimiento", el PC y el rack avisan de inmediato y la cámara no se mueve', () => {
    vi.stubGlobal('matchMedia', media(true))
    const { onActivate, button, cam } = setup()
    fireEvent.click(button('PC: entrar al escritorio'))
    expect(onActivate).toHaveBeenLastCalledWith('monitor')
    fireEvent.click(button(/^Tu servidor/))
    expect(onActivate).toHaveBeenLastCalledWith('rack')
    expect(onActivate).toHaveBeenCalledTimes(2)
    expect(cam()).toEqual(HOME)
  })

  it('sin "reducir movimiento", vuela hasta quedar frente al rack, ignora lo demás mientras vuela y avisa al llegar', () => {
    vi.useFakeTimers()
    const { onActivate, button, cam, view, viewport } = setup({ server: server('down', 0) })
    fireEvent.click(button('Tu servidor: caído (0 %)'))
    expect(onActivate).not.toHaveBeenCalled()
    expect(cam().x).toBeGreaterThan(240)
    expect(viewport).toHaveAttribute('data-motion', 'fly')
    expect(view.container.firstElementChild).toHaveAttribute('data-busy')
    const flown = cam()
    fireEvent.click(button('PC: entrar al escritorio'))
    fireEvent.keyDown(viewport, { key: 'w' })
    fireEvent.keyUp(viewport, { key: 'w' })
    fireEvent.keyDown(viewport, { key: '0' })
    expect(cam()).toEqual(flown)
    act(() => {
      vi.advanceTimersByTime(FLY_MS)
    })
    expect(onActivate).toHaveBeenCalledExactlyOnceWith('rack')
    expect(view.container.firstElementChild).not.toHaveAttribute('data-busy')
    expect(cam()).toEqual(flown)
  })

  it('el PC se enciende al final del vuelo (por encima del hombro del PJ) y, al avisar, la sala vuelve', () => {
    vi.useFakeTimers()
    const { onActivate, button, cam, viewport } = setup()
    fireEvent.click(button('PC: entrar al escritorio'))
    expect(viewport).toHaveAttribute('data-power')
    act(() => {
      vi.advanceTimersByTime(FLY_MS)
    })
    expect(onActivate).toHaveBeenCalledExactlyOnceWith('monitor')
    expect(cam()).toEqual(HOME)
  })
})

describe('HubScene: la vista del tablero', () => {
  it('el tablero vuela hasta la pared y abre su vista (sin avisar al hub): misiones en color y en texto', () => {
    vi.useFakeTimers()
    const { button, onActivate, cam } = setup({ missions: SOME })
    fireEvent.click(button('Tablero: 2 de 9 misiones'))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(cam().yaw).toBeLessThan(-60)
    act(() => {
      vi.advanceTimersByTime(FLY_MS)
    })
    const dialog = screen.getByRole('dialog', { name: 'Tablero de misiones' })
    expect(onActivate).not.toHaveBeenCalled()
    expect(dialog).toHaveFocus()
    const items = within(within(dialog).getByRole('list', { name: 'Misiones' })).getAllByRole('listitem')
    expect(items).toHaveLength(9)
    expect(items.map((item) => item.getAttribute('data-status'))).toEqual([
      'done',
      'started',
      'todo',
      'soon',
      'soon',
      'soon',
      'done',
      'soon',
      'soon',
    ])
    expect(items[0]).toHaveTextContent('Firewall')
    expect(items[0]).toHaveTextContent('Completada')
    expect(items[1]).toHaveTextContent('En progreso')
    expect(items[2]).toHaveTextContent('Sin completar')
    expect(items[3]).toHaveTextContent('Próximamente')
    // Sin nada que falte, lo dice; y la nota del wifi trae su red y su clave.
    expect(within(dialog).getByText('Tienes todo para jugar las misiones.')).toBeInTheDocument()
    const note = dialog.querySelector('[data-wifi-note]')
    expect(note).toHaveTextContent('casa-lab')
    expect(note).toHaveTextContent('k3y-1234')
  })

  it('"Te falta" dice dónde encontrar cada cosa, sin llevar ahí; sin wifi, la nota dice "—"', () => {
    vi.stubGlobal('matchMedia', media(true))
    const { button } = setup({ missing: ['pc-os', 'wifi', 'server-os', 'server-down'], wifi: undefined })
    const dialog = openView(button, /^Tablero/, 'Tablero de misiones', false)
    expect(within(dialog).getByText('Te falta')).toBeInTheDocument()
    const hints = [...dialog.querySelectorAll('[data-missing]')].map((item) => item.textContent)
    expect(hints).toEqual([
      'Instala el sistema del PC: en el escritorio, frente a ti, donde teclea el PJ.',
      'Conecta el wifi desde el PC: la clave está en la nota amarilla de este tablero.',
      'Instala el servidor: en el portátil junto al rack, a la derecha.',
      'Repara el servidor: desde el panel del servidor en el PC.',
    ])
    expect(dialog.querySelector('[data-wifi-note]')).toHaveTextContent('Red: —')
    expect(dialog.querySelector('[data-wifi-note]')).toHaveTextContent('Clave: —')
  })

  it('Escape o "Volver a la sala" la cierran y el foco vuelve al tablero', () => {
    vi.stubGlobal('matchMedia', media(true))
    const { button, viewport } = setup()
    let dialog = openView(button, /^Tablero/, 'Tablero de misiones', false)
    expect(viewport).toHaveAttribute('inert')
    fireEvent.keyDown(dialog, { key: 'Escape' })
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(button(/^Tablero/)).toHaveFocus()
    dialog = openView(button, /^Tablero/, 'Tablero de misiones', false)
    fireEvent.click(within(dialog).getByRole('button', { name: 'Volver a la sala' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(button(/^Tablero/)).toHaveFocus()
  })
})

describe('HubScene: la vista de la noche', () => {
  it('la ventana abre la vista de la noche (sin avisar al hub) y Escape la cierra devolviendo el foco', () => {
    vi.stubGlobal('matchMedia', media(true))
    const { button, onActivate, viewport, view } = setup()
    const dialog = openNight(button, false)
    expect(onActivate).not.toHaveBeenCalled()
    expect(dialog).toHaveFocus()
    expect(view.container.firstElementChild).toHaveAttribute('data-locked')
    expect(within(dialog).getByText(message(0))).toBeInTheDocument()
    fireEvent.keyDown(dialog, { key: 'Escape' })
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(viewport).not.toHaveAttribute('inert')
    expect(button('Ventana: la noche')).toHaveFocus()
  })

  it('con vuelo: se abre al llegar a la ventana, la cámara no responde y al volver regresa a la vista de antes', () => {
    vi.useFakeTimers()
    const { button, cam, viewport } = setup()
    const dialog = openNight(button, true)
    const flown = cam()
    expect(flown.z).toBeLessThan(HOME.z)
    fireEvent.keyDown(dialog, { key: 'w' })
    fireEvent.wheel(viewport, { deltaY: -100, ctrlKey: true })
    expect(cam()).toEqual(flown)
    fireEvent.click(within(dialog).getByRole('button', { name: 'Volver a la sala' }))
    expect(cam()).toEqual(HOME)
    expect(button('Ventana: la noche')).toHaveFocus()
  })

  it('los mensajes cambian solos cada 7 s y esperan con el puntero o el foco encima', () => {
    vi.useFakeTimers()
    const { button } = setup()
    const dialog = openNight(button, true)
    const panel = within(dialog).getByRole('group', { name: 'Mensajes' })
    const text = () => panel.querySelector('[aria-live]')
    expect(text()).toHaveTextContent(message(0))
    expect(text()).toHaveAttribute('aria-live', 'off')
    act(() => {
      vi.advanceTimersByTime(ROTATE_MS)
    })
    expect(text()).toHaveTextContent(message(1))
    fireEvent.pointerEnter(panel)
    act(() => {
      vi.advanceTimersByTime(ROTATE_MS * 3)
    })
    expect(text()).toHaveTextContent(message(1))
    fireEvent.pointerLeave(panel)
    act(() => {
      vi.advanceTimersByTime(ROTATE_MS)
    })
    expect(text()).toHaveTextContent(message(2))
    const next = within(panel).getByRole('button', { name: 'Siguiente' })
    act(() => {
      next.focus()
    })
    expect(text()).toHaveAttribute('aria-live', 'polite')
    fireEvent.click(next)
    expect(text()).toHaveTextContent(message(3))
  })

  it('con "reducir movimiento", los mensajes no cambian solos; los botones sí, y dan la vuelta', () => {
    vi.useFakeTimers()
    vi.stubGlobal('matchMedia', media(true))
    const { button } = setup()
    const dialog = openNight(button, false)
    act(() => {
      vi.advanceTimersByTime(ROTATE_MS * 3)
    })
    expect(within(dialog).getByText(message(0))).toBeInTheDocument()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Anterior' }))
    expect(within(dialog).getByText(message(NIGHT_MESSAGES.length - 1))).toBeInTheDocument()
  })
})
