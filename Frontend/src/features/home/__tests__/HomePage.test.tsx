// Blueprint 02 §Home (bloques en orden; los que listan contenido no aparecen vacíos), 01 §Los primeros
// 30 segundos (nombre, rol, posicionamiento, dos CTAs), 02 §CTAs (el texto dice lo que pasa) y 05
// (BORRADOR solo en desarrollo). Dirección M1 Cianotipo: una hoja de plano por zona, con su índice.
import { screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { renderAtPath } from '../../site/__tests__/render'
import { NO_HOME, homeData, type HomeData, type Spotlight } from '../data'
import { HomePage } from '../HomePage'

const { copy } = NO_HOME

const empty: HomeData = {
  ...NO_HOME,
  sheets: [
    { id: 'inicio', title: 'Inicio' },
    { id: 'seguridad', title: 'Seguridad' },
    { id: 'contacto', title: 'Contacto' },
  ],
}

const full: HomeData = {
  ...NO_HOME,
  featured: [
    {
      slug: 'caso',
      title: 'Caso publicado',
      problem: 'El problema en una línea.',
      highlight: 'La decisión en una línea.',
      existence: 'real',
      confidentiality: 'sanitized',
      href: '/es/work/caso/',
      draft: false,
    },
    {
      slug: 'borrador',
      title: 'Caso en borrador',
      problem: 'Otro problema.',
      highlight: 'Otra decisión.',
      existence: 'real',
      confidentiality: 'public',
      href: '/es/work/borrador/',
      draft: true,
    },
  ],
  essays: [{ slug: 'ensayo', title: 'Un ensayo', thesis: 'Su tesis.', draft: false }],
  timeline: [
    {
      slug: 'inicio',
      dateTime: '2025-07',
      period: 'Desde julio de 2025',
      title: 'Etapa',
      draft: false,
      bar: { start: 0, width: 100, open: true },
    },
  ],
  months: [
    { label: 'jul', year: '2025' },
    { label: 'ago', year: null },
  ],
  education: {
    title: 'Una formación',
    full: 'Una formación completa',
    dateTime: '2024-10',
    period: 'Octubre de 2024 – julio de 2025',
    bar: { start: 0, width: 40, open: false },
  },
  sheets: [
    { id: 'inicio', title: 'Inicio' },
    { id: 'como-pienso', title: 'Cómo pienso' },
    { id: 'seguridad', title: 'Seguridad' },
    { id: 'sobre-mi', title: 'Trayectoria' },
    { id: 'contacto', title: 'Contacto' },
  ],
}

const metric = (id: string, value: string, label: string) => ({
  id,
  value,
  label,
  kind: 'repository' as const,
  source: 'contado el 5 de octubre de 2026.',
})

const spotlight: Spotlight = {
  slug: 'caso',
  title: 'Caso publicado',
  kind: 'Plataforma de prueba',
  projectKind: 'product',
  role: 'Rol de prueba',
  problem: 'El problema en una línea.',
  highlight: 'La decisión en una línea.',
  period: { dateTime: '2026-04', text: 'Abril–septiembre de 2026' },
  existence: 'real',
  confidentiality: 'sanitized',
  href: '/es/work/caso/',
  draft: false,
  stack: ['Java 21', 'PostgreSQL 16'],
  dimension: metric('services', '15', 'servicios de prueba'),
  cotas: [metric('libraries', '4', 'librerías de prueba')],
  diagram: {
    id: 'plataforma',
    title: 'Vista de prueba',
    description: 'Dos nodos.',
    nodes: [
      { id: 'a', label: 'Nodo A', kind: 'client', description: 'Primero.' },
      { id: 'b', label: 'Nodo B', kind: 'service', description: 'Segundo.', controls: ['Falla cerrado'] },
    ],
    edges: [{ from: 'a', to: 'b' }],
    boundaries: [],
    grid: [['a', 'b']],
  },
  route: null,
  decision: { title: 'Una decisión de prueba', context: 'Contexto.', choice: 'Elección.', cost: 'Costo de prueba.' },
  revisit: {
    title: 'Otra decisión de prueba',
    answer: 'nuanced',
    headline: 'No exactamente.',
    reason: 'Hoy lo haría distinto.',
  },
  failures: [
    {
      id: 'uno',
      failure: 'Una falla de prueba',
      detection: 'Un timeout.',
      impact: 'No se ejecuta.',
      mitigation: 'Se deniega.',
      residual: 'Nada funciona mientras tanto.',
    },
  ],
}

const withSpotlight: HomeData = {
  ...full,
  spotlight,
  sheets: [
    { id: 'inicio', title: 'Inicio' },
    { id: 'trabajo', title: 'Trabajo seleccionado' },
    { id: 'criterio', title: 'Criterio' },
    { id: 'modos-de-falla', title: 'Failure modes' },
    ...full.sheets.slice(1),
  ],
}

afterEach(() => {
  vi.unstubAllEnvs()
})

describe('HomePage', () => {
  it('hoja 1: nombre como h1, rol, posicionamiento, los dos CTAs (casos y Cyber Ops) y el Security Lab en la nota', () => {
    renderAtPath('/es/', <HomePage data={empty} />)
    const hero = screen.getByRole('region', { name: 'Cesar Acosta' })
    expect(within(hero).getByRole('heading', { level: 1, name: 'Cesar Acosta' })).toBeInTheDocument()
    expect(within(hero).getAllByText('Desarrollador de software').length).toBeGreaterThan(0)
    expect(within(hero).getByText(/Construyo sistemas empresariales/)).toBeInTheDocument()
    expect(within(hero).getByRole('link', { name: 'Ver casos' })).toHaveAttribute('href', '/es/work/')
    expect(within(hero).getByRole('link', { name: 'Jugar Cyber Ops' })).toHaveAttribute('href', '/es/cyber-ops/')
    // Desde el 2026-10-19 el juego es el CTA secundario y el lab va en la nota de debajo.
    expect(within(hero).getByText(/el laboratorio real detrás del juego/)).toBeInTheDocument()
    expect(within(hero).getByRole('link', { name: 'Security Lab (Wazuh)' })).toHaveAttribute(
      'href',
      '/es/security/wazuh-soc-lab/',
    )
    expect(within(hero).queryByRole('link', { name: 'Explorar el Security Lab' })).not.toBeInTheDocument()
  })

  it('hoja 1: convenciones del contrato (00) e índice de hojas con un enlace a cada una', async () => {
    renderAtPath('/es/', <HomePage data={full} />)
    // El pie de la hoja de inicio llega con el chunk diferido.
    const legend = await screen.findByRole('region', { name: copy.legend.title })
    for (const label of ['Real', 'Experimento', 'Planeado', 'Sanitizado']) {
      expect(within(legend).getByText(label)).toBeInTheDocument()
    }
    const index = screen.getByRole('navigation', { name: copy.index })
    expect(
      within(index)
        .getAllByRole('link')
        .map((link) => link.getAttribute('href')),
    ).toEqual(full.sheets.map((sheet) => `#${sheet.id}`))
    // En el rótulo de la hoja y en su cajetín.
    expect(screen.getAllByText('Hoja 1 de 5 · Inicio')).toHaveLength(2)
  })

  it('sin casos ni ensayos visibles, esas hojas no se dibujan; seguridad, Cyber Ops y contacto sí', async () => {
    renderAtPath('/es/', <HomePage data={empty} />)
    // Las hojas bajo el pliegue son un chunk diferido: llegan después del primer render.
    const security = await screen.findByRole('region', { name: 'Seguridad' })
    expect(screen.queryByRole('heading', { name: 'Trabajo seleccionado' })).not.toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Cómo pienso' })).not.toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Trayectoria' })).not.toBeInTheDocument()
    expect(within(security).getByRole('link', { name: 'Jugar Cyber Ops' })).toHaveAttribute('href', '/es/cyber-ops/')
    expect(screen.getByRole('link', { name: 'Ir a la página de contacto' })).toHaveAttribute('href', '/es/contact/')
  })

  it('hoja de seguridad: Cyber Ops primero, con el botón principal; el Security Lab después, con el secundario', async () => {
    const english = homeData('en', { includeDrafts: false }, { projects: [], essays: [], timeline: [] })
    renderAtPath('/en/', <HomePage data={english} />)
    const security = await screen.findByRole('region', { name: 'Security' })
    expect(
      within(security)
        .getAllByRole('heading', { level: 3 })
        .map((heading) => heading.textContent),
    ).toEqual(['Cyber Ops', 'Security Lab'])
    const [game, lab] = within(security).getAllByRole('link')
    expect(game).toHaveTextContent('Play Cyber Ops')
    expect(game).toHaveAttribute('href', '/en/cyber-ops/')
    expect(lab).toHaveTextContent('Explore the Security Lab')
    expect(lab).toHaveAttribute('href', '/en/security/wazuh-soc-lab/')
    expect(game?.className).not.toBe(lab?.className)
    // El juego se presenta como simulado; el lab, como el laboratorio real detrás.
    expect(security).toHaveTextContent(/The environment and the outcomes are simulated/)
    expect(security).toHaveTextContent(/The real lab behind the game/)
  })

  it('cada hoja es una zona para la flecha fija, con su ancla', async () => {
    const { container } = renderAtPath('/es/', <HomePage data={full} />)
    await screen.findByRole('region', { name: 'Contacto' })
    const zones = [...container.querySelectorAll('[data-zone]')].map((zone) => zone.id)
    expect(zones).toEqual(full.sheets.map((sheet) => sheet.id))
  })

  it('con contenido: ensayos con su tesis y la trayectoria a escala con su periodo en texto', async () => {
    renderAtPath('/es/', <HomePage data={full} />)
    expect(await screen.findByRole('region', { name: 'Cómo pienso' })).toHaveTextContent('Su tesis.')
    const timeline = screen.getByRole('region', { name: 'Trayectoria' })
    const [education, period] = within(timeline).getAllByText((_, element) => element?.tagName === 'TIME')
    expect(period).toHaveTextContent('Desde julio de 2025')
    expect(period).toHaveAttribute('datetime', '2025-07')
    // La formación es la primera cota y dice qué es: el texto accesible lleva su título completo.
    expect(education).toHaveAttribute('datetime', '2024-10')
    expect(within(timeline).getByText(/Formación: Una formación completa/)).toBeInTheDocument()
    expect(within(timeline).getByRole('link', { name: 'Ver la trayectoria completa' })).toHaveAttribute(
      'href',
      '/es/about/#timeline',
    )
  })

  it('la hoja de contacto enlaza el correo real y no muestra avisos de pendiente', async () => {
    renderAtPath('/es/', <HomePage data={empty} />)
    const contact = await screen.findByRole('region', { name: 'Contacto' })
    const mailto = within(contact)
      .getAllByRole('link')
      .filter((link) => link.getAttribute('href')?.startsWith('mailto:'))
    expect(mailto).toHaveLength(1)
    expect(within(contact).queryByRole('note')).not.toBeInTheDocument()
  })

  it('caso destacado: hoja de trabajo con su estado, la planta, la cota principal y las demás con su fuente', async () => {
    renderAtPath('/es/', <HomePage data={withSpotlight} />)
    // Las hojas del caso destacado son un chunk diferido: llegan después del primer render.
    const work = await screen.findByRole('region', { name: 'Trabajo seleccionado' })
    expect(within(work).getByRole('link', { name: 'Caso publicado' })).toHaveAttribute('href', '/es/work/caso/')
    expect(within(work).getAllByText('Sanitizado').length).toBeGreaterThan(0)
    expect(await within(work).findByText('Vista de prueba')).toBeInTheDocument()
    expect(within(work).getByText('servicios de prueba')).toBeInTheDocument()
    expect(within(work).getByText('librerías de prueba')).toBeInTheDocument()
    expect(within(work).getAllByText(/Del repositorio/).length).toBe(2)
    expect(within(work).getByRole('link', { name: 'Leer el caso de Caso publicado' })).toHaveAttribute(
      'href',
      '/es/work/caso/',
    )
    // El otro caso va en una fila, marcado como borrador en la vista previa.
    expect(within(work).getByRole('heading', { name: 'Caso en borrador BORRADOR' })).toBeInTheDocument()
  })

  it('caso destacado: hoja de criterio (la decisión con su costo y la que no repetiría) y de modos de falla', async () => {
    renderAtPath('/es/', <HomePage data={withSpotlight} />)
    const judgment = await screen.findByRole('region', { name: 'Criterio' })
    expect(within(judgment).getByRole('heading', { name: 'Una decisión de prueba' })).toBeInTheDocument()
    expect(within(judgment).getByText('Costo de prueba.')).toBeInTheDocument()
    const revisit = within(judgment).getByRole('article', { name: 'Otra decisión de prueba' })
    expect(within(revisit).getByText('¿Lo repetiría?')).toBeInTheDocument()
    expect(within(revisit).getByText(/Hoy lo haría distinto\./)).toBeInTheDocument()
    const failures = screen.getByRole('region', { name: 'Failure modes · Caso publicado' })
    expect(within(failures).getByRole('rowheader', { name: /Una falla de prueba/ })).toBeInTheDocument()
    expect(within(failures).getByText('Se deniega.')).toBeInTheDocument()
  })

  it('sin caso destacado no hay hojas de trabajo, criterio ni fallas', () => {
    renderAtPath('/es/', <HomePage data={full} />)
    expect(screen.queryByRole('region', { name: 'Trabajo seleccionado' })).not.toBeInTheDocument()
    expect(screen.queryByText('¿Lo repetiría?')).not.toBeInTheDocument()
  })

  it('en un build de producción no aparece BORRADOR ni PENDIENTE, aunque llegara un draft', async () => {
    vi.stubEnv('DEV', false)
    renderAtPath('/es/', <HomePage data={withSpotlight} />)
    await screen.findByRole('region', { name: 'Trabajo seleccionado' })
    expect(document.body).not.toHaveTextContent(/BORRADOR|PENDIENTE/)
  })

  it('los enlaces dicen lo que pasa; la flecha de los botones es dibujo, no texto (02, 03)', async () => {
    renderAtPath('/en/', <HomePage data={full} />)
    await screen.findByRole('region', { name: 'Contact' })
    const texts = screen.getAllByRole('link').map((link) => link.textContent)
    expect(texts.filter((text) => /[→›»]/.test(text))).toEqual([])
    expect(screen.getByRole('link', { name: 'See the case studies' })).toHaveAttribute('href', '/en/work/')
  })
})
