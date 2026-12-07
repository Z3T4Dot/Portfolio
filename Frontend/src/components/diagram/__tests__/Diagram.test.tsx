// Blueprint 11 §3 (Diagrama: nodo enfocable, panel con detalle, alternativa textual con los mismos datos)
// y 03 §Diagramas (cada nodo es un botón; al enfocarlo o pasar el puntero se resaltan el nodo y sus
// aristas; Escape lo cierra; la alternativa textual es desplegable; el recorrido automático resalta un
// nodo tras otro, cede ante el usuario y se pausa, WCAG 2.2.2).
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Diagram, type DiagramGraph, type DiagramStrings } from '../Diagram'

const graph: DiagramGraph = {
  id: 'prueba',
  title: 'Diagrama de prueba',
  description: 'Un borde, un servicio y un almacén.',
  nodes: [
    {
      id: 'gw',
      label: 'Gateway',
      kind: 'edge',
      kindLabel: 'Borde',
      description: 'Único punto de entrada.',
      controls: ['Firma del token'],
    },
    { id: 'svc', label: 'Servicio', kind: 'service', kindLabel: 'Servicio', description: 'Hace el trabajo.' },
    { id: 'db', label: 'Base', kind: 'datastore', kindLabel: 'Almacén de datos', description: 'Guarda los datos.' },
  ],
  edges: [
    { from: 'gw', to: 'svc', label: 'despacho' },
    { from: 'svc', to: 'db' },
  ],
  boundaries: [{ id: 'red', label: 'Red interna', nodes: ['svc', 'db'] }],
  grid: [['gw'], ['svc'], ['db']],
}

const strings: DiagramStrings = {
  textAlternative: 'Ver el diagrama como texto',
  components: 'Componentes',
  connections: 'Conexiones',
  boundaries: 'Fronteras',
  controls: 'Controles de seguridad',
  hint: 'Enfoca un componente.',
  edge: (from, to) => `De ${from} a ${to}`,
  note: 'Redibujado.',
  tourPause: 'Pausar recorrido',
  tourPlay: 'Reanudar recorrido',
}

// jsdom no aplica CSS: las dos variantes están en el DOM. Las pruebas usan la de escritorio.
function setup(source: DiagramGraph = graph) {
  const user = userEvent.setup()
  const view = render(<Diagram graph={source} strings={strings} />)
  const wide = view.container.querySelector<SVGSVGElement>('svg[data-variant="wide"]')
  if (!wide) throw new Error('falta la variante de escritorio')
  const panel = view.container.querySelector<HTMLElement>(`[id$="-panel"]`)
  if (!panel) throw new Error('falta el panel')
  return { user, view, wide, panel }
}

const activeEdges = (svg: SVGSVGElement) => svg.querySelectorAll('path[data-active]').length
const activeNode = (svg: SVGSVGElement) =>
  svg.querySelector('[role="button"][data-active]')?.getAttribute('aria-label') ?? null
// within() se declara para HTMLElement, pero recorre cualquier Element: el SVG también.
const inSvg = (svg: SVGSVGElement) => within(svg as unknown as HTMLElement)
// El panel trae todos los detalles (reserva la altura del más alto); se ve solo el marcado.
const shown = (panel: HTMLElement) => panel.querySelector('[data-shown]')

