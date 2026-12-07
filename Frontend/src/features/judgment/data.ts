// Blueprint 02 §Engineering Judgment (índice con la tesis de cada ensayo; cada ensayo con la afirmación,
// el contexto, cuándo estaría equivocada y la evidencia que lo respalda, enlazada) y §CTAs (el caso, el
// capítulo o el ADR que lo respalda, y Contactar). 04 §Flujo de datos: solo lo importan los loaders de
// routes/judgment.tsx y routes/essay.tsx, que corren en el build; el cliente recibe únicamente lo que
// devuelven estas funciones, ya resuelto en su idioma. 05 verificación 10: sin la vista previa no hay
// ningún draft, y un respaldo que no es visible (un caso o un ADR `draft`) va como texto, sin su título.
// ADR-0013: los rótulos de estas páginas (content/judgment/copy.ts) viajan en los datos del loader, solo
// en el idioma pedido, y no en el bundle de i18n que cargan todas las páginas.
import { allAdrs } from '../../content/adrs'
import { allEssays } from '../../content/judgment'
import { judgmentCopy } from '../../content/judgment/copy'
import { essayProse } from '../../content/judgment/prose'
import { allProjects } from '../../content/projects'
import { isPublished, visibleOnly } from '../../content/publication'
import type {
  AdrMeta,
  CaseStudyMeta,
  EssayBacking,
  EssayEntry,
  EssayPartId,
  EssayProse,
  Localized,
} from '../../content/schema'
import { caseHref, createT, href, type Locale } from '../../i18n'
import { formatDate } from '../../lib/date'

/** Las cuatro partes de un ensayo, en el orden de 02. */
export const ESSAY_PARTS: readonly EssayPartId[] = ['claim', 'context', 'wrong', 'evidence']

/** Palabras por minuto para el tiempo de lectura (el mismo ritmo que los casos). */
export const WORDS_PER_MINUTE = 200

/** Un respaldo resuelto en el idioma de la página. */
export interface BackingView {
  kind: EssayBacking['type']
  /** Tipo en texto: "Caso de estudio", "Wazuh SOC Lab", "ADR". */
  kindLabel: string
  /** Qué se cita: "Quantum: Seguridad", "Investigación", "ADR-0004: …". Sin título si no es visible. */
  label: string
  /** Etiqueta corta del índice ("Caso Quantum", "Wazuh SOC Lab: Investigación"). */
  tag: string
  /** `null` si el destino no es visible: se muestra como texto y nunca se enlaza (05, verificación 10). */
  href: string | null
  /** Texto del CTA si este respaldo es el principal (02 §CTAs). */
  cta: string
  /** Solo en la vista previa de desarrollo, donde la página del borrador existe. */
  draft: boolean
}

export interface EssayRow {
  slug: string
  title: string
  thesis: string
  href: string
  /** Etiquetas del respaldo, sin repetir. */
  tags: string[]
  draft: boolean
}

/** Rótulos del índice, ya en el idioma de la página. */
export interface JudgmentCopyView {
  list: string
  backedBy: string
}

export interface JudgmentData {
  essays: EssayRow[]
  copy: JudgmentCopyView
}

/** Rótulos de la página del ensayo, ya en el idioma de la página. */
export interface EssayCopyView {
  pillars: string
  updated: string
  reading: string
  backedBy: string
  closing: string
  contact: string
}

export interface EssayData {
  locale: Locale
  slug: string
  draft: boolean
  title: string
  thesis: string
  description: string
  pillars: string[]
  updatedAt: { dateTime: string; text: string }
  readingMinutes: number
  /** El tiempo de lectura en texto ("3 min"). */
  readingTime: string
  parts: Array<{ id: EssayPartId; title: string; paragraphs: string[] }>
  backing: BackingView[]
  /** CTA principal: el primer respaldo enlazable; si ninguno lo es, el índice de ensayos. */
  primary: { href: string; label: string }
  copy: EssayCopyView
}

export interface JudgmentSources {
  essays: readonly EssayEntry[]
  prose: Readonly<Record<string, Localized<EssayProse>>>
  projects: readonly CaseStudyMeta[]
  /** De un ADR solo hacen falta su número, su estado de publicación y su título. */
  adrs: ReadonlyArray<Pick<AdrMeta, 'slug' | 'publication' | 'title'>>
}

const SOURCES: JudgmentSources = { essays: allEssays, prose: essayProse, projects: allProjects, adrs: allAdrs }

interface Options {
  /** SHOW_DRAFTS de src/env.ts: solo en desarrollo, activo por defecto. */
  includeDrafts: boolean
}

export function judgmentData(
  locale: Locale,
  { includeDrafts }: Options,
  sources: JudgmentSources = SOURCES,
): JudgmentData {
  return {
    essays: visibleOnly(sources.essays, includeDrafts).map((entry) => ({
      slug: entry.slug,
      title: entry.title[locale],
      thesis: entry.thesis[locale],
      href: href('essay', locale, { slug: entry.slug }),
      tags: [...new Set(resolveBacking(entry, locale, includeDrafts, sources).map((view) => view.tag))],
      draft: !isPublished(entry),
    })),
    copy: { list: judgmentCopy.list[locale], backedBy: judgmentCopy.backedBy[locale] },
  }
}

