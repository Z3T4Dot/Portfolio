// Blueprint 02 §Engineering Judgment (índice con la tesis; ensayo en cuatro partes con su evidencia
// enlazada) y §CTAs (lo que lo respalda, y Contactar), y 05 verificación 10: sin la vista previa no hay
// drafts, y un respaldo que no es visible nunca se enlaza ni deja ver su título.
import { describe, expect, it } from 'vitest'
import { meta as fixtureCase } from '../../../content/__fixtures__/projects/fixture-case/meta'
import { allAdrs } from '../../../content/adrs'
import { allEssays, essays } from '../../../content/judgment'
import { allProjects } from '../../../content/projects'
import { isPublished } from '../../../content/publication'
import type { CaseStudyMeta, EssayEntry, EssayProse, Localized } from '../../../content/schema'
import { LOCALES, href, type Locale } from '../../../i18n'
import { essayData, judgmentData, type JudgmentSources } from '../data'

/** Lo que una página de producción no puede contener: títulos y rutas de casos y ADRs en borrador. */
const draftTexts = (locale: Locale) => [
  ...allProjects
    .filter((entry) => !isPublished(entry))
    .flatMap((entry) => [entry.title[locale], `/work/${entry.slug}/`]),
  ...allAdrs
    .filter((entry) => !isPublished(entry))
    .flatMap((entry) => [entry.title[locale], href('adr', locale, { slug: entry.slug })]),
]

const paragraph = (words: number) => Array.from({ length: words }, () => 'palabra').join(' ')
const prose = (): Localized<EssayProse> => ({
  es: {
    claim: ['La afirmación con `código`.'],
    context: [paragraph(395)],
    wrong: ['Cuándo estaría equivocada.'],
    evidence: ['La evidencia.'],
  },
  en: { claim: ['The claim.'], context: ['Context.'], wrong: ['When it would be wrong.'], evidence: ['Evidence.'] },
})

const essay = (slug: string, publication: EssayEntry['publication'], backing: EssayEntry['backing']): EssayEntry => ({
  slug,
  publication,
  title: { es: `Ensayo ${slug}`, en: `Essay ${slug}` },
  thesis: { es: 'Tesis en una línea.', en: 'Thesis in one line.' },
  description: { es: 'Descripción.', en: 'Description.' },
  pillars: ['engineering', 'security'],
  backing,
  updatedAt: '2026-10-20',
})

const draftCase: CaseStudyMeta = structuredClone(fixtureCase)
const publishedCase: CaseStudyMeta = {
  ...structuredClone(fixtureCase),
  slug: 'caso-publicado',
  publication: 'published',
}

const sources = (essays: EssayEntry[]): JudgmentSources => ({
  essays,
  prose: Object.fromEntries(essays.map((entry) => [entry.slug, prose()])),
  projects: [draftCase, publishedCase],
  adrs: [
    { slug: '0004', publication: 'published', title: { es: 'Decisión publicada', en: 'Published decision' } },
    { slug: '0099', publication: 'draft', title: { es: 'Decisión oculta', en: 'Hidden decision' } },
  ],
})

const mixed = sources([
  essay('publicado', 'published', [
    { type: 'case', slug: 'fixture-case', section: 'decisions' },
    { type: 'case', slug: 'fixture-case', section: 'lessons' },
    { type: 'lab', chapter: 'investigation' },
    { type: 'adr', slug: '0099' },
  ]),
  essay('borrador', 'draft', [{ type: 'case', slug: 'caso-publicado', section: 'lessons' }]),
])

