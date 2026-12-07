// Blueprint 02 §Home (bloque 2: trabajo seleccionado; 3: "Cómo pienso"; 5: timeline compacto), 04
// §Flujo de datos (el loader obtiene el contenido; el componente lo compone) y 05 verificación 10.
// Dirección visual M1 Cianotipo: la Home es un juego de hojas de plano. El primer caso visible se abre
// en sus propias hojas (planta, criterio y modos de falla) y la trayectoria se dibuja a escala.
//
// Solo lo importa el loader de routes/home.tsx, que corre en el build (prerender) o en el servidor
// de desarrollo. Los índices completos, con sus `draft`, nunca viajan al cliente: el cliente recibe
// únicamente lo que devuelve homeData, y en producción eso nunca incluye un draft.
import { aboutMeta } from '../../content/about/meta'
import { homeCopy } from '../../content/home/copy'
import { allEssays } from '../../content/judgment'
import { allProjects, projectDiagrams } from '../../content/projects'
import { isPublished, visibleOnly } from '../../content/publication'
import type {
  ArchitectureGraph,
  CaseDecision,
  CaseStudyMeta,
  Confidentiality,
  DiagramNodeKind,
  EducationMeta,
  EssayMeta,
  Existence,
  HomeCopy,
  Localized,
  MetricSource,
  ProjectKind,
  RepeatAnswer,
  TimelineStage,
} from '../../content/schema'
import { caseHref, createT, type Locale } from '../../i18n'
import { formatDate, formatMonthPeriod, formatStagePeriod } from '../../lib/date'
import { SHEET_IDS } from './ids'

/** 02: tres entradas en Home (Quantum, KeepMe y el Wazuh SOC Lab, según 07). */
export const FEATURED_LIMIT = 3
/** 02: 2–3 títulos de ensayos. */
export const ESSAYS_LIMIT = 3
/** Cota bajo la planta del caso destacado (M1: "15 servicios desplegables"). */
export const SPOTLIGHT_DIMENSION = 'services'
/** Cotas de la hoja del caso, en este orden. */
export const SPOTLIGHT_COTAS: readonly string[] = ['libraries', 'migrations', 'backend-commits']
/** Decisión de la hoja "Criterio"; si el caso no la tiene, su primera decisión. */
export const SPOTLIGHT_DECISION = 'server-authz'
/** Diagrama que acompaña esa decisión como corte, paso a paso (la autorización de una petición). */
export const SPOTLIGHT_ROUTE = 'pipeline'
/** Modos de falla en la hoja de fallas (los demás están en el caso). */
export const SPOTLIGHT_FAILURES = 3

export interface FeaturedItem {
  slug: string
  title: string
  problem: string
  highlight: string
  existence: Existence
  confidentiality: Exclude<Confidentiality, 'confidential'>
  /** Un borrador solo es visible en la vista previa de desarrollo, donde su página existe. */
  href: string
  draft: boolean
}

export interface EssayItem {
  slug: string
  title: string
  thesis: string
  draft: boolean
}

export interface StageItem {
  slug: string
  dateTime: string
  period: string
  title: string
  draft: boolean
  /** Cota a escala sobre el eje de la trayectoria, en porcentajes del eje. */
  bar: { start: number; width: number; open: boolean }
}

/** Diagrama ya resuelto en el idioma de la página (misma forma que DiagramView de case-study/data). */
export interface EducationItem {
  /** Rótulo corto de la cota ('Tecnólogo en ADSO · SENA'). */
  title: string
  /** Título completo, para el texto accesible. */
  full: string
  dateTime: string
  period: string
  bar: StageItem['bar']
}

/** Diagrama ya resuelto en el idioma de la página (misma forma que DiagramView de case-study/data). */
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

export interface SpotlightMetric {
  id: string
  value: string
  label: string
  kind: MetricSource['type']
  /** Fuente en una frase, ya en el idioma de la página. */
  source: string
}

export interface SpotlightDecision {
  title: string
  context: string
  choice: string
  cost: string
}

