// Blueprint 08 §7 (hub /security/ y el lab por capítulos), 02 §Navegación (desde el 2026-10-19, Cyber
// Ops primero y el lab como el laboratorio real detrás) y 04 §Flujo de datos: solo lo importan los
// loaders de routes/security.tsx y routes/security-lab.tsx, que corren en el build. El cliente recibe
// únicamente lo que devuelven estas funciones, ya resuelto en su idioma. 05 verificación 10: sin la
// vista previa no hay ningún draft, y los enlaces solo apuntan a lo visible.
import type { DiagramGraph } from '../../components/diagram/Diagram'
import { allEssays } from '../../content/judgment'
import { labChapters } from '../../content/lab/chapters'
import {
  labPageCopy,
  securityHubCopy,
  securityHubNext,
  type LabPageCopy,
  type SecurityHubCopy,
} from '../../content/lab/copy'
import { labDiagrams } from '../../content/lab/diagrams'
import { labFigures, type LabFigure } from '../../content/lab/figures'
import { labMeta } from '../../content/lab/meta'
import { labNext, labUseCases } from '../../content/lab/use-cases'
import { allProjects } from '../../content/projects'
import { isPublished, visibleOnly } from '../../content/publication'
import type {
  ArchitectureGraph,
  CaseStudyMeta,
  EssayEntry,
  LabChapter,
  LabChapterAnchor,
  LabChapterStatus,
  LabClassification,
  LabEvidence,
  LabMeta,
  LabUseCase,
  Localized,
  PlannedLabUseCase,
} from '../../content/schema'
import { caseHref, createT, href, type Locale } from '../../i18n'
import { formatMonthPeriod } from '../../lib/date'

/** Un texto por idioma ya resuelto: la misma forma con `string` en cada hoja. */
type Resolved<T> = T extends Localized ? string : { [K in keyof T]: Resolved<T[K]> }

const isLocalized = (value: unknown): value is Localized =>
  typeof value === 'object' && value !== null && typeof (value as Partial<Localized>).es === 'string'

/** Resuelve en un idioma un árbol de textos `Localized` (los rótulos de copy.ts). */
function resolve<T>(tree: T, locale: Locale): Resolved<T> {
  if (isLocalized(tree)) return tree[locale] as Resolved<T>
  if (Array.isArray(tree)) return tree.map((item: unknown) => resolve(item, locale)) as unknown as Resolved<T>
  if (typeof tree !== 'object' || tree === null) return tree as Resolved<T>
  return Object.fromEntries(
    Object.entries(tree).map(([key, value]: [string, unknown]) => [key, resolve(value, locale)]),
  ) as Resolved<T>
}

// ---------------------------------------------------------------------------------------------
// Página del lab

export type LabCopyView = Resolved<LabPageCopy>

interface EvidenceViewBase {
  id: string
  caption: string
  source: string
  classification: LabClassification
}

export type EvidenceView =
  | (EvidenceViewBase & {
      kind: 'figure'
      src: string
      srcSet: string
      width: number
      height: number
      alt: string
      redactions: string[]
    })
  | (EvidenceViewBase & { kind: 'diagram'; graph: DiagramGraph; note: string })
  | (EvidenceViewBase & { kind: 'code'; label: string; code: string; verbatim: boolean })
  | (EvidenceViewBase & { kind: 'table'; table: TableView })

export interface TableView {
  title: string
  columns: string[]
  rows: Array<{
    cells: string[]
    status: Exclude<LabChapterStatus, 'in-progress'> | null
    anchor: LabChapterAnchor | null
  }>
  statusColumn: number | null
}

export interface ChapterView {
  id: LabChapterAnchor
  number: number
  title: string
  status: LabChapterStatus
  body: string[]
  points: Array<{ title: string; text: string }>
  evidence: EvidenceView[]
  limits: string[]
  /** El capítulo siguiente, para el enlace del final; `null` en el último. */
  next: { id: LabChapterAnchor; title: string } | null
}

interface UseCaseFieldsView {
  id: string
  name: string
  objective: string
  telemetry: string
  logic: string
  analyst: string
  response: string
}

export interface UseCaseView extends UseCaseFieldsView {
  existence: 'real'
  status: string
  evidence: string
  chapters: Array<{ id: LabChapterAnchor; title: string }>
}

