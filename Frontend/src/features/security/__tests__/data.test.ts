// Blueprint 08 §7 (hub y lab por capítulos; las capturas entran en el capítulo que nombran), 02
// §Navegación (Cyber Ops primero, el lab detrás) y 05 verificación 10: sin la vista previa no se enlaza
// ningún draft, y lo que llega al cliente ya está resuelto en su idioma.
import { describe, expect, it } from 'vitest'
import { meta as fixtureCase } from '../../../content/__fixtures__/projects/fixture-case/meta'
import { allEssays } from '../../../content/judgment'
import { labChapters } from '../../../content/lab/chapters'
import { labDiagrams } from '../../../content/lab/diagrams'
import type { LabFigure } from '../../../content/lab/figures'
import { labMeta } from '../../../content/lab/meta'
import { labNext, labUseCases } from '../../../content/lab/use-cases'
import type { CaseStudyMeta, EssayEntry } from '../../../content/schema'
import { labPageData, securityHubData, type LabSources } from '../data'

const figure: LabFigure = {
  id: 'overview',
  chapter: 'detection',
  src: '/lab/overview-1600.webp',
  srcSet: '/lab/overview-800.webp 800w, /lab/overview-1600.webp 1600w',
  width: 1600,
  height: 400,
  alt: { es: 'Resumen de agentes y alertas', en: 'Agents and alerts summary' },
  caption: { es: 'Pie', en: 'Caption' },
  source: { es: 'Wazuh Dashboard, 2026-08-13', en: 'Wazuh Dashboard, 2026-08-13' },
  redactions: { es: ['barra del navegador'], en: ['browser bar'] },
  confidentiality: 'sanitized',
}

const sources = (figures: readonly LabFigure[]): LabSources => ({
  meta: labMeta,
  chapters: labChapters,
  useCases: labUseCases,
  next: labNext,
  diagrams: labDiagrams,
  figures,
})

describe('labPageData', () => {
  it('siete capítulos numerados 1–7, cada uno con enlace al siguiente salvo el último', () => {
    const data = labPageData('es', sources([]))
    expect(data.chapters.map((chapter) => [chapter.number, chapter.id])).toEqual([
      [1, 'architecture'],
      [2, 'deployment'],
      [3, 'detection'],
      [4, 'test'],
      [5, 'investigation'],
      [6, 'response'],
      [7, 'lessons'],
    ])
    expect(data.chapters[0]?.next).toEqual({ id: 'deployment', title: 'Despliegue' })
    expect(data.chapters.at(-1)?.next).toBeNull()
  })

  it('todo llega resuelto en el idioma pedido, también los diagramas con el nombre de cada tipo de nodo', () => {
    const en = labPageData('en', sources([]))
    expect(en.title).toBe('Wazuh SOC Lab')
    expect(en.period).toEqual({ dateTime: '2026-08', text: 'August 2026' })
    expect(en.copy.status['methodology-only']).toBe('Methodology only')
    const topology = en.chapters[0]?.evidence[0]
    expect(topology?.kind).toBe('diagram')
    if (topology?.kind !== 'diagram') throw new Error('no es diagrama')
    expect(topology.graph.title).toBe('Lab topology')
    expect(topology.graph.nodes.find((node) => node.id === 'browser')?.kindLabel).toBe('Client')
    expect(JSON.stringify(en)).not.toMatch(/"es":/)
  })

  it('sin capturas, la evidencia es la propia del capítulo; con una, entra en su capítulo y en su sitio', () => {
    const without = labPageData('es', sources([]))
    const detection = without.chapters.find((chapter) => chapter.id === 'detection')
    expect(detection?.evidence.map((item) => item.kind)).toEqual(['code', 'table'])
    expect(without.chapters.flatMap((chapter) => chapter.evidence).some((item) => item.kind === 'figure')).toBe(false)

    const withFigure = labPageData('es', sources([figure]))
    const chapter = withFigure.chapters.find((item) => item.id === 'detection')
    expect(chapter?.evidence.map((item) => item.id)).toEqual(['fim-directive', 'overview', 'default-rules'])
    expect(chapter?.evidence[1]).toMatchObject({
      kind: 'figure',
      alt: 'Resumen de agentes y alertas',
      width: 1600,
      height: 400,
      redactions: ['barra del navegador'],
      classification: { existence: 'real', confidentiality: 'sanitized' },
    })
  })

  it('lo planeado viaja aparte: los casos de uso ejecutados no incluyen UC-02 ni UC-03', () => {
    const data = labPageData('es', sources([]))
    expect(data.useCases.map((item) => item.id)).toEqual(['UC-01'])
    expect(data.next.useCases.map((item) => item.id)).toEqual(['UC-02', 'UC-03'])
    expect(data.useCases[0]?.chapters.map((chapter) => chapter.id)).toEqual(['detection', 'test', 'investigation'])
  })
})

