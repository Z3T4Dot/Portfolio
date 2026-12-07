// Blueprint 10 (ADR-0008, propuesto; plantilla CSP ajustada tras el spike el 2026-10-06), 04 §Seguridad de
// un sitio estático, 11 §8 y 13 §_headers.
import type { AdrMeta } from '../../schema'
import { DOCS } from '../docs'

export const meta: AdrMeta = {
  slug: '0008',
  publication: 'published',
  title: {
    es: 'Fronteras de seguridad del sitio estático: CSP estricta con hashes, sin terceros ni secretos en runtime',
    en: 'Security boundaries of the static site: a strict CSP with hashes, no third parties and no runtime secrets',
  },
  status: 'proposed',
  date: '2026-10-05',
  description: {
    es: 'Qué protege a un sitio sin servidor: una CSP estricta con hashes por ruta, cabeceras generadas en el build, ningún script de terceros y fuentes propias.',
    en: 'What protects a site without a server: a strict CSP with per-route hashes, headers generated at build time, no third-party scripts and self-hosted fonts.',
  },
  related: {
    adrs: ['0001', '0010', '0011'],
    docs: [DOCS.quality, DOCS.deployment, DOCS.spike, DOCS.technical],
  },
  updatedAt: '2026-10-20',
}
