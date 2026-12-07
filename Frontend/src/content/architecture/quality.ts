// Blueprint 11 §10 (política de evidencia de calidad: cada número es MEDIDO, con herramienta, versión,
// fecha, dispositivo y método, o no aparece) y 00 §Contrato de autenticidad, eje 2 (DEL REPOSITORIO, con
// la fecha del conteo). Las listas empiezan vacías a propósito: la página no muestra el bloque hasta que
// haya un dato. Se llenan después de medir sobre un build (`npm run build && npm run measure`; más
// adelante Lighthouse y axe sobre el preview), copiando el valor tal como lo informa la herramienta.
//
// Medido el 2026-10-21 sobre el build de esa fecha (`npm run build && npm run measure`), tal como lo
// informó la herramienta. Al volver a medir se reemplaza el valor y la fecha, aunque empeore.
import type { QualityMetric, RepositoryCount } from '../schema'

const MEASURE_METHOD = {
  es: 'Build de producción local de /es/: cada script y modulepreload de su HTML y sus imports estáticos, comprimidos con brotli calidad 11. Propio son los módulos de src/; el resto es framework.',
  en: 'Local production build of /es/: every script and modulepreload in its HTML plus their static imports, compressed with brotli quality 11. Own code is the modules in src/; the rest is framework.',
}

/** Mediciones publicadas, la más reciente de cada tipo (11 §10: "el snapshot más reciente, no el mejor"). */
export const qualityEvidence: readonly QualityMetric[] = [
  {
    id: 'home-own-js',
    value: '14.33 KiB',
    label: {
      es: 'JavaScript propio que pide la Home, con un techo de 15 KiB (ADR-0013)',
      en: 'Own JavaScript the Home page requests, against a 15 KiB ceiling (ADR-0013)',
    },
    source: {
      type: 'measured',
      tool: 'scripts/measure.mjs (zlib de Node 24.14)',
      date: '2026-10-21',
      method: MEASURE_METHOD,
    },
  },
  {
    id: 'home-total-js',
    value: '109.14 KiB',
    label: {
      es: 'JavaScript total de la Home, framework incluido, con un techo de 115 KiB (ADR-0013)',
      en: 'Total JavaScript of the Home page, framework included, against a 115 KiB ceiling (ADR-0013)',
    },
    source: {
      type: 'measured',
      tool: 'scripts/measure.mjs (zlib de Node 24.14)',
      date: '2026-10-21',
      method: MEASURE_METHOD,
    },
  },
]

/** Conteos del repositorio (tests, ADRs), con la fecha y la forma del conteo. */
export const repositoryCounts: readonly RepositoryCount[] = [
  {
    id: 'unit-tests',
    value: '1023',
    label: {
      es: 'pruebas unitarias y de componentes, todas en verde',
      en: 'unit and component tests, all passing',
    },
    source: {
      type: 'repository',
      countedAt: '2026-10-21',
      how: {
        es: 'Total que informa Vitest al correr npm test sobre el repositorio.',
        en: 'Total reported by Vitest when running npm test on the repository.',
      },
    },
  },
  {
    id: 'adrs',
    value: '13',
    label: { es: 'ADRs publicados', en: 'published ADRs' },
    source: {
      type: 'repository',
      countedAt: '2026-10-21',
      how: {
        es: 'Entradas publicadas en src/content/adrs.',
        en: 'Published entries in src/content/adrs.',
      },
    },
  },
]
