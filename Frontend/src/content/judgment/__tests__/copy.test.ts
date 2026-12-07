// Rótulos de las páginas de Criterio (content/judgment/copy.ts), que llegan por los loaders y no por i18n
// (ADR-0013). Mismas reglas que los mensajes de interfaz (05, verificación 9): los dos idiomas, sin
// textos vacíos y con los mismos `{marcadores}`. Los capítulos del lab se llaman igual que en su página
// (08 §7.3), y ningún rótulo nombra un draft: viajan en páginas publicadas (05, verificación 10).
import { describe, expect, it } from 'vitest'
import { draftEntities } from '../../../../scripts/lib/build-api'
import { emptyLocalized } from '../../__tests__/integrity'
import { labChapters } from '../../lab/chapters'
import type { Localized } from '../../schema'
import { judgmentCopy } from '../copy'
import { PARTS } from './essay-checks'

const isLocalized = (value: unknown): value is Localized =>
  typeof value === 'object' && value !== null && typeof (value as Partial<Localized>).es === 'string'

/** Cada texto de un árbol de rótulos, con su ruta. */
function leaves(tree: unknown, path = ''): Array<[string, Localized]> {
  if (isLocalized(tree)) return [[path, tree]]
  if (typeof tree !== 'object' || tree === null) return []
  return Object.entries(tree).flatMap(([key, value]) => leaves(value, path ? `${path}.${key}` : key))
}

const markers = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((match) => match[1]).sort()

describe('judgmentCopy', () => {
  it('cada rótulo en los dos idiomas, sin textos vacíos y con los mismos marcadores', () => {
    expect(emptyLocalized(judgmentCopy)).toEqual([])
    const mismatched = leaves(judgmentCopy)
      .filter(([, text]) => markers(text.es).join() !== markers(text.en).join())
      .map(([path]) => path)
    expect(mismatched).toEqual([])
  })

  it('las cuatro partes, en el orden de 02', () => {
    expect(Object.keys(judgmentCopy.parts)).toEqual([...PARTS])
  })

  it('los capítulos del lab se llaman igual que en la página del lab (08 §7.3)', () => {
    for (const chapter of labChapters) {
      expect(judgmentCopy.labChapters[chapter.id]).toEqual(chapter.title)
    }
  })

  it('ningún rótulo contiene el texto de un draft', () => {
    const texts = leaves(judgmentCopy)
      .flatMap(([, text]) => [text.es, text.en])
      .join('\n')
    const leaked = draftEntities().flatMap((draft) => draft.markers.filter((marker) => texts.includes(marker)))
    expect(leaked).toEqual([])
  })
})
