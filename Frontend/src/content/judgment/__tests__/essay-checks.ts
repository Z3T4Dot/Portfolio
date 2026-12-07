// Blueprint 02 §Engineering Judgment (formato fijo de cuatro partes; 400–800 palabras), 10 §Ensayos (un
// ensayo solo se publica si un caso, un capítulo del lab o un ADR lo respalda), 12 (título final de 60
// caracteres o menos; descripción de 110–160 sin números), 05 §Voz y honestidad y 05 verificación 7
// (las referencias apuntan a entidades que existen). Funciones puras: essays.test.ts las corre sobre el
// contenido real y sobre datos rotos (11, principio 1).
import { DESCRIPTION_LENGTH, emptyLocalized, isIsoDate } from '../../__tests__/integrity'
import type { CaseSectionId, EssayEntry, EssayPartId, EssayProse, Locale, Localized } from '../../schema'

export const LOCALES: readonly Locale[] = ['es', 'en']
export const PARTS: readonly EssayPartId[] = ['claim', 'context', 'wrong', 'evidence']

/** 02: cada ensayo mide 400–800 palabras por idioma (solo la prosa de las cuatro partes). */
export const WORDS = { min: 400, max: 800 } as const

/** 12: el título final (`{título} | Cesar Acosta`) mide 60 caracteres o menos. */
export const FINAL_TITLE_MAX = 60

/** 02: la tesis va en una línea; en el índice y en Home se lee de un vistazo. */
export const THESIS_MAX = 160