export interface PlannedUseCaseView extends UseCaseFieldsView {
  existence: 'planned'
  evidence: string
}

export interface LabPageData {
  title: string
  lede: string
  attribution: string
  facts: Array<{ term: string; detail: string }>
  period: { dateTime: string; text: string }
  existence: LabMeta['existence']
  confidentiality: LabMeta['confidentiality']
  summary: string[]
  scope: { executed: string[]; methodologyOnly: string[]; notDone: string[] }
  useCases: UseCaseView[]
  chapters: ChapterView[]
  next: { intro: string; useCases: PlannedUseCaseView[]; items: string[] }
  copy: LabCopyView
}

export interface LabSources {
  meta: LabMeta
  chapters: readonly LabChapter[]
  useCases: readonly LabUseCase[]
  next: { intro: Localized; useCases: readonly PlannedLabUseCase[]; items: ReadonlyArray<{ text: Localized }> }
  diagrams: readonly ArchitectureGraph[]
  figures: readonly LabFigure[]
}

const LAB: LabSources = {
  meta: labMeta,
  chapters: labChapters,
  useCases: labUseCases,
  next: labNext,
  diagrams: labDiagrams,
  figures: labFigures,
}

function periodText(period: LabMeta['period'], locale: Locale): string {
  const text = formatMonthPeriod(period.start, period.end, locale)
  return `${text.charAt(0).toLocaleUpperCase(locale)}${text.slice(1)}`
}

