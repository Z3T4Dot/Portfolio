// Tipos de todo el contenido: fuente de verdad (docs/blueprint/05-content-architecture.md).
// Solo tipos: los archivos de content/ los importan con `import type`. Lo que el sistema de tipos
// no puede expresar (slugs únicos, fechas válidas, texto no vacío, paridad del MDX) lo verifica
// content/__tests__/content.test.ts.

export type Locale = 'es' | 'en'
export type Localized<T = string> = Record<Locale, T>

// Contrato de autenticidad (00)
export type Existence = 'real' | 'experiment' | 'planned'
export type ProjectKind = 'product' | 'lab' | 'spike' // un lab REAL no se presenta como producto
// draft: se desarrolla y se prueba, pero el build de producción no genera su ruta, ni su entrada en
// el sitemap, ni enlaces hacia él (05, verificación 10). El filtro vive en content/publication.ts.
export type Publication = 'draft' | 'published'
export type Confidentiality = 'public' | 'sanitized' | 'confidential'
export type MetricSource =
  | { type: 'measured'; tool: string; date: string; method: Localized }
  | { type: 'repository'; countedAt: string; how: Localized }
  | { type: 'simulated'; note: Localized }

// Sin `source` no compila: el contrato de autenticidad se aplica en el compilador.
export interface Metric {
  value: string
  label: Localized
  source: MetricSource
}

/** Pilares del perfil (01 §Perfil profesional a comunicar). */
export type Pillar = 'engineering' | 'security' | 'leadership' | 'business-systems'

/**
 * Dato que César aún no entregó (15, tarea C4). Nunca se inventa un valor: en desarrollo se ve un
 * aviso, en producción no se renderiza nada y el build de lanzamiento falla si queda alguno (16:
 * "Sin PENDIENTE visible"; scripts/lib/launch.ts).
 */
export interface Pending {
  /** Qué falta, para el aviso de desarrollo. */
  pending: string
}
export type OrPending<T> = T | Pending

export type CaseSectionId =
  | 'context'
  | 'problem'
  | 'role'
  | 'constraints'
  | 'architecture'
  | 'decisions'
  | 'tradeoffs'
  | 'security'
  | 'failure-modes'
  | 'implementation'
  | 'result'
  | 'lessons'

export interface CaseStudyMeta {
  slug: string
  existence: Exclude<Existence, 'planned'> // lo PLANEADO no puede ser un caso
  publication: Publication
  projectKind: ProjectKind
  confidentiality: Exclude<Confidentiality, 'confidential'>
  title: Localized
  kind: Localized // "Plataforma de operaciones para eventos"
  problem: Localized // el problema en una línea (02: Home bloque 2 e índice de /work)
  highlight: Localized // una decisión o hallazgo en una línea (02: Home bloque 2)
  summary: Localized // 60–90 palabras ("En 30 segundos")
  // 12 §Patrones de descripción: el problema y la decisión principal en una frase, 110–160
  // caracteres y sin números (meta description y og:description). Lo verifica content.test.ts.
  description: Localized
  role: Localized
  period: { start: string; end: string | null } // 'YYYY-MM'
  team?: Localized // PENDIENTE si no se conoce
  stack: string[]
  pillars: Pillar[]
  sections: CaseSectionId[] // orden y presencia; debe coincidir con el MDX
  // Cada decisión se coloca en el MDX con <Decision id>; sus campos viven aquí para que el formato
  // de 06 sea el mismo en ambos idiomas y no dependa de la prosa.
  decisions: CaseDecision[]
  metrics?: CaseMetric[] // cada una se coloca en el MDX con <Metric id>
  failureModes?: FailureMode[] // la tabla de 06, que el MDX coloca con <FailureModes />
  diagrams?: string[] // ids en diagrams.ts; el MDX los coloca con <Diagram id>
  evidence?: Evidence[]
  related?: { judgment?: string[]; adrs?: string[]; cases?: string[] }
  canonical?: string // p. ej. el lab vive en /security/…
  updatedAt: string
}

