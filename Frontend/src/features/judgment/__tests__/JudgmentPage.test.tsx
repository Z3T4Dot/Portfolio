// Blueprint 02 §Engineering Judgment (índice en lista con la tesis de cada ensayo y qué lo respalda), 03
// (filas como CaseRow; un solo h1 y títulos sin saltos) y 05 (BORRADOR solo en desarrollo).
import { screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { renderAtPath } from '../../site/__tests__/render'
import type { EssayRow } from '../data'
import { JudgmentPage } from '../JudgmentPage'

const row: EssayRow = {
  slug: 'ensayo',
  title: 'Un ensayo publicado',
  thesis: 'La tesis en una línea.',
  href: '/es/judgment/ensayo/',
  tags: ['Caso de prueba', 'Wazuh SOC Lab: Investigación'],
  draft: false,
}

// Los rótulos llegan con los datos del loader (content/judgment/copy.ts), en el idioma de la página.
const copy = { list: 'Ensayos', backedBy: 'Respaldo' }
const copyEn = { list: 'Essays', backedBy: 'Backed by' }

afterEach(() => {
  vi.unstubAllEnvs()
})

describe('JudgmentPage', () => {
  it('sin ensayos visibles: título, lede y el aviso de construcción, sin lista', () => {
    renderAtPath('/es/judgment/', <JudgmentPage data={{ essays: [], copy }} />)
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Criterio de ingeniería')
    expect(screen.getByText(/^Ensayos breves sobre criterio de ingeniería/)).toBeInTheDocument()
    expect(screen.getByText('Esta página está en construcción.')).toBeInTheDocument()
    expect(screen.queryByRole('list')).not.toBeInTheDocument()
  })

  it('cada fila: título enlazado (h2), tesis y etiquetas de respaldo; un borrador va marcado', () => {
    renderAtPath(
      '/es/judgment/',
      <JudgmentPage
        data={{
          essays: [row, { ...row, slug: 'b', title: 'Un ensayo en borrador', href: '/es/judgment/b/', draft: true }],
          copy,
        }}
      />,
    )
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    const list = screen.getByRole('list', { name: 'Ensayos' })
    const rows = within(list)
      .getAllByRole('listitem')
      .filter((item) => item.parentElement === list)
    expect(rows).toHaveLength(2)
    const [first, second] = rows
    if (!first || !second) throw new Error('faltan filas')
    expect(within(first).getByRole('link', { name: 'Un ensayo publicado' })).toHaveAttribute(
      'href',
      '/es/judgment/ensayo/',
    )
    expect(within(first).getByRole('heading', { level: 2 })).toHaveTextContent(/^Un ensayo publicado$/)
    expect(first).toHaveTextContent('La tesis en una línea.')
    const tags = within(first).getByRole('list', { name: 'Respaldo' })
    expect(
      within(tags)
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual(['Caso de prueba', 'Wazuh SOC Lab: Investigación'])
    expect(within(second).getByRole('heading', { level: 2 })).toHaveTextContent('Un ensayo en borrador BORRADOR')

    vi.stubEnv('DEV', false)
    renderAtPath('/en/judgment/', <JudgmentPage data={{ essays: [{ ...row, draft: true }], copy: copyEn }} />)
    expect(screen.getAllByRole('heading', { level: 2 }).at(-1)).toHaveTextContent(/^Un ensayo publicado$/)
    expect(screen.getAllByRole('list', { name: 'Backed by' })).toHaveLength(1)
  })
})
