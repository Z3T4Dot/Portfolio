// Blueprint 10 §Formato y 05 §Opciones evaluadas, §Estructura y §Prosa en MDX. Lo que cambió respecto de
// 05 sale del código al 2026-10-20 (content/about, content/adrs, content/home). Texto fuente (C5).
import type { AdrProse } from '../../schema'

export const es = {
  context: [
    'El sitio está en español y en inglés desde el inicio, y escribo primero en español.',
    'Gran parte del contenido no se traduce: stack, fechas, estado, clasificación, diagramas y slugs. Si esos datos se copian por idioma, con el tiempo se desincronizan.',
    'El idioma ya viene en la URL (`/es/`, `/en/`), así que el router sabe qué idioma pedir.',
  ],
  decision: [
    'Cada entidad tiene su carpeta en `src/content/`: los datos neutrales van una sola vez en `meta.ts` y la prosa de cada idioma va lado a lado. Los textos cortos son campos `Localized` (`{ es, en }`).',
    'Los mensajes de interfaz viven en `src/i18n/messages/`: `es.ts` define la forma y `en.ts` la cumple o no compila. No uso librería de i18n: un helper tipado, `createT`, resuelve cada clave con sus parámetros.',
  ],
  alternatives: [
    {
      option: 'Un árbol por idioma (`content/es/…` y `content/en/…`)',
      whyNot:
        'Quien traduce ve un idioma completo, pero los datos que no se traducen quedan duplicados o partidos entre carpetas, y verificar la paridad es difícil. Agregar un proyecto obliga a tocar dos árboles.',
    },
    {
      option: 'Todo en objetos de TypeScript con `{ es, en }`',
      whyNot:
        'Todo queda tipado, pero la prosa larga en strings es incómoda de escribir y de revisar. Lo uso solo para textos cortos y para prosa corta de formato fijo.',
    },
    {
      option: 'Una librería de i18n',
      whyNot:
        'El router ya da el idioma, y el compilador ya verifica las claves, los parámetros y la paridad entre `es.ts` y `en.ts`. Una librería sumaría una dependencia al JavaScript de cada página para un problema que ya está resuelto.',
    },
  ],
  tradeoffs: {
    gains: [
      'Cada dato existe una vez, las dos prosas están lado a lado y la paridad la verifica el compilador o un test.',
      'Agregar una entidad es agregar una carpeta.',
    ],
    losses: [
      'Quien traduce trabaja entidad por entidad.',
      'Conviven dos formatos de prosa (MDX y TypeScript), con dos formas de verificarlos.',
    ],
  },
  consequences: [
    'La prosa MDX de un caso se carga solo en el idioma de la página, como un chunk diferido.',
    'Un MDX solo puede usar los componentes de una lista fija y no puede tener `import`: un plugin de remark lo impide en el build.',
    'La Home recibe sus rótulos por el `loader` y no por los mensajes de interfaz, para no sumar texto al JavaScript inicial (ADR-0013).',
  ],
  revisitIf: [
    'El sitio suma un tercer idioma, o alguien que traduce sin leer TypeScript.',
    'La prosa en TypeScript crece hasta ser incómoda de revisar: en ese caso pasa a MDX sin cambiar su tipo.',
  ],
  changes: [
    {
      date: '2026-10-20',
      text: 'El blueprint 05 preveía MDX para la prosa de cada entidad. Hoy los casos usan MDX, pero About y estos ADRs usan TypeScript (`es.ts` y `en.ts`), porque su prosa es corta y de formato fijo, y así el compilador verifica cada campo en los dos idiomas.',
    },
  ],
} satisfies AdrProse
