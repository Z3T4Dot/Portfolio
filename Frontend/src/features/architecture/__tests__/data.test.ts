// Blueprint 02 §Architecture y §Sitemap V1 (ADR por número), 05 verificación 10 (sin la vista previa no
// viaja ningún draft: ni filas, ni títulos relacionados, ni la página del ADR), 10 §Formato y 11 §10
// (fuente visible; aviso si la medición tiene más de 180 días).
import { describe, expect, it } from 'vitest'
import { adrs as publishedAdrs, allAdrs } from '../../../content/adrs'
import { adrProse } from '../../../content/adrs/prose'
import { architectureCopy } from '../../../content/architecture/copy'
import { systemDiagram } from '../../../content/architecture/diagrams'
import { architecturePage } from '../../../content/architecture/page'
import type { AdrMeta, QualityMetric } from '../../../content/schema'
import { adrData, architectureData, daysBetween, type ArchitectureSources } from '../data'
import { inlineParts } from '../Inline'

// Los casos no dependen de qué ADRs estén publicados hoy: cada prueba arma su propio índice.
const find = (slug: string): AdrMeta => {
  const adr = allAdrs.find((entry) => entry.slug === slug)
  if (!adr) throw new Error(`No existe el ADR ${slug}`)
  return adr
}
const published = (slug: string): AdrMeta => ({ ...find(slug), publication: 'published' })
const draft = (slug: string): AdrMeta => ({ ...find(slug), publication: 'draft' })
const drafts = allAdrs.map((adr) => draft(adr.slug))
const live = allAdrs.map((adr) => published(adr.slug))

const sources = (overrides: Partial<ArchitectureSources> = {}): ArchitectureSources => ({
  copy: architectureCopy,
  adrs: live,
  prose: adrProse,
  page: architecturePage,
  diagram: systemDiagram,
  evidence: [],
  counts: [],
  ...overrides,
})

const measured: QualityMetric = {
  id: 'home-js',
  value: '99 KiB',
  label: { es: 'JS total de Home', en: 'Total Home JS' },
  source: {
    type: 'measured',
    tool: 'scripts/measure.mjs',
    date: '2026-01-01',
    method: { es: 'Home /es/, brotli-11.', en: 'Home /en/, brotli-11.' },
  },
}

describe('architectureData', () => {
  it('con el índice real, la página enlaza cada ADR publicado y ninguno más', () => {
    const data = architectureData('es', { includeDrafts: false })
    expect(data.decisions.map((row) => row.number)).toEqual(publishedAdrs.map((adr) => adr.slug))
    expect(data.decisions.every((row) => !row.draft)).toBe(true)
  })

  it('sin la vista previa no hay ninguna fila de un ADR draft', () => {
    const data = architectureData('es', { includeDrafts: false }, sources({ adrs: drafts }))
    expect(data.decisions).toEqual([])
    expect(JSON.stringify(data)).not.toMatch(/architecture\/decisions/)
  })

  it('con la vista previa: todas las filas en orden, con su enlace, estado, fecha y marca de borrador', () => {
    const data = architectureData('es', { includeDrafts: true }, sources({ adrs: drafts }))
    expect(data.decisions.map((row) => row.number)).toEqual(allAdrs.map((adr) => adr.slug))
    const first = data.decisions[0]
    expect(first).toMatchObject({
      number: '0001',
      href: '/es/architecture/decisions/0001/',
      status: 'accepted',
      date: { dateTime: '2026-10-06', text: '6 de octubre de 2026' },
      draft: true,
    })
  })

  it('una vez publicado, el ADR aparece sin vista previa y sin marca', () => {
    const data = architectureData('en', { includeDrafts: false }, sources({ adrs: [published('0005'), ...drafts] }))
    expect(data.decisions).toHaveLength(1)
    expect(data.decisions[0]).toMatchObject({ number: '0005', href: '/en/architecture/decisions/0005/', draft: false })
  })

  it('evidencia: la fuente en una frase y el aviso de antigüedad pasados 180 días', () => {
    const fresh = architectureData(
      'es',
      { includeDrafts: false, today: '2026-03-01' },
      sources({ evidence: [measured] }),
    )
    expect(fresh.evidence[0]).toMatchObject({
      value: '99 KiB',
      kind: 'measured',
      source: 'medido con scripts/measure.mjs el 1 de enero de 2026. Home /es/, brotli-11.',
      stale: false,
    })
    const old = architectureData('es', { includeDrafts: false, today: '2026-07-01' }, sources({ evidence: [measured] }))
    expect(old.evidence[0]?.stale).toBe(true)
    expect(daysBetween('2026-01-01', '2026-07-01')).toBe(181)
  })

  it('los rótulos llegan con los datos, en el idioma pedido y sin los de la página de un ADR', () => {
    const data = architectureData('en', { includeDrafts: false }, sources())
    expect(data.copy.page.system).toBe('The system')
    expect(data.copy.status.accepted).toBe('Accepted')
    expect(Object.keys(data.copy).sort()).toEqual(['page', 'status', 'supersededBy'])
    const adr = adrData('es', '0001', { includeDrafts: false }, sources())
    expect(adr?.copy.adr.revisitIf).toBe('Revisar si')
    expect(Object.keys(adr?.copy ?? {}).sort()).toEqual(['adr', 'status', 'supersededBy'])
  })

  it('textos en el idioma pedido y el diagrama resuelto', () => {
    const data = architectureData('en', { includeDrafts: false }, sources())
    expect(data.lede).toBe(architecturePage.lede.en)
    expect(data.diagram.nodes.map((node) => node.id)).toEqual(systemDiagram.nodes.map((node) => node.id))
    expect(data.diagram.title).toBe('The static system')
    expect(data.next).toHaveLength(architecturePage.next.length)
  })
})

