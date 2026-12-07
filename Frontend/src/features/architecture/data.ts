// Blueprint 02 §Architecture (este sitio) y §Sitemap V1 (/:lang/architecture/decisions/:id), 10 §Formato,
// 11 §10 (evidencia: fuente visible, aviso si tiene más de 180 días), 04 §Flujo de datos (el loader
// obtiene la entidad por lang y slug; 404 si no existe) y 05 verificación 10 (un draft solo existe en la
// vista previa de desarrollo).
//
// Solo lo importan los loaders de routes/architecture.tsx y routes/adr.tsx, que corren en el build
// (prerender) o en el servidor de desarrollo. El cliente recibe únicamente lo que devuelven estas
// funciones, ya resuelto en su idioma: la prosa y los títulos de un draft nunca viajan en producción.
import { allAdrs } from '../../content/adrs'
import { adrProse } from '../../content/adrs/prose'
import { architectureCopy, type ArchitectureCopy } from '../../content/architecture/copy'
import { systemDiagram } from '../../content/architecture/diagrams'
import { architecturePage } from '../../content/architecture/page'
import { qualityEvidence, repositoryCounts } from '../../content/architecture/quality'
import { isPending } from '../../content/pending'
import { isPublished, visibleOnly } from '../../content/publication'
import type {
  AdrMeta,
  AdrProse,
  AdrStatus,
  ArchitectureGraph,
  ArchitecturePageCopy,
  DiagramNodeKind,
  Localized,
  MetricSource,
  OrPending,
  QualityMetric,
  RepositoryCount,
} from '../../content/schema'
import { createT, href, type Locale } from '../../i18n'
import { formatDate } from '../../lib/date'

/** Un árbol de textos `Localized` resuelto en un idioma. */
type Resolved<T> = T extends Localized ? string : { [K in keyof T]: Resolved<T[K]> }

/** Rótulos de /architecture/, ya en el idioma de la página (llegan por el loader, no por i18n). */
export type ArchitectureCopyView = Resolved<Omit<ArchitectureCopy, 'adr'>>

/** Rótulos de la página de un ADR y de su estado. */
export type AdrCopyView = Resolved<Pick<ArchitectureCopy, 'adr' | 'status' | 'supersededBy'>>

/** Las etiquetas de estado que usa AdrStatusTag en las dos páginas. */
export type AdrStatusLabels = Pick<AdrCopyView, 'status' | 'supersededBy'>

export interface DateView {
  dateTime: string
  text: string
}

export interface DiagramView {
  id: string
  title: string
  description: string
  nodes: Array<{ id: string; label: string; kind: DiagramNodeKind; description: string; controls?: string[] }>
  edges: Array<{ from: string; to: string; label?: string }>
  boundaries: Array<{ id: string; label: string; nodes: string[] }>
  grid: Array<Array<string | null>>
  vertical?: string[]
}

export interface AdrRow {
  slug: string
  /** "0001": el número visible, igual al slug. */
  number: string
  title: string
  href: string
  status: AdrStatus
  date: DateView
  /** Solo en la vista previa de desarrollo (SHOW_DRAFTS). */
  draft: boolean
}

export interface MetricView {
  id: string
  value: string
  label: string
  kind: MetricSource['type']
  /** Fuente en una frase, ya en el idioma de la página. */
  source: string
  /** 11 §10: la medición tiene más de 180 días. */
  stale: boolean
}

export interface ArchitectureData {
  locale: Locale
  copy: ArchitectureCopyView
  lede: string
  system: string[]
  diagram: DiagramView
  decisionsIntro: string
  decisions: AdrRow[]
  evidence: MetricView[]
  counts: MetricView[]
  checks: { intro: string[]; items: Array<{ command: string; catches: string }> }
  /** "Lo que viene": solo PLANEADO (00). */
  next: string[]
  repository: { url: OrPending<string>; text: string }
}

