// Blueprint 10 (ADR-0002, propuesto), 00 §Alcance V1 ("frontend estático, sin backend") y 14 §V2 (los
// disparadores que justificarían un backend).
import type { AdrMeta } from '../../schema'
import { DOCS } from '../docs'

export const meta: AdrMeta = {
  slug: '0002',
  publication: 'published',
  title: {
    es: 'Frontend estático primero; backend solo cuando una funcionalidad necesite estado en servidor',
    en: 'Static frontend first; a backend only when a feature needs server-side state',
  },
  status: 'proposed',
  date: '2026-10-05',
  description: {
    es: 'Por qué la primera versión del sitio no tiene backend, qué superficie de seguridad evita y qué necesidades concretas justificarían construir uno.',
    en: 'Why the first version of this site has no backend, what security surface that avoids, and which concrete needs would justify building one.',
  },
  related: {
    adrs: ['0001', '0008', '0009', '0011'],
    docs: [DOCS.readme, DOCS.future, DOCS.technical],
  },
  updatedAt: '2026-10-20',
}
