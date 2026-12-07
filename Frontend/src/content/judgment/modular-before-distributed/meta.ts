// Blueprint 10 §Ensayos de Engineering Judgment ("modular antes que distribuido", respaldado desde el
// 2026-10-06) y 02 §Engineering Judgment. Respaldo: las decisiones "sdk-runtime" y "processes" y las
// lecciones del caso de la plataforma (content/projects/quantum, redacción confirmada por César), y el
// ADR-0007 de este sitio (la misma regla en un frontend; se enlaza solo cuando esté publicado).
// SANITIZADO: la prosa no nombra el producto mientras su caso sea `draft` (D7). Borrador por decisión
// de César (2026-10-21): los ensayos que dependen de Quantum esperan el permiso de Brandex, aunque el
// ADR-0007 ya sea visible; casi todo su contenido sale del caso.
import type { EssayEntry } from '../../schema'

export const meta = {
  slug: 'modular-before-distributed',
  publication: 'draft',
  title: { es: 'Modular antes que distribuido', en: 'Modular before distributed' },
  thesis: {
    es: 'Hago cumplir las fronteras entre módulos desde el principio y separo procesos solo cuando una razón operacional lo pide.',
    en: 'I enforce module boundaries from the start and split processes only when an operational reason calls for it.',
  },
  description: {
    es: 'Por qué hoy empezaría con un monolito modular y pruebas de arquitectura, y llevaría un módulo a su propio proceso solo con una razón operacional.',
    en: 'Why today I would start with a modular monolith and architecture tests, and move a module into its own process only for an operational reason.',
  },
  pillars: ['engineering'],
  backing: [
    { type: 'case', slug: 'quantum', section: 'decisions' },
    { type: 'case', slug: 'quantum', section: 'lessons' },
    { type: 'adr', slug: '0007' },
  ],
  updatedAt: '2026-10-21',
} satisfies EssayEntry