describe('adrData', () => {
  it('un draft no existe sin la vista previa, igual que un slug inexistente', () => {
    expect(adrData('es', '0001', { includeDrafts: false }, sources({ adrs: drafts }))).toBeNull()
    expect(adrData('es', '0001', { includeDrafts: true }, sources({ adrs: drafts }))?.draft).toBe(true)
    expect(adrData('es', '9999', { includeDrafts: true }, sources())).toBeNull()
    expect(adrData('es', undefined, { includeDrafts: true }, sources())).toBeNull()
  })

  it('publicado: prosa en su idioma, fechas, relacionados y siguiente', () => {
    const data = adrData('es', '0008', { includeDrafts: false }, sources())
    expect(data).not.toBeNull()
    if (!data) return
    expect(data.title).toBe(allAdrs[7]?.title.es)
    expect(data.prose.context).toEqual(adrProse['0008']?.es.context)
    expect(data.prose.changes[0]?.date).toEqual({ dateTime: '2026-10-06', text: '6 de octubre de 2026' })
    expect(data.related.adrs.map((adr) => adr.number)).toEqual(['0001', '0010', '0011'])
    expect(data.next).toMatchObject({ number: '0009', href: '/es/architecture/decisions/0009/' })
    // Repositorio sin confirmar: los documentos van sin enlace.
    expect(data.related.docs.every((doc) => doc.href === null)).toBe(true)
  })

  it('el último ADR no tiene siguiente', () => {
    expect(adrData('en', '0013', { includeDrafts: true }, sources())?.next).toBeNull()
  })

  it('en producción, un relacionado draft no se enlaza ni deja su título', () => {
    const adrs = drafts.map((adr) => (adr.slug === '0008' ? published('0008') : adr))
    const data = adrData('es', '0008', { includeDrafts: false }, sources({ adrs }))
    expect(data?.related.adrs).toEqual([])
    expect(data?.next).toBeNull()
    const titles = allAdrs.filter((adr) => adr.slug !== '0008').map((adr) => adr.title.es)
    expect(titles.filter((title) => JSON.stringify(data).includes(title))).toEqual([])
  })

  it('con el repositorio confirmado, cada documento enlaza a su archivo en GitHub', () => {
    const page = { ...architecturePage, repository: { ...architecturePage.repository, url: 'https://github.com/x/y' } }
    const data = adrData('en', '0001', { includeDrafts: true }, sources({ page }))
    expect(data?.related.docs[0]?.href).toBe('https://github.com/x/y/blob/main/docs/spikes/d4-prerender.md')
  })

  it('un ADR reemplazado enlaza al que lo reemplaza solo si es visible', () => {
    const superseded: AdrMeta = { ...published('0002'), status: 'superseded', supersededBy: '0003' }
    const hidden = adrData('es', '0002', { includeDrafts: false }, sources({ adrs: [superseded, draft('0003')] }))
    expect(hidden?.supersededBy).toEqual({ number: '0003', href: null })
    const shown = adrData('es', '0002', { includeDrafts: false }, sources({ adrs: [superseded, published('0003')] }))
    expect(shown?.supersededBy).toEqual({ number: '0003', href: '/es/architecture/decisions/0003/' })
  })
})

describe('inlineParts', () => {
  it('lo que va entre comillas invertidas es código', () => {
    expect(inlineParts('Usa `ssr: false` y `prerender`.')).toEqual([
      { code: false, text: 'Usa ' },
      { code: true, text: 'ssr: false' },
      { code: false, text: ' y ' },
      { code: true, text: 'prerender' },
      { code: false, text: '.' },
    ])
    expect(inlineParts('`_headers`')).toEqual([{ code: true, text: '_headers' }])
  })
})