/** Respuesta a "¿Lo repetiría?" (06 §Formato de una decisión). */
export type RepeatAnswer = 'yes' | 'no' | 'nuanced'

/**
 * Decisión en el formato de 06: contexto, opciones, elección (cuál y por qué), costo, ¿lo
 * repetiría? y ADR. `repeat` solo existe si César dio su respuesta: sin material validado, el
 * bloque queda más corto en lugar de rellenarse (06).
 */
export interface CaseDecision {
  id: string
  title: Localized
  context: Localized
  options: Localized<string[]>
  choice: Localized
  cost: Localized
  repeat?: { answer: RepeatAnswer; reason: Localized }
  adr?: string // id de un ADR de este sitio (content/adrs), si existe
}

/** Métrica referenciable desde el MDX. La fuente sigue siendo obligatoria (Metric). */
export interface CaseMetric extends Metric {
  id: string
}

/**
 * Fila de la tabla de failure modes (06): solo fallas cuya mitigación existe en el código o en la
 * documentación, redactadas sin nombres internos ni debilidades explotables (sanitización de 06).
 */
export interface FailureMode {
  id: string
  failure: Localized
  detection: Localized
  impact: Localized
  mitigation: Localized
  residual: Localized
}

// Identidad del sitio (05: content/site.ts). Los enlaces y el contacto se agregan con los datos de
// César (C4 en 15); no se inventan: mientras no existan son `Pending`.
export interface SiteMeta {
  name: string
  givenName: string // profile:first_name en About (12)
  familyName: string // profile:last_name en About (12)
  role: Localized // título de Home y jobTitle del JSON-LD (12); decidido por César el 2026-10-07 (01)
  positioning: Localized // frase de posicionamiento del hero (01, 02 Home bloque 1, 03 §Hero)
  contact: ContactMeta
}

/** Contacto (02 §Contact). Cada dato es real o `Pending`; nunca un valor de relleno. */
export interface ContactMeta {
  email: OrPending<string>
  linkedin: OrPending<string> // URL https del perfil
  github: OrPending<string> // URL https del perfil
  cv: Localized<OrPending<string>> // ruta del PDF en public/cv/ (04), por idioma
  location: OrPending<Localized>
  timezone: OrPending<string> // zona IANA, p. ej. America/Bogota
  availability: OrPending<Localized>
  roleSought: OrPending<Localized> // qué tipo de rol busca
}

// About (05: content/about/). Datos neutrales en meta.ts; prosa por idioma en es.ts y en.ts.

/** Etapa del Engineering Timeline (02 About, 03 Timeline). */
export interface TimelineStage {
  slug: string
  // draft: la etapa se ve en la vista previa de desarrollo, nunca en producción (05, verificación 10).
  publication: Publication
  start: string // 'YYYY-MM'
  end: string | null // null: en curso
  title: Localized
  summary?: Localized
  projects?: string[] // casos que abre la etapa (02); solo se enlazan los visibles
}

/** Formación (02 About), con su periodo en meses: la trayectoria de la Home la dibuja a escala. */
export interface EducationMeta {
  title: Localized // título completo, tal como se otorgó
  short: Localized // versión corta para el rótulo de la cota en la trayectoria
  start: string // 'YYYY-MM'
  end: string | null // null: en curso
}

export interface AboutMeta {
  formalTitle: Localized // cargo formal, separado de las responsabilidades reales
  responsibilities: Localized<string[]> // responsabilidades reales, por área
  education: EducationMeta
  pillars: Array<{ id: Pillar; skills: Localized<string[]> }> // lista simple, sin niveles (02)
  timeline: TimelineStage[] // en orden cronológico, desde la primera etapa con evidencia (07)
}

