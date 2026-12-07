// Blueprint 09 §15.2 y §12: el escritorio de ventanas se opera con puntero y con teclado, recuerda la
// disposición y devuelve el foco a un lugar con sentido.
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createRef } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Desktop, type DesktopHandle, type DesktopProps, type DesktopStrings, type WindowDef } from '..'

const strings: DesktopStrings = {
  minimize: 'Minimizar',
  maximize: 'Maximizar',
  restore: 'Restaurar',
  close: 'Cerrar',
  open: (title) => `Abrir ${title}`,
  move: (title) => `Mover ${title}`,
  resize: (title) => `Redimensionar ${title}`,
  taskbar: 'Ventanas abiertas',
  hint: 'Flechas mueven la ventana; Mayús+flechas la redimensionan',
  resetLayout: 'Ordenar ventanas',
}

const icon = <svg aria-hidden="true" />
const windows: readonly WindowDef[] = [
  {
    id: 'terminal',
    title: 'Terminal',
    icon,
    initial: { x: 40, y: 40, w: 560, h: 360 },
    render: () => <p>$ whoami</p>,
  },
  {
    id: 'missions',
    title: 'Misiones',
    icon,
    initial: { x: 640, y: 60, w: 480, h: 400 },
    render: () => (
      <button type="button" data-autofocus="">
        Jugar
      </button>
    ),
  },
  { id: 'logs', title: 'Logs', icon, initial: { x: 200, y: 300, w: 500, h: 300 }, render: () => <p>logs</p> },
]

const KEY = 'test.desktop'

function renderDesktop(props: Partial<DesktopProps> = {}) {
  return render(
    <Desktop
      windows={windows}
      initiallyOpen={['missions', 'terminal']}
      strings={strings}
      storageKey={KEY}
      {...props}
    />,
  )
}

const region = (name: string) => screen.getByRole('region', { name })
/** Una ventana también cuando está oculta (minimizada o tapada en modo compacto). */
function windowEl(id: string): HTMLElement {
  const el = document.querySelector<HTMLElement>(`[data-window="${id}"]`)
  if (!el) throw new Error(`Sin ventana ${id}`)
  return el
}
const taskbar = () => within(screen.getByRole('navigation', { name: 'Ventanas abiertas' }))
const task = (name: string) => taskbar().getByRole('button', { name })
const cssVar = (el: HTMLElement, name: string) => el.style.getPropertyValue(name)
const z = (name: string) => Number(cssVar(region(name), '--wz'))

// jsdom no trae ResizeObserver: uno mínimo que mide al empezar a observar.
class FakeResizeObserver {
  private readonly callback: () => void
  constructor(callback: () => void) {
    this.callback = callback
  }
  observe() {
    this.callback()
  }
  unobserve() {
    // nada que soltar
  }
  disconnect() {
    // ídem
  }
}

