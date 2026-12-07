// Blueprint 02 §Home (bloques 2, 3 y 5) y 05 verificación 10: lo que el loader de Home entrega al
// cliente. Sin la vista previa nunca hay un draft; con ella, los draft llegan marcados y enlazan a su página de vista previa.
import { describe, expect, it } from 'vitest'
import { meta as fixtureCase } from '../../../content/__fixtures__/projects/fixture-case/meta'
import { essays } from '../../../content/judgment'
import type { CaseStudyMeta, EssayMeta, TimelineStage } from '../../../content/schema'
import { FEATURED_LIMIT, homeData, type HomeSources } from '../data'

const published = (slug: string): CaseStudyMeta => ({ ...structuredClone(fixtureCase), slug, publication: 'published' })
const draftCase: CaseStudyMeta = { ...structuredClone(fixtureCase), slug: 'borrador' }
const essay = (slug: string, publication: EssayMeta['publication']): EssayMeta => ({
  slug,
  publication,
  title: { es: `Ensayo ${slug}`, en: `Essay ${slug}` },
  thesis: { es: 'Tesis.', en: 'Thesis.' },
  updatedAt: '2026-10-20',
})
const stages: TimelineStage[] = [
  { slug: 'inicio', publication: 'published', start: '2025-07', end: null, title: { es: 'Inicio', en: 'Start' } },
  { slug: 'oculta', publication: 'draft', start: '2026-04', end: '2026-09', title: { es: 'Oculta', en: 'Hidden' } },
]
const sources: HomeSources = {
  projects: [draftCase, published('uno'), published('dos'), published('tres'), published('cuatro')],
  essays: [essay('publicado', 'published'), essay('pendiente', 'draft')],
  timeline: stages,
}