/** Prosa de About en un idioma. es.ts define el texto fuente; en.ts debe cumplir el mismo tipo. */
export interface AboutProse {
  intro: string[] // máximo 3 párrafos (02)
  principles: Array<{ title: string; body: string }> // "Cómo trabajo": 4–5 principios (02)
}

// Home en hojas de plano (dirección M1 Cianotipo, 2026-10-16). Rótulos propios de la Home: llegan por el
// loader y no por el bundle de i18n (ADR-0013: presupuesto de código propio de Home). `{n}` y `{total}`
// se reemplazan al dibujar cada hoja.
export interface HomeCopy {
  sheet: Localized // "Hoja {n} de {total}"
  index: Localized // título del índice de hojas
  /** Líneas de construcción del nombre en la hoja de inicio. */
  construction: { cap: Localized; xHeight: Localized; baseline: Localized }
  /** Nota bajo los CTAs del inicio: "También: Security Lab, …" (el juego ya es el CTA secundario). */
  alsoLab: { lead: Localized; text: Localized }
  legend: {
    title: Localized
    real: Localized
    experiment: Localized
    planned: Localized
    sanitized: Localized
    foot: Localized
  }
  sanitizedNote: Localized
  status: { existence: Localized; kind: Localized; confidentiality: Localized }
  titleBlock: { sheet: Localized; revision: Localized; language: Localized; format: Localized; formatValue: Localized }
  plan: { scale: Localized; level: Localized }
  /** Hoja de criterio: el corte de la planta por la decisión y su segunda decisión. */
  cut: { title: Localized; decision: Localized; revisit: Localized }
  failures: { title: Localized; note: Localized }
  /** Hoja de seguridad: su rótulo, Cyber Ops (lo principal) y el Security Lab (el lab real detrás). */
  security: {
    title: Localized
    note: Localized
    gameSub: Localized
    gameBody: Localized
    /** Título corto del lab en la hoja; el enlace del footer y de la nota dice "Security Lab (Wazuh)". */
    labName: Localized
    labBody: Localized
  }
  timeline: { drawn: Localized; scale: Localized; closed: Localized; open: Localized }
  last: { title: Localized; note: Localized }
}

// Engineering Judgment (02, 05: content/judgment/). Página propia en /judgment/:slug (F8).
// EssayMeta es lo que leen las rutas, el sitemap, la verificación de drafts y el bloque "Cómo pienso"
// de Home. Cada content/judgment/<slug>/meta.ts declara un EssayEntry, que lo extiende con lo que usa
// la página del ensayo. Lo que el tipo no expresa (descripción de 110–160 caracteres, 400–800 palabras
// por idioma, paridad ES/EN, respaldo que existe) lo verifica content/judgment/__tests__/essays.test.ts.
export interface EssayMeta {
  slug: string
  publication: Publication
  title: Localized
  thesis: Localized // la tesis en una línea (02)
  updatedAt: string // 'YYYY-MM-DD': lastmod del sitemap (12)
}

/** Anclas de los capítulos del Wazuh SOC Lab (08 §7.3), iguales en ambos idiomas. */
export type LabChapterAnchor =
  'architecture' | 'deployment' | 'detection' | 'test' | 'investigation' | 'response' | 'lessons'

/**
 * Lo que respalda un ensayo (10: "un ensayo solo se publica si un caso, un capítulo del lab o un ADR lo
 * respalda"). Quien lo muestra enlaza solo lo visible: un caso o un ADR `draft` queda como texto y sin
 * su título (05, verificación 10).
 */
export type EssayBacking =
  | { type: 'case'; slug: string; section?: CaseSectionId }
  | { type: 'lab'; chapter: LabChapterAnchor }
  | { type: 'adr'; slug: string }

export interface EssayEntry extends EssayMeta {
  // 12 §Patrones de descripción: la tesis en una frase, 110–160 caracteres y sin números.
  description: Localized
  pillars: Pillar[]
  backing: [EssayBacking, ...EssayBacking[]] // al menos uno (10)
}

