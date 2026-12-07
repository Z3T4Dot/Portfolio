// Blueprint 08 §7.3 (las siete anclas, iguales en ambos idiomas), §7.4 (evidencia con pie, clasificación y
// fuente; figuras con alt), §7.6 (forma de los capítulos; ningún capítulo es PLANEADO), §8 (frases
// prohibidas y el texto puente exacto) y §11 (lo que no se afirma), y 00 (lo PLANEADO nunca junto a lo
// REAL). 11 principio 1: cada chequeo se prueba también con un dato roto.
import { describe, expect, it } from 'vitest'
import { gridLayout, layoutProblems, verticalLayout, type LayoutSource } from '../../../components/diagram/layout'
import { checkGraph } from '../../__tests__/integrity'
import { judgmentCopy } from '../../judgment/copy'
import type { LabChapter, LabChapterAnchor, Locale } from '../../schema'
import { labChapters } from '../chapters'
import { labPageCopy, securityHubCopy, securityHubNext } from '../copy'
import { labDiagrams } from '../diagrams'
import { labFigures } from '../figures'
import { labMeta } from '../meta'
import { labNext, labUseCases } from '../use-cases'

const LOCALES: readonly Locale[] = ['es', 'en']
const ANCHORS: readonly LabChapterAnchor[] = [
  'architecture',
  'deployment',
  'detection',
  'test',
  'investigation',
  'response',
  'lessons',
]

/** Todos los textos de un valor, con su ruta, para buscar frases. */
function strings(value: unknown, path = ''): Array<[string, string]> {
  if (typeof value === 'string') return [[path, value]]
  if (Array.isArray(value)) return value.flatMap((item: unknown, i) => strings(item, `${path}[${String(i)}]`))
  if (typeof value === 'object' && value !== null)
    return Object.entries(value).flatMap(([key, inner]: [string, unknown]) =>
      strings(inner, path ? `${path}.${key}` : key),
    )
  return []
}