describe('homeData', () => {
  it('sin la vista previa no entrega ningún draft (producción)', () => {
    const data = homeData('es', { includeDrafts: false }, sources)
    expect(data.featured.map((item) => item.slug)).toEqual(['uno', 'dos', 'tres'])
    expect(data.essays.map((item) => item.slug)).toEqual(['publicado'])
    expect(data.timeline.map((item) => item.slug)).toEqual(['inicio'])
    expect([...data.featured, ...data.essays, ...data.timeline].some((item) => item.draft)).toBe(false)
    expect(JSON.stringify(data)).not.toMatch(/borrador|Oculta|pendiente/)
  })

  it('con la vista previa los draft llegan marcados y con enlace (su página existe solo en la vista previa)', () => {
    const data = homeData('es', { includeDrafts: true }, sources)
    expect(data.featured).toHaveLength(FEATURED_LIMIT)
    expect(data.featured[0]).toMatchObject({ slug: 'borrador', draft: true, href: '/es/work/borrador/' })
    expect(data.featured[1]).toMatchObject({ slug: 'uno', draft: false, href: '/es/work/uno/' })
    expect(data.essays.find((item) => item.slug === 'pendiente')?.draft).toBe(true)
    expect(data.timeline.find((item) => item.slug === 'oculta')).toMatchObject({ draft: true, title: 'Oculta' })
  })

  it('textos y periodos en el idioma pedido', () => {
    const es = homeData('es', { includeDrafts: true }, sources)
    const en = homeData('en', { includeDrafts: true }, sources)
    expect(es.timeline.map((item) => item.period)).toEqual(['Desde julio de 2025', 'Abril–septiembre de 2026'])
    expect(en.timeline.map((item) => item.period)).toEqual(['Since July 2025', 'April – September 2026'])
    expect(en.featured[1]).toMatchObject({ title: 'Fictional test case', problem: 'Fictional one-line problem.' })
  })

  it('caso destacado: el primer caso visible, sin draft en producción', () => {
    const prod = homeData('es', { includeDrafts: false }, sources)
    expect(prod.spotlight).toMatchObject({ slug: 'uno', draft: false, href: '/es/work/uno/', stack: ['TypeScript'] })
    expect(prod.spotlight?.decision?.title).toBe('Decisión ficticia')
    // El fixture no tiene las cifras de la hoja de trabajo, ni una decisión con "¿Lo repetiría?"
    // distinta de "sí", ni diagramas.
    expect(prod.spotlight?.dimension).toBeNull()
    expect(prod.spotlight?.cotas).toEqual([])
    expect(prod.spotlight?.revisit).toBeNull()
    expect(prod.spotlight?.diagram).toBeNull()
    expect(prod.spotlight?.route).toBeNull()
    const preview = homeData('es', { includeDrafts: true }, sources)
    expect(preview.spotlight).toMatchObject({ slug: 'borrador', draft: true })
    expect(homeData('es', { includeDrafts: false }, { ...sources, projects: [draftCase] }).spotlight).toBeNull()
  })

  it('trayectoria a escala: barras en porcentaje de un eje que llega hasta el mes en curso', () => {
    const data = homeData('es', { includeDrafts: true, today: '2026-10' }, sources)
    // Eje: julio de 2025 a octubre de 2026, 16 meses.
    expect(data.timeline[0]?.bar).toEqual({ start: 0, width: 100, open: true })
    expect(data.timeline[1]?.bar).toEqual({ start: 56.25, width: 37.5, open: false })
    // Un rótulo por mes; el año solo en el primero y en cada enero.
    expect(data.months).toHaveLength(16)
    expect(data.months[0]).toEqual({ label: 'jul', year: '2025' })
    expect(data.months[6]).toEqual({ label: 'ene', year: '2026' })
    expect(data.months.filter((month) => month.year !== null)).toHaveLength(2)
  })

  it('formación a escala: entra en el eje (que empieza en su mes) como una cota cerrada', () => {
    const education = {
      title: { es: 'Título completo', en: 'Full title' },
      short: { es: 'Título corto', en: 'Short title' },
      start: '2024-10',
      end: '2025-07',
    }
    const data = homeData('es', { includeDrafts: false, today: '2026-10' }, { ...sources, education })
    // Eje: octubre de 2024 a octubre de 2026, 25 meses.
    expect(data.months).toHaveLength(25)
    expect(data.months[0]).toEqual({ label: 'oct', year: '2024' })
    expect(data.education).toEqual({
      title: 'Título corto',
      full: 'Título completo',
      dateTime: '2024-10',
      // Intl separa el rango entre años con espacios finos (U+2009).
      period: 'Octubre de 2024 – julio de 2025',
      bar: { start: 0, width: 40, open: false },
    })
    expect(data.timeline[0]?.bar).toEqual({ start: 36, width: 64, open: true })
  })

  it('hojas en orden, con su ancla: inicio primero y contacto al final; sin contenido, sin su hoja', () => {
    const data = homeData('es', { includeDrafts: false }, sources)
    expect(data.sheets.map((sheet) => sheet.id)).toEqual([
      'inicio',
      'trabajo',
      'criterio',
      ...(data.spotlight?.failures.length ? ['modos-de-falla'] : []),
      'como-pienso',
      'seguridad',
      'sobre-mi',
      'contacto',
    ])
    const bare = homeData('es', { includeDrafts: false }, { projects: [draftCase], essays: [], timeline: [] })
    expect(bare.sheets.map((sheet) => sheet.id)).toEqual(['inicio', 'seguridad', 'contacto'])
    expect(bare.months).toEqual([])
  })

  it('rótulos de las hojas (content/home) en el idioma pedido', () => {
    expect(homeData('es', { includeDrafts: false }, sources).copy).toMatchObject({
      sheet: 'Hoja {n} de {total}',
      legend: { title: 'Convenciones' },
    })
    expect(homeData('en', { includeDrafts: false }, sources).copy).toMatchObject({
      sheet: 'Sheet {n} of {total}',
      legend: { title: 'Conventions' },
    })
  })

  it('con el contenido real y sin vista previa: solo etapas y ensayos publicados, sin casos todavía', () => {
    const data = homeData('es', { includeDrafts: false })
    const published = new Set(essays.map((essay) => essay.slug))
    expect(data.timeline.length).toBeGreaterThan(0)
    expect(data.timeline.every((item) => !item.draft)).toBe(true)
    expect(data.featured).toEqual([])
    expect(data.essays.length).toBeGreaterThan(0)
    expect(data.essays.every((item) => !item.draft && published.has(item.slug))).toBe(true)
    expect(data.spotlight).toBeNull()
    expect(data.sheets.map((sheet) => sheet.id)).toEqual(['inicio', 'como-pienso', 'seguridad', 'sobre-mi', 'contacto'])
  })
})