/** Las cuatro partes de un ensayo, en el orden de 02 §Engineering Judgment. */
export type EssayPartId = 'claim' | 'context' | 'wrong' | 'evidence'

/**
 * Prosa de un ensayo en un idioma: cada parte es una lista de párrafos. es.ts define el texto fuente;
 * en.ts cumple el mismo tipo y dice lo mismo. `wrong` ("cuándo estaría equivocada") es obligatoria: el
 * contraejemplo es lo que demuestra criterio (02). El código en línea va entre comillas invertidas.
 */
export type EssayProse = Record<EssayPartId, string[]>

// ADRs de este sitio (10, F8): /architecture/decisions/:slug. El slug es el número de cuatro cifras
// ('0001'), igual en ambos idiomas. Datos neutrales en content/adrs/<slug>/meta.ts; la prosa del
// formato de 10 en es.ts y en.ts (AdrProse). Lo que el tipo no expresa (slug de cuatro cifras y único,
// descripción de 110–160 caracteres, fechas válidas, relacionados que existen) lo verifica
// content/adrs/__tests__/adrs.test.ts.

/** Estado de 10 §Formato: propuesto | aceptado | reemplazado por ADR-XXXX. */
export type AdrStatus = 'proposed' | 'accepted' | 'superseded'

export interface AdrMeta {
  slug: string
  publication: Publication
  title: Localized // la decisión, en forma de decisión (10 §Formato)
  status: AdrStatus
  supersededBy?: string // slug del ADR que lo reemplaza; solo y siempre con status 'superseded'
  date: string // 'YYYY-MM-DD': la "Fecha" de 10 §Formato (cuándo se propuso o se aceptó)
  // 12 §Patrones de descripción: la decisión en una frase, 110–160 caracteres y sin números.
  description: Localized
  related?: { adrs?: string[]; docs?: AdrDocRef[] }
  updatedAt: string // 'YYYY-MM-DD': lastmod del sitemap (12)
}

/** Documento del repositorio que respalda un ADR (blueprint, spike), por su ruta desde la raíz. */
export interface AdrDocRef {
  path: string // 'docs/blueprint/11-quality.md'
  label: Localized
}

/**
 * Prosa de un ADR en un idioma, con los campos de 10 §Formato. es.ts define el texto fuente; en.ts
 * cumple el mismo tipo y dice lo mismo. El código en línea va entre comillas invertidas (`_headers`).
 */
export interface AdrProse {
  context: string[] // párrafos: qué problema y qué restricciones
  decision: string[] // qué se decidió, en una o dos frases
  alternatives: Array<{ option: string; whyNot: string }> // solo las que se consideraron de verdad
  tradeoffs: { gains: string[]; losses: string[] }
  consequences: string[] // qué cambia para el código, la operación y el futuro
  revisitIf: string[] // la condición que obligaría a reabrir la decisión
  // Diferencias entre la propuesta del blueprint y lo que hace el código, con su fecha (15 §Reglas 4).
  changes: Array<{ date: string; text: string }>
}

// Página /architecture (02 §Architecture (este sitio)): textos en content/architecture/page.ts,
// diagrama en diagrams.ts y evidencia de calidad en quality.ts.

/** Chequeo que existe hoy en el repositorio. `command` es código: no se traduce. */
export interface ArchitectureCheck {
  command: string
  catches: Localized
}

/** Entrada de "Lo que viene": solo PLANEADO (00, eje 1), nunca junto a lo que existe. */
export interface PlannedItem {
  existence: 'planned'
  text: Localized
}

export interface ArchitecturePageCopy {
  lede: Localized
  system: Localized<string[]> // párrafos junto al diagrama del sistema estático
  decisions: Localized
  checks: { intro: Localized<string[]>; items: ArchitectureCheck[] }
  next: PlannedItem[]
  repository: { url: OrPending<string>; text: Localized }
}