/** Los textos de un idioma: lo que cuelga de una clave `es` o `en`, o lo que no es traducible. */
const inLocale = (all: Array<[string, string]>, locale: Locale) =>
  all.filter(([path]) => !/(^|\.)(es|en)(\.|\[|$)/.test(path) || new RegExp(`(^|\\.)${locale}(\\.|\\[|$)`).test(path))

// 08 §8, frases prohibidas en todo el sitio, y 08 §11: afirmaciones que nunca se hacen. Las que se pueden
// negar sin peligro ("sin Active Response") no están; estas no aparecen ni negadas. "threat hunting" en
// minúsculas es la práctica; "Threat Hunting" es el nombre de la vista y sí se permite.
const FORBIDDEN: ReadonlyArray<string | RegExp> = [
  /con wazuh real/i,
  /powered by wazuh/i,
  /alertas en vivo/i,
  /live alerts/i,
  /datos reales del lab/i,
  /real lab data/i,
  /integrado con el soc/i,
  /integrated with the soc/i,
  /basad[oa] en un ataque real/i,
  /based on a real attack/i,
  /\bLIVE\b/,
  /en vivo/i,
  /soc operativo/i,
  /operational soc/i,
  /reproducible/i,
  /hardened/i,
  /endurecid[oa]/i,
  /producci[oó]n/i,
  /production/i,
  /alta disponibilidad/i,
  /high availability/i,
  /threat hunting/,
  /fuerza bruta/i,
  /brute.?force/i,
  /atomic red team/i,
  /emulaci[oó]n de adversario/i,
  /adversary emulation/i,
  /simulaci[oó]n de ataque\b/i,
]

const ALL_TEXT = strings({
  labMeta,
  labChapters,
  labUseCases,
  labNext,
  labPageCopy,
  securityHubCopy,
  securityHubNext,
  labDiagrams,
  labFigures,
})

function forbiddenIn(texts: ReadonlyArray<[string, string]>): string[] {
  return texts.flatMap(([path, text]) =>
    FORBIDDEN.filter((pattern) => (typeof pattern === 'string' ? text.includes(pattern) : pattern.test(text))).map(
      (pattern) => `${path}: ${String(pattern)}`,
    ),
  )
}

/** Forma de un capítulo en un idioma: lo que debe coincidir entre ES y EN. */
function shape(chapter: LabChapter, locale: Locale) {
  return {
    body: chapter.body[locale].length,
    points: chapter.points?.[locale].length ?? 0,
    limits: chapter.limits[locale].length,
    evidence: chapter.evidence.map((item) =>
      item.kind === 'table'
        ? {
            kind: item.kind,
            columns: item.table.columns[locale].length,
            rows: item.table.rows.map((row) => row.cells[locale].length),
          }
        : { kind: item.kind },
    ),
  }
}

function chapterProblems(chapter: LabChapter): string[] {
  const at = `capítulo ${chapter.id}`
  const problems: string[] = []
  if ((chapter.existence as string) === 'planned') problems.push(`${at}: un capítulo no puede ser PLANEADO`)
  for (const locale of LOCALES) {
    if (chapter.body[locale].length === 0) problems.push(`${at}: sin "qué hay" en ${locale}`)
    if (chapter.limits[locale].length === 0) problems.push(`${at}: sin "qué no hay" en ${locale}`)
  }
  if (chapter.evidence.length === 0) problems.push(`${at}: sin evidencia`)
  if (JSON.stringify(shape(chapter, 'es')) !== JSON.stringify(shape(chapter, 'en')))
    problems.push(`${at}: ES y EN no tienen la misma forma`)
  for (const item of chapter.evidence) {
    if (item.kind !== 'table') continue
    const { table } = item
    const width = table.columns.es.length - (table.statusColumn === undefined ? 0 : 1)
    for (const row of table.rows) {
      if (row.cells.es.length !== width) problems.push(`${at}: la tabla ${item.id} tiene una fila de otro ancho`)
      if (table.statusColumn !== undefined && !row.status)
        problems.push(`${at}: la tabla ${item.id} tiene una fila sin estado`)
    }
  }
  for (const [path, text] of strings(chapter)) {
    if (text.trim() === '') problems.push(`${at}: texto vacío en ${path}`)
  }
  return problems
}

describe('Wazuh SOC Lab: capítulos (08 §5, §7.3, §7.6)', () => {
  it('son exactamente las siete anclas, en el orden del ciclo del lab', () => {
    expect(labChapters.map((chapter) => chapter.id)).toEqual(ANCHORS)
  })

  it('cada capítulo tiene qué hay, evidencia y qué no hay, con la misma forma en ES y EN; ninguno es PLANEADO', () => {
    expect(labChapters.flatMap(chapterProblems)).toEqual([])
  })

  it('el chequeo falla con un capítulo roto (sin límites en EN, PLANEADO)', () => {
    const [first] = labChapters
    if (!first) throw new Error('sin capítulos')
    const broken = {
      ...first,
      existence: 'planned',
      limits: { es: first.limits.es, en: [] },
    } as unknown as LabChapter
    const problems = chapterProblems(broken)
    expect(problems.some((problem) => problem.includes('PLANEADO'))).toBe(true)
    expect(problems.some((problem) => problem.includes('"qué no hay" en en'))).toBe(true)
    expect(problems.some((problem) => problem.includes('misma forma'))).toBe(true)
  })

  it('los títulos coinciden con los capítulos que citan los ensayos (judgmentCopy.labChapters)', () => {
    for (const chapter of labChapters) {
      expect(chapter.title.es).toBe(judgmentCopy.labChapters[chapter.id].es)
      expect(chapter.title.en).toBe(judgmentCopy.labChapters[chapter.id].en)
    }
  })

  it('estado por capítulo según 08 §3: respuesta es solo metodología y lecciones está en redacción', () => {
    const status = Object.fromEntries(labChapters.map((chapter) => [chapter.id, chapter.status]))
    expect(status).toEqual({
      architecture: 'executed',
      deployment: 'executed',
      detection: 'executed',
      test: 'executed',
      investigation: 'executed',
      response: 'methodology-only',
      lessons: 'in-progress',
    })
  })

  it('la evidencia: ids únicos, diagramas que existen y la tabla de fases con su columna de estado', () => {
    const ids = labChapters.flatMap((chapter) => chapter.evidence.map((item) => item.id))
    expect(new Set(ids).size).toBe(ids.length)
    const diagramIds = new Set(labDiagrams.map((graph) => graph.id))
    for (const chapter of labChapters)
      for (const item of chapter.evidence) {
        if (item.kind === 'diagram') expect(diagramIds.has(item.diagram), item.id).toBe(true)
        expect(item.classification.existence).toBe('real')
      }
    const phases = labChapters
      .find((chapter) => chapter.id === 'response')
      ?.evidence.find((item) => item.kind === 'table')
    expect(phases?.kind === 'table' ? phases.table.statusColumn : null).toBe(1)
  })

  it('el código publicado es verbatim: la directiva FIM y los dos comandos de la prueba (08 §5.3, §5.4)', () => {
    const code = labChapters.flatMap((chapter) =>
      chapter.evidence.flatMap((item) => (item.kind === 'code' ? [item] : [])),
    )
    expect(code.every((item) => item.verbatim)).toBe(true)
    expect(code.map((item) => item.code)).toContain('<directories realtime="yes">C:\\SentinelTest</directories>')
    expect(code.map((item) => item.code)).toContain(
      'Set-Content "C:\\SentinelTest\\test.txt" "SENTINEL TEST 001"\nSet-Content "C:\\SentinelTest\\test.txt" "SENTINEL TEST 002"',
    )
  })

  it('dice exactamente lo que no se observó ni se documentó en la prueba', () => {
    const test = labChapters.find((chapter) => chapter.id === 'test')
    expect(test?.body.es.join(' ')).toContain('El evento de creación del archivo no se observó.')
    expect(test?.body.es.join(' ')).toContain('El comando con el que borré el archivo no quedó documentado.')
    expect(test?.body.en.join(' ')).toContain('The file creation event was not observed.')
    expect(test?.body.en.join(' ')).toContain('The command I used to delete the file was not documented.')
  })
})

describe('Wazuh SOC Lab: cabecera y alcance (08 §2, §7.2)', () => {
  it('la línea de atribución es la de 08 §2, verbatim', () => {
    expect(labMeta.attribution.es).toBe(
      'El stack es el Wazuh 4.14.7 oficial, desplegado con el compose single-node del repositorio `wazuh/wazuh-docker`. Lo mío es la configuración del endpoint, las pruebas, la investigación y la documentación.',
    )
    expect(labMeta.attribution.en).toBe(
      'The stack is the official Wazuh 4.14.7, deployed with the single-node compose from the `wazuh/wazuh-docker` repository. My part is the endpoint configuration, the tests, the investigation and the documentation.',
    )
  })

  it('"En 30 segundos" son tres viñetas y "Alcance" tiene las tres listas, con la misma forma en ES y EN', () => {
    expect(labMeta.summary.es).toHaveLength(3)
    expect(labMeta.summary.en).toHaveLength(3)
    for (const list of [labMeta.scope.executed, labMeta.scope.methodologyOnly, labMeta.scope.notDone]) {
      expect(list.es.length).toBeGreaterThan(0)
      expect(list.en).toHaveLength(list.es.length)
    }
    expect(labMeta.facts.every((fact) => fact.term.es && fact.term.en && fact.detail.es && fact.detail.en)).toBe(true)
    expect(labMeta.period.start).toMatch(/^\d{4}-(0[1-9]|1[0-2])$/)
  })

  it('el CTA de cierre lleva el texto puente de 08 §8, verbatim', () => {
    expect(labPageCopy.bridge.es).toBe(
      'La misión 02 usa registros simulados. No está conectada a Wazuh ni a ningún sistema real. Del Wazuh SOC Lab toma el método de investigación, no sus datos.',
    )
    expect(labPageCopy.bridge.en).toBe(
      'Mission 02 runs on simulated logs. It is not connected to Wazuh or to any live system. It takes the Wazuh SOC Lab’s investigation method, not its data.',
    )
  })
})

describe('Wazuh SOC Lab: casos de uso (decisión de César, 2026-10-21; 00, eje 1)', () => {
  const ruleIds = labChapters
    .flatMap((chapter) => chapter.evidence)
    .flatMap((item) => (item.id === 'default-rules' && item.kind === 'table' ? item.table.rows : []))
    .flatMap((row) => row.cells.es[0]?.split(' / ') ?? [])
  // Reglas de syscheck que el lab no capturó (08 §5.3: no se publican como observadas).
  const FIM_RULES = ['550', '553', '554']

  it('la lista ejecutada solo tiene UC-01, REAL; lo planeado no aparece en ella', () => {
    expect(labUseCases.map((item) => item.id)).toEqual(['UC-01'])
    expect(labUseCases.map((item): string => item.existence)).toEqual(['real'])
    const planned = labNext.useCases.map((item) => item.id)
    expect(planned).toEqual(['UC-02', 'UC-03'])
    expect(labNext.useCases.map((item): string => item.existence)).toEqual(['planned', 'planned'])
    // Ningún texto de la parte ejecutada nombra un caso de uso planeado.
    const executed = strings({ labUseCases, labChapters, summary: labMeta.summary, scope: labMeta.scope })
    for (const id of planned) expect(executed.filter(([, text]) => text.includes(id))).toEqual([])
  })

  it('los planeados no afirman resultados: sin `rule.id` concretos y sin evidencia', () => {
    expect(ruleIds.length).toBeGreaterThan(0)
    for (const [path, text] of strings(labNext)) {
      for (const id of [...ruleIds, ...FIM_RULES]) {
        expect(new RegExp(`\\b${id}\\b`).test(text), `${path} nombra la regla ${id}`).toBe(false)
      }
    }
    for (const item of labNext.useCases) {
      expect(item.evidence.es).toBe('Ninguna todavía.')
      expect(item.evidence.en).toBe('None yet.')
    }
  })

  it('las fichas tienen todos sus campos en ES y EN', () => {
    for (const item of [...labUseCases, ...labNext.useCases]) {
      for (const [path, text] of strings(item)) expect(text.trim(), `${item.id}.${path}`).not.toBe('')
    }
  })
})

describe('Wazuh SOC Lab: frases prohibidas (08 §8 y §11)', () => {
  it('ningún texto del lab ni del hub, en ES o en EN, usa una frase prohibida', () => {
    expect(inLocale(ALL_TEXT, 'es').length).toBeGreaterThan(100)
    expect(forbiddenIn(inLocale(ALL_TEXT, 'es'))).toEqual([])
    expect(forbiddenIn(inLocale(ALL_TEXT, 'en'))).toEqual([])
  })

  it('el chequeo falla con una frase prohibida, y deja pasar el nombre de la vista Threat Hunting', () => {
    expect(forbiddenIn([['x', 'Alertas en vivo, powered by Wazuh']])).toHaveLength(3)
    expect(forbiddenIn([['x', 'Hice threat hunting en el lab']])).toHaveLength(1)
    expect(forbiddenIn([['x', 'La vista Threat Hunting del dashboard']])).toEqual([])
  })

  it('sin rayas en el texto (05 §Voz: frases cortas, sin cadenas de incisos)', () => {
    expect(ALL_TEXT.filter(([, text]) => text.includes('—'))).toEqual([])
  })
})

describe('Wazuh SOC Lab: capturas (08 §6, §7.4; figures.ts)', () => {
  it('cada figura tiene alt, pie y fuente en ES y EN, va a un capítulo que existe y reserva su tamaño', () => {
    for (const figure of labFigures) {
      for (const locale of LOCALES) {
        expect(figure.alt[locale].trim(), `${figure.id} alt ${locale}`).not.toBe('')
        expect(figure.caption[locale].trim(), `${figure.id} pie ${locale}`).not.toBe('')
        expect(figure.source[locale].trim(), `${figure.id} fuente ${locale}`).not.toBe('')
      }
      expect(ANCHORS).toContain(figure.chapter)
      expect(figure.src.startsWith('/lab/')).toBe(true)
      expect(figure.width).toBeGreaterThan(0)
      expect(figure.height).toBeGreaterThan(0)
      expect(figure.confidentiality).toBe('sanitized')
    }
  })
})

describe('Wazuh SOC Lab: diagramas (08 §5.1, §5.5; 03 §Diagramas)', () => {
  it('son los tres de 08 y su grafo es válido', () => {
    expect(labDiagrams.map((graph) => graph.id)).toEqual(['topology', 'event-path', 'decision-tree'])
    expect(labDiagrams.flatMap(checkGraph)).toEqual([])
  })

  it('la topología es un solo host: todos los nodos dentro de la estación de trabajo; sin 514/udp', () => {
    const topology = labDiagrams.find((graph) => graph.id === 'topology')
    const host = topology?.boundaries?.find((boundary) => boundary.id === 'host')
    expect([...(host?.nodes ?? [])].sort()).toEqual(topology?.nodes.map((node) => node.id).sort())
    expect(JSON.stringify(topology)).not.toContain('514/udp')
    expect(JSON.stringify(topology)).not.toMatch(/filebeat/i)
  })

  it.each(labDiagrams.flatMap((graph) => LOCALES.map((locale) => [graph.id, locale, graph] as const)))(
    'ninguna arista cruza un nodo ni una etiqueta tapa nada: %s (%s)',
    (_, locale, graph) => {
      const source: LayoutSource = {
        nodes: graph.nodes.map((n) => ({ id: n.id, label: n.label[locale] })),
        edges: graph.edges.map((e) => ({ from: e.from, to: e.to, label: e.label?.[locale] })),
        boundaries: graph.boundaries?.map((b) => ({ id: b.id, label: b.label[locale], nodes: b.nodes })),
        grid: graph.layout.grid,
        vertical: graph.layout.vertical,
      }
      expect(layoutProblems(gridLayout(source)), 'escritorio').toEqual([])
      expect(layoutProblems(verticalLayout(source)), 'móvil').toEqual([])
      for (const layout of [gridLayout(source), verticalLayout(source)]) {
        expect(Math.max(...layout.nodes.map((n) => n.lines.length))).toBeLessThanOrEqual(3)
      }
    },
  )
})
