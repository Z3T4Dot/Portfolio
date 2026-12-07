// Blueprint 10 (ADR-0011, propuesto), 04 §Stack (Analítica) y 14 §V2 (analítica propia como disparador).
import type { AdrMeta } from '../../schema'
import { DOCS } from '../docs'

export const meta: AdrMeta = {
  slug: '0011',
  publication: 'published',
  title: {
    es: 'Sin analítica en la primera versión',
    en: 'No analytics in the first version',
  },
  status: 'proposed',
  date: '2026-10-05',
  description: {
    es: 'Por qué el sitio no mide visitas: privacidad, ningún banner de cookies y una CSP sin terceros, a cambio de no tener datos de cómo se usa.',
    en: 'Why this site does not measure visits: privacy, no cookie banner and a CSP without third parties, in exchange for having no data on how it is used.',
  },
  related: {
    adrs: ['0002', '0008', '0010'],
    docs: [DOCS.technical, DOCS.future, DOCS.deployment],
  },
  updatedAt: '2026-10-21',
}
