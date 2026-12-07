// Blueprint 02 §Architecture (diagrama, decisiones con número, título y estado, evidencia, chequeos, "Lo
// que viene" y repositorio), 00 (lo PLANEADO etiquetado y en su propio bloque), 11 §10 (sin evidencia, el
// bloque no se renderiza), 16 §Contenido (un dato pendiente solo se ve en desarrollo) y 03 §Accesibilidad
// (un h1, títulos sin saltos, tablas con <caption>).
import { screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { allAdrs } from '../../../content/adrs'
import { adrProse } from '../../../content/adrs/prose'
import { architectureCopy } from '../../../content/architecture/copy'
import { systemDiagram } from '../../../content/architecture/diagrams'
import { architecturePage } from '../../../content/architecture/page'
import { renderAtPath } from '../../site/__tests__/render'
import { ArchitecturePage } from '../ArchitecturePage'
import { architectureData, type ArchitectureData, type ArchitectureSources } from '../data'

// Los casos no dependen de qué ADRs estén publicados hoy: cada prueba arma su propio índice.
const drafts = allAdrs.map((adr) => ({ ...adr, publication: 'draft' as const }))

const sources = (overrides: Partial<ArchitectureSources> = {}): ArchitectureSources => ({
  copy: architectureCopy,
  adrs: drafts,
  prose: adrProse,
  page: architecturePage,
  diagram: systemDiagram,
  evidence: [],
  counts: [],
  ...overrides,
})

const preview = architectureData('es', { includeDrafts: true }, sources())
/** La página con el índice real, como en producción. */
const live = architectureData('es', { includeDrafts: false })

afterEach(() => {
  vi.unstubAllEnvs()
})

function headingLevels(): number[] {
  return screen.getAllByRole('heading').map((heading) => Number(heading.tagName.slice(1)))
}

describe('ArchitecturePage', () => {
  it('un h1, las secciones en el orden de 02 y los títulos sin saltos de nivel', () => {
    renderAtPath('/es/architecture/', <ArchitecturePage data={preview} />)
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Cómo está hecho este sitio')
    expect(screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent)).toEqual([
      'El sistema',
      'Decisiones',
      'Cómo lo verifico',
      'Lo que viene',
      'Repositorio',
    ])
    const levels = headingLevels()
    expect(levels.every((level, i) => i === 0 || level <= (levels[i - 1] ?? 1) + 1)).toBe(true)
  })

  it('el diagrama del sistema, con su alternativa textual', () => {
    renderAtPath('/es/architecture/', <ArchitecturePage data={preview} />)
    // Dos lienzos (escritorio y móvil); CSS muestra uno.
    expect(screen.getAllByRole('group', { name: 'El sistema estático' })).toHaveLength(2)
    expect(screen.getAllByRole('button', { name: 'Cloudflare Pages' })).toHaveLength(2)
    expect(screen.getByText('Ver el diagrama como texto')).toBeInTheDocument()
  })

  it('decisiones: tabla con leyenda, número, título enlazado, estado y fecha; los borradores van marcados', () => {
    renderAtPath('/es/architecture/', <ArchitecturePage data={preview} />)
    const table = screen.getByRole('table', { name: /Registros de decisión de arquitectura/ })
    const rows = within(table).getAllByRole('row').slice(1)
    expect(rows).toHaveLength(allAdrs.length)
    const [first] = rows
    if (!first) throw new Error('falta la primera fila')
    expect(within(first).getByRole('link', { name: allAdrs[0]?.title.es ?? '' })).toHaveAttribute(
      'href',
      '/es/architecture/decisions/0001/',
    )
    expect(first).toHaveTextContent('0001')
    expect(first).toHaveTextContent('Aceptado')
    expect(within(first).getByText('6 de octubre de 2026')).toHaveAttribute('datetime', '2026-10-06')
    expect(first).toHaveTextContent('BORRADOR')

    vi.stubEnv('DEV', false)
    renderAtPath('/es/architecture/', <ArchitecturePage data={preview} />)
    expect(screen.getAllByRole('table', { name: /Registros de decisión/ }).at(-1)).not.toHaveTextContent('BORRADOR')
  })

  it('con el índice real: una fila enlazada por cada ADR publicado, sin marcas de borrador', () => {
    renderAtPath('/es/architecture/', <ArchitecturePage data={live} />)
    const table = screen.getByRole('table', { name: /Registros de decisión de arquitectura/ })
    const links = within(table).getAllByRole('link')
    expect(links).toHaveLength(live.decisions.length)
    expect(links.map((link) => link.getAttribute('href'))).toEqual(live.decisions.map((row) => row.href))
    expect(table).not.toHaveTextContent('BORRADOR')
  })

  it('sin ADRs publicados: un aviso y ninguna tabla de decisiones', () => {
    const data = architectureData('es', { includeDrafts: false }, sources())
    renderAtPath('/es/architecture/', <ArchitecturePage data={data} />)
    expect(screen.getByText('Todavía no hay registros de decisión publicados.')).toBeInTheDocument()
    expect(screen.queryByRole('table', { name: /Registros de decisión/ })).not.toBeInTheDocument()
  })

  it('evidencia de calidad: no se renderiza vacía; con datos, cada número con su clase y su fuente', () => {
    renderAtPath('/es/architecture/', <ArchitecturePage data={preview} />)
    expect(screen.queryByRole('heading', { name: 'Evidencia de calidad' })).not.toBeInTheDocument()

    const data: ArchitectureData = {
      ...preview,
      evidence: [
        {
          id: 'home-js',
          value: '99 KiB',
          label: 'JS total de Home',
          kind: 'measured',
          source: 'medido con scripts/measure.mjs el 1 de enero de 2026. Home, brotli-11.',
          stale: true,
        },
      ],
    }
    renderAtPath('/es/architecture/', <ArchitecturePage data={data} />)
    const section = screen.getByRole('region', { name: 'Evidencia de calidad' })
    expect(section).toHaveTextContent('99 KiB')
    expect(section).toHaveTextContent('Medido')
    expect(section).toHaveTextContent('medido con scripts/measure.mjs el 1 de enero de 2026')
    expect(section).toHaveTextContent('Medición de hace más de seis meses.')
  })

  it('chequeos: tabla con leyenda y cada comando como código', () => {
    renderAtPath('/es/architecture/', <ArchitecturePage data={preview} />)
    const table = screen.getByRole('table', { name: /Chequeos que existen hoy/ })
    for (const item of architecturePage.checks.items) {
      expect(within(table).getByRole('rowheader', { name: item.command })).toBeInTheDocument()
    }
    expect(screen.getByText(/Todavía no hay CI/)).toBeInTheDocument()
  })

  it('"Lo que viene" va en su propio bloque, etiquetado como planeado', () => {
    renderAtPath('/es/architecture/', <ArchitecturePage data={preview} />)
    const section = screen.getByRole('region', { name: 'Lo que viene' })
    expect(within(section).getByText('Planeado')).toBeInTheDocument()
    expect(within(section).getAllByRole('listitem')).toHaveLength(architecturePage.next.length)
    expect(within(section).queryByRole('link')).not.toBeInTheDocument()
  })

  it('repositorio sin confirmar: aviso en desarrollo y nada en producción; confirmado: el enlace', () => {
    renderAtPath('/es/architecture/', <ArchitecturePage data={preview} />)
    expect(screen.getByRole('note')).toHaveTextContent(/Z3T4Dot\/Portfolio/)

    vi.stubEnv('DEV', false)
    const { container } = renderAtPath('/es/architecture/', <ArchitecturePage data={preview} />)
    expect(within(container).queryByRole('heading', { name: 'Repositorio' })).not.toBeInTheDocument()

    const url = 'https://github.com/Z3T4Dot/Portfolio'
    const confirmed: ArchitectureData = { ...preview, repository: { ...preview.repository, url } }
    renderAtPath('/es/architecture/', <ArchitecturePage data={confirmed} />)
    expect(screen.getByRole('link', { name: 'Ver el repositorio en GitHub' })).toHaveAttribute('href', url)
  })

  it('en inglés', () => {
    const data = architectureData('en', { includeDrafts: true }, sources())
    renderAtPath('/en/architecture/', <ArchitecturePage data={data} />)
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('How this site is built')
    expect(screen.getByRole('region', { name: 'What comes next' })).toHaveTextContent('Planned')
    expect(screen.getByRole('table', { name: /Architecture decision records/ })).toHaveTextContent('Proposed')
  })
})
