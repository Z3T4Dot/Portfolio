// Blueprint 10 §Formato y ADR-0013 (borrador de docs/adr/, 2026-10-06; cifras confirmadas ese día). Las
// mediciones son las del spike D4, con su método. El código al 2026-10-20: scripts/measure.mjs y
// scripts/bundle-report.mjs. Texto fuente; lo aprueba César (C5).
import type { AdrProse } from '../../schema'

export const es = {
  context: [
    'El blueprint fijaba como gate de cada cambio "JS inicial de Home ≤ 90 KB gzip". Era un umbral objetivo, no una medición, con una regla: si lo superaban el framework y el runtime, se corregía con un ADR, nunca en silencio.',
    'El 2026-10-06 lo medí en el spike sumando el JavaScript que pide Home al cargar (`<script src>`, `<link rel="modulepreload">` y sus imports estáticos), comprimido con gzip nivel 9 y brotli calidad 11 de zlib de Node. En modo framework fueron 112,55 KiB gzip y 98,56 KiB brotli. React y React Router eran el 96 % del gzip; el código de la app con el manifest de rutas, unos 4,6 KiB. Una SPA mínima con los mismos componentes pesaba 98,14 KiB gzip.',
    'Así que 90 KB no se alcanza con React 19 y React Router 8 ni siquiera en una SPA, y casi todo lo que mide es framework: el número no dice nada de las decisiones que tomo en mi código. Un gate que siempre falla termina ignorado.',
  ],
  decision: [
    'Reemplazo ese límite por dos presupuestos para Home, medidos en brotli-11 sobre el build: el código propio, que es todo el JavaScript que pide la página salvo el del framework, hasta 15 KiB; y el JavaScript total, hasta 115 KiB. El manifest de rutas cuenta como propio. El gzip-9 se sigue informando como referencia.',
  ],
  alternatives: [
    {
      option: 'Mantener 90 KB gzip',
      whyNot: 'Es inalcanzable incluso en una SPA. El gate quedaría siempre en rojo o desactivado.',
    },
    {
      option: 'Subir solo el número total, la línea base más un margen',
      whyNot:
        'No distingue el crecimiento propio del framework. Un 10 % de la línea base es más del doble del código propio que medí en el spike: la app podría triplicar su JavaScript sin que el gate lo note.',
    },
    {
      option: 'Presupuestar solo el código propio',
      whyNot: 'No detecta una actualización de React o React Router que sume peso.',
    },
    {
      option: 'Cambiar de enfoque para entrar en 90 KB (otro runtime, islas, sin router en el cliente)',
      whyNot:
        'Contradice ADR-0001 y el stack. Nunca medí cuánto se ahorraría, y Cyber Ops necesita React en el cliente.',
    },
    {
      option: 'Medir el total solo en gzip',
      whyNot:
        'Es lo que informan la mayoría de las herramientas, pero según el spike Pages sirve brotli a los navegadores modernos.',
    },
  ],
  tradeoffs: {
    gains: [
      'Presupuestos que pueden fallar y que señalan la causa: mi código o el framework.',
      'Cifras ancladas en una medición con fecha y no en un número redondo.',
    ],
    losses: [
      'Dos cifras en lugar de una.',
      'El script de medición tiene que separar los chunks por origen: más código y más tests.',
      'El margen del total es una elección, no una medición.',
      'Brotli-11 calculado en el build es reproducible, pero puede no coincidir byte a byte con lo que sirve el CDN.',
    ],
  },
  consequences: [
    '`scripts/bundle-report.mjs` registra en el build qué módulos forman cada chunk. Rolldown mezcla código propio y de React Router en un mismo chunk, así que clasificar por chunk daría un número falso.',
    '`npm run measure` lee el HTML de Home, suma lo que pide, reparte cada chunk mixto en proporción a sus módulos propios y del framework, y escribe `build/reports/measure.json`. Hoy informa si Home queda dentro o fuera de cada presupuesto, pero no falla.',
    'Una actualización de React o React Router que rompa el techo total no entra sin revisar este ADR.',
    'La evidencia de calidad de este sitio publica las dos cifras con su método y su fecha cuando estén medidas.',
  ],
  revisitIf: [
    'Una versión de React o React Router mueve la línea base más de un 10 %, en cualquier dirección.',
    'La medición en el preview muestra que Pages no sirve brotli.',
    'Lighthouse en móvil falla por JavaScript aunque los dos presupuestos pasen: el techo es demasiado alto.',
    'El código propio de Home se acerca a su límite: antes de subirlo, reviso qué entró y por qué.',
  ],
  changes: [
    {
      date: '2026-10-20',
      text: 'El borrador preveía un `scripts/check-bundle.ts` que hiciera fallar el build. El código tiene `scripts/measure.mjs`, que solo informa, y `scripts/bundle-report.mjs`, que clasifica los módulos por origen: todo lo de `src/` es propio y todo lo de `node_modules` es framework. El presupuesto se vuelve un gate cuando exista el CI.',
    },
  ],
} satisfies AdrProse