describe('Diagram', () => {
  it('es un grupo con nombre y descripción, y cada nodo es un botón con su descripción', () => {
    const { wide } = setup()
    expect(wide).toHaveAccessibleName('Diagrama de prueba')
    expect(wide).toHaveAccessibleDescription('Un borde, un servicio y un almacén.')
    const gateway = inSvg(wide).getByRole('button', { name: 'Gateway' })
    expect(gateway).toHaveAccessibleDescription('Único punto de entrada. Controles de seguridad: Firma del token.')
    expect(inSvg(wide).getAllByRole('button')).toHaveLength(3)
  })

  it('con teclado: Tab enfoca un nodo, el panel muestra su detalle y se resaltan sus aristas; Escape lo cierra', async () => {
    const { user, wide, panel } = setup()
    expect(shown(panel)).toHaveTextContent('Enfoca un componente.')
    expect(activeEdges(wide)).toBe(0)

    // El primer Tab llega al botón del recorrido; el siguiente, al primer nodo.
    await user.tab()
    await user.tab()
    const gateway = inSvg(wide).getByRole('button', { name: 'Gateway' })
    expect(gateway).toHaveFocus()
    expect(shown(panel)).toHaveTextContent('Gateway')
    expect(shown(panel)).toHaveTextContent('Único punto de entrada.')
    expect(within(panel).getByRole('listitem')).toHaveTextContent('Firma del token')
    expect(activeEdges(wide)).toBe(1)

    await user.tab()
    expect(inSvg(wide).getByRole('button', { name: 'Servicio' })).toHaveFocus()
    expect(shown(panel)).toHaveTextContent('Hace el trabajo.')
    // El servicio tiene dos aristas: la que llega del gateway y la que va a la base.
    expect(activeEdges(wide)).toBe(2)

    await user.keyboard('{Escape}')
    expect(shown(panel)).toHaveTextContent('Enfoca un componente.')
    expect(activeEdges(wide)).toBe(0)

    await user.keyboard('{Enter}')
    expect(shown(panel)).toHaveTextContent('Hace el trabajo.')
  })

  it('con el puntero: pasar sobre un nodo lo activa y el panel no desaparece al salir', async () => {
    const { user, wide, panel } = setup()
    const base = inSvg(wide).getByRole('button', { name: 'Base' })
    await user.hover(base)
    expect(shown(panel)).toHaveTextContent('Guarda los datos.')
    expect(shown(panel)).toHaveTextContent('Almacén de datos')
    await user.unhover(base)
    expect(shown(panel)).toHaveTextContent('Guarda los datos.')
  })

  it('la alternativa textual lista componentes, conexiones y fronteras desde los mismos datos', async () => {
    const { user, view } = setup()
    const details = view.container.querySelector('details')
    if (!details) throw new Error('falta la alternativa textual')
    expect(details).not.toHaveAttribute('open')
    await user.click(screen.getByText('Ver el diagrama como texto'))
    expect(details).toHaveAttribute('open')
    for (const node of graph.nodes) {
      expect(details).toHaveTextContent(`${node.label} (${node.kindLabel}). ${node.description}`)
    }
    expect(details).toHaveTextContent('De Gateway a Servicio: despacho')
    expect(details).toHaveTextContent('De Servicio a Base')
    expect(details).toHaveTextContent('Red interna: Servicio, Base')
  })

  it('dibuja la variante vertical con los mismos nodos', () => {
    const { view } = setup()
    const narrow = view.container.querySelector<SVGSVGElement>('svg[data-variant="narrow"]')
    if (!narrow) throw new Error('falta la variante vertical')
    expect(
      inSvg(narrow)
        .getAllByRole('button')
        .map((node) => node.getAttribute('aria-label')),
    ).toEqual(['Gateway', 'Servicio', 'Base'])
  })
})

const STEP = 1800
const RESUME = 2500

type Entry = Pick<IntersectionObserverEntry, 'intersectionRatio'>

/** IntersectionObserver controlable: el test decide cuánto del lienzo se ve. */
class FakeObserver {
  static instances: FakeObserver[] = []
  private readonly callback: (entries: Entry[]) => void
  constructor(callback: (entries: Entry[]) => void) {
    this.callback = callback
    FakeObserver.instances.push(this)
  }
  observe = () => undefined
  unobserve = () => undefined
  disconnect = () => undefined
  takeRecords = () => []
  emit(intersectionRatio: number) {
    this.callback([{ intersectionRatio }])
  }
}

const inView = (ratio: number) => {
  act(() => {
    for (const observer of FakeObserver.instances) observer.emit(ratio)
  })
}

const tick = (ms: number) => {
  act(() => {
    vi.advanceTimersByTime(ms)
  })
}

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

// Sin user-event: su espera entre acciones usa un setTimeout real que los timers falsos no sueltan.
const hover = (element: Element) => {
  fireEvent.pointerEnter(element)
  fireEvent.mouseEnter(element)
}
const unhover = (element: Element) => {
  fireEvent.pointerLeave(element)
  fireEvent.mouseLeave(element)
}

