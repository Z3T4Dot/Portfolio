// Blueprint 05 §Estructura (judgment/index.ts: el único archivo que lista los ensayos, en orden) y 02
// Home bloque 3 ("Cómo pienso": los primeros visibles, con su tesis en una línea). 10 §Ensayos: un
// ensayo solo se publica si un caso, un capítulo del lab o un ADR lo respalda. Regla de César
// (2026-10-21): se publica el ensayo con al menos un respaldo visible en producción (un capítulo del
// Wazuh SOC Lab o un ADR publicado); el que solo respalda un caso `draft` queda en `draft`.
// essays.test.ts falla si un ensayo publicado no tiene respaldo visible.
import { publishedOnly } from '../publication'
import type { EssayEntry } from '../schema'
import { meta as alertIncident } from './an-alert-is-not-an-incident/meta'
import { meta as frontendAccess } from './frontend-does-not-decide-access/meta'
import { meta as markNotCaptured } from './mark-what-you-did-not-capture/meta'
import { meta as migrationsCi } from './migrations-run-in-ci/meta'
import { meta as modularFirst } from './modular-before-distributed/meta'
import { meta as refreshOnce } from './refresh-tokens-are-used-once/meta'
import { meta as engineFirst } from './test-the-engine-first/meta'

/** Todos los ensayos en orden, también los `draft`. Solo para la verificación de integridad y los loaders. */
export const allEssays: readonly EssayEntry[] = [
  modularFirst,
  frontendAccess,
  alertIncident,
  migrationsCi,
  engineFirst,
  refreshOnce,
  markNotCaptured,
]

/** Índice publicado (05, verificación 10). */
export const essays = publishedOnly(allEssays)
