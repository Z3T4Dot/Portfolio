// Blueprint 10 (ADR-0004, propuesto), 00 §Contrato de autenticidad y 05 §Verificación de integridad.
import type { AdrMeta } from '../../schema'
import { DOCS } from '../docs'

export const meta: AdrMeta = {
  slug: '0004',
  publication: 'published',
  title: {
    es: 'El contrato de autenticidad vive en el modelo de datos y se verifica en código',
    en: 'The authenticity contract lives in the data model and is checked in code',
  },
  status: 'proposed',
  date: '2026-10-05',
  description: {
    es: 'Cómo el sitio impide publicar un número sin fuente, mezclar lo real con lo planeado o dejar a la vista un borrador: tipos, tests y chequeos del build.',
    en: 'How the site prevents publishing a number without a source, mixing what is real with what is planned, or exposing a draft: types, tests and build checks.',
  },
  related: {
    adrs: ['0003', '0007'],
    docs: [DOCS.readme, DOCS.content, DOCS.quality],
  },
  updatedAt: '2026-10-20',
}
