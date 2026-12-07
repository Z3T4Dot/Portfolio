// Blueprint 10 §Formato (cada ADR con Estado, Fecha, Contexto, Decisión, Alternativas con su por qué no,
// Trade-offs, Consecuencias y Revisar si), 05 §Verificación de integridad (slugs únicos, los dos idiomas,
// relacionados que existen, ningún draft en el índice publicado), 12 §Patrones de descripción (110–160
// caracteres, sin números) y 11 principio 1 (cada chequeo se prueba con un dato roto).
import { describe, expect, it } from 'vitest'
import { DESCRIPTION_LENGTH, emptyLocalized, isIsoDate } from '../../__tests__/integrity'
import type { AdrMeta, AdrProse, Localized } from '../../schema'
import { adrs, allAdrs } from '..'
import { adrProse } from '../prose'

// El proyecto no trae @types/node: el fs de Node se pide al runtime, con el único tipo que hace falta
// (como en game/hub/os/__tests__/styles.test.ts).
interface NodeProcess {
  getBuiltinModule(id: 'node:fs'): { existsSync(path: URL): boolean }
}
const { process } = globalThis as unknown as { process: NodeProcess }
const fs = process.getBuiltinModule('node:fs')
/** Raíz del repositorio (Portafolio/), desde src/content/adrs/__tests__/. */
const REPO_ROOT = new URL('../../../../../', import.meta.url)

const SLUG = /^\d{4}$/
const STATUSES = new Set(['proposed', 'accepted', 'superseded'])

/** Problemas de los datos de un ADR; vacío si cumple 10 y 12. */
function metaProblems(meta: AdrMeta, known: ReadonlySet<string>): string[] {
  const at = `ADR ${meta.slug}`
  const problems: string[] = []
  if (!SLUG.test(meta.slug)) problems.push(`${at}: el slug no tiene cuatro cifras`)
  if (!STATUSES.has(meta.status)) problems.push(`${at}: estado inválido "${meta.status}"`)
  if (meta.status === 'superseded' && !meta.supersededBy) problems.push(`${at}: reemplazado sin supersededBy`)
  if (meta.status !== 'superseded' && meta.supersededBy) problems.push(`${at}: supersededBy sin estado superseded`)
  if (meta.supersededBy && !known.has(meta.supersededBy))
    problems.push(`${at}: supersededBy apunta a "${meta.supersededBy}", que no existe`)
  for (const field of ['date', 'updatedAt'] as const) {
    if (!isIsoDate(meta[field])) problems.push(`${at}: ${field} "${meta[field]}" no es una fecha válida`)
  }
  if (meta.updatedAt < meta.date) problems.push(`${at}: updatedAt es anterior a date`)
  for (const [locale, text] of Object.entries(meta.description)) {
    const { length } = text
    if (length < DESCRIPTION_LENGTH.min || length > DESCRIPTION_LENGTH.max)
      problems.push(`${at}: la descripción en ${locale} mide ${String(length)} caracteres`)
    if (/\d/.test(text)) problems.push(`${at}: la descripción en ${locale} tiene números`)
  }
  for (const related of meta.related?.adrs ?? []) {
    if (related === meta.slug) problems.push(`${at}: se relaciona consigo mismo`)
    if (!known.has(related)) problems.push(`${at}: related.adrs apunta a "${related}", que no existe`)
  }
  problems.push(...emptyLocalized(meta).map((path) => `${at}: texto vacío en ${path}`))
  return problems
}