export interface AdrData {
  locale: Locale
  copy: AdrCopyView
  slug: string
  number: string
  /** Solo en la vista previa de desarrollo (SHOW_DRAFTS). */
  draft: boolean
  title: string
  description: string
  status: AdrStatus
  /** Con status 'superseded': el ADR que lo reemplaza; `href` es null si ese ADR no es visible. */
  supersededBy: { number: string; href: string | null } | null
  date: DateView
  updatedAt: DateView
  prose: Omit<AdrProse, 'changes'> & { changes: Array<{ date: DateView; text: string }> }
  related: {
    adrs: Array<{ number: string; title: string; href: string }>
    /** `href` al archivo en el repositorio, o null mientras el repositorio no esté confirmado. */
    docs: Array<{ path: string; label: string; href: string | null }>
  }
  /** Siguiente ADR visible (02: el siguiente paso lógico); null si es el último. */
  next: { number: string; title: string; href: string } | null
}

export interface ArchitectureSources {
  copy: ArchitectureCopy
  adrs: readonly AdrMeta[]
  prose: Readonly<Record<string, Localized<AdrProse>>>
  page: ArchitecturePageCopy
  diagram: ArchitectureGraph
  evidence: readonly QualityMetric[]
  counts: readonly RepositoryCount[]
}

const SOURCES: ArchitectureSources = {
  copy: architectureCopy,
  adrs: allAdrs,
  prose: adrProse,
  page: architecturePage,
  diagram: systemDiagram,
  evidence: qualityEvidence,
  counts: repositoryCounts,
}

interface Options {
  /** SHOW_DRAFTS de src/env.ts: solo en desarrollo, activo por defecto. */
  includeDrafts: boolean
  /** Fecha de hoy ('YYYY-MM-DD') para el aviso de antigüedad; por defecto, la del build. */
  today?: string
}

/** 11 §10: si el snapshot tiene más de 180 días, se muestra un aviso de antigüedad. */
export const STALE_AFTER_DAYS = 180

const DAY_MS = 24 * 60 * 60 * 1000

const dateView = (iso: string, locale: Locale): DateView => ({ dateTime: iso, text: formatDate(iso, locale) })

export function architectureData(
  locale: Locale,
  { includeDrafts, today = new Date().toISOString().slice(0, 10) }: Options,
  sources: ArchitectureSources = SOURCES,
): ArchitectureData {
  const { page } = sources
  const { status, supersededBy, page: labels } = sources.copy
  return {
    locale,
    copy: resolve({ status, supersededBy, page: labels }, locale),
    lede: page.lede[locale],
    system: page.system[locale],
    diagram: diagramView(sources.diagram, locale),
    decisionsIntro: page.decisions[locale],
    decisions: visibleOnly(sources.adrs, includeDrafts).map((adr) => ({
      slug: adr.slug,
      number: adr.slug,
      title: adr.title[locale],
      href: href('adr', locale, { slug: adr.slug }),
      status: adr.status,
      date: dateView(adr.date, locale),
      draft: !isPublished(adr),
    })),
    evidence: sources.evidence.map((metric) => metricView(metric, locale, today)),
    counts: sources.counts.map((metric) => metricView(metric, locale, today)),
    checks: {
      intro: page.checks.intro[locale],
      items: page.checks.items.map((item) => ({ command: item.command, catches: item.catches[locale] })),
    },
    next: page.next.map((item) => item.text[locale]),
    repository: { url: page.repository.url, text: page.repository.text[locale] },
  }
}