/** Evidencia de calidad (11 §10): solo MEDIDO, con herramienta, fecha y método; si no, no se publica. */
export interface QualityMetric extends Metric {
  id: string
  source: Extract<MetricSource, { type: 'measured' }>
}

/** Conteo del repositorio (00, eje 2: DEL REPOSITORIO, con la fecha del conteo). */
export interface RepositoryCount extends Metric {
  id: string
  source: Extract<MetricSource, { type: 'repository' }>
}

// Selected Work: trabajo para clientes confidenciales. Ficha breve, sin página ni MDX.
// Vive en content/selected-work/<slug>.ts.
export interface SelectedWorkMeta {
  slug: string
  existence: 'real'
  publication: Publication
  confidentiality: 'sanitized' // el cliente nunca se nombra
  what: Localized // "Plataforma de inscripción para … un cliente corporativo"
  role: Localized // atribución exacta del registro de hechos
  built: Localized<string[]> // 2–4 aportes concretos
  stack: string[] // alto nivel, sin versiones
  status: { state: 'production' | 'delivered'; year: number }
}

export interface Evidence {
  kind: 'screenshot' | 'diagram' | 'snippet' | 'document'
  src?: string
  alt: Localized
  caption: Localized
  confidentiality: Exclude<Confidentiality, 'confidential'>
  sanitizedNote?: Localized // qué se ocultó
}

/**
 * Tipo de nodo de un diagrama (05). Además de los componentes de arquitectura, `config` (módulos
 * declarativos), `step`, `event` y `outcome` describen pipelines y workflows (Q2 y Q3 de 07).
 */
export type DiagramNodeKind =
  | 'client'
  | 'edge'
  | 'service'
  | 'datastore'
  | 'queue'
  | 'external'
  | 'observability'
  | 'config'
  | 'step'
  | 'event'
  | 'outcome'

/**
 * Grafo tipado → SVG accesible (03 §Diagramas). `layout.grid` es la disposición de escritorio: filas
 * de arriba abajo; un id repetido ocupa varias celdas (siempre un rectángulo) y `null` deja la celda
 * vacía para que pasen las aristas. `layout.vertical` es el orden de la variante vertical de móvil
 * (por defecto, la grilla leída fila por fila). Sustituye a `mobileLayout` de 05: la variante
 * vertical existe siempre.
 */
export interface ArchitectureGraph {
  id: string
  title: Localized
  description: Localized // qué muestra; va en la leyenda y en la descripción accesible
  nodes: Array<{
    id: string
    label: Localized
    kind: DiagramNodeKind
    description: Localized
    controls?: Localized<string[]>
  }>
  edges: Array<{ from: string; to: string; label?: Localized; protocol?: string }>
  boundaries?: Array<{ id: string; label: Localized; nodes: string[] }>
  layout: { grid: Array<Array<string | null>>; vertical?: string[] }
}

// Security Lab (08 §7.6, ajustado): el Wazuh SOC Lab por capítulos en content/lab/. Texto por idioma
// dentro de cada campo (Localized), primero en español. Las capturas viven en content/lab/figures.ts
// (LabFigure) y entran en el capítulo que nombran. Lo que el tipo no expresa (los siete capítulos en
// orden, la misma forma en ES y EN, frases prohibidas de 08 §8 y §11) lo verifica
// content/lab/__tests__/lab.test.ts.

/** Estado de un capítulo o de un caso de uso en el sitio (08 §3 y §7.3). */
export type LabChapterStatus = 'executed' | 'methodology-only' | 'in-progress'

/** Los tres ejes de 00 en una pieza de evidencia (08 §7.4): la existencia siempre es REAL. */
export interface LabClassification {
  existence: 'real'
  data?: MetricSource['type']
  confidentiality: Exclude<Confidentiality, 'confidential'>
}

