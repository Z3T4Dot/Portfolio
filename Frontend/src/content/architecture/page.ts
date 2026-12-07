// Blueprint 02 §Architecture (este sitio): diagrama del sistema estático, resumen de decisiones, evidencia
// de calidad, chequeos, "Lo que viene" (PLANEADO, en su propio bloque) y enlace al repositorio. Los
// chequeos son los que existen hoy en el repositorio (package.json, scripts/postbuild.mjs); el CI de 11
// §11 todavía no existe y va en "Lo que viene" (15 F10). El repositorio es `Pending` hasta que César
// confirme que es público (15 C4). Inglés: borrador cuidado hasta la revisión de F9.
import type { ArchitecturePageCopy } from '../schema'

export const architecturePage: ArchitecturePageCopy = {
  lede: {
    es: 'Este sitio es estático: cada página se escribe como HTML en el build y el host solo sirve archivos.',
    en: 'This site is static: every page is written as HTML at build time and the host only serves files.',
  },
  system: {
    es: [
      'No hay servidor de aplicación, base de datos ni secretos en runtime. Lo que llega al navegador se decide en el build: el HTML de cada ruta en cada idioma, el JavaScript que pide cada página y la política de seguridad de cada respuesta.',
      'Elegí Cloudflare Pages como hosting, pero el sitio todavía no está desplegado. Mientras tanto lo pruebo con `wrangler pages dev`, que sirve el build en local con el mismo `_headers`.',
    ],
    en: [
      'There is no application server, database or runtime secret. What reaches the browser is decided at build time: the HTML of every route in each language, the JavaScript each page requests and the security policy of each response.',
      'I chose Cloudflare Pages for hosting, but the site is not deployed yet. In the meantime I test it with `wrangler pages dev`, which serves the build locally with the same `_headers`.',
    ],
  },
  decisions: {
    es: 'Cada ADR registra el contexto, la decisión, las alternativas que descarté con su motivo y la condición que me haría revisarla.',
    en: 'Each ADR records the context, the decision, the alternatives I ruled out with the reason, and the condition that would make me revisit it.',
  },
  checks: {
    intro: {
      es: [
        'Estos chequeos existen hoy en el repositorio y los corro en mi equipo. Todavía no hay CI que los exija en cada cambio.',
      ],
      en: [
        'These checks exist in the repository today and I run them on my machine. There is no CI yet that requires them on every change.',
      ],
    },
    items: [
      {
        command: 'npm run typecheck',
        catches: {
          es: 'Genera los tipos de las rutas y corre `tsc` en modo estricto. Un texto sin traducir o un número sin fuente no compilan.',
          en: 'Generates the route types and runs `tsc` in strict mode. An untranslated text or a number without a source does not compile.',
        },
      },
      {
        command: 'npm run lint',
        catches: {
          es: 'ESLint con reglas de accesibilidad, sin `style` inline y con los límites entre capas. Falla con cualquier advertencia.',
          en: 'ESLint with accessibility rules, no inline `style` and the boundaries between layers. It fails on any warning.',
        },
      },
      {
        command: 'npm test',
        catches: {
          es: 'Vitest: la lógica, los componentes, la integridad del contenido y los scripts que calculan la CSP y las cabeceras.',
          en: 'Vitest: the logic, the components, content integrity and the scripts that compute the CSP and the headers.',
        },
      },
      {
        command: 'npm run test:e2e',
        catches: {
          es: 'Playwright contra el build servido con `wrangler pages dev`: cada ruta en los dos idiomas, una sola CSP por respuesta, ningún error de consola, 404 reales, teclado y ningún desborde horizontal.',
          en: 'Playwright against the build served by `wrangler pages dev`: every route in both languages, one CSP per response, no console errors, real 404s, keyboard use and no horizontal overflow.',
        },
      },
      {
        command: 'npm run build',
        catches: {
          es: 'El postbuild calcula los hashes de la CSP de cada ruta, revisa los límites de `_headers` y falla si un borrador, su ruta o una marca de desarrollo llegan al build.',
          en: 'The postbuild step computes the CSP hashes of each route, checks the `_headers` limits and fails if a draft, its route or a development mark reaches the build.',
        },
      },
      {
        command: 'npm run measure',
        catches: {
          es: 'Mide el JavaScript que pide Home, separado en código propio y framework, en gzip y brotli. Informa si queda dentro del presupuesto; todavía no falla.',
          en: 'Measures the JavaScript Home requests, split into own code and framework, in gzip and brotli. It reports whether it fits the budget; it does not fail yet.',
        },
      },
    ],
  },
  next: [
    {
      existence: 'planned',
      text: {
        es: 'CI en GitHub Actions: los mismos chequeos en cada pull request, más revisión de dependencias, gitleaks con reglas de confidencialidad y CodeQL.',
        en: 'CI on GitHub Actions: the same checks on every pull request, plus dependency review, gitleaks with confidentiality rules and CodeQL.',
      },
    },
    {
      existence: 'planned',
      text: {
        es: 'Un primer preview en Cloudflare Pages para comprobar que cada respuesta lleva una sola CSP, antes del primer despliegue a producción.',
        en: 'A first Cloudflare Pages preview to confirm that every response carries one CSP, before the first production deploy.',
      },
    },
    {
      existence: 'planned',
      text: {
        es: 'Lighthouse y axe sobre el sitio desplegado, con los resultados publicados en esta página con su herramienta, su fecha y su método.',
        en: 'Lighthouse and axe on the deployed site, with the results published on this page with their tool, date and method.',
      },
    },
    {
      existence: 'planned',
      text: {
        es: 'Un modelo de amenazas de este mismo sitio, si las personas de seguridad que revisen el portafolio piden ver el método explícito.',
        en: 'A threat model of this same site, if the security people who review the portfolio ask to see the method made explicit.',
      },
    },
    {
      existence: 'planned',
      text: {
        es: 'Un backend propio solo si aparece una necesidad de estado en el servidor, como un formulario de contacto que los recruiters pidan.',
        en: 'A backend of my own only if a need for server-side state appears, such as a contact form that recruiters ask for.',
      },
    },
  ],
  repository: {
    url: { pending: 'confirmar que github.com/Z3T4Dot/Portfolio es público antes de enlazarlo (C4)' },
    text: {
      es: 'El código, el blueprint y la prosa de estos ADRs están en el repositorio.',
      en: 'The code, the blueprint and the prose of these ADRs are in the repository.',
    },
  },
}