describe('judgmentData', () => {
  it('sin la vista previa solo hay ensayos publicados, y ningún texto de un draft (producción)', () => {
    const data = judgmentData('es', { includeDrafts: false }, mixed)
    expect(data.essays.map((item) => item.slug)).toEqual(['publicado'])
    expect(data.essays[0]).toMatchObject({
      title: 'Ensayo publicado',
      thesis: 'Tesis en una línea.',
      href: '/es/judgment/publicado/',
      draft: false,
      // El caso en borrador cuenta una vez y sin su título; el ADR en borrador, solo con su número.
      tags: ['Caso de estudio aún no publicado', 'Wazuh SOC Lab: Investigación', 'ADR-0099'],
    })
    // Los rótulos viajan con los datos, solo en el idioma pedido (ADR-0013).
    expect(data.copy).toEqual({ list: 'Ensayos', backedBy: 'Respaldo' })
    expect(judgmentData('en', { includeDrafts: false }, mixed).copy).toEqual({ list: 'Essays', backedBy: 'Backed by' })
    const json = JSON.stringify(data)
    for (const hidden of ['borrador', fixtureCase.title.es, 'Decisión oculta', '/work/fixture-case/']) {
      expect(json).not.toContain(hidden)
    }
  })

  it('con la vista previa los draft llegan marcados, con enlace y con el título de lo que los respalda', () => {
    const data = judgmentData('en', { includeDrafts: true }, mixed)
    expect(data.essays.map((item) => [item.slug, item.draft])).toEqual([
      ['publicado', false],
      ['borrador', true],
    ])
    expect(data.essays[0]?.tags).toEqual(['Fictional test case case study', 'Wazuh SOC Lab: Investigation', 'ADR-0099'])
    expect(data.essays[1]).toMatchObject({ href: '/en/judgment/borrador/', tags: ['Fictional test case case study'] })
  })

  it('con el contenido real: en producción solo los publicados (los que el lab respalda, al menos), sin nombrar un borrador', () => {
    for (const locale of LOCALES) {
      const production = judgmentData(locale, { includeDrafts: false }).essays
      expect(production.map((item) => item.slug)).toEqual(essays.map((entry) => entry.slug))
      expect(production.map((item) => item.slug)).toEqual(
        expect.arrayContaining(['an-alert-is-not-an-incident', 'mark-what-you-did-not-capture']),
      )
      expect(production.every((item) => !item.draft)).toBe(true)
      const json = JSON.stringify(production)
      for (const text of draftTexts(locale)) expect(json).not.toContain(text)
    }
    const preview = judgmentData('es', { includeDrafts: true }).essays
    expect(preview).toHaveLength(allEssays.length)
    expect(preview.every((item) => item.tags.length > 0)).toBe(true)
  })
})