function diagramGraph(graph: ArchitectureGraph, locale: Locale): DiagramGraph {
  const t = createT(locale)
  return {
    id: graph.id,
    title: graph.title[locale],
    description: graph.description[locale],
    nodes: graph.nodes.map((node) => ({
      id: node.id,
      label: node.label[locale],
      kind: node.kind,
      kindLabel: t(`diagram.kinds.${node.kind}`),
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

function evidenceView(item: LabEvidence, locale: Locale, diagrams: readonly ArchitectureGraph[]): EvidenceView {
  const base = {
    id: item.id,
    caption: item.caption[locale],
    source: item.source[locale],
    classification: item.classification,
  }
  switch (item.kind) {
    case 'diagram': {
      const graph = diagrams.find((candidate) => candidate.id === item.diagram)
      // Lo impide lab.test.ts; aquí falla en voz alta, en el build.
      if (!graph) throw new Error(`La evidencia "${item.id}" pide el diagrama "${item.diagram}", que no existe`)
      return { ...base, kind: 'diagram', graph: diagramGraph(graph, locale), note: item.note[locale] }
    }
    case 'code':
      return { ...base, kind: 'code', label: item.label[locale], code: item.code, verbatim: item.verbatim }
    case 'table':
      return {
        ...base,
        kind: 'table',
        table: {
          title: item.table.title[locale],
          columns: item.table.columns[locale],
          rows: item.table.rows.map((row) => ({
            cells: row.cells[locale],
            status: row.status ?? null,
            anchor: row.anchor ?? null,
          })),
          statusColumn: item.table.statusColumn ?? null,
        },
      }
  }
}

function figureView(figure: LabFigure, locale: Locale): EvidenceView {
  return {
    kind: 'figure',
    id: figure.id,
    src: figure.src,
    srcSet: figure.srcSet,
    width: figure.width,
    height: figure.height,
    alt: figure.alt[locale],
    caption: figure.caption[locale],
    source: figure.source[locale],
    redactions: figure.redactions[locale],
    classification: { existence: 'real', confidentiality: figure.confidentiality },
  }
}

export function labPageData(locale: Locale, sources: LabSources = LAB): LabPageData {
  const { meta, chapters } = sources
  const titleOf = (id: LabChapterAnchor) => chapters.find((chapter) => chapter.id === id)?.title[locale] ?? id
  const field = (item: LabUseCase | PlannedLabUseCase): UseCaseFieldsView => ({
    id: item.id,
    name: item.name[locale],
    objective: item.objective[locale],
    telemetry: item.telemetry[locale],
    logic: item.logic[locale],
    analyst: item.analyst[locale],
    response: item.response[locale],
  })

  return {
    title: meta.title[locale],
    lede: meta.lede[locale],
    attribution: meta.attribution[locale],
    facts: meta.facts.map((fact) => ({ term: fact.term[locale], detail: fact.detail[locale] })),
    period: { dateTime: meta.period.start, text: periodText(meta.period, locale) },
    existence: meta.existence,
    confidentiality: meta.confidentiality,
    summary: meta.summary[locale],
    scope: {
      executed: meta.scope.executed[locale],
      methodologyOnly: meta.scope.methodologyOnly[locale],
      notDone: meta.scope.notDone[locale],
    },
    useCases: sources.useCases.map((item) => ({
      ...field(item),
      existence: item.existence,
      status: item.status[locale],
      evidence: item.evidence.text[locale],
      chapters: item.evidence.chapters.map((id) => ({ id, title: titleOf(id) })),
    })),
    chapters: chapters.map((chapter, i) => {
      const own = chapter.evidence.map((item) => evidenceView(item, locale, sources.diagrams))
      const figures = sources.figures
        .filter((figure) => figure.chapter === chapter.id)
        .map((figure) => figureView(figure, locale))
      const at = Math.min(chapter.figuresAt ?? 0, own.length)
      const next = chapters[i + 1]
      return {
        id: chapter.id,
        number: i + 1,
        title: chapter.title[locale],
        status: chapter.status,
        body: chapter.body[locale],
        points: chapter.points?.[locale] ?? [],
        evidence: [...own.slice(0, at), ...figures, ...own.slice(at)],
        limits: chapter.limits[locale],
        next: next ? { id: next.id, title: next.title[locale] } : null,
      }
    }),
    next: {
      intro: sources.next.intro[locale],
      useCases: sources.next.useCases.map((item) => ({
        ...field(item),
        existence: item.existence,
        evidence: item.evidence[locale],
      })),
      items: sources.next.items.map((item) => item.text[locale]),
    },
    copy: resolve(labPageCopy, locale),
  }
}

// ---------------------------------------------------------------------------------------------
// Hub /security/

export type SecurityHubCopyView = Resolved<SecurityHubCopy>

export interface HubLink {
  slug: string
  title: string
  href: string
  /** Solo en la vista previa de desarrollo, donde la página del borrador existe. */
  draft: boolean
}

export interface SecurityHubData {
  lab: {
    title: string
    line: string
    scope: string
    href: string
    existence: LabMeta['existence']
    confidentiality: LabMeta['confidentiality']
  }
  cases: HubLink[]
  essays: Array<HubLink & { thesis: string }>
  next: string[]
  copy: SecurityHubCopyView
}

export interface HubSources {
  projects: readonly CaseStudyMeta[]
  essays: readonly EssayEntry[]
}

const HUB: HubSources = { projects: allProjects, essays: allEssays }

interface Options {
  /** SHOW_DRAFTS de src/env.ts: solo en desarrollo, activo por defecto. */
  includeDrafts: boolean
}

export function securityHubData(
  locale: Locale,
  { includeDrafts }: Options,
  sources: HubSources = HUB,
): SecurityHubData {
  const copy = resolve(securityHubCopy, locale)
  return {
    lab: {
      title: labMeta.title[locale],
      line: copy.lab.line,
      scope: labMeta.scopeLine[locale],
      href: href('securityLab', locale),
      existence: labMeta.existence,
      confidentiality: labMeta.confidentiality,
    },
    // Solo los casos visibles que tienen sección de seguridad; un draft, solo en la vista previa.
    cases: visibleOnly(sources.projects, includeDrafts)
      .filter((entry) => entry.sections.includes('security'))
      .map((entry) => ({
        slug: entry.slug,
        title: copy.cases.section.replace('{title}', entry.title[locale]),
        href: `${caseHref(locale, entry)}#security`,
        draft: !isPublished(entry),
      })),
    // Los ensayos que respalda el lab (08 §9).
    essays: visibleOnly(sources.essays, includeDrafts)
      .filter((entry) => entry.backing.some((ref) => ref.type === 'lab'))
      .map((entry) => ({
        slug: entry.slug,
        title: entry.title[locale],
        thesis: entry.thesis[locale],
        href: href('essay', locale, { slug: entry.slug }),
        draft: !isPublished(entry),
      })),
    next: securityHubNext.map((item) => item.text[locale]),
    copy,
  }
}