export function essayData(
  locale: Locale,
  slug: string | undefined,
  { includeDrafts }: Options,
  sources: JudgmentSources = SOURCES,
): EssayData | null {
  const entry = visibleOnly(sources.essays, includeDrafts).find((candidate) => candidate.slug === slug)
  const prose = entry ? sources.prose[entry.slug]?.[locale] : undefined
  if (!entry || !prose) return null
  const t = createT(locale)
  const copy = judgmentCopy
  const backing = resolveBacking(entry, locale, includeDrafts, sources)
  const linked = backing.find((view): view is BackingView & { href: string } => view.href !== null)
  const words = countWords(ESSAY_PARTS.flatMap((part) => prose[part]).join(' '))
  const readingMinutes = Math.max(1, Math.round(words / WORDS_PER_MINUTE))

  return {
    locale,
    slug: entry.slug,
    draft: !isPublished(entry),
    title: entry.title[locale],
    thesis: entry.thesis[locale],
    description: entry.description[locale],
    pillars: entry.pillars.map((pillar) => t(`pillars.${pillar}`)),
    updatedAt: { dateTime: entry.updatedAt, text: formatDate(entry.updatedAt, locale) },
    readingMinutes,
    readingTime: fill(copy.readingTime[locale], { minutes: readingMinutes }),
    parts: ESSAY_PARTS.map((id) => ({ id, title: copy.parts[id][locale], paragraphs: prose[id] })),
    backing,
    primary: linked
      ? { href: linked.href, label: linked.cta }
      : { href: href('judgment', locale), label: copy.cta.all[locale] },
    copy: {
      pillars: copy.meta.pillars[locale],
      updated: copy.meta.updated[locale],
      reading: copy.meta.reading[locale],
      backedBy: copy.backedBy[locale],
      closing: copy.closing[locale],
      contact: copy.cta.contact[locale],
    },
  }
}

/** Palabras de un texto (letras o números; "CI/CD" y "4.14.7" cuentan como una). */
export function countWords(text: string): number {
  return text.match(/[\p{L}\p{N}]+(?:[./'’-][\p{L}\p{N}]+)*/gu)?.length ?? 0
}

/** Reemplaza los `{marcadores}` de un rótulo de copy.ts; uno sin valor queda tal cual. */
export function fill(template: string, params: Readonly<Record<string, string | number>>): string {
  return template.replace(/\{(\w+)\}/g, (match, name: string) => String(params[name] ?? match))
}

/**
 * Cada respaldo, en el orden de meta.ts. Un caso o un ADR que no es visible queda sin título ni enlace
 * (su título es un texto de draft que no puede llegar al build); varios respaldos ocultos del mismo
 * caso se muestran una sola vez.
 */
function resolveBacking(
  entry: EssayEntry,
  locale: Locale,
  includeDrafts: boolean,
  sources: JudgmentSources,
): BackingView[] {
  const t = createT(locale)
  const copy = judgmentCopy
  const cases = visibleOnly(sources.projects, includeDrafts)
  const adrs = visibleOnly(sources.adrs, includeDrafts)
  const views = entry.backing.map((ref): BackingView => {
    switch (ref.type) {
      case 'case': {
        const kindLabel = copy.backing.case[locale]
        const target = cases.find((candidate) => candidate.slug === ref.slug)
        if (!target)
          return hidden('case', kindLabel, copy.tags.caseUnpublished[locale], copy.backing.unpublished[locale])
        const title = target.title[locale]
        return {
          kind: 'case',
          kindLabel,
          label: ref.section ? `${title}: ${t(`caseStudy.sections.${ref.section}`)}` : title,
          tag: fill(copy.tags.case[locale], { title }),
          href: `${caseHref(locale, target)}${ref.section ? `#${ref.section}` : ''}`,
          cta: fill(copy.cta.case[locale], { title }),
          draft: !isPublished(target),
        }
      }
      case 'lab': {
        const chapter = copy.labChapters[ref.chapter][locale]
        return {
          kind: 'lab',
          kindLabel: copy.backing.lab[locale],
          label: chapter,
          tag: fill(copy.tags.lab[locale], { chapter }),
          href: `${href('securityLab', locale)}#${ref.chapter}`,
          cta: copy.cta.lab[locale],
          draft: false,
        }
      }
      case 'adr': {
        const number = fill(copy.tags.adr[locale], { number: ref.slug })
        const target = adrs.find((candidate) => candidate.slug === ref.slug)
        if (!target) return hidden('adr', copy.backing.adr[locale], number, number)
        return {
          kind: 'adr',
          kindLabel: copy.backing.adr[locale],
          label: `${number}: ${target.title[locale]}`,
          tag: number,
          href: href('adr', locale, { slug: ref.slug }),
          cta: fill(copy.cta.adr[locale], { number: ref.slug }),
          draft: !isPublished(target),
        }
      }
    }
  })
  // Los ocultos repetidos (dos secciones del mismo caso en borrador) dirían lo mismo dos veces.
  return views.filter(
    (view, index) =>
      view.href !== null ||
      views.findIndex((other) => other.href === null && other.kind === view.kind && other.label === view.label) ===
        index,
  )
}

function hidden(kind: EssayBacking['type'], kindLabel: string, tag: string, label: string): BackingView {
  return { kind, kindLabel, label, tag, href: null, cta: '', draft: false }
}
