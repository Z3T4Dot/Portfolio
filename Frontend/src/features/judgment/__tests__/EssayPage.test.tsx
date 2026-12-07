// Blueprint 02 §Engineering Judgment (afirmación, contexto, cuándo estaría equivocada y evidencia
// enlazada) y §CTAs (lo que lo respalda, y Contactar), 12 §HTML semántico (<article>, <section> con
// título, <dl>, <time>; un solo h1 y títulos sin saltos) y 05 (BORRADOR solo en desarrollo; lo que no es
// visible no se enlaza).
import { screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { renderAtPath } from '../../site/__tests__/render'
import type { EssayData } from '../data'
import { EssayPage } from '../EssayPage'

const data: EssayData = {
  locale: 'es',
  slug: 'ensayo',
  draft: true,
  title: 'Un ensayo de prueba',
  thesis: 'La tesis en una línea.',
  description: 'Descripción.',
  pillars: ['Ingeniería', 'Seguridad'],
  updatedAt: { dateTime: '2026-10-20', text: '20 de octubre de 2026' },
  readingMinutes: 3,
  readingTime: '3 min',
  parts: [
    { id: 'claim', title: 'La afirmación', paragraphs: ['Primero la afirmación.', 'Con `rule.id` como código.'] },
    { id: 'context', title: 'Dónde la aprendí', paragraphs: ['El contexto.'] },
    { id: 'wrong', title: 'Cuándo estaría equivocada', paragraphs: ['El contraejemplo.'] },
    { id: 'evidence', title: 'La evidencia', paragraphs: ['Lo que la respalda, como el ADR-0004.'] },
  ],
  backing: [
    {
      kind: 'case',
      kindLabel: 'Caso de estudio',
      label: 'Aún no publicado',
      tag: 'Caso de estudio aún no publicado',
      href: null,
      cta: '',
      draft: false,
    },
    {
      kind: 'lab',
      kindLabel: 'Wazuh SOC Lab',
      label: 'Investigación',
      tag: 'Wazuh SOC Lab: Investigación',
      href: '/es/security/wazuh-soc-lab/#investigation',
      cta: 'Ver la evidencia en el Wazuh SOC Lab',
      draft: false,
    },
    {
      kind: 'case',
      kindLabel: 'Caso de estudio',
      label: 'Caso en borrador: Lecciones',
      tag: 'Caso Caso en borrador',
      href: '/es/work/borrador/#lessons',
      cta: 'Leer el caso de Caso en borrador',
      draft: true,
    },
  ],
  primary: { href: '/es/security/wazuh-soc-lab/#investigation', label: 'Ver la evidencia en el Wazuh SOC Lab' },
  // Los rótulos llegan con los datos del loader (content/judgment/copy.ts), en el idioma de la página.
  copy: {
    pillars: 'Pilares',
    updated: 'Actualizado',
    reading: 'Lectura',
    backedBy: 'Respaldo',
    closing: 'Siguiente paso',
    contact: 'Contactar',
  },
}

afterEach(() => {
  vi.unstubAllEnvs()
})

describe('EssayPage', () => {
  it('un artículo con un solo h1, la tesis y los datos del ensayo', () => {
    renderAtPath('/es/judgment/ensayo/', <EssayPage data={data} />)
    const article = screen.getByRole('article')
    expect(within(article).getAllByRole('heading', { level: 1 })).toHaveLength(1)
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/^Un ensayo de prueba$/)
    expect(screen.getByText('La tesis en una línea.')).toBeInTheDocument()
    expect(screen.getByText('Ingeniería, Seguridad')).toBeInTheDocument()
    expect(screen.getByText('20 de octubre de 2026')).toHaveAttribute('datetime', '2026-10-20')
    expect(screen.getByText('3 min')).toBeInTheDocument()
    // El del ensayo, junto a sus datos, y el del caso en borrador que lo respalda.
    expect(screen.getAllByText('BORRADOR')).toHaveLength(2)
    expect(screen.getByText('3 min').closest('dl')?.parentElement).toHaveTextContent(/BORRADOR$/)
  })

  it('las cuatro partes, en orden, como secciones con su h2; el código en línea va en <code>', () => {
    renderAtPath('/es/judgment/ensayo/', <EssayPage data={data} />)
    const sections = screen.getAllByRole('region')
    expect(sections.map((section) => section.id)).toEqual(['claim', 'context', 'wrong', 'evidence'])
    expect(screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent)).toEqual([
      'La afirmación',
      'Dónde la aprendí',
      'Cuándo estaría equivocada',
      'La evidencia',
    ])
    const wrong = screen.getByRole('region', { name: 'Cuándo estaría equivocada' })
    expect(wrong).toHaveTextContent('El contraejemplo.')
    expect(screen.getByText('rule.id').tagName).toBe('CODE')
    // Un número de ADR no se parte en el guion al final de una línea.
    expect(screen.getByText('ADR-0004').tagName).toBe('SPAN')
  })

  it('la evidencia enlaza solo lo visible; lo que no lo es va como texto', () => {
    renderAtPath('/es/judgment/ensayo/', <EssayPage data={data} />)
    const evidence = screen.getByRole('region', { name: 'La evidencia' })
    expect(within(evidence).getByRole('heading', { level: 3 })).toHaveTextContent('Respaldo')
    const items = within(evidence).getAllByRole('listitem')
    expect(items).toHaveLength(3)
    const [hidden, lab, draft] = items
    if (!hidden || !lab || !draft) throw new Error('faltan respaldos')
    expect(hidden).toHaveTextContent('Caso de estudioAún no publicado')
    expect(within(hidden).queryByRole('link')).not.toBeInTheDocument()
    expect(within(lab).getByRole('link', { name: 'Investigación' })).toHaveAttribute(
      'href',
      '/es/security/wazuh-soc-lab/#investigation',
    )
    expect(within(draft).getByRole('link', { name: 'Caso en borrador: Lecciones' })).toBeInTheDocument()
    expect(draft).toHaveTextContent('BORRADOR')
  })

  it('cierre: el respaldo principal y Contactar (02 §CTAs)', () => {
    renderAtPath('/es/judgment/ensayo/', <EssayPage data={data} />)
    const closing = screen.getByRole('navigation', { name: 'Siguiente paso' })
    expect(
      within(closing)
        .getAllByRole('link')
        .map((link) => [link.textContent, link.getAttribute('href')]),
    ).toEqual([
      ['Ver la evidencia en el Wazuh SOC Lab', '/es/security/wazuh-soc-lab/#investigation'],
      ['Contactar', '/es/contact/'],
    ])
  })

  it('en un build de producción no hay marcas de borrador', () => {
    vi.stubEnv('DEV', false)
    renderAtPath(
      '/en/judgment/ensayo/',
      <EssayPage data={{ ...data, locale: 'en', copy: { ...data.copy, closing: 'Next step' } }} />,
    )
    expect(screen.queryByText('BORRADOR')).not.toBeInTheDocument()
    expect(screen.getByRole('navigation', { name: 'Next step' })).toBeInTheDocument()
  })
})
