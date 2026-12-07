// Blueprint 07-current-projects/README.md §Ensayos con respaldo ("Si la migración no corre en CI, la
// prueba es producción": primera tanda, autoría fuerte) y quantum-erp-rental.md §9 (E6). El título de
// trabajo es también un principio publicado en About; mientras el ensayo sea `draft`, su título no puede
// aparecer en el build (05, verificación 10), así que se usa otro. Respaldo: la sección de
// implementación (entrega) y las lecciones del caso de la plataforma. SANITIZADO (D7).
import type { EssayEntry } from '../../schema'

export const meta = {
  slug: 'migrations-run-in-ci',
  publication: 'draft',
  title: {
    es: 'Una suite en verde no prueba las migraciones',
    en: 'A green test suite does not test migrations',
  },
  thesis: {
    es: 'Si ninguna prueba aplica las migraciones sobre una base limpia, el primer entorno que las prueba es producción.',
    en: 'If no test applies the migrations to a clean database, production is the first environment that does.',
  },
  description: {
    es: 'Por qué un despliegue no está validado hasta que el sistema levanta desde cero en CI, y qué no detecta una base limpia: los datos que ya existen.',
    en: 'Why a deployment is not validated until the system comes up from scratch in CI, and what a clean database misses: the data that already exists.',
  },
  pillars: ['engineering'],
  backing: [
    { type: 'case', slug: 'quantum', section: 'implementation' },
    { type: 'case', slug: 'quantum', section: 'lessons' },
  ],
  updatedAt: '2026-10-20',
} satisfies EssayEntry
