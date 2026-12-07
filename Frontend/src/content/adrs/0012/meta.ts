// Blueprint 10 (ADR-0012, propuesto), 09 §2 (G3, G4), §6.7 (reescrito el 2026-10-19: "el equivalente sin
// tiempo es el modo por defecto, y aquí es el único") y §20 (punto 3: alternativas).
import type { AdrMeta } from '../../schema'
import { DOCS } from '../docs'

export const meta: AdrMeta = {
  slug: '0012',
  publication: 'published',
  title: {
    es: 'Misiones de Cyber Ops sin límite de tiempo',
    en: 'Cyber Ops missions without a time limit',
  },
  status: 'proposed',
  date: '2026-10-05',
  description: {
    es: 'Por qué las misiones de Cyber Ops no tienen límite de tiempo: se juegan leyendo logs y escribiendo comandos, con teclado y con lector de pantalla.',
    en: 'Why Cyber Ops missions have no time limit: they are played by reading logs and typing commands, with a keyboard and with a screen reader.',
  },
  related: {
    adrs: ['0009'],
    docs: [DOCS.cyberOps],
  },
  updatedAt: '2026-10-20',
}
