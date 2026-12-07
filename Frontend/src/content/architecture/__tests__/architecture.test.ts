// Blueprint 02 §Architecture (este sitio), 00 §Contrato de autenticidad (lo PLANEADO va solo; un número
// sin clase no se publica), 11 §10 (evidencia MEDIDA con herramienta, fecha y método) y 05 verificación
// 10 (ningún texto de un draft en lo que se publica). Verifica el contenido de content/architecture.
import { describe, expect, it } from 'vitest'
import { en } from '../../../i18n/messages/en'
import { es } from '../../../i18n/messages/es'
import { flatMessages } from '../../../i18n/translate'
import { checkGraph, emptyLocalized, isIsoDate } from '../../__tests__/integrity'
import { allAdrs } from '../../adrs'
import { isPending } from '../../pending'
import { systemDiagram } from '../diagrams'
import { architectureCopy } from '../copy'
import { architecturePage } from '../page'
import { qualityEvidence, repositoryCounts } from '../quality'

interface NodeProcess {
  getBuiltinModule(id: 'node:fs'): { readFileSync(path: URL, encoding: 'utf8'): string }
}
const { process } = globalThis as unknown as { process: NodeProcess }
const packageJson = JSON.parse(
  process.getBuiltinModule('node:fs').readFileSync(new URL('../../../../package.json', import.meta.url), 'utf8'),
) as { scripts: Record<string, string> }

/** Script de package.json que ejecuta un comando: `npm test` → test, `npm run x` → x. */
function scriptOf(command: string): string | null {
  if (command === 'npm test') return 'test'
  const match = /^npm run (\S+)$/.exec(command)
  return match?.[1] ?? null
}

describe('diagrama del sistema estático', () => {
  it('estructura válida y textos en los dos idiomas', () => {
    expect(checkGraph(systemDiagram)).toEqual([])
    expect(emptyLocalized(systemDiagram)).toEqual([])
  })

  it('dice que el sitio todavía no está desplegado (Cloudflare Pages decidido, sin deploy)', () => {
    const pages = systemDiagram.nodes.find((node) => node.id === 'pages')
    expect(pages?.description.es).toMatch(/todavía no está desplegado/)
    expect(pages?.description.en).toMatch(/not deployed yet/)
  })
})

describe('textos de la página', () => {
  it('sin textos vacíos en ningún idioma', () => {
    expect(emptyLocalized(architecturePage)).toEqual([])
  })

  it('cada chequeo es un script que existe hoy en package.json', () => {
    const missing = architecturePage.checks.items
      .map((item) => item.command)
      .filter((command) => {
        const script = scriptOf(command)
        return script === null || !(script in packageJson.scripts)
      })
    expect(missing).toEqual([])
  })

  it('"Lo que viene" solo tiene entradas PLANEADAS y nombra el CI que todavía no existe', () => {
    expect(new Set(architecturePage.next.map((item) => item.existence))).toEqual(new Set(['planned']))
    expect(architecturePage.next.some((item) => item.text.es.includes('GitHub Actions'))).toBe(true)
  })

  it('el repositorio es pendiente o una URL https de GitHub', () => {
    const { url } = architecturePage.repository
    if (!isPending(url)) expect(url).toMatch(/^https:\/\/github\.com\/[^/]+\/[^/]+$/)
    else expect(url.pending).toMatch(/Z3T4Dot\/Portfolio/)
  })

  it('ningún título de ADR aparece en los textos de la página, el diagrama ni los rótulos de interfaz', () => {
    // Mientras un ADR sea draft, su título no puede viajar en el build (scripts/lib/draft-leaks.ts).
    const published = JSON.stringify([architecturePage, systemDiagram])
    const messages = [...flatMessages('es').values(), ...flatMessages('en').values()].join('\n')
    const titles = allAdrs.flatMap((adr) => [adr.title.es, adr.title.en])
    expect(titles.filter((title) => published.includes(title) || messages.includes(title))).toEqual([])
  })
})

describe('rótulos de la página y de los ADRs (copy.ts)', () => {
  it('sin textos vacíos y con los mismos marcadores {…} en los dos idiomas', () => {
    expect(emptyLocalized(architectureCopy)).toEqual([])
    const markers = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((match) => match[1])
    const mismatched = [architectureCopy.supersededBy, architectureCopy.adr.next].filter(
      (text) => markers(text.es).join() !== markers(text.en).join(),
    )
    expect(mismatched).toEqual([])
    expect(markers(architectureCopy.adr.next.es)).toEqual(['number'])
  })

  it('no viajan en el bundle de i18n que cargan todas las páginas (ADR-0013)', () => {
    expect('architecture' in es).toBe(false)
    expect('architecture' in en).toBe(false)
  })
})

describe('evidencia de calidad (11 §10)', () => {
  it('cada medición tiene herramienta, fecha válida y método en los dos idiomas', () => {
    const problems = qualityEvidence.flatMap((metric) => [
      ...(metric.source.tool.trim() ? [] : [`${metric.id}: sin herramienta`]),
      ...(isIsoDate(metric.source.date) ? [] : [`${metric.id}: fecha inválida`]),
      ...emptyLocalized(metric).map((path) => `${metric.id}: texto vacío en ${path}`),
    ])
    expect(problems).toEqual([])
  })

  it('cada conteo del repositorio tiene fecha válida y la forma del conteo', () => {
    const problems = repositoryCounts.flatMap((metric) => [
      ...(isIsoDate(metric.source.countedAt) ? [] : [`${metric.id}: fecha inválida`]),
      ...emptyLocalized(metric).map((path) => `${metric.id}: texto vacío en ${path}`),
    ])
    expect(problems).toEqual([])
  })

  it('ids únicos', () => {
    const ids = [...qualityEvidence, ...repositoryCounts].map((metric) => metric.id)
    expect(new Set(ids).size).toBe(ids.length)
  })
})
