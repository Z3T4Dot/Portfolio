// Blueprint 12 §sitemap.xml (misma tabla que el prerender) y 05 verificación 10: ningún draft genera
// ruta ni entrada en el sitemap. El filtro se prueba con el fixture, que es un draft.
import { describe, expect, it } from 'vitest'
import { meta as draftFixture } from '../../content/__fixtures__/projects/fixture-case/meta'
import { adrs } from '../../content/adrs'
import { essays } from '../../content/judgment'
import { allProjects, projects } from '../../content/projects'
import type { CaseStudyMeta, Publication } from '../../content/schema'
import { LOCALES, PAGE_IDS } from '../../i18n'
import { NOT_FOUND_PATHS, draftPreviewPaths, prerenderPaths, sitePages, type DatedEntry } from '../site-pages'
import { renderRobots, renderSitemap, sitemapEntries } from '../sitemap'

const ORIGIN = 'https://example.test'
const published: CaseStudyMeta = { ...structuredClone(draftFixture), slug: 'published-case', publication: 'published' }
const essay = (slug: string, publication: Publication): DatedEntry => ({ slug, publication, updatedAt: '2026-10-20' })
const adr = essay
const none = { essays: [], adrs: [] }

describe('prerenderPaths', () => {
  const paths = prerenderPaths()

  it('incluye `/`, cada página fija × idioma y las 404', () => {
    expect(paths[0]).toBe('/')
    for (const locale of LOCALES) expect(paths).toContain(`/${locale}/cyber-ops/`)
    const details = projects.length + essays.length + adrs.length
    expect(paths).toHaveLength(1 + PAGE_IDS.length * LOCALES.length + details * LOCALES.length + 3)
    expect(NOT_FOUND_PATHS).toEqual(['/404/', '/es/404/', '/en/404/'])
  })

  it('todas con barra final y sin parámetros (sorpresas 3 y 4 del spike)', () => {
    expect(paths.filter((path) => !path.endsWith('/') || /[:*]/.test(path))).toEqual([])
    expect(new Set(paths).size).toBe(paths.length)
  })

  it('genera las páginas de los casos publicados, con lastmod de updatedAt', () => {
    const pages = sitePages([published])
    const page = pages.find((entry) => entry.routeId === 'case')
    expect(page?.paths).toEqual({ es: '/es/work/published-case/', en: '/en/work/published-case/' })
    expect(page?.lastmod).toBe(published.updatedAt)
  })

  it('genera las páginas de ensayos y ADRs publicados (02: /judgment/:slug y /architecture/decisions/:slug)', () => {
    const pages = sitePages([], { essays: [essay('una-tesis', 'published')], adrs: [adr('0001', 'published')] })
    expect(pages.find((entry) => entry.routeId === 'essay')?.paths).toEqual({
      es: '/es/judgment/una-tesis/',
      en: '/en/judgment/una-tesis/',
    })
    expect(pages.find((entry) => entry.routeId === 'adr')?.paths.en).toBe('/en/architecture/decisions/0001/')
    expect(pages.find((entry) => entry.routeId === 'adr')?.lastmod).toBe('2026-10-20')
  })
})

describe('un draft no es alcanzable (05, verificación 10)', () => {
  it('el fixture es un draft', () => {
    expect(draftFixture.publication).toBe('draft')
  })

  it('aunque reciba el índice completo, la tabla no genera su ruta', () => {
    const paths = prerenderPaths([draftFixture, published])
    expect(paths.filter((path) => path.includes(draftFixture.slug))).toEqual([])
    expect(paths).toContain('/es/work/published-case/')
  })

  it('lo mismo para ensayos y ADRs en borrador', () => {
    const paths = prerenderPaths([], { essays: [essay('borrador', 'draft')], adrs: [adr('0099', 'draft')] })
    expect(paths.filter((path) => path.includes('borrador') || path.includes('0099'))).toEqual([])
    expect(draftPreviewPaths([], { essays: [essay('borrador', 'draft')], adrs: [adr('0099', 'draft')] })).toEqual([
      '/es/judgment/borrador/',
      '/en/judgment/borrador/',
      '/es/architecture/decisions/0099/',
      '/en/architecture/decisions/0099/',
    ])
  })

  it('el sitemap no lo lista', () => {
    const xml = renderSitemap(sitemapEntries(sitePages([draftFixture, published], none), ORIGIN))
    expect(xml).not.toContain(draftFixture.slug)
    expect(xml).toContain(`${ORIGIN}/en/work/published-case/`)
  })

  it('el índice publicado real no contiene drafts y la tabla real no genera ninguno', () => {
    const drafts = allProjects.filter((entry) => entry.publication !== 'published')
    expect(projects.filter((entry) => entry.publication !== 'published')).toEqual([])
    const paths = prerenderPaths()
    expect(drafts.filter((draft) => paths.some((path) => path.includes(`/work/${draft.slug}/`)))).toEqual([])
  })

  it('la vista previa de desarrollo lista solo las páginas de los draft, y el sitemap nunca las ve', () => {
    expect(draftPreviewPaths([draftFixture, published])).toEqual(['/es/work/fixture-case/', '/en/work/fixture-case/'])
    expect(draftPreviewPaths(allProjects)).toContain('/es/work/quantum/')
    const xml = renderSitemap(sitemapEntries(sitePages(allProjects), ORIGIN))
    expect(xml).not.toContain('/work/quantum/')
  })
})

describe('sitemap.xml y robots.txt (12)', () => {
  const entries = sitemapEntries(sitePages([published], none), ORIGIN)
  const xml = renderSitemap(entries)

  it('una entrada por URL y por idioma, más `/`', () => {
    expect(entries).toHaveLength(1 + (PAGE_IDS.length + 1) * LOCALES.length)
    expect(entries[0]?.loc).toBe(`${ORIGIN}/`)
  })

  it('alternates recíprocos: cada loc está en su propio grupo y el grupo es igual para ambos idiomas', () => {
    for (const entry of entries) expect(entry.alternates.map((alt) => alt.href)).toContain(entry.loc)
    const work = entries.filter((entry) => entry.loc.endsWith('/work/'))
    expect(work).toHaveLength(2)
    expect(work[0]?.alternates).toEqual(work[1]?.alternates)
  })

  it('lastmod solo donde el contenido tiene fecha; sin priority ni changefreq', () => {
    expect(entries.filter((entry) => entry.lastmod).map((entry) => entry.loc)).toEqual([
      `${ORIGIN}/es/work/published-case/`,
      `${ORIGIN}/en/work/published-case/`,
    ])
    expect(xml).not.toMatch(/priority|changefreq/)
    expect(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true)
  })

  it('robots.txt permite todo y apunta al sitemap', () => {
    expect(renderRobots(ORIGIN)).toBe(`User-agent: *\nAllow: /\n\nSitemap: ${ORIGIN}/sitemap.xml\n`)
  })
})
