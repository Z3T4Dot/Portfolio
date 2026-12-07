// Blueprint 10 (ADR-0010, aceptado), 00 D3 (aprobado por César el 2026-10-06) y 13 §Hosting.
import type { AdrMeta } from '../../schema'
import { DOCS } from '../docs'

export const meta: AdrMeta = {
  slug: '0010',
  publication: 'published',
  title: {
    es: 'Cloudflare Pages como hosting, con subida directa desde el CI',
    en: 'Cloudflare Pages for hosting, with direct upload from CI',
  },
  status: 'accepted',
  date: '2026-10-06',
  description: {
    es: 'Por qué el sitio se servirá desde Cloudflare Pages: cabeceras por ruta, una página de error real por idioma, previews por rama y rollback sin servidor propio.',
    en: 'Why the site will be served from Cloudflare Pages: per-route headers, a real error page per language, branch previews and rollback without running a server.',
  },
  related: {
    adrs: ['0001', '0002', '0008', '0011'],
    docs: [DOCS.deployment, DOCS.readme, DOCS.spike],
  },
  updatedAt: '2026-10-21',
}