/** Tabla de evidencia: HTML real con <caption>. El código en línea va entre comillas invertidas. */
export interface LabTable {
  title: Localized // el <caption>
  columns: Localized<string[]>
  rows: Array<{
    cells: Localized<string[]> // sin la columna de estado, si la hay
    /** Estado de la fila (tabla de fases de 08 §5.6): se dibuja en `statusColumn`. */
    status?: Exclude<LabChapterStatus, 'in-progress'>
    /** La última celda enlaza a ese capítulo de la misma página. */
    anchor?: LabChapterAnchor
  }>
  statusColumn?: number
}

interface LabEvidenceBase {
  id: string
  caption: Localized // qué muestra y por qué importa (1–2 frases)
  classification: LabClassification
  source: Localized // herramienta, fecha o archivo de origen; siempre visible
}

/**
 * Evidencia propia de un capítulo (08 §7.4). Las capturas no van aquí: llegan de figures.ts. Un bloque
 * de código solo lleva contenido verbatim del lab (08 §7.4: nada inventado ni "de ejemplo").
 */
export type LabEvidence =
  | (LabEvidenceBase & { kind: 'diagram'; diagram: string; note: Localized }) // id en content/lab/diagrams.ts; nota de procedencia bajo el título
  | (LabEvidenceBase & { kind: 'code'; label: Localized; code: string; verbatim: boolean })
  | (LabEvidenceBase & { kind: 'table'; table: LabTable })

export interface LabChapter {
  id: LabChapterAnchor
  title: Localized
  status: LabChapterStatus
  existence: Exclude<Existence, 'planned'> // 'planned' no se permite en capítulos (08 §7.6)
  body: Localized<string[]> // qué hay: párrafos en primera persona
  /** Puntos con título propio dentro del capítulo (las lecciones). */
  points?: Localized<Array<{ title: string; text: string }>>
  evidence: [LabEvidence, ...LabEvidence[]]
  /** Dónde entran las capturas del capítulo entre su evidencia (por defecto, al principio). */
  figuresAt?: number
  limits: Localized<string[]> // qué no hay
}

/** Campos de la ficha de un caso de uso de detección (decisión de César, 2026-10-21). */
interface LabUseCaseFields {
  id: `UC-${string}`
  name: Localized
  objective: Localized
  telemetry: Localized
  logic: Localized // reglas por defecto de Wazuh y la directiva propia; sin reglas propias
  analyst: Localized // qué ve (o, si es planeado, qué debería ver) el analista
  response: Localized
}

/** Caso de uso ejecutado: solo va en la parte ejecutada de la página. */
export interface LabUseCase extends LabUseCaseFields {
  existence: 'real'
  status: Localized
  evidence: { text: Localized; chapters: LabChapterAnchor[] }
}

/** Caso de uso planeado: solo en "Lo que viene" (00, eje 1), sin resultados ni `rule.id`. */
export interface PlannedLabUseCase extends LabUseCaseFields {
  existence: 'planned'
  evidence: Localized
}

/** Cabecera, "En 30 segundos" y "Alcance" del lab, y su fila en /work (02: una sola página canónica). */
export interface LabMeta {
  slug: string
  existence: 'real'
  projectKind: 'lab'
  confidentiality: 'public'
  title: Localized
  kind: Localized // tipo de sistema (fila de /work)
  role: Localized
  problem: Localized // en una línea (fila de /work y entrada del hub)
  period: { start: string; end: string | null } // 'YYYY-MM'
  lede: Localized
  attribution: Localized // 08 §2, verbatim
  facts: Array<{ term: Localized; detail: Localized }>
  summary: Localized<string[]> // tres viñetas: qué monté, qué probé, qué no construí
  scope: { executed: Localized<string[]>; methodologyOnly: Localized<string[]>; notDone: Localized<string[]> }
  scopeLine: Localized // "Un endpoint, agosto de 2026" (hub)
}
