// Blueprint 10 (ADR-0009, propuesto), 09 §2 (G1, G2, G5, G8), §4 y §20 (puntos 1 y 2), con la
// reescritura del juego del 2026-10-19 (09 §3).
import type { AdrMeta } from '../../schema'
import { DOCS } from '../docs'

export const meta: AdrMeta = {
  slug: '0009',
  publication: 'published',
  title: {
    es: 'Cyber Ops: simulación pura y determinista en TypeScript, vistas en el DOM y progreso solo en localStorage',
    en: 'Cyber Ops: a pure, deterministic TypeScript simulation, DOM views and progress only in localStorage',
  },
  status: 'proposed',
  date: '2026-10-05',
  description: {
    es: 'Cómo está hecho Cyber Ops: una simulación en TypeScript puro con semilla, vistas en React y en el DOM sin Canvas, y el progreso guardado solo en el navegador.',
    en: 'How Cyber Ops is built: a pure TypeScript simulation with a seed, React and DOM views without Canvas, and progress stored only in the browser.',
  },
  related: {
    adrs: ['0002', '0008', '0012', '0013'],
    docs: [DOCS.cyberOps, DOCS.technical],
  },
  updatedAt: '2026-10-20',
}
