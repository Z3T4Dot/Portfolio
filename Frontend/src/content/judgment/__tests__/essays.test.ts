// Blueprint 02 §Engineering Judgment (afirmación, contexto, cuándo estaría equivocada y evidencia;
// 400–800 palabras), 10 §Ensayos (respaldo obligatorio), 12 (título y descripción) y 05 verificación 10
// (ni la página de un ensayo publicado ni un texto publicado nombran un draft). 11 principio 1: cada
// chequeo se prueba también con un dato roto.
import { describe, expect, it } from 'vitest'
import { draftEntities } from '../../../../scripts/lib/build-api'
import { allAdrs } from '../../adrs'
import { allProjects } from '../../projects'
import { isPublished } from '../../publication'
import type { EssayEntry, EssayProse, Localized } from '../../schema'
import { site } from '../../site'
import { allEssays, essays } from '../index'
import { essayProse } from '../prose'
import { PARTS, WORDS, checkEssay, essayTexts, proseWords, type EssayTargets } from './essay-checks'

const targets: EssayTargets = {
  cases: new Map(allProjects.map((entry) => [entry.slug, { sections: entry.sections, published: isPublished(entry) }])),
  adrs: new Map(allAdrs.map((entry) => [entry.slug, { published: isPublished(entry) }])),
}
const options = { siteName: site.name }

describe('ensayos (publicados y draft)', () => {
  it('hay ensayos y el índice publicado no tiene drafts', () => {
    expect(allEssays.length).toBeGreaterThan(0)
    expect(essays.every(isPublished)).toBe(true)
  })

  it('cada ensayo cumple el formato, la extensión, el respaldo y la paridad ES/EN', () => {
    const problems = allEssays.flatMap((entry) => checkEssay(entry, essayProse[entry.slug], targets, options))
    expect(problems).toEqual([])
  })

  it('cada ensayo dice cuándo estaría equivocado, en los dos idiomas (02)', () => {
    for (const entry of allEssays) {
      const prose = essayProse[entry.slug]
      expect(prose?.es.wrong.length, entry.slug).toBeGreaterThan(0)
      expect(prose?.en.wrong.length, entry.slug).toBeGreaterThan(0)
    }
  })

  it('la prosa no tiene ensayos huérfanos', () => {
    expect(Object.keys(essayProse).sort()).toEqual(allEssays.map((entry) => entry.slug).sort())
  })

  it('ningún ensayo nombra un draft: su página no podría publicarse (05, verificación 10)', () => {
    const leaks = allEssays.flatMap((entry) => {
      const texts = essayTexts(entry, essayProse[entry.slug]).join('\n')
      return draftEntities()
        .filter((draft) => draft.label !== `essay ${entry.slug}`)
        .flatMap((draft) => draft.markers.filter((marker) => texts.includes(marker)))
        .map((marker) => `${entry.slug}: "${marker}"`)
    })
    expect(leaks).toEqual([])
  })
})