export interface SpotlightRevisit {
  title: string
  answer: RepeatAnswer
  /** Primera frase de la respuesta ("No exactamente."), o `null` si la respuesta no abre con una corta. */
  headline: string | null
  reason: string
}

export interface SpotlightFailure {
  id: string
  failure: string
  detection: string
  impact: string
  mitigation: string
  residual: string
}

/** El primer caso visible, abierto en hojas. Solo existe si hay un caso visible. */
export interface Spotlight {
  slug: string
  title: string
  kind: string
  projectKind: ProjectKind
  role: string
  problem: string
  highlight: string
  period: { dateTime: string; text: string }
  existence: Existence
  confidentiality: Exclude<Confidentiality, 'confidential'>
  href: string
  draft: boolean
  stack: string[]
  dimension: SpotlightMetric | null
  cotas: SpotlightMetric[]
  diagram: DiagramView | null
  route: DiagramView | null
  decision: SpotlightDecision | null
  revisit: SpotlightRevisit | null
  failures: SpotlightFailure[]
}

/** Rótulos de las hojas (content/home/copy.ts), ya en el idioma de la página. */
export type HomeCopyView = {
  [K in keyof HomeCopy]: HomeCopy[K] extends Localized ? string : { [L in keyof HomeCopy[K]]: string }
}

export interface HomeData {
  featured: FeaturedItem[]
  essays: EssayItem[]
  timeline: StageItem[]
  /** Meses del eje de la trayectoria; `year` solo en el primero y en cada enero. */
  months: Array<{ label: string; year: string | null }>
  /** Formación, dibujada a escala en la trayectoria como una cota más (About la muestra en texto). */
  education: EducationItem | null
  spotlight: Spotlight | null
  /** Hojas de la Home en orden, con su ancla: alimentan el índice, el rótulo "Hoja n de N" y el cajetín. */
  sheets: Array<{ id: string; title: string }>
  copy: HomeCopyView
}

export interface HomeSources {
  projects: readonly CaseStudyMeta[]
  essays: readonly EssayMeta[]
  timeline: readonly TimelineStage[]
  diagrams?: Readonly<Record<string, readonly ArchitectureGraph[]>>
  education?: EducationMeta
}

const SOURCES: HomeSources = {
  projects: allProjects,
  essays: allEssays,
  timeline: aboutMeta.timeline,
  diagrams: projectDiagrams,
  education: aboutMeta.education,
}

interface Options {
  /** SHOW_DRAFTS de src/env.ts: solo en desarrollo, activo por defecto. */
  includeDrafts: boolean
  /** Mes actual `AAAA-MM`: cierra el eje de las etapas en curso. Por defecto, el del build. */
  today?: string
}

