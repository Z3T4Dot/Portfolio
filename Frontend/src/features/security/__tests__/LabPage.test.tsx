// Blueprint 08 §7.2–§7.7 (estructura del lab, anclas estables, índice de capítulos con aria-current,
// evidencia con fuente visible, el <dialog> de las capturas, "Lo que viene" aparte y el cierre con el
// texto puente), 11 §3 y §5 (teclado: el diálogo se abre con Enter y se cierra con Escape; el foco vuelve
// al disparador) y 12 §HTML semántico (un h1, orden de títulos).
import { act, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { labChapters } from '../../../content/lab/chapters'
import { labDiagrams } from '../../../content/lab/diagrams'
import type { LabFigure } from '../../../content/lab/figures'
import { labMeta } from '../../../content/lab/meta'
import { labNext, labUseCases } from '../../../content/lab/use-cases'
import { renderAtPath } from '../../site/__tests__/render'
import { labPageData } from '../data'
import { LabPage } from '../LabPage'

const ANCHORS = ['architecture', 'deployment', 'detection', 'test', 'investigation', 'response', 'lessons']

const figure: LabFigure = {
  id: 'threat-hunting-events',
  chapter: 'investigation',
  src: '/lab/threat-hunting-events-1600.webp',
  srcSet: '/lab/threat-hunting-events-800.webp 800w, /lab/threat-hunting-events-1600.webp 1600w',
  width: 1600,
  height: 900,
  alt: { es: 'Vista de eventos de Threat Hunting', en: 'Threat Hunting events view' },
  caption: { es: 'Lo que ve el analista.', en: 'What the analyst sees.' },
  source: { es: 'Wazuh Dashboard, 2026-08-13, ventana de 24 h', en: 'Wazuh Dashboard, 2026-08-13, 24 h window' },
  redactions: { es: ['nombre del host'], en: ['host name'] },
  confidentiality: 'sanitized',
}

const data = (figures: readonly LabFigure[] = []) =>
  labPageData('es', {
    meta: labMeta,
    chapters: labChapters,
    useCases: labUseCases,
    next: labNext,
    diagrams: labDiagrams,
    figures,
  })

/** El elemento que encuentra `query`, o falla en voz alta. */
function found<T extends Element>(element: T | null | undefined, what: string): T {
  if (!element) throw new Error(`No se encontró ${what}`)
  return element
}

/** Una sección del lab por su ancla. */
const chapter = (container: HTMLElement, id: string) =>
  found(container.querySelector<HTMLElement>(`#${id}`), `la sección #${id}`)

type Entry = Pick<IntersectionObserverEntry, 'target' | 'isIntersecting' | 'intersectionRatio'>

/** IntersectionObserver controlable: el test decide qué capítulos están en la franja visible. */
class FakeObserver {
  static instances: FakeObserver[] = []
  readonly targets = new Set<Element>()
  private readonly callback: (entries: Entry[]) => void
  constructor(callback: (entries: Entry[]) => void) {
    this.callback = callback
    FakeObserver.instances.push(this)
  }
  observe(target: Element) {
    this.targets.add(target)
  }
  unobserve(target: Element) {
    this.targets.delete(target)
  }
  disconnect() {
    this.targets.clear()
  }
  takeRecords() {
    return []
  }
  emit(visible: Record<string, boolean>) {
    const entries = [...this.targets]
      .filter((target) => target.id in visible)
      .map((target): Entry => ({ target, isIntersecting: visible[target.id] === true, intersectionRatio: 1 }))
    if (entries.length > 0) this.callback(entries)
  }
}

beforeEach(() => {
  FakeObserver.instances = []
  vi.stubGlobal('IntersectionObserver', FakeObserver)
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('LabPage', () => {
  it('un solo h1, la cabecera con metadatos, clasificación y la línea de atribución', () => {
    renderAtPath('/es/security/wazuh-soc-lab/', <LabPage data={data()} />)
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Wazuh SOC Lab')
    expect(screen.getByText('Agosto de 2026')).toHaveAttribute('datetime', '2026-08')
    expect(screen.getByText('Lab personal')).toBeInTheDocument()
    expect(screen.getAllByText('Real').length).toBeGreaterThan(0)
    // La atribución va en la cabecera, antes de cualquier capítulo (y se repite en Despliegue, 08 §2).
    const [attribution] = screen.getAllByText(/Lo mío es la configuración del endpoint/)
    expect(attribution?.closest('section')).toBeNull()
    expect(within(found(attribution, 'la atribución')).getByText('wazuh/wazuh-docker').tagName).toBe('CODE')
  })

  it('los siete capítulos son <section> con su ancla estable, su h2 y tabIndex para recibir el foco', () => {
    const { container } = renderAtPath('/es/security/wazuh-soc-lab/', <LabPage data={data()} />)
    const ids = [...container.querySelectorAll('section[id]')].map((section) => section.id)
    expect(ids.filter((id) => ANCHORS.includes(id))).toEqual(ANCHORS)
    for (const id of ANCHORS) {
      const section = chapter(container, id)
      expect(section).toHaveAttribute('tabindex', '-1')
      expect(within(section).getAllByRole('heading', { level: 2 })[0]).toBeInTheDocument()
    }
    const response = chapter(container, 'response')
    expect(within(response).getByRole('heading', { level: 2 })).toHaveTextContent('6 Respuesta')
    expect(within(response).getAllByText('Solo metodología').length).toBeGreaterThan(0)
  })

  it('cada capítulo: qué hay, evidencia y qué no hay, y un enlace al siguiente sin flechas', () => {
    const { container } = renderAtPath('/es/security/wazuh-soc-lab/', <LabPage data={data()} />)
    const architecture = chapter(container, 'architecture')
    expect(within(architecture).getByRole('heading', { level: 3, name: 'Qué hay' })).toBeInTheDocument()
    expect(within(architecture).getByRole('heading', { level: 3, name: 'Evidencia' })).toBeInTheDocument()
    expect(within(architecture).getByRole('heading', { level: 3, name: 'Qué no hay' })).toBeInTheDocument()
    const next = within(architecture).getByRole('link', { name: 'Siguiente capítulo: Despliegue' })
    expect(next).toHaveAttribute('href', '#deployment')
    expect(next.textContent).not.toMatch(/[→←]/)
  })

  it('el orden de títulos no salta niveles', () => {
    const { container } = renderAtPath('/es/security/wazuh-soc-lab/', <LabPage data={data([figure])} />)
    const levels = [...container.querySelectorAll('h1, h2, h3, h4, h5, h6')].map((heading) =>
      Number(heading.tagName[1]),
    )
    levels.reduce((previous, level) => {
      expect(level - previous).toBeLessThanOrEqual(1)
      return level
    })
  })

  it('índice de capítulos: navegación "Capítulos" con los siete y su estado; marca el visible con aria-current', () => {
    renderAtPath('/es/security/wazuh-soc-lab/', <LabPage data={data()} />)
    const navs = screen.getAllByRole('navigation', { name: 'Capítulos' })
    // Escritorio (columna fija) y móvil (<details> "En esta página"): CSS muestra uno.
    expect(navs).toHaveLength(2)
    const [desktop, mobile] = navs
    if (!desktop || !mobile) throw new Error('faltan las navegaciones')
    const links = within(desktop).getAllByRole('link')
    expect(links.map((link) => link.getAttribute('href'))).toEqual(ANCHORS.map((id) => `#${id}`))
    expect(links[5]).toHaveTextContent('6Respuesta')
    expect(links[5]).toHaveTextContent('Solo metodología')
    expect(links[6]).toHaveTextContent('En redacción')
    expect(within(mobile).getByText('En esta página').tagName).toBe('SUMMARY')

    act(() => {
      for (const observer of FakeObserver.instances) observer.emit({ detection: true })
    })
    expect(within(desktop).getByRole('link', { name: /Detección/ })).toHaveAttribute('aria-current', 'true')
    expect(within(desktop).getByRole('link', { name: /Arquitectura/ })).not.toHaveAttribute('aria-current')
  })

  it('el desplegable de móvil se cierra al elegir un capítulo y con Escape, y el foco va a la sección', async () => {
    const user = userEvent.setup()
    const { container } = renderAtPath('/es/security/wazuh-soc-lab/', <LabPage data={data()} />)
    const mobile = screen.getAllByRole('navigation', { name: 'Capítulos' })[1]
    if (!mobile) throw new Error('falta el desplegable')
    const details = found(mobile.querySelector('details'), 'el desplegable')
    const summary = within(mobile).getByText('En esta página')
    await user.click(summary)
    expect(details.open).toBe(true)
    await user.keyboard('{Escape}')
    expect(details.open).toBe(false)
    expect(summary).toHaveFocus()

    await user.click(summary)
    await user.click(within(mobile).getByRole('link', { name: /Prueba controlada/ }))
    expect(details.open).toBe(false)
    expect(container.querySelector('#test')).toHaveFocus()
  })

  it('el caso de uso ejecutado va en la parte ejecutada; los planeados solo en "Lo que viene"', () => {
    renderAtPath('/es/security/wazuh-soc-lab/', <LabPage data={data()} />)
    const executed = screen.getByRole('region', { name: 'Caso de uso' })
    expect(within(executed).getByRole('heading', { level: 3 })).toHaveTextContent(
      'UC-01 Integridad de archivos en tiempo real',
    )
    expect(executed).not.toHaveTextContent('UC-02')
    expect(executed).not.toHaveTextContent('UC-03')
    const next = screen.getByRole('region', { name: 'Lo que viene' })
    expect(within(next).getAllByText('Planeado', { selector: 'span' }).length).toBeGreaterThan(0)
    expect(
      within(next)
        .getAllByRole('heading', { level: 3 })
        .map((heading) => heading.textContent),
    ).toEqual(['UC-02 Logons fallidos en Windows', 'UC-03 Investigar una alerta que no generé'])
    expect(next).not.toHaveTextContent('UC-01 Integridad')
    expect(within(next).queryByRole('link')).not.toBeInTheDocument()
  })

  it('la evidencia muestra pie, clasificación y fuente siempre visibles; las tablas son reales con <caption>', () => {
    renderAtPath('/es/security/wazuh-soc-lab/', <LabPage data={data()} />)
    const rules = screen.getByRole('table', { name: 'Reglas por defecto de Wazuh que dispararon en el lab' })
    expect(within(rules).getAllByRole('columnheader')).toHaveLength(4)
    const phases = screen.getByRole('table', { name: 'Fases de respuesta y su estado en el lab' })
    const containment = found(within(phases).getByRole('rowheader', { name: 'Contención' }).closest('tr'), 'la fila')
    expect(containment).toHaveTextContent('Solo metodología')
    const evidence = found(rules.closest('figure'), 'la evidencia')
    expect(within(evidence).getByText('Fuente:')).toBeVisible()
    expect(within(evidence).getByRole('list', { name: 'Clasificación:' })).toHaveTextContent(
      'RealDel repositorioPúblico',
    )
  })

  it('el código: <pre><code> con su tipo, verbatim y "Copiar" que copia el texto exacto', async () => {
    const user = userEvent.setup()
    renderAtPath('/es/security/wazuh-soc-lab/', <LabPage data={data()} />)
    const directive = screen.getByText('<directories realtime="yes">C:\\SentinelTest</directories>')
    expect(directive.tagName).toBe('CODE')
    expect(directive.parentElement?.tagName).toBe('PRE')
    await user.click(screen.getByRole('button', { name: 'Copiar: XML' }))
    expect(await navigator.clipboard.readText()).toBe('<directories realtime="yes">C:\\SentinelTest</directories>')
    expect(screen.getAllByRole('status').some((status) => status.textContent === 'Copiado')).toBe(true)
  })

  it('sin capturas no hay imágenes ni huecos; con una, entra en su capítulo con tamaño reservado y carga diferida', () => {
    const { unmount } = renderAtPath('/es/security/wazuh-soc-lab/', <LabPage data={data()} />)
    expect(screen.queryByRole('img')).not.toBeInTheDocument()
    unmount()

    const { container } = renderAtPath('/es/security/wazuh-soc-lab/', <LabPage data={data([figure])} />)
    const investigation = chapter(container, 'investigation')
    const image = within(investigation).getByRole('img', { name: 'Vista de eventos de Threat Hunting' })
    expect(image).toHaveAttribute('width', '1600')
    expect(image).toHaveAttribute('height', '900')
    expect(image).toHaveAttribute('loading', 'lazy')
    expect(image.getAttribute('srcset')).toContain('800w')
    expect(within(investigation).getByText(/nombre del host/)).toBeVisible()
  })

  it('la captura se abre en un <dialog> con Enter y se cierra con Escape; el foco vuelve a la captura', async () => {
    const user = userEvent.setup()
    renderAtPath('/es/security/wazuh-soc-lab/', <LabPage data={data([figure])} />)
    const trigger = screen.getByRole('button', { name: /Vista de eventos de Threat Hunting.*Ver a tamaño completo/ })
    const dialog = found(document.querySelector('dialog'), 'el diálogo')
    expect(dialog).not.toHaveAttribute('open')

    trigger.focus()
    await user.keyboard('{Enter}')
    expect(dialog).toHaveAttribute('open')
    expect(within(dialog).getByRole('button', { name: 'Cerrar' })).toHaveFocus()
    expect(within(dialog).getByRole('img', { name: 'Vista de eventos de Threat Hunting' })).toBeInTheDocument()

    await user.keyboard('{Escape}')
    expect(dialog).not.toHaveAttribute('open')
    expect(trigger).toHaveFocus()

    await user.click(trigger)
    expect(dialog).toHaveAttribute('open')
    await user.click(within(dialog).getByRole('button', { name: 'Cerrar' }))
    expect(dialog).not.toHaveAttribute('open')
  })

  it('cierre: "Jugar Cyber Ops: misión 02" al hub del juego con el texto puente, y Contactar', () => {
    renderAtPath('/es/security/wazuh-soc-lab/', <LabPage data={data()} />)
    const closing = screen.getByRole('region', { name: 'Siguiente paso' })
    expect(within(closing).getByRole('link', { name: 'Jugar Cyber Ops: misión 02' })).toHaveAttribute(
      'href',
      '/es/cyber-ops/',
    )
    expect(closing).toHaveTextContent('La misión 02 usa registros simulados.')
    expect(within(closing).getByRole('link', { name: 'Contactar' })).toHaveAttribute('href', '/es/contact/')
  })

  it('en inglés, las anclas son las mismas y los textos están en inglés', () => {
    const en = labPageData('en', {
      meta: labMeta,
      chapters: labChapters,
      useCases: labUseCases,
      next: labNext,
      diagrams: labDiagrams,
      figures: [],
    })
    const { container } = renderAtPath('/en/security/wazuh-soc-lab/', <LabPage data={en} />)
    expect(
      [...container.querySelectorAll('section[id]')].map((s) => s.id).filter((id) => ANCHORS.includes(id)),
    ).toEqual(ANCHORS)
    expect(screen.getAllByRole('navigation', { name: 'Chapters' })).toHaveLength(2)
    expect(screen.getByRole('link', { name: 'Play Cyber Ops: mission 02' })).toHaveAttribute('href', '/en/cyber-ops/')
  })
})
