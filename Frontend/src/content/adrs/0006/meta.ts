// Blueprint 10 (ADR-0006) y 00 D2: "no usar librería de animación en V1", aprobado con el blueprint el
// 2026-10-06. 10 lo lista como propuesto; 00 registra la aprobación de D2, así que va como aceptado.
import type { AdrMeta } from '../../schema'
import { DOCS } from '../docs'

export const meta: AdrMeta = {
  slug: '0006',
  publication: 'published',
  title: {
    es: 'Movimiento con CSS y View Transitions, sin librería de animación',
    en: 'Motion with CSS and View Transitions, without an animation library',
  },
  status: 'accepted',
  date: '2026-10-06',
  description: {
    es: 'Por qué el movimiento del sitio se hace con CSS y View Transitions y no con una librería de animación, y cómo respeta la preferencia de reducir movimiento.',
    en: 'Why motion on this site is built with CSS and View Transitions instead of an animation library, and how it respects the reduced motion preference.',
  },
  related: {
    adrs: ['0005', '0009', '0013'],
    docs: [DOCS.readme, DOCS.visual, DOCS.technical],
  },
  updatedAt: '2026-10-20',
}