export function homeData(
  locale: Locale,
  { includeDrafts, today = new Date().toISOString().slice(0, 7) }: Options,
  sources: HomeSources = SOURCES,
): HomeData {
  const t = createT(locale)
  const projects = visibleOnly(sources.projects, includeDrafts)
  const stages = visibleOnly(sources.timeline, includeDrafts)
  const essays = visibleOnly(sources.essays, includeDrafts).slice(0, ESSAYS_LIMIT)
  const edu = sources.education ?? null
  const axis = timelineAxis(edu ? [edu, ...stages] : stages, today)
  const lead = projects[0]
  const spot = lead ? spotlight(lead, locale, sources.diagrams ?? {}) : null

  const sheets = [
    { id: SHEET_IDS.start, title: t('nav.home') },
    ...(projects.length > 0 ? [{ id: SHEET_IDS.work, title: t('home.featured') }] : []),
    ...(spot?.decision ? [{ id: SHEET_IDS.judgment, title: t('nav.judgment') }] : []),
    ...(spot && spot.failures.length > 0
      ? [{ id: SHEET_IDS.failures, title: t('caseStudy.sections.failure-modes') }]
      : []),
    ...(essays.length > 0 ? [{ id: SHEET_IDS.thinking, title: t('home.thinking') }] : []),
    { id: SHEET_IDS.security, title: t('nav.security') },
    ...(stages.length > 0 || edu ? [{ id: SHEET_IDS.timeline, title: t('timeline.title') }] : []),
    { id: SHEET_IDS.contact, title: t('nav.contact') },
  ]

  return {
    featured: projects.slice(0, FEATURED_LIMIT).map((entry) => ({
      slug: entry.slug,
      title: entry.title[locale],
      problem: entry.problem[locale],
      highlight: entry.highlight[locale],
      existence: entry.existence,
      confidentiality: entry.confidentiality,
      href: caseHref(locale, entry),
      draft: !isPublished(entry),
    })),
    essays: essays.map((entry) => ({
      slug: entry.slug,
      title: entry.title[locale],
      thesis: entry.thesis[locale],
      draft: !isPublished(entry),
    })),
    timeline: stages.map((stage) => ({
      slug: stage.slug,
      dateTime: stage.start,
      period: formatStagePeriod(stage.start, stage.end, locale, (date) => t('timeline.since', { date })),
      title: stage.title[locale],
      draft: !isPublished(stage),
      bar: axis.bar(stage),
    })),
    months: stages.length > 0 || edu ? axis.months(locale) : [],
    education: edu
      ? {
          title: edu.short[locale],
          full: edu.title[locale],
          dateTime: edu.start,
          period: formatStagePeriod(edu.start, edu.end, locale, (date) => t('timeline.since', { date })),
          bar: axis.bar(edu),
        }
      : null,
    spotlight: spot,
    sheets,
    copy: localizeCopy(homeCopy, locale),
  }
}

const isLocalized = (value: unknown): value is Localized =>
  typeof value === 'object' && value !== null && typeof (value as Partial<Localized>).es === 'string'

function localizeCopy(copy: HomeCopy, locale: Locale): HomeCopyView {
  const entries = Object.entries(copy).map(([key, value]: [string, unknown]) => [
    key,
    isLocalized(value)
      ? value[locale]
      : Object.fromEntries(
          Object.entries(value as Record<string, Localized>).map(([inner, text]) => [inner, text[locale]]),
        ),
  ])
  return Object.fromEntries(entries) as HomeCopyView
}

/** Home sin contenido, para un prefijo que no es idioma (routes/home.tsx: lang-layout muestra la 404). */
export const NO_HOME: HomeData = {
  featured: [],
  essays: [],
  timeline: [],
  months: [],
  education: null,
  spotlight: null,
  sheets: [],
  copy: localizeCopy(homeCopy, 'es'),
}

function spotlight(
  entry: CaseStudyMeta,
  locale: Locale,
  diagrams: Readonly<Record<string, readonly ArchitectureGraph[]>>,
): Spotlight {
  const metrics = (entry.metrics ?? []).map((metric) => ({
    id: metric.id,
    value: metric.value,
    label: metric.label[locale],
    kind: metric.source.type,
    source: metricSource(metric.source, locale),
  }))
  const graphs = diagrams[entry.slug] ?? []
  const listed = entry.diagrams ?? []
  const graph = graphs.find((candidate) => candidate.id === listed[0])
  const route = graphs.find((candidate) => candidate.id === SPOTLIGHT_ROUTE && listed.includes(candidate.id))
  const decision = entry.decisions.find((item) => item.id === SPOTLIGHT_DECISION) ?? entry.decisions[0]
  const revisit = entry.decisions.find((item) => item.repeat !== undefined && item.repeat.answer !== 'yes')
  return {
    slug: entry.slug,
    title: entry.title[locale],
    kind: entry.kind[locale],
    projectKind: entry.projectKind,
    role: entry.role[locale],
    problem: entry.problem[locale],
    highlight: entry.highlight[locale],
    period: { dateTime: entry.period.start, text: periodText(entry.period, locale) },
    existence: entry.existence,
    confidentiality: entry.confidentiality,
    href: caseHref(locale, entry),
    draft: !isPublished(entry),
    stack: entry.stack,
    dimension: metrics.find((metric) => metric.id === SPOTLIGHT_DIMENSION) ?? null,
    cotas: SPOTLIGHT_COTAS.flatMap((id) => metrics.filter((metric) => metric.id === id)),
    diagram: graph ? diagramView(graph, locale) : null,
    route: route ? diagramView(route, locale) : null,
    decision: decision
      ? {
          title: decision.title[locale],
          context: decision.context[locale],
          choice: decision.choice[locale],
          cost: decision.cost[locale],
        }
      : null,
    revisit: revisit ? revisitView(revisit, locale) : null,
    failures: (entry.failureModes ?? []).slice(0, SPOTLIGHT_FAILURES).map((mode) => ({
      id: mode.id,
      failure: mode.failure[locale],
      detection: mode.detection[locale],
      impact: mode.impact[locale],
      mitigation: mode.mitigation[locale],
      residual: mode.residual[locale],
    })),
  }
}