describe('essayData', () => {
  it('404: slug desconocido, draft sin la vista previa o sin prosa', () => {
    expect(essayData('es', 'no-existe', { includeDrafts: true }, mixed)).toBeNull()
    expect(essayData('es', undefined, { includeDrafts: true }, mixed)).toBeNull()
    expect(essayData('es', 'borrador', { includeDrafts: false }, mixed)).toBeNull()
    expect(essayData('es', 'publicado', { includeDrafts: false }, { ...mixed, prose: {} })).toBeNull()
  })

  it('las cuatro partes en el orden de 02, con su título, pilares, fecha y lectura', () => {
    const data = essayData('es', 'publicado', { includeDrafts: false }, mixed)
    expect(data?.parts.map((part) => [part.id, part.title])).toEqual([
      ['claim', 'La afirmación'],
      ['context', 'Dónde la aprendí'],
      ['wrong', 'Cuándo estaría equivocada'],
      ['evidence', 'La evidencia'],
    ])
    expect(data?.parts[0]?.paragraphs).toEqual(['La afirmación con `código`.'])
    expect(data).toMatchObject({
      draft: false,
      title: 'Ensayo publicado',
      thesis: 'Tesis en una línea.',
      description: 'Descripción.',
      pillars: ['Ingeniería', 'Seguridad'],
      updatedAt: { dateTime: '2026-10-20', text: '20 de octubre de 2026' },
      readingMinutes: 2,
      readingTime: '2 min',
      copy: {
        pillars: 'Pilares',
        updated: 'Actualizado',
        reading: 'Lectura',
        backedBy: 'Respaldo',
        closing: 'Siguiente paso',
        contact: 'Contactar',
      },
    })
    // Solo el idioma pedido: ningún rótulo en inglés en los datos de la página en español.
    expect(JSON.stringify(data)).not.toMatch(/Backed by|Next step|Get in touch|The claim/)
    expect(essayData('en', 'publicado', { includeDrafts: false }, mixed)?.copy.closing).toBe('Next step')
  })

  it('en producción un respaldo en borrador va como texto, sin título; el CTA principal es el primero enlazable', () => {
    const data = essayData('es', 'publicado', { includeDrafts: false }, mixed)
    expect(data?.backing).toEqual([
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
        kind: 'adr',
        kindLabel: 'ADR',
        label: 'ADR-0099',
        tag: 'ADR-0099',
        href: null,
        cta: '',
        draft: false,
      },
    ])
    expect(data?.primary).toEqual({
      href: '/es/security/wazuh-soc-lab/#investigation',
      label: 'Ver la evidencia en el Wazuh SOC Lab',
    })
    expect(JSON.stringify(data)).not.toContain(fixtureCase.title.es)
  })

  it('un caso o un ADR visible se enlaza a su página (y a la sección); el caso es el CTA principal', () => {
    const linked = sources([
      essay('enlazado', 'published', [
        { type: 'case', slug: 'caso-publicado', section: 'lessons' },
        { type: 'adr', slug: '0004' },
      ]),
    ])
    const data = essayData('en', 'enlazado', { includeDrafts: false }, linked)
    expect(data?.backing.map((view) => [view.label, view.href])).toEqual([
      ['Fictional test case: Lessons', '/en/work/caso-publicado/#lessons'],
      ['ADR-0004: Published decision', '/en/architecture/decisions/0004/'],
    ])
    expect(data?.primary).toEqual({
      href: '/en/work/caso-publicado/#lessons',
      label: 'Read the Fictional test case case study',
    })
  })

  it('en la vista previa el caso en borrador se enlaza, marcado', () => {
    const data = essayData('es', 'publicado', { includeDrafts: true }, mixed)
    expect(data?.backing[0]).toMatchObject({
      label: 'Caso ficticio de prueba: Decisiones técnicas',
      href: '/es/work/fixture-case/#decisions',
      draft: true,
    })
    expect(data?.backing[1]).toMatchObject({ label: 'Caso ficticio de prueba: Lecciones', draft: true })
  })

  it('sin nada enlazable, el CTA principal vuelve al índice de ensayos', () => {
    const alone = sources([essay('solo', 'published', [{ type: 'case', slug: 'fixture-case' }])])
    expect(essayData('es', 'solo', { includeDrafts: false }, alone)?.primary).toEqual({
      href: '/es/judgment/',
      label: 'Ver todos los ensayos',
    })
  })

  it('con el contenido real: un publicado existe en producción y solo enlaza lo visible; un draft, solo en la vista previa', () => {
    for (const entry of allEssays) {
      for (const locale of LOCALES) {
        const production = essayData(locale, entry.slug, { includeDrafts: false })
        if (!isPublished(entry)) {
          expect(production, entry.slug).toBeNull()
          continue
        }
        if (!production) throw new Error(`${entry.slug} publicado y sin página en ${locale}`)
        // 10 (y la decisión de César del 2026-10-21): algo de su respaldo se puede abrir.
        expect(
          production.backing.some((view) => view.href !== null),
          entry.slug,
        ).toBe(true)
        expect(production.primary.href, entry.slug).not.toBe(href('judgment', locale))
        const json = JSON.stringify(production)
        for (const text of draftTexts(locale)) expect(json, `${entry.slug}: ${text}`).not.toContain(text)
      }
      const preview = essayData('en', entry.slug, { includeDrafts: true })
      expect(
        preview?.parts.every((part) => part.paragraphs.length > 0),
        entry.slug,
      ).toBe(true)
      expect(preview?.backing.length, entry.slug).toBeGreaterThan(0)
    }
  })
})
