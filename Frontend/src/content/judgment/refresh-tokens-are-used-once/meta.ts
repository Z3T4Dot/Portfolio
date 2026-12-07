// Blueprint 07-current-projects/README.md §Ensayos con respaldo ("Rotar refresh tokens y detectar su
// reutilización": primera tanda, autoría fuerte) y quantum-erp-rental.md §9 (E3). Respaldo: la sección
// de seguridad y la tabla de failure modes del caso de la plataforma. Título distinto del de trabajo
// para caber en 60 caracteres con el sufijo del sitio (12). SANITIZADO: sin el nombre del producto
// mientras su caso sea `draft` (D7) ni valores de configuración que el caso no publica.
import type { EssayEntry } from '../../schema'

export const meta = {
  slug: 'refresh-tokens-are-used-once',
  publication: 'draft',
  title: { es: 'Un refresh token se usa una sola vez', en: 'A refresh token is used only once' },
  thesis: {
    es: 'Si cada refresh token sirve una sola vez, ver uno repetido indica que alguien más lo tiene, y la respuesta es revocar todas las sesiones.',
    en: 'If each refresh token works only once, seeing one twice means someone else has it, and the answer is to revoke every session.',
  },
  description: {
    es: 'Cómo la rotación de refresh tokens convierte un token robado en una señal, qué pasa si falla Redis y cuándo la regla saca a usuarios legítimos.',
    en: 'How rotating refresh tokens turns a stolen token into a signal, what happens if Redis fails, and when the rule logs out legitimate users.',
  },
  pillars: ['security'],
  backing: [
    { type: 'case', slug: 'quantum', section: 'security' },
    { type: 'case', slug: 'quantum', section: 'failure-modes' },
  ],
  updatedAt: '2026-10-20',
} satisfies EssayEntry
