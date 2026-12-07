// Blueprint 07-current-projects/README.md §Ensayos con respaldo (primera tanda, autoría fuerte) y
// quantum-erp-rental.md §9 (E1: ADR-022, PEP/PDP). Respaldo: la decisión "server-authz" y la sección de
// seguridad del caso de la plataforma. SANITIZADO: la prosa no nombra el producto mientras su caso sea
// `draft` (D7) ni da detalles explotables (06 §Sanitización).
import type { EssayEntry } from '../../schema'

export const meta = {
  slug: 'frontend-does-not-decide-access',
  publication: 'draft',
  title: {
    es: 'Por qué el frontend no decide quién puede qué',
    en: 'Why the frontend does not decide permissions',
  },
  thesis: {
    es: 'El servidor decide quién puede hacer qué, en cada petición; el frontend solo adapta la interfaz a esa decisión.',
    en: 'The server decides who can do what, on every request; the frontend only adapts the interface to that decision.',
  },
  description: {
    es: 'Por qué la autorización se decide en el servidor y en cada petición, qué cuesta que falle cerrada y en qué casos el cliente sí tiene que decidir.',
    en: 'Why authorization is decided on the server and on every request, what it costs to fail closed, and when the client does have to decide.',
  },
  pillars: ['security', 'engineering'],
  backing: [
    { type: 'case', slug: 'quantum', section: 'decisions' },
    { type: 'case', slug: 'quantum', section: 'security' },
  ],
  updatedAt: '2026-10-20',
} satisfies EssayEntry