/** Palabras de un texto: la misma cuenta que el tiempo de lectura de los casos. */
export function countWords(text: string): number {
  return text.match(/[\p{L}\p{N}]+(?:[./'’-][\p{L}\p{N}]+)*/gu)?.length ?? 0
}

export function proseWords(prose: EssayProse): number {
  return countWords(PARTS.flatMap((part) => prose[part]).join(' '))
}

/** Lo que el ensayo puede citar: casos (con sus secciones) y ADRs que existen, y cuáles están publicados. */
export interface EssayTargets {
  cases: ReadonlyMap<string, { sections: readonly CaseSectionId[]; published: boolean }>
  adrs: ReadonlyMap<string, { published: boolean }>
}

export interface EssayCheckOptions {
  /** Nombre del sitio, para medir el título final de 12. */
  siteName: string
}

/** Problemas de un ensayo; vacío si cumple todo. */
export function checkEssay(
  entry: EssayEntry,
  prose: Localized<EssayProse> | undefined,
  targets: EssayTargets,
  { siteName }: EssayCheckOptions,
): string[] {
  const at = entry.slug
  const problems: string[] = emptyLocalized(entry).map((path) => `${at}: ${path} vacío`)

  for (const locale of LOCALES) {
    const finalTitle = `${entry.title[locale]} | ${siteName}`
    if (finalTitle.length > FINAL_TITLE_MAX)
      problems.push(
        `${at}: el título final en ${locale} mide ${String(finalTitle.length)} (12: máx. ${String(FINAL_TITLE_MAX)})`,
      )
    const thesis = entry.thesis[locale]
    if (thesis.includes('\n') || thesis.length > THESIS_MAX)
      problems.push(`${at}: la tesis en ${locale} no cabe en una línea (02: máx. ${String(THESIS_MAX)} caracteres)`)
    const description = entry.description[locale]
    if (description.length < DESCRIPTION_LENGTH.min || description.length > DESCRIPTION_LENGTH.max)
      problems.push(`${at}: description.${locale} mide ${String(description.length)} caracteres (12: 110–160)`)
    if (/\d/.test(description)) problems.push(`${at}: description.${locale} tiene números (12)`)
  }

  if (!isIsoDate(entry.updatedAt)) problems.push(`${at}: updatedAt no es una fecha válida (${entry.updatedAt})`)
  if (entry.pillars.length === 0) problems.push(`${at}: sin pilares`)
  if (new Set(entry.pillars).size !== entry.pillars.length) problems.push(`${at}: pilares repetidos`)

  problems.push(...checkBacking(entry, targets), ...checkProse(at, prose))
  return problems
}

function checkBacking(entry: EssayEntry, targets: EssayTargets): string[] {
  const at = entry.slug
  const problems: string[] = []
  const keys = entry.backing.map((ref) => JSON.stringify(ref))
  if (new Set(keys).size !== keys.length) problems.push(`${at}: respaldo repetido`)

  let visible = 0
  for (const ref of entry.backing) {
    switch (ref.type) {
      case 'case': {
        const target = targets.cases.get(ref.slug)
        if (!target) problems.push(`${at}: el caso "${ref.slug}" no existe`)
        else if (ref.section && !target.sections.includes(ref.section))
          problems.push(`${at}: el caso "${ref.slug}" no tiene la sección "${ref.section}"`)
        if (target?.published) visible++
        break
      }
      case 'adr': {
        const target = targets.adrs.get(ref.slug)
        if (!target) problems.push(`${at}: el ADR "${ref.slug}" no existe`)
        if (target?.published) visible++
        break
      }
      case 'lab':
        // El Wazuh SOC Lab es una página fija: sus capítulos siempre se publican (08 §7.3).
        visible++
        break
    }
  }
  // 10: "un ensayo solo se publica si un caso, un capítulo del lab o un ADR lo respalda". Respaldo que
  // nadie puede abrir no cuenta.
  if (entry.publication === 'published' && visible === 0)
    problems.push(`${at}: está publicado y nada de su respaldo es visible (10)`)
  return problems
}

function checkProse(at: string, prose: Localized<EssayProse> | undefined): string[] {
  if (!prose) return [`${at}: falta la prosa (content/judgment/prose.ts)`]
  const problems: string[] = []
  for (const locale of LOCALES) {
    for (const part of PARTS) {
      const paragraphs = prose[locale][part]
      if (paragraphs.length === 0 || paragraphs.some((text) => text.trim() === ''))
        problems.push(`${at}: ${locale}.${part} vacío`)
      for (const text of paragraphs) problems.push(...voiceProblems(`${at}: ${locale}.${part}`, text))
    }
    const words = proseWords(prose[locale])
    if (words < WORDS.min || words > WORDS.max)
      problems.push(`${at}: ${locale} tiene ${String(words)} palabras (02: ${String(WORDS.min)}–${String(WORDS.max)})`)
  }
  // Paridad: los dos idiomas dicen lo mismo con la misma estructura (05 §Voz y honestidad).
  for (const part of PARTS) {
    const es = prose.es[part].length
    const en = prose.en[part].length
    if (es !== en) problems.push(`${at}: ${part} tiene ${String(es)} párrafos en es y ${String(en)} en en`)
  }
  return problems
}

/** 05 §Voz y honestidad y 03: sin emojis ni rayas largas encadenadas; el código en línea, bien cerrado. */
function voiceProblems(at: string, text: string): string[] {
  const problems: string[] = []
  if (/\p{Extended_Pictographic}/u.test(text)) problems.push(`${at}: tiene emojis`)
  if (/[—–]/.test(text)) problems.push(`${at}: tiene rayas (— o –); usa puntos, comas o dos puntos`)
  if ((text.match(/`/g)?.length ?? 0) % 2 !== 0) problems.push(`${at}: código en línea sin cerrar`)
  return problems
}

/** Todo el texto propio de un ensayo, en ambos idiomas: lo que su página publicaría. */
export function essayTexts(entry: EssayEntry, prose: Localized<EssayProse> | undefined): string[] {
  return LOCALES.flatMap((locale) => [
    entry.title[locale],
    entry.thesis[locale],
    entry.description[locale],
    ...(prose ? PARTS.flatMap((part) => prose[locale][part]) : []),
  ])
}
