// Blueprint 10 (ADR-0007, propuesto) y 04 §Responsabilidades y reglas de dependencia.
import type { AdrMeta } from '../../schema'
import { DOCS } from '../docs'

export const meta: AdrMeta = {
  slug: '0007',
  publication: 'published',
  title: {
    es: 'Frontend modular por features con reglas de importación verificadas por lint',
    en: 'Modular frontend by feature, with import rules enforced by lint',
  },
  status: 'proposed',
  date: '2026-10-05',
  description: {
    es: 'Cómo se separa el código del sitio en capas y features, y por qué las reglas de dependencia las hace cumplir ESLint en lugar de una convención.',
    en: 'How the code of this site is split into layers and features, and why ESLint enforces the dependency rules instead of a convention.',
  },
  related: {
    adrs: ['0004', '0009'],
    docs: [DOCS.technical, DOCS.quality],
  },
  updatedAt: '2026-10-20',
}