beforeEach(() => {
  vi.stubGlobal('ResizeObserver', FakeResizeObserver)
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('Desktop', () => {
  it('abre las ventanas iniciales, con su ícono y su botón en la barra de tareas', () => {
    renderDesktop()
    expect(region('Terminal')).toBeVisible()
    expect(region('Misiones')).toBeVisible()
    expect(screen.queryByRole('region', { name: 'Logs' })).not.toBeInTheDocument()
    // La última de initiallyOpen queda arriba y activa.
    expect(task('Terminal')).toHaveAttribute('aria-pressed', 'true')
    expect(task('Misiones')).toHaveAttribute('aria-pressed', 'false')
    expect(taskbar().queryByRole('button', { name: 'Logs' })).not.toBeInTheDocument()
    for (const title of ['Terminal', 'Misiones', 'Logs']) {
      expect(screen.getByRole('button', { name: `Abrir ${title}` })).toBeInTheDocument()
    }
    // Sin medir (jsdom), el escritorio usa el tamaño de referencia: los px de `initial` tal cual.
    expect(cssVar(region('Terminal'), '--wx')).toBe('40px')
    expect(cssVar(region('Terminal'), '--ww')).toBe('560px')
    expect(screen.getByText(strings.hint)).toBeVisible()
  })

  it('minimizar la oculta y la marca en la barra; restaurar desde la barra lleva el foco a la ventana', async () => {
    const user = userEvent.setup()
    renderDesktop()
    await user.click(within(region('Terminal')).getByRole('button', { name: 'Minimizar' }))

    expect(windowEl('terminal')).not.toBeVisible()
    expect(task('Terminal')).toHaveAttribute('aria-pressed', 'false')
    expect(task('Terminal')).toHaveAttribute('data-state', 'minimized')
    expect(task('Terminal')).toHaveFocus()
    // La siguiente ventana pasa a ser la activa.
    expect(task('Misiones')).toHaveAttribute('aria-pressed', 'true')

    await user.click(task('Terminal'))
    expect(region('Terminal')).toBeVisible()
    expect(task('Terminal')).toHaveAttribute('aria-pressed', 'true')
    expect(region('Terminal')).toHaveFocus()

    // Pulsar la activa en la barra la minimiza (y el foco se queda en la barra).
    await user.click(task('Terminal'))
    expect(windowEl('terminal')).not.toBeVisible()
    expect(task('Terminal')).toHaveFocus()
  })

  it('cerrar devuelve el foco a su ícono del escritorio, que la vuelve a abrir', async () => {
    const user = userEvent.setup()
    renderDesktop()
    await user.click(within(region('Terminal')).getByRole('button', { name: 'Cerrar' }))

    expect(screen.queryByRole('region', { name: 'Terminal' })).not.toBeInTheDocument()
    expect(taskbar().queryByRole('button', { name: 'Terminal' })).not.toBeInTheDocument()
    const iconButton = screen.getByRole('button', { name: 'Abrir Terminal' })
    expect(iconButton).toHaveFocus()

    await user.click(iconButton)
    expect(region('Terminal')).toHaveFocus()
  })

  it('abrir enfoca el elemento con data-autofocus si la ventana lo trae', async () => {
    const user = userEvent.setup()
    renderDesktop({ initiallyOpen: [] })
    await user.click(screen.getByRole('button', { name: 'Abrir Misiones' }))
    expect(screen.getByRole('button', { name: 'Jugar' })).toHaveFocus()
  })

  it('las flechas en la barra de título mueven la ventana; Mayús redimensiona; Alt da pasos de 64 px', () => {
    renderDesktop()
    const win = region('Terminal')
    const handle = within(win).getByRole('button', { name: 'Mover Terminal' })
    expect(handle).toHaveAccessibleDescription(strings.hint)

    fireEvent.keyDown(handle, { key: 'ArrowRight' })
    expect(cssVar(win, '--wx')).toBe('56px')
    fireEvent.keyDown(handle, { key: 'ArrowDown', altKey: true })
    expect(cssVar(win, '--wy')).toBe('104px')
    fireEvent.keyDown(handle, { key: 'ArrowRight', shiftKey: true })
    expect(cssVar(win, '--ww')).toBe('576px')
    expect(cssVar(win, '--wx')).toBe('56px')
    // Nunca sale del escritorio.
    fireEvent.keyDown(handle, { key: 'ArrowLeft', altKey: true })
    expect(cssVar(win, '--wx')).toBe('0px')

    // El asa de la esquina redimensiona con las flechas solas.
    const resize = within(win).getByRole('button', { name: 'Redimensionar Terminal' })
    fireEvent.keyDown(resize, { key: 'ArrowUp' })
    expect(cssVar(win, '--wh')).toBe('344px')
  })

  it('arrastrar la barra de título mueve la ventana; el asa de la esquina la redimensiona', () => {
    renderDesktop()
    const win = region('Terminal')
    const handle = within(win).getByRole('button', { name: 'Mover Terminal' })
    const pointer = { pointerId: 1, isPrimary: true, button: 0 }

    fireEvent.pointerDown(handle, { ...pointer, clientX: 100, clientY: 50 })
    fireEvent.pointerMove(handle, { ...pointer, clientX: 150, clientY: 90 })
    fireEvent.pointerUp(handle, { ...pointer, clientX: 150, clientY: 90 })
    expect(cssVar(win, '--wx')).toBe('90px')
    expect(cssVar(win, '--wy')).toBe('80px')

    const resize = within(win).getByRole('button', { name: 'Redimensionar Terminal' })
    fireEvent.pointerDown(resize, { ...pointer, clientX: 600, clientY: 400 })
    fireEvent.pointerMove(resize, { ...pointer, clientX: 500, clientY: 420 })
    fireEvent.pointerUp(resize, { ...pointer, clientX: 500, clientY: 420 })
    expect(cssVar(win, '--ww')).toBe('460px')
    expect(cssVar(win, '--wh')).toBe('380px')
  })

  it('tocar o enfocar una ventana la trae al frente', () => {
    renderDesktop()
    expect(z('Terminal')).toBeGreaterThan(z('Misiones'))

    fireEvent.pointerDown(region('Misiones'))
    expect(z('Misiones')).toBeGreaterThan(z('Terminal'))
    expect(region('Misiones')).toHaveAttribute('data-active')
    expect(task('Misiones')).toHaveAttribute('aria-pressed', 'true')

    act(() => {
      within(region('Terminal')).getByRole('button', { name: 'Minimizar' }).focus()
    })
    expect(z('Terminal')).toBeGreaterThan(z('Misiones'))
    expect(task('Terminal')).toHaveAttribute('aria-pressed', 'true')
  })

  it('maximiza con el botón o con doble clic en la barra, y Escape la restaura', async () => {
    const user = userEvent.setup()
    renderDesktop()
    const win = region('Terminal')
    await user.click(within(win).getByRole('button', { name: 'Maximizar' }))
    expect(win).toHaveAttribute('data-state', 'maximized')
    expect(within(win).getByRole('button', { name: 'Restaurar' })).toHaveFocus()

    await user.keyboard('{Escape}')
    expect(win).toHaveAttribute('data-state', 'open')

    await user.dblClick(within(win).getByRole('button', { name: 'Mover Terminal' }))
    expect(win).toHaveAttribute('data-state', 'maximized')
  })

  it('ordenar ventanas vuelve a la disposición inicial', () => {
    renderDesktop()
    const win = region('Terminal')
    fireEvent.keyDown(within(win).getByRole('button', { name: 'Mover Terminal' }), { key: 'ArrowDown' })
    expect(cssVar(win, '--wy')).toBe('56px')
    fireEvent.click(screen.getByRole('button', { name: 'Ordenar ventanas' }))
    expect(cssVar(win, '--wy')).toBe('40px')
  })

  it('recuerda la disposición en localStorage y la restaura al volver', () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({
        v: 1,
        windows: {
          terminal: { x: 100, y: 50, w: 600, h: 400, z: 2, state: 'open' },
          missions: { x: 640, y: 60, w: 480, h: 400, z: 1, state: 'closed' },
          logs: { x: 10, y: 10, w: 300, h: 200, z: 3, state: 'minimized' },
          ajena: { x: 0, y: 0, w: 1, h: 1, z: 9, state: 'open' },
        },
      }),
    )
    const { unmount } = renderDesktop()
    expect(cssVar(region('Terminal'), '--wx')).toBe('100px')
    expect(screen.queryByRole('region', { name: 'Misiones' })).not.toBeInTheDocument()
    expect(task('Logs')).toHaveAttribute('data-state', 'minimized')
    expect(task('Terminal')).toHaveAttribute('aria-pressed', 'true')

    fireEvent.keyDown(within(region('Terminal')).getByRole('button', { name: 'Mover Terminal' }), { key: 'ArrowRight' })
    unmount()
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? 'null')
    expect(saved).toMatchObject({
      v: 1,
      windows: { terminal: { x: 116, state: 'open' }, logs: { state: 'minimized' } },
    })
  })

  it('ignora una disposición corrupta y un localStorage que lanza', () => {
    localStorage.setItem(KEY, '{corrupto')
    const { unmount } = renderDesktop()
    expect(cssVar(region('Terminal'), '--wx')).toBe('40px')
    unmount()

    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('SecurityError')
    })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError')
    })
    renderDesktop()
    fireEvent.keyDown(within(region('Terminal')).getByRole('button', { name: 'Mover Terminal' }), { key: 'ArrowRight' })
    expect(cssVar(region('Terminal'), '--wx')).toBe('56px')
  })

  it('DesktopHandle abre, enfoca y cierra ventanas', () => {
    const ref = createRef<DesktopHandle>()
    renderDesktop({ ref })

    act(() => {
      ref.current?.open('logs')
    })
    expect(region('Logs')).toHaveFocus()
    expect(task('Logs')).toHaveAttribute('aria-pressed', 'true')

    act(() => {
      ref.current?.focus('missions')
    })
    expect(screen.getByRole('button', { name: 'Jugar' })).toHaveFocus()
    expect(z('Misiones')).toBeGreaterThan(z('Logs'))

    act(() => {
      ref.current?.close('missions')
    })
    expect(screen.queryByRole('region', { name: 'Misiones' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Abrir Misiones' })).toHaveFocus()

    // focus() no abre una ventana cerrada.
    act(() => {
      ref.current?.focus('missions')
    })
    expect(screen.queryByRole('region', { name: 'Misiones' })).not.toBeInTheDocument()
  })

  it('en un contenedor estrecho muestra una sola ventana, sin arrastre, y se cambia desde la barra', async () => {
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(360)
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(560)
    const user = userEvent.setup()
    renderDesktop()

    expect(region('Terminal')).toBeVisible()
    expect(windowEl('missions')).not.toBeVisible()
    expect(screen.queryByRole('button', { name: 'Mover Terminal' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Maximizar' })).not.toBeInTheDocument()
    expect(screen.getByText(strings.hint)).not.toBeVisible()

    await user.click(task('Misiones'))
    expect(region('Misiones')).toBeVisible()
    expect(windowEl('terminal')).not.toBeVisible()
    expect(screen.getByRole('button', { name: 'Jugar' })).toHaveFocus()
  })

  it('sin ResizeObserver mide igual (una vez y al cambiar el tamaño de la ventana del navegador)', async () => {
    vi.stubGlobal('ResizeObserver', undefined)
    const { container } = renderDesktop()
    const root = container.firstElementChild
    await act(async () => {
      await Promise.resolve()
    })
    expect(root).toHaveAttribute('data-ready')
    expect(cssVar(region('Terminal'), '--wx')).toBe('40px')

    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(480)
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(600)
    act(() => {
      window.dispatchEvent(new Event('resize'))
    })
    expect(root).toHaveAttribute('data-compact')
  })
})
