// Blueprint 10 (ADR-0001, aceptado el 2026-10-06 con la evidencia del spike D4) y 00 D4. Migrado de
// docs/adr/0001-prerender-con-react-router.md (F8): desde aquí, esta es la única fuente.
import type { AdrMeta } from '../../schema'
import { DOCS } from '../docs'

export const meta: AdrMeta = {
  slug: '0001',
  publication: 'published',
  title: {
    es: 'React Router 8 en modo framework con prerender en build',
    en: 'React Router 8 in framework mode with build-time prerendering',
  },
  status: 'accepted',
  date: '2026-10-06',
  description: {
    es: 'Por qué cada página del sitio se genera como HTML en el build con React Router en modo framework, en lugar de una SPA o de Next.js.',
    en: 'Why every page of this site is generated as HTML at build time with React Router in framework mode, instead of a single-page app or Next.js.',
  },
  related: {
    adrs: ['0008', '0010', '0013'],
    docs: [DOCS.spike, DOCS.technical, DOCS.seo, DOCS.quality],
  },
  updatedAt: '2026-10-20',
}