// Las tres funciones siguientes repiten las de features/case-study/data.ts: una feature no importa
// otra (04) y ninguna capa compartida puede leer contenido e i18n a la vez. Si cambia el formato de la
// fuente de una cifra o de un periodo en el caso, se cambia también aquí.

function periodText(period: CaseStudyMeta['period'], locale: Locale): string {
  const text = formatMonthPeriod(period.start, period.end, locale)
  return `${text.charAt(0).toLocaleUpperCase(locale)}${text.slice(1)}`
}

function metricSource(source: MetricSource, locale: Locale): string {
  const t = createT(locale)
  switch (source.type) {
    case 'repository':
      return `${t('caseStudy.metric.repository', { date: formatDate(source.countedAt, locale) })} ${source.how[locale]}`
    case 'measured':
      return `${t('caseStudy.metric.measured', { tool: source.tool, date: formatDate(source.date, locale) })} ${source.method[locale]}`
    case 'simulated':
      return source.note[locale]
  }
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

/** "No exactamente. Mantendría…" → titular corto y el resto como cuerpo. */
const SHORT_OPENING = /^([^.!?]{1,40}[.!?])\s+([\s\S]+)$/

function revisitView(decision: CaseDecision, locale: Locale): SpotlightRevisit | null {
  if (!decision.repeat) return null
  const reason = decision.repeat.reason[locale]
  const match = SHORT_OPENING.exec(reason)
  return {
    title: decision.title[locale],
    answer: decision.repeat.answer,
    headline: match?.[1] ?? null,
    reason: match?.[2] ?? reason,
  }
}

const monthIndex = (yearMonth: string) => {
  const [year = 0, month = 1] = yearMonth.split('-').map(Number)
  return year * 12 + (month - 1)
}

/** Un periodo en meses: una etapa del timeline o la formación. */
interface Period {
  start: string
  end: string | null
}

/** Eje mensual desde el primer periodo hasta el mes en curso (o el último fin, si es posterior). */
function timelineAxis(stages: readonly Period[], today: string) {
  const starts = stages.map((stage) => monthIndex(stage.start))
  const ends = stages.flatMap((stage) => (stage.end ? [monthIndex(stage.end)] : []))
  const first = Math.min(...starts)
  const last = Math.max(monthIndex(today), ...starts, ...ends)
  const count = last - first + 1
  const percent = (value: number) => Math.round((value / count) * 10000) / 100
  return {
    bar(stage: Period): StageItem['bar'] {
      const start = monthIndex(stage.start) - first
      const end = (stage.end ? monthIndex(stage.end) : last) - first + 1
      return { start: percent(start), width: percent(end - start), open: stage.end === null }
    },
    months(locale: Locale): HomeData['months'] {
      const month = new Intl.DateTimeFormat(locale, { month: 'short', timeZone: 'UTC' })
      return Array.from({ length: count }, (_, i) => {
        const index = first + i
        const date = new Date(Date.UTC(Math.floor(index / 12), index % 12, 1))
        return {
          label: month.format(date).replace('.', ''),
          year: i === 0 || index % 12 === 0 ? String(Math.floor(index / 12)) : null,
        }
      })
    },
  }
}
