// Blueprint 07-current-projects/README.md §Ensayos con respaldo (primera tanda, autoría fuerte) y
// quantum-erp-rental.md §3 (madurez del motor) y §9 (E4: spike de Fase 0 de ADR-023 como compuerta).
// Respaldo: la sección de implementación (motor de workflows) y la de seguridad del caso de la
// plataforma. SANITIZADO: sin el nombre del producto mientras su caso sea `draft` (D7).
import type { EssayEntry } from '../../schema'

export const meta = {
  slug: 'test-the-engine-first',
  publication: 'draft',
  title: {
    es: 'Probar el motor antes de apoyar dinero en él',
    en: 'Test the engine before you put money on it',
  },
  thesis: {
    es: 'Un componente propio que nunca corrió de punta a punta se prueba completo antes de que algo con valor dependa de él.',
    en: 'An in-house component that has never run end to end gets tested in full before anything of value depends on it.',
  },
  description: {
    es: 'Por qué un spike con resultados escritos fue la compuerta antes de apoyar saldo y stock en el motor de workflows, y cuándo ese spike solo retrasa.',
    en: 'Why a spike with written results was the gate before putting balance and stock on the workflow engine, and when such a spike only slows you down.',
  },
  pillars: ['engineering'],
  backing: [
    { type: 'case', slug: 'quantum', section: 'implementation' },
    { type: 'case', slug: 'quantum', section: 'security' },
  ],
  updatedAt: '2026-10-20',
} satisfies EssayEntry
