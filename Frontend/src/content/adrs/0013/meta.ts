// Blueprint 10 (ADR-0013, aceptado el 2026-10-06 con las cifras confirmadas por César) y 11 §7. Migrado de
// docs/adr/0013-presupuesto-de-javascript.md (F8): desde aquí, esta es la única fuente.
import type { AdrMeta } from '../../schema'
import { DOCS } from '../docs'

export const meta: AdrMeta = {
  slug: '0013',
  publication: 'published',
  title: {
    es: 'Presupuesto de JavaScript: código propio aparte y techo total sobre la línea base medida',
    en: 'JavaScript budget: own code counted apart and a total ceiling over the measured baseline',
  },
  status: 'accepted',
  date: '2026-10-06',
  description: {
    es: 'Por qué el sitio mide su JavaScript en dos presupuestos, el código propio y el total, en lugar de un solo número que el framework ya superaba por sí mismo.',
    en: 'Why the site measures its JavaScript against two budgets, its own code and the total, instead of a single number the framework already exceeded on its own.',
  },
  related: {
    adrs: ['0001', '0006', '0009'],
    docs: [DOCS.spike, DOCS.quality, DOCS.technical],
  },
  updatedAt: '2026-10-20',
}
