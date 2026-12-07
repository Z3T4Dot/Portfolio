// Blueprint 10 §Formato, 00 D1, 04 §Stack (Estilos: Tailwind v4 como alternativa descartada) y el código
// al 2026-10-20 (src/styles/tokens.css, styles/__tests__/tokens.test.ts). Texto fuente (C5).
import type { AdrProse } from '../../schema'

export const es = {
  context: [
    'Cada componente del sitio necesita estilos, y el sistema visual tiene que verse igual en tema claro y oscuro, con un solo color de acento.',
    'La CSP no permite atributos `style` en el HTML prerenderizado, así que los estilos tienen que vivir en archivos CSS.',
  ],
  decision: [
    'Los estilos van en CSS Modules, junto a cada componente. Colores, tipografía, espaciado, radios y movimiento son variables CSS en `src/styles/tokens.css`, y los componentes solo usan esos tokens, nunca un valor hex.',
  ],
  alternatives: [
    {
      option: 'Tailwind v4',
      whyNot: 'Escribiría más rápido, pero duplicaría los tokens en `@theme` y llenaría el MDX de clases.',
    },
  ],
  tradeoffs: {
    gains: [
      'Los tokens son la fuente de verdad del diseño, y el código se lee como un sistema de diseño.',
      'Ninguna dependencia de estilos.',
    ],
    losses: [
      'Escribo más CSS a mano que con clases utilitarias.',
      'La paleta oscura aparece dos veces en `tokens.css`, una por la preferencia del sistema y otra por la elección del visitante, porque CSS no permite compartir ese bloque.',
    ],
  },
  consequences: [
    '`tokens.test.ts` falla si las dos copias de la paleta oscura se desincronizan, y mide el contraste del texto en los dos temas.',
    'ESLint prohíbe el atributo `style`. Lo que es dinámico en el juego se aplica desde el cliente con CSSOM, que la CSP permite.',
    'Cambiar la dirección visual es, sobre todo, cambiar valores en `tokens.css`.',
  ],
  revisitIf: [
    'La velocidad de escribir estilos pesa más que tener los tokens en un solo lugar, por ejemplo si el sitio suma muchas páginas nuevas.',
  ],
  changes: [
    {
      date: '2026-10-16',
      text: 'La dirección visual M1 Cianotipo cambió los valores de `tokens.css`: una paleta de plano azul y esquinas vivas (los radios pasaron a 0). La decisión y el mecanismo siguen iguales.',
    },
  ],
} satisfies AdrProse
