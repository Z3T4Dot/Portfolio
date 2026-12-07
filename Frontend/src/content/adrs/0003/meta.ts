// Blueprint 10 (ADR-0003, propuesto) y 05 §Opciones evaluadas (A, B y C; sin librería de i18n).
import type { AdrMeta } from '../../schema'
import { DOCS } from '../docs'

export const meta: AdrMeta = {
  slug: '0003',
  publication: 'published',
  title: {
    es: 'Contenido por entidad, con prosa por idioma y datos tipados, sin librería de i18n',
    en: 'Content by entity, with prose per language and typed data, without an i18n library',
  },
  status: 'proposed',
  date: '2026-10-05',
  description: {
    es: 'Cómo se escribe y se traduce el contenido del sitio: una carpeta por entidad, la prosa de cada idioma lado a lado y los datos tipados una sola vez.',
    en: 'How the content of this site is written and translated: one folder per entity, the prose for each language side by side and typed data stored only once.',
  },
  related: {
    adrs: ['0004', '0013'],
    docs: [DOCS.content, DOCS.technical],
  },
  updatedAt: '2026-10-20',
}
