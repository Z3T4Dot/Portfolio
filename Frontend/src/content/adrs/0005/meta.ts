// Blueprint 10 (ADR-0005, aceptado), 00 D1 (aprobado por César el 2026-10-06) y 04 §Stack (Estilos).
import type { AdrMeta } from '../../schema'
import { DOCS } from '../docs'

export const meta: AdrMeta = {
  slug: '0005',
  publication: 'published',
  title: {
    es: 'CSS Modules con tokens CSS en lugar de Tailwind',
    en: 'CSS Modules with CSS tokens instead of Tailwind',
  },
  status: 'accepted',
  date: '2026-10-06',
  description: {
    es: 'Por qué los estilos del sitio se escriben en CSS Modules junto a cada componente, con los tokens de diseño como única fuente, y no con Tailwind.',
    en: 'Why the styles of this site are written as CSS Modules next to each component, with design tokens as the single source, and not with Tailwind.',
  },
  related: {
    adrs: ['0006', '0008'],
    docs: [DOCS.readme, DOCS.technical, DOCS.visual],
  },
  updatedAt: '2026-10-20',
}
