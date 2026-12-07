// Blueprint 10 §Formato (ADR-NNNN: título; Estado, Fecha, Contexto, Decisión, Alternativas con su por qué
// no, Trade-offs, Consecuencias, Revisar si; los cambios con su fecha), 02 §Navegación (cierre: siguiente
// paso y Contacto), 05 (BORRADOR solo en desarrollo) y 03 §Accesibilidad (un h1, títulos sin saltos).
import { screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { allAdrs } from '../../../content/adrs'
import { adrProse } from '../../../content/adrs/prose'
import { architectureCopy } from '../../../content/architecture/copy'
import { systemDiagram } from '../../../content/architecture/diagrams'
import { architecturePage } from '../../../content/architecture/page'
import { renderAtPath } from '../../site/__tests__/render'
import { AdrPage } from '../AdrPage'
import { adrData, type AdrData, type ArchitectureSources } from '../data'

const sources: ArchitectureSources = {
  copy: architectureCopy,
  adrs: allAdrs,
  prose: adrProse,
  page: architecturePage,
  diagram: systemDiagram,
  evidence: [],
  counts: [],
}

/** El ADR como lo ve el visitante (índice real, sin vista previa). */
function load(locale: 'es' | 'en', slug: string): AdrData {
  const data = adrData(locale, slug, { includeDrafts: false }, sources)
  if (!data) throw new Error(`El ADR ${slug} no existe o no está publicado`)
  return data
}

/** El mismo ADR como borrador, en la vista previa de desarrollo. */
function loadDraft(locale: 'es' | 'en', slug: string): AdrData {
  const drafts = allAdrs.map((adr) => ({ ...adr, publication: 'draft' as const }))
  const data = adrData(locale, slug, { includeDrafts: true }, { ...sources, adrs: drafts })
  if (!data) throw new Error(`No existe el ADR ${slug}`)
  return data
}

afterEach(() => {
  vi.unstubAllEnvs()
})

describe('AdrPage', () => {
  it('título con su número, descripción y cuadro de rótulo con estado y fechas', () => {
    const data = load('es', '0001')
    renderAtPath('/es/architecture/decisions/0001/', <AdrPage data={data} />)
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(`ADR-0001: ${data.title}`)
    expect(screen.getByText(data.description)).toBeInTheDocument()
    expect(screen.getByText('Aceptado')).toBeInTheDocument()
    expect(screen.getByText('6 de octubre de 2026')).toHaveAttribute('datetime', '2026-10-06')
    expect(screen.getByText('20 de octubre de 2026')).toHaveAttribute('datetime', '2026-10-20')
  })

  it('las secciones del formato de 10, en orden y sin saltos de nivel', () => {
    renderAtPath('/es/architecture/decisions/0008/', <AdrPage data={load('es', '0008')} />)
    expect(screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent)).toEqual([
      'Contexto',
      'Decisión',
      'Alternativas descartadas',
      'Trade-offs',
      'Consecuencias',
      'Revisar si',
      'Cambios respecto del blueprint',
      'Relacionado',
    ])
    const levels = screen.getAllByRole('heading').map((heading) => Number(heading.tagName.slice(1)))
    expect(levels.every((level, i) => i === 0 || level <= (levels[i - 1] ?? 1) + 1)).toBe(true)
  })

  it('cada alternativa con su motivo, y el código en línea como <code>', () => {
    const data = load('es', '0008')
    renderAtPath('/es/architecture/decisions/0008/', <AdrPage data={data} />)
    const section = screen.getByRole('region', { name: 'Alternativas descartadas' })
    expect(within(section).getAllByRole('term')).toHaveLength(data.prose.alternatives.length)
    expect(within(section).getAllByRole('definition')).toHaveLength(data.prose.alternatives.length)
    expect(within(section).getByText('Trusted Types')).toBeInTheDocument()
    const decision = screen.getByRole('region', { name: 'Decisión' })
    expect(within(decision).getByText('_headers').tagName).toBe('CODE')
  })

  it('cambios con su fecha y relacionados: ADRs enlazados y documentos sin enlace mientras el repositorio no esté confirmado', () => {
    renderAtPath('/es/architecture/decisions/0008/', <AdrPage data={load('es', '0008')} />)
    const changes = screen.getByRole('region', { name: 'Cambios respecto del blueprint' })
    expect(within(changes).getByText('19 de octubre de 2026')).toHaveAttribute('datetime', '2026-10-19')
    const related = screen.getByRole('region', { name: 'Relacionado' })
    expect(within(related).getByRole('link', { name: /^ADR-0001: / })).toHaveAttribute(
      'href',
      '/es/architecture/decisions/0001/',
    )
    expect(within(related).getByText('docs/blueprint/11-quality.md')).toBeInTheDocument()
    expect(within(related).queryByRole('link', { name: /Blueprint 11/ })).not.toBeInTheDocument()
  })

  it('sin cambios, esa sección no aparece', () => {
    renderAtPath('/es/architecture/decisions/0001/', <AdrPage data={load('es', '0001')} />)
    expect(screen.queryByRole('region', { name: 'Cambios respecto del blueprint' })).not.toBeInTheDocument()
  })

  it('cierre: siguiente decisión y contacto; el último lleva a todas las decisiones', () => {
    renderAtPath('/es/architecture/decisions/0001/', <AdrPage data={load('es', '0001')} />)
    const closing = screen.getByRole('navigation', { name: 'Siguiente paso' })
    expect(within(closing).getByRole('link', { name: 'Siguiente decisión: ADR-0002' })).toHaveAttribute(
      'href',
      '/es/architecture/decisions/0002/',
    )
    expect(within(closing).getByRole('link', { name: 'Contactar' })).toHaveAttribute('href', '/es/contact/')

    renderAtPath('/en/architecture/decisions/0013/', <AdrPage data={load('en', '0013')} />)
    expect(screen.getByRole('link', { name: 'See all decisions' })).toHaveAttribute(
      'href',
      '/en/architecture/#decisions',
    )
  })

  it('publicado no lleva marca; un borrador la lleva solo en desarrollo', () => {
    const live = renderAtPath('/es/architecture/decisions/0002/', <AdrPage data={load('es', '0002')} />)
    expect(screen.getByRole('heading', { level: 1 })).not.toHaveTextContent('BORRADOR')
    live.unmount()

    renderAtPath('/es/architecture/decisions/0002/', <AdrPage data={loadDraft('es', '0002')} />)
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('BORRADOR')
    expect(screen.getByText('Propuesto')).toBeInTheDocument()

    vi.stubEnv('DEV', false)
    renderAtPath('/es/architecture/decisions/0002/', <AdrPage data={loadDraft('es', '0002')} />)
    expect(screen.getAllByRole('heading', { level: 1 }).at(-1)).not.toHaveTextContent('BORRADOR')
  })

  it('en inglés dice lo mismo con sus propios rótulos', () => {
    const data = load('en', '0012')
    renderAtPath('/en/architecture/decisions/0012/', <AdrPage data={data} />)
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(`ADR-0012: ${data.title}`)
    expect(screen.getByRole('heading', { name: 'Alternatives ruled out' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Revisit if' })).toBeInTheDocument()
    expect(screen.getByText('Proposed')).toBeInTheDocument()
  })
})
