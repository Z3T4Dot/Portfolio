// Rótulos fijos de /judgment/ y /judgment/:slug/ (02 §Engineering Judgment: las cuatro partes del ensayo
// y lo que lo respalda; 02 §CTAs: el respaldo y Contactar). Llegan por los loaders, ya en el idioma de la
// página, y no por el bundle de i18n: así no pesan en el JS de las demás páginas (ADR-0013, el mismo
// criterio que content/home/copy.ts y content/lab/copy.ts). `{title}`, `{chapter}`, `{number}` y
// `{minutes}` los reemplaza features/judgment/data.ts.
import type { EssayPartId, LabChapterAnchor, Localized } from '../schema'

export interface JudgmentCopy {
  list: Localized // nombre de la lista del índice
  parts: Record<EssayPartId, Localized> // títulos de las cuatro partes, en el orden de 02
  meta: { pillars: Localized; updated: Localized; reading: Localized }
  readingTime: Localized // "{minutes} min"
  backedBy: Localized
  // Tipo de cada respaldo (EssayBacking). Lo que no es visible se muestra sin nombre (05, verificación 10).
  backing: { case: Localized; lab: Localized; adr: Localized; unpublished: Localized }
  // Etiquetas del índice: qué respalda cada ensayo, en texto.
  tags: { case: Localized; caseUnpublished: Localized; lab: Localized; adr: Localized }
  labChapters: Record<LabChapterAnchor, Localized> // los capítulos de 08 §7.3
  closing: Localized // nombre de la navegación de cierre
  cta: { case: Localized; lab: Localized; adr: Localized; all: Localized; contact: Localized }
}

export const judgmentCopy = {
  list: { es: 'Ensayos', en: 'Essays' },
  parts: {
    claim: { es: 'La afirmación', en: 'The claim' },
    context: { es: 'Dónde la aprendí', en: 'Where I learned it' },
    wrong: { es: 'Cuándo estaría equivocada', en: 'When it would be wrong' },
    evidence: { es: 'La evidencia', en: 'The evidence' },
  },
  meta: {
    pillars: { es: 'Pilares', en: 'Pillars' },
    updated: { es: 'Actualizado', en: 'Updated' },
    reading: { es: 'Lectura', en: 'Reading time' },
  },
  readingTime: { es: '{minutes} min', en: '{minutes} min' },
  backedBy: { es: 'Respaldo', en: 'Backed by' },
  backing: {
    case: { es: 'Caso de estudio', en: 'Case study' },
    lab: { es: 'Wazuh SOC Lab', en: 'Wazuh SOC Lab' },
    adr: { es: 'ADR', en: 'ADR' },
    unpublished: { es: 'Aún no publicado', en: 'Not yet published' },
  },
  tags: {
    case: { es: 'Caso {title}', en: '{title} case study' },
    caseUnpublished: { es: 'Caso de estudio aún no publicado', en: 'Case study not yet published' },
    lab: { es: 'Wazuh SOC Lab: {chapter}', en: 'Wazuh SOC Lab: {chapter}' },
    adr: { es: 'ADR-{number}', en: 'ADR-{number}' },
  },
  labChapters: {
    architecture: { es: 'Arquitectura', en: 'Architecture' },
    deployment: { es: 'Despliegue', en: 'Deployment' },
    detection: { es: 'Detección', en: 'Detection' },
    test: { es: 'Prueba controlada', en: 'Controlled test' },
    investigation: { es: 'Investigación', en: 'Investigation' },
    response: { es: 'Respuesta', en: 'Response' },
    lessons: { es: 'Lecciones aprendidas', en: 'Lessons learned' },
  },
  closing: { es: 'Siguiente paso', en: 'Next step' },
  cta: {
    case: { es: 'Leer el caso de {title}', en: 'Read the {title} case study' },
    lab: { es: 'Ver la evidencia en el Wazuh SOC Lab', en: 'See the evidence in the Wazuh SOC Lab' },
    adr: { es: 'Leer el ADR-{number}', en: 'Read ADR-{number}' },
    all: { es: 'Ver todos los ensayos', en: 'See all essays' },
    contact: { es: 'Contactar', en: 'Get in touch' },
  },
} satisfies JudgmentCopy
