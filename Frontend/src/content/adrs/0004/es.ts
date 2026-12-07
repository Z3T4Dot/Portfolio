// Blueprint 10 §Formato, 00 §Contrato de autenticidad, 05 §Verificación de integridad y el código al
// 2026-10-20 (content/schema.ts, content/publication.ts, scripts/lib/draft-leaks.ts, scripts/lib/launch.ts).
// Texto fuente; lo aprueba César (C5).
import type { AdrProse } from '../../schema'

export const es = {
  context: [
    'Todo lo que aparece en el sitio se clasifica en tres ejes: existencia (real, experimento o planeado), fuente de cada número (medido, del repositorio o simulado) y confidencialidad (público, sanitizado o confidencial). Lo real y lo planeado nunca van en la misma lista.',
    'Gran parte de mi trabajo se hizo para clientes y se publica sanitizado. Un error de publicación no se arregla con un rollback: el contenido queda en la historia de git.',
    'Una regla editorial que depende de que yo me acuerde falla sin avisar.',
  ],
  decision: [
    'El contrato es parte del tipo de cada entidad en `src/content/schema.ts`, y lo que el tipo no puede expresar lo verifican los tests y el postbuild. `Metric` no compila sin `source`, y un caso no puede ser `planned` ni `confidential`.',
    "Cada entidad tiene `publication: 'draft' | 'published'`. Los índices publicados, las rutas, el sitemap y los enlaces salen solo de lo publicado.",
  ],
  alternatives: [
    {
      option: 'Dejarlo como regla editorial, revisada a mano antes de publicar',
      whyNot: 'Depende de la memoria y de la atención en cada cambio. Un chequeo que no puede fallar no protege nada.',
    },
    {
      option: 'Esconder los borradores en la interfaz',
      whyNot:
        'El borrador seguiría viajando en el HTML, en los `.data` o en el JavaScript. Para que no se publique, no puede existir en el build.',
    },
  ],
  tradeoffs: {
    gains: [
      'Un número sin fuente o un caso planeado no compilan.',
      'Un borrador no llega a producción por descuido: el build falla.',
    ],
    losses: [
      'Más tipos y más tests que mantener por cada tipo de contenido nuevo.',
      'Algunas reglas viven en tests y no en tipos, así que dependen de que los tests corran.',
    ],
  },
  consequences: [
    '`content.test.ts` verifica slugs únicos, los dos idiomas, las descripciones, los diagramas, las fechas y que ningún índice publicado tenga un borrador.',
    'El postbuild falla si la ruta, una entrada del sitemap, un enlace o el título de un borrador aparecen en `build/client`, y también si llega alguna de las marcas que solo existen en desarrollo.',
    'Un dato que todavía no tengo es `Pending`: en desarrollo se ve un aviso, en producción no se renderiza nada, y un build de lanzamiento falla si queda un dato de contacto pendiente.',
    'Hoy los tests corren cuando los ejecuto. El CI que los haga obligatorios en cada cambio todavía no existe.',
  ],
  revisitIf: [
    'Una regla del contrato no se puede expresar en tipos ni en tests y queda como revisión manual.',
    'Mantener las verificaciones cuesta más que el riesgo que cubren.',
  ],
  changes: [
    {
      date: '2026-10-20',
      text: 'El blueprint 10 decía que el contrato se verifica en el build. Hoy los tipos se verifican con `npm run typecheck`, la integridad del contenido con `npm test` y los borradores en el postbuild de `npm run build`. Sin CI, los dos primeros no bloquean nada por sí solos.',
    },
  ],
} satisfies AdrProse