/** Problemas de la prosa de un ADR en sus dos idiomas: campos de 10 completos y la misma forma. */
function proseProblems(slug: string, prose: Localized<AdrProse> | undefined): string[] {
  const at = `ADR ${slug}`
  if (!prose) return [`${at}: falta su prosa en content/adrs/prose.ts`]
  const problems: string[] = []
  for (const [locale, text] of Object.entries(prose)) {
    const lists: Record<string, readonly unknown[]> = {
      context: text.context,
      decision: text.decision,
      alternatives: text.alternatives,
      'tradeoffs.gains': text.tradeoffs.gains,
      'tradeoffs.losses': text.tradeoffs.losses,
      consequences: text.consequences,
      revisitIf: text.revisitIf,
    }
    for (const [field, list] of Object.entries(lists)) {
      if (list.length === 0) problems.push(`${at} (${locale}): ${field} está vacío`)
    }
    // 10: "qué se decidió, en una o dos frases": como mucho dos párrafos.
    if (text.decision.length > 2) problems.push(`${at} (${locale}): la decisión tiene más de dos párrafos`)
    const strings = [
      ...text.context,
      ...text.decision,
      ...text.alternatives.flatMap((alternative) => [alternative.option, alternative.whyNot]),
      ...text.tradeoffs.gains,
      ...text.tradeoffs.losses,
      ...text.consequences,
      ...text.revisitIf,
      ...text.changes.map((change) => change.text),
    ]
    strings.forEach((value, i) => {
      if (value.trim() === '') problems.push(`${at} (${locale}): texto vacío (#${String(i)})`)
      // El código en línea va entre comillas invertidas: un número impar deja un tramo abierto.
      if ((value.match(/`/g) ?? []).length % 2 !== 0)
        problems.push(`${at} (${locale}): comillas invertidas sin cerrar en "${value.slice(0, 40)}…"`)
    })
    for (const change of text.changes) {
      if (!isIsoDate(change.date)) problems.push(`${at} (${locale}): cambio con fecha inválida "${change.date}"`)
    }
  }
  // El inglés dice lo mismo que el español: la misma cantidad de piezas en cada campo.
  const shape = (text: AdrProse) =>
    JSON.stringify({
      context: text.context.length,
      decision: text.decision.length,
      alternatives: text.alternatives.length,
      gains: text.tradeoffs.gains.length,
      losses: text.tradeoffs.losses.length,
      consequences: text.consequences.length,
      revisitIf: text.revisitIf.length,
      changes: text.changes.map((change) => change.date),
    })
  if (shape(prose.es) !== shape(prose.en)) problems.push(`${at}: el inglés no tiene la misma forma que el español`)
  return problems
}

describe('ADRs (publicados y draft)', () => {
  const known = new Set(allAdrs.map((adr) => adr.slug))

  it('slugs de cuatro cifras, únicos y en orden de número', () => {
    const slugs = allAdrs.map((adr) => adr.slug)
    expect(slugs.every((slug) => SLUG.test(slug))).toBe(true)
    expect(new Set(slugs).size).toBe(slugs.length)
    expect([...slugs].sort()).toEqual(slugs)
  })

  it('datos: estado válido, fechas, descripción de 110–160 caracteres sin números y relacionados que existen', () => {
    expect(allAdrs.flatMap((meta) => metaProblems(meta, known))).toEqual([])
  })

  it('prosa: todos los campos del formato de 10 en español y en inglés, con la misma forma', () => {
    expect(allAdrs.flatMap((meta) => proseProblems(meta.slug, adrProse[meta.slug]))).toEqual([])
    expect(Object.keys(adrProse).sort()).toEqual([...known].sort())
  })

  it('los documentos relacionados existen en el repositorio', () => {
    const missing = allAdrs.flatMap((meta) =>
      (meta.related?.docs ?? []).filter((doc) => !fs.existsSync(new URL(doc.path, REPO_ROOT))).map((doc) => doc.path),
    )
    expect(missing).toEqual([])
  })

  it('el índice publicado no contiene ningún draft (05, verificación 10)', () => {
    expect(adrs.filter((adr) => adr.publication !== 'published')).toEqual([])
  })
})

// Un chequeo solo cuenta si puede fallar (11): cada uno se prueba con un dato roto.
describe('los chequeos de ADRs fallan cuando deben', () => {
  const base = allAdrs[0]
  if (!base) throw new Error('No hay ADRs')
  const known = new Set(['0001', '0002'])
  const prose = adrProse[base.slug]
  if (!prose) throw new Error(`Falta la prosa de ${base.slug}`)

  it('el ADR de referencia es válido', () => {
    expect(metaProblems({ ...base, related: {} }, known)).toEqual([])
    expect(proseProblems(base.slug, prose)).toEqual([])
  })

  it('slug, estado, reemplazo, fechas, descripción y relacionados', () => {
    const ok = { ...base, related: {} }
    expect(metaProblems({ ...ok, slug: '1' }, known).join()).toMatch(/cuatro cifras/)
    expect(metaProblems({ ...ok, status: 'superseded' }, known).join()).toMatch(/sin supersededBy/)
    expect(metaProblems({ ...ok, supersededBy: '0002' }, known).join()).toMatch(/sin estado superseded/)
    expect(metaProblems({ ...ok, date: '2026-02-30' }, known).join()).toMatch(/date/)
    expect(metaProblems({ ...ok, description: { es: 'Corta.', en: ok.description.en } }, known).join()).toMatch(
      /mide 6 caracteres/,
    )
    const withNumber = { es: `${ok.description.es.slice(0, 130)} 8`, en: ok.description.en }
    expect(metaProblems({ ...ok, description: withNumber }, known).join()).toMatch(/tiene números/)
    expect(metaProblems({ ...ok, related: { adrs: ['0404'] } }, known).join()).toMatch(/no existe/)
  })

  it('prosa: campo vacío, decisión larga, comillas sin cerrar, forma distinta y prosa ausente', () => {
    expect(proseProblems('x', { ...prose, es: { ...prose.es, revisitIf: [] } }).join()).toMatch(/revisitIf está vacío/)
    expect(proseProblems('x', { ...prose, en: { ...prose.en, decision: ['a', 'b', 'c'] } }).join()).toMatch(
      /más de dos párrafos/,
    )
    expect(proseProblems('x', { ...prose, es: { ...prose.es, context: ['Un `código sin cerrar.'] } }).join()).toMatch(
      /sin cerrar/,
    )
    expect(
      proseProblems('x', { ...prose, en: { ...prose.en, consequences: [...prose.en.consequences, 'Extra.'] } }).join(),
    ).toMatch(/misma forma/)
    expect(proseProblems('x', undefined)).toEqual(['ADR x: falta su prosa en content/adrs/prose.ts'])
  })
})