describe('securityHubData', () => {
  // El fixture no tiene sección de seguridad: estas copias sí; la tercera no y no debe aparecer.
  const draft: CaseStudyMeta = { ...structuredClone(fixtureCase), sections: [...fixtureCase.sections, 'security'] }
  const published: CaseStudyMeta = { ...draft, slug: 'publicado', publication: 'published' }
  const noSecurity: CaseStudyMeta = { ...structuredClone(fixtureCase), slug: 'sin-seguridad', publication: 'published' }
  const labEssay = allEssays.find((essay) => essay.backing.some((ref) => ref.type === 'lab'))
  if (!labEssay) throw new Error('falta un ensayo respaldado por el lab')
  const otherEssay: EssayEntry = {
    ...labEssay,
    slug: 'sin-lab',
    publication: 'published',
    backing: [{ type: 'adr', slug: '0001' }],
  }
  const draftEssay: EssayEntry = { ...labEssay, slug: 'borrador', publication: 'draft' }

  it('el lab: una entrada con REAL, PÚBLICO, su alcance y su página', () => {
    expect(securityHubData('es', { includeDrafts: false }).lab).toEqual({
      title: 'Wazuh SOC Lab',
      line: expect.stringContaining('laboratorio real detrás del juego') as string,
      scope: 'Un endpoint, agosto de 2026',
      href: '/es/security/wazuh-soc-lab/',
      existence: 'real',
      confidentiality: 'public',
    })
  })

  it('solo casos con sección de seguridad; sin la vista previa ningún draft, con ella llega marcado y con su ancla', () => {
    const projects = [draft, published, noSecurity]
    const hidden = securityHubData('es', { includeDrafts: false }, { projects, essays: [] })
    expect(hidden.cases.map((item) => item.slug)).toEqual(['publicado'])
    expect(JSON.stringify(hidden)).not.toContain(fixtureCase.slug)

    const preview = securityHubData('es', { includeDrafts: true }, { projects, essays: [] })
    expect(preview.cases[0]).toMatchObject({
      slug: 'fixture-case',
      draft: true,
      href: '/es/work/fixture-case/#security',
    })
  })

  it('con el contenido real y sin vista previa, Quantum (draft) no aparece', () => {
    expect(JSON.stringify(securityHubData('es', { includeDrafts: false }))).not.toContain('/work/quantum')
    expect(securityHubData('es', { includeDrafts: true }).cases.map((item) => item.slug)).toContain('quantum')
  })

  it('los ensayos: solo los publicados que respalda el lab, con enlace a su página', () => {
    const data = securityHubData(
      'es',
      { includeDrafts: false },
      { projects: [], essays: [labEssay, otherEssay, draftEssay] },
    )
    expect(data.essays).toEqual([
      {
        slug: labEssay.slug,
        title: labEssay.title.es,
        thesis: labEssay.thesis.es,
        href: `/es/judgment/${labEssay.slug}/`,
        draft: false,
      },
    ])
  })

  it('lo que viene: solo el Threat Modeling Lab, aparte', () => {
    expect(securityHubData('en', { includeDrafts: false }).next).toEqual([
      'Threat Modeling Lab: the threat model of this very site, with its trust boundaries.',
    ])
  })
})
