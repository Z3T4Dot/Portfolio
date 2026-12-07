// Blueprint 05 (entidad primero, prosa por idioma) y 02 §Engineering Judgment. La prosa vive aparte del
// índice para que routes.ts, el sitemap y Home importen solo los metadatos; solo la lee el loader de
// la página del ensayo (corre en el build). content/judgment/__tests__ verifica que cada ensayo tenga
// los dos idiomas con la misma estructura.
import type { EssayProse, Localized } from '../schema'
import { en as alertIncidentEn } from './an-alert-is-not-an-incident/en'
import { es as alertIncidentEs } from './an-alert-is-not-an-incident/es'
import { en as frontendAccessEn } from './frontend-does-not-decide-access/en'
import { es as frontendAccessEs } from './frontend-does-not-decide-access/es'
import { en as markNotCapturedEn } from './mark-what-you-did-not-capture/en'
import { es as markNotCapturedEs } from './mark-what-you-did-not-capture/es'
import { en as migrationsCiEn } from './migrations-run-in-ci/en'
import { es as migrationsCiEs } from './migrations-run-in-ci/es'
import { en as modularFirstEn } from './modular-before-distributed/en'
import { es as modularFirstEs } from './modular-before-distributed/es'
import { en as refreshOnceEn } from './refresh-tokens-are-used-once/en'
import { es as refreshOnceEs } from './refresh-tokens-are-used-once/es'
import { en as engineFirstEn } from './test-the-engine-first/en'
import { es as engineFirstEs } from './test-the-engine-first/es'

/** Prosa de cada ensayo por slug, en los dos idiomas. */
export const essayProse: Readonly<Record<string, Localized<EssayProse>>> = {
  'modular-before-distributed': { es: modularFirstEs, en: modularFirstEn },
  'frontend-does-not-decide-access': { es: frontendAccessEs, en: frontendAccessEn },
  'an-alert-is-not-an-incident': { es: alertIncidentEs, en: alertIncidentEn },
  'migrations-run-in-ci': { es: migrationsCiEs, en: migrationsCiEn },
  'test-the-engine-first': { es: engineFirstEs, en: engineFirstEn },
  'refresh-tokens-are-used-once': { es: refreshOnceEs, en: refreshOnceEn },
  'mark-what-you-did-not-capture': { es: markNotCapturedEs, en: markNotCapturedEn },
}
