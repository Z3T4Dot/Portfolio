// Rótulos de /architecture/ (02 §Architecture (este sitio)) y de las páginas de ADR (10 §Formato).
// Llegan por los loaders, en el idioma pedido, y no por el bundle de i18n: así no pesan en el JS de las
// demás páginas (ADR-0013: el código propio de Home tiene techo; el mismo criterio que
// content/home/copy.ts y content/lab/copy.ts). `{number}` se reemplaza al dibujar.
import type { AdrStatus, Localized } from '../schema'

export interface ArchitectureCopy {
  /** Una etiqueta por AdrStatus; la usan las dos páginas. */
  status: Record<AdrStatus, Localized>
  supersededBy: Localized // "Reemplazado por ADR-{number}"
  /** /architecture/ */
  page: {
    system: Localized
    diagramNote: Localized
    decisions: Localized
    decisionsCaption: Localized
    noDecisions: Localized
    columns: { number: Localized; title: Localized; status: Localized; date: Localized }
    evidence: Localized
    stale: Localized
    checks: Localized
    checksCaption: Localized
    checkColumns: { command: Localized; catches: Localized }
    next: Localized
    repository: Localized
    repositoryLink: Localized
  }
  /** La página de un ADR (10 §Formato). */
  adr: {
    status: Localized
    date: Localized
    updated: Localized
    context: Localized
    decision: Localized
    alternatives: Localized
    tradeoffs: Localized
    gains: Localized
    losses: Localized
    consequences: Localized
    revisitIf: Localized
    changes: Localized
    related: Localized
    relatedAdrs: Localized
    relatedDocs: Localized
    closing: Localized
    next: Localized // "Siguiente decisión: ADR-{number}"
    all: Localized
    contact: Localized
  }
}

export const architectureCopy = {
  status: {
    proposed: { es: 'Propuesto', en: 'Proposed' },
    accepted: { es: 'Aceptado', en: 'Accepted' },
    superseded: { es: 'Reemplazado', en: 'Superseded' },
  },
  supersededBy: { es: 'Reemplazado por ADR-{number}', en: 'Superseded by ADR-{number}' },
  page: {
    system: { es: 'El sistema', en: 'The system' },
    diagramNote: {
      es: 'Dibujado a partir del código de este repositorio.',
      en: 'Drawn from the code in this repository.',
    },
    decisions: { es: 'Decisiones', en: 'Decisions' },
    decisionsCaption: {
      es: 'Registros de decisión de arquitectura (ADR) de este sitio, con su estado y su fecha',
      en: 'Architecture decision records (ADRs) of this site, with their status and date',
    },
    noDecisions: {
      es: 'Todavía no hay registros de decisión publicados.',
      en: 'There are no published decision records yet.',
    },
    columns: {
      number: { es: 'Número', en: 'Number' },
      title: { es: 'Decisión', en: 'Decision' },
      status: { es: 'Estado', en: 'Status' },
      date: { es: 'Fecha', en: 'Date' },
    },
    evidence: { es: 'Evidencia de calidad', en: 'Quality evidence' },
    stale: { es: 'Medición de hace más de seis meses.', en: 'Measured more than six months ago.' },
    checks: { es: 'Cómo lo verifico', en: 'How I check it' },
    checksCaption: {
      es: 'Chequeos que existen hoy en el repositorio y qué revisa cada uno',
      en: 'Checks that exist in the repository today and what each one reviews',
    },
    checkColumns: {
      command: { es: 'Comando', en: 'Command' },
      catches: { es: 'Qué revisa', en: 'What it checks' },
    },
    next: { es: 'Lo que viene', en: 'What comes next' },
    repository: { es: 'Repositorio', en: 'Repository' },
    repositoryLink: { es: 'Ver el repositorio en GitHub', en: 'See the repository on GitHub' },
  },
  adr: {
    status: { es: 'Estado', en: 'Status' },
    date: { es: 'Fecha', en: 'Date' },
    updated: { es: 'Actualizado', en: 'Updated' },
    context: { es: 'Contexto', en: 'Context' },
    decision: { es: 'Decisión', en: 'Decision' },
    alternatives: { es: 'Alternativas descartadas', en: 'Alternatives ruled out' },
    tradeoffs: { es: 'Trade-offs', en: 'Trade-offs' },
    gains: { es: 'Se gana', en: 'What I gain' },
    losses: { es: 'Se pierde', en: 'What I lose' },
    consequences: { es: 'Consecuencias', en: 'Consequences' },
    revisitIf: { es: 'Revisar si', en: 'Revisit if' },
    changes: { es: 'Cambios respecto del blueprint', en: 'Changes from the blueprint' },
    related: { es: 'Relacionado', en: 'Related' },
    relatedAdrs: { es: 'Otros ADRs', en: 'Other ADRs' },
    relatedDocs: { es: 'Documentos del repositorio', en: 'Repository documents' },
    closing: { es: 'Siguiente paso', en: 'Next step' },
    next: { es: 'Siguiente decisión: ADR-{number}', en: 'Next decision: ADR-{number}' },
    all: { es: 'Ver todas las decisiones', en: 'See all decisions' },
    contact: { es: 'Contactar', en: 'Get in touch' },
  },
} satisfies ArchitectureCopy