describe('los chequeos de ensayos fallan cuando deben', () => {
  const [sample] = allEssays
  if (!sample) throw new Error('hace falta al menos un ensayo')
  const base = (): EssayEntry => structuredClone(sample)
  const prose = (): Localized<EssayProse> => structuredClone(essayProse[sample.slug] ?? { es: empty(), en: empty() })
  const check = (entry: EssayEntry, text: Localized<EssayProse> = prose()) => checkEssay(entry, text, targets, options)

  it('el ensayo de muestra es válido', () => {
    expect(check(base())).toEqual([])
  })

  it('sin "cuándo estaría equivocado" en un idioma', () => {
    const text = prose()
    text.en.wrong = []
    expect(check(base(), text).join('\n')).toMatch(/en\.wrong vacío/)
    expect(check(base(), text).join('\n')).toMatch(/wrong tiene \d+ párrafos en es y 0 en en/)
  })

  it('sin prosa, o con menos de 400 palabras', () => {
    expect(checkEssay(base(), undefined, targets, options)).toEqual([
      `${sample.slug}: falta la prosa (content/judgment/prose.ts)`,
    ])
    const text = prose()
    text.es = { claim: ['Corta.'], context: ['Corta.'], wrong: ['Corta.'], evidence: ['Corta.'] }
    expect(check(base(), text).join('\n')).toMatch(/es tiene 4 palabras/)
  })

  it('más de 800 palabras', () => {
    const text = prose()
    text.en.context = [...text.en.context, 'word '.repeat(WORDS.max).trim()]
    text.es.context = [...text.es.context, 'palabra']
    expect(proseWords(text.en)).toBeGreaterThan(WORDS.max)
    expect(check(base(), text).join('\n')).toMatch(/en tiene \d+ palabras/)
  })

  it('descripción fuera de rango o con números; título final de más de 60 caracteres', () => {
    const short = { ...base(), description: { ...base().description, es: 'Corta.' } }
    expect(check(short)).toEqual([`${sample.slug}: description.es mide 6 caracteres (12: 110–160)`])
    const numbered = {
      ...base(),
      description: { ...base().description, en: `${base().description.en.slice(0, 120)} 15` },
    }
    expect(check(numbered)).toEqual([`${sample.slug}: description.en tiene números (12)`])
    const long = { ...base(), title: { ...base().title, en: 'A title that is far too long to fit in a search result' } }
    expect(check(long).join('\n')).toMatch(/título final en en mide/)
  })

  it('respaldo que no existe, sección que el caso no tiene o repetido', () => {
    const missing: EssayEntry = { ...base(), backing: [{ type: 'case', slug: 'no-existe' }] }
    expect(check(missing)).toContain(`${sample.slug}: el caso "no-existe" no existe`)
    const adr: EssayEntry = { ...base(), backing: [{ type: 'adr', slug: '9999' }] }
    expect(check(adr)).toContain(`${sample.slug}: el ADR "9999" no existe`)
    const fake = new Map([['caso', { sections: ['context' as const], published: true }]])
    const section: EssayEntry = { ...base(), backing: [{ type: 'case', slug: 'caso', section: 'lessons' }] }
    expect(checkEssay(section, prose(), { ...targets, cases: fake }, options)).toContain(
      `${sample.slug}: el caso "caso" no tiene la sección "lessons"`,
    )
    const twice: EssayEntry = {
      ...base(),
      backing: [
        { type: 'lab', chapter: 'test' },
        { type: 'lab', chapter: 'test' },
      ],
    }
    expect(check(twice)).toContain(`${sample.slug}: respaldo repetido`)
  })

  it('publicado sin respaldo visible (10); con un capítulo del lab sí vale', () => {
    const hidden = new Map([['caso', { sections: ['context' as const], published: false }]])
    const onlyDraft: EssayEntry = { ...base(), publication: 'published', backing: [{ type: 'case', slug: 'caso' }] }
    expect(checkEssay(onlyDraft, prose(), { ...targets, cases: hidden }, options)).toContain(
      `${sample.slug}: está publicado y nada de su respaldo es visible (10)`,
    )
    const lab: EssayEntry = { ...base(), publication: 'published', backing: [{ type: 'lab', chapter: 'test' }] }
    expect(check(lab)).toEqual([])
  })

  it('voz: emojis, rayas y código en línea sin cerrar', () => {
    const text = prose()
    text.es.claim = [...text.es.claim.slice(1), `${text.es.claim[0] ?? ''} — y además 🚀 con \`código`]
    const problems = check(base(), text).join('\n')
    expect(problems).toMatch(/tiene emojis/)
    expect(problems).toMatch(/tiene rayas/)
    expect(problems).toMatch(/código en línea sin cerrar/)
  })

  it('las cuatro partes, en el orden de 02', () => {
    expect(PARTS).toEqual(['claim', 'context', 'wrong', 'evidence'])
  })
})

function empty(): EssayProse {
  return { claim: [], context: [], wrong: [], evidence: [] }
}