export function adrData(
  locale: Locale,
  slug: string | undefined,
  { includeDrafts }: Pick<Options, 'includeDrafts'>,
  sources: ArchitectureSources = SOURCES,
): AdrData | null {
  const visible = visibleOnly(sources.adrs, includeDrafts)
  const position = visible.findIndex((adr) => adr.slug === slug)
  const adr = visible[position]
  const prose = adr ? sources.prose[adr.slug]?.[locale] : undefined
  if (!adr || !prose) return null
  const following = visible[position + 1]
  const visibleSlugs = new Set(visible.map((entry) => entry.slug))
  const repository = sources.page.repository.url

  const { adr: adrLabels, status, supersededBy } = sources.copy
  return {
    locale,
    copy: resolve({ adr: adrLabels, status, supersededBy }, locale),
    slug: adr.slug,
    number: adr.slug,
    draft: !isPublished(adr),
    title: adr.title[locale],
    description: adr.description[locale],
    status: adr.status,
    supersededBy: adr.supersededBy
      ? {
          number: adr.supersededBy,
          href: visibleSlugs.has(adr.supersededBy) ? href('adr', locale, { slug: adr.supersededBy }) : null,
        }
      : null,
    date: dateView(adr.date, locale),
    updatedAt: dateView(adr.updatedAt, locale),
    prose: { ...prose, changes: prose.changes.map((change) => ({ ...change, date: dateView(change.date, locale) })) },
    related: {
      // Solo los visibles: el título de un draft no puede viajar en producción (05, verificación 10).
      adrs: (adr.related?.adrs ?? []).flatMap((related) => {
        const target = visible.find((entry) => entry.slug === related)
        return target
          ? [{ number: target.slug, title: target.title[locale], href: href('adr', locale, { slug: target.slug }) }]
          : []
      }),
      docs: (adr.related?.docs ?? []).map((doc) => ({
        path: doc.path,
        label: doc.label[locale],
        href: isPending(repository) ? null : `${repository.replace(/\/+$/, '')}/blob/main/${doc.path}`,
      })),
    },
    next: following
      ? {
          number: following.slug,
          title: following.title[locale],
          href: href('adr', locale, { slug: following.slug }),
        }
      : null,
  }
}

function metricView(metric: QualityMetric | RepositoryCount, locale: Locale, today: string): MetricView {
  const t = createT(locale)
  const { source } = metric
  const [sentence, date] =
    source.type === 'measured'
      ? [t('caseStudy.metric.measured', { tool: source.tool, date: formatDate(source.date, locale) }), source.date]
      : [t('caseStudy.metric.repository', { date: formatDate(source.countedAt, locale) }), source.countedAt]
  const detail = source.type === 'measured' ? source.method[locale] : source.how[locale]
  return {
    id: metric.id,
    value: metric.value,
    label: metric.label[locale],
    kind: source.type,
    source: `${sentence} ${detail}`,
    stale: daysBetween(date, today) > STALE_AFTER_DAYS,
  }
}

const isLocalized = (value: unknown): value is Localized =>
  typeof value === 'object' && value !== null && typeof (value as Partial<Localized>).es === 'string'

/** Resuelve en un idioma un árbol de textos `Localized` (los rótulos de content/architecture/copy.ts). */
function resolve<T>(tree: T, locale: Locale): Resolved<T> {
  if (isLocalized(tree)) return tree[locale] as Resolved<T>
  if (typeof tree !== 'object' || tree === null) return tree as Resolved<T>
  return Object.fromEntries(
    Object.entries(tree).map(([key, value]: [string, unknown]) => [key, resolve(value, locale)]),
  ) as Resolved<T>
}

/** Días entre dos fechas 'YYYY-MM-DD' (b − a), en UTC. */
export function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / DAY_MS)
}

function diagramView(graph: ArchitectureGraph, locale: Locale): DiagramView {
  return {
    id: graph.id,
    title: graph.title[locale],
    description: graph.description[locale],
    nodes: graph.nodes.map((node) => ({
      id: node.id,
      label: node.label[locale],
      kind: node.kind,
      description: node.description[locale],
      ...(node.controls ? { controls: node.controls[locale] } : {}),
    })),
    edges: graph.edges.map((edge) => ({
      from: edge.from,
      to: edge.to,
      ...(edge.label ? { label: edge.label[locale] } : {}),
    })),
    boundaries: (graph.boundaries ?? []).map((boundary) => ({
      id: boundary.id,
      label: boundary.label[locale],
      nodes: boundary.nodes,
    })),
    grid: graph.layout.grid,
    ...(graph.layout.vertical ? { vertical: graph.layout.vertical } : {}),
  }
}