describe('Diagram: recorrido automático', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    FakeObserver.instances = []
    vi.stubGlobal('IntersectionObserver', FakeObserver)
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('a la vista, resalta un nodo tras otro en el orden del flujo, en bucle, sin mover el foco', () => {
    const { wide, panel } = setup({ ...graph, vertical: ['svc', 'db', 'gw'] })
    // El primer render (el del prerender) no trae nodo del recorrido.
    expect(activeNode(wide)).toBeNull()
    expect(shown(panel)).toHaveTextContent('Enfoca un componente.')

    tick(0)
    expect(activeNode(wide)).toBe('Servicio')
    expect(activeEdges(wide)).toBe(2)
    expect(shown(panel)).toHaveTextContent('Hace el trabajo.')
    tick(STEP)
    expect(activeNode(wide)).toBe('Base')
    tick(STEP)
    expect(activeNode(wide)).toBe('Gateway')
    expect(shown(panel)).toHaveTextContent('Firma del token')
    tick(STEP)
    expect(activeNode(wide)).toBe('Servicio')

    expect(document.body).toHaveFocus()
    expect(panel).not.toHaveAttribute('aria-live')
  })

  it('se detiene con el lienzo fuera de vista o la pestaña oculta', () => {
    const { wide } = setup()
    tick(0)
    expect(activeNode(wide)).toBe('Gateway')

    inView(0.2)
    tick(STEP * 3)
    expect(activeNode(wide)).toBe('Gateway')
    inView(0.6)
    tick(STEP)
    expect(activeNode(wide)).toBe('Servicio')

    const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
    tick(STEP * 3)
    expect(activeNode(wide)).toBe('Servicio')
    visibility.mockRestore()
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
    tick(STEP)
    expect(activeNode(wide)).toBe('Base')
  })

  it('con "reducir movimiento" no arranca solo; el botón lo inicia', () => {
    vi.stubGlobal('matchMedia', media(true))
    const { wide } = setup()
    tick(STEP * 3)
    expect(activeNode(wide)).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Reanudar recorrido' }))
    tick(0)
    expect(activeNode(wide)).toBe('Gateway')
    expect(screen.getByRole('button', { name: 'Pausar recorrido' })).toBeInTheDocument()
    tick(STEP)
    expect(activeNode(wide)).toBe('Servicio')
  })

  it('el botón pausa y reanuda el recorrido, y su nombre dice la acción que hará', () => {
    const { wide } = setup()
    tick(0)
    expect(activeNode(wide)).toBe('Gateway')

    const button = screen.getByRole('button', { name: 'Pausar recorrido' })
    expect(button).toHaveAttribute('type', 'button')
    fireEvent.click(button)
    expect(button).toHaveAccessibleName('Reanudar recorrido')
    tick(STEP * 3)
    expect(activeNode(wide)).toBe('Gateway')

    fireEvent.click(button)
    expect(button).toHaveAccessibleName('Pausar recorrido')
    tick(STEP)
    expect(activeNode(wide)).toBe('Servicio')
  })

  it('el usuario manda: sobre un nodo el recorrido espera y, al salir, sigue desde el siguiente', () => {
    const { wide, panel } = setup()
    tick(0)
    expect(activeNode(wide)).toBe('Gateway')

    const base = inSvg(wide).getByRole('button', { name: 'Base' })
    hover(base)
    expect(activeNode(wide)).toBe('Base')
    tick(STEP * 3)
    expect(activeNode(wide)).toBe('Base')
    expect(shown(panel)).toHaveTextContent('Guarda los datos.')

    unhover(base)
    tick(RESUME - 100)
    expect(activeNode(wide)).toBe('Base')
    tick(100)
    // Tras la base, el recorrido vuelve al primero.
    expect(activeNode(wide)).toBe('Gateway')
    tick(STEP)
    expect(activeNode(wide)).toBe('Servicio')
  })

  it('con el foco en un nodo el recorrido no avanza; Escape lo cierra sin soltarlo', () => {
    const { wide, panel } = setup()
    tick(0)
    const service = inSvg(wide).getByRole('button', { name: 'Servicio' })
    act(() => {
      service.focus()
    })
    expect(activeNode(wide)).toBe('Servicio')
    tick(STEP * 3 + RESUME)
    expect(activeNode(wide)).toBe('Servicio')

    fireEvent.keyDown(service, { key: 'Escape' })
    tick(STEP * 3)
    expect(activeNode(wide)).toBeNull()
    expect(shown(panel)).toHaveTextContent('Enfoca un componente.')

    // Con el foco fuera del lienzo, el recorrido sigue.
    act(() => {
      service.blur()
    })
    tick(STEP)
    expect(activeNode(wide)).not.toBeNull()
  })
})
