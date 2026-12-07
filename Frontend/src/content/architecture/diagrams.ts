// Blueprint 02 §Architecture (este sitio: diagrama del sistema estático, contenido → build → prerender →
// CDN), 04 (diagrama de la V1), 13 §Pipeline y 03 §Diagramas. Cada nodo describe lo que hace el código
// al 2026-10-20 (react-router.config.ts, scripts/postbuild.mjs, scripts/lib/headers.ts): el hosting está
// decidido (ADR-0010) pero el sitio todavía no está desplegado, y el nodo lo dice.
import type { ArchitectureGraph } from '../schema'

/** El sistema estático: del contenido al navegador, con lo que corre en el build enmarcado. */
export const systemDiagram: ArchitectureGraph = {
  id: 'static-system',
  title: { es: 'El sistema estático', en: 'The static system' },
  description: {
    es: 'Del contenido al navegador: todo se calcula en el build y el host solo sirve archivos.',
    en: 'From content to browser: everything is computed at build time and the host only serves files.',
  },
  nodes: [
    {
      id: 'content',
      label: { es: 'Contenido tipado', en: 'Typed content' },
      kind: 'config',
      description: {
        es: 'Casos, ADRs y textos en TypeScript y MDX, con español e inglés lado a lado. Cada entidad declara si es real, experimento o planeada, y si es borrador.',
        en: 'Case studies, ADRs and texts in TypeScript and MDX, with Spanish and English side by side. Each entity declares whether it is real, an experiment or planned, and whether it is a draft.',
      },
    },
    {
      id: 'build',
      label: { es: 'Build con prerender', en: 'Build with prerendering' },
      kind: 'step',
      description: {
        es: 'React Router en modo framework, sin servidor: los loaders corren aquí y cada ruta, en cada idioma, se escribe como HTML con su propio head.',
        en: 'React Router in framework mode, with no server: loaders run here and every route, in each language, is written as HTML with its own head.',
      },
    },
    {
      id: 'postbuild',
      label: { es: 'Postbuild', en: 'Postbuild' },
      kind: 'step',
      description: {
        es: 'Deja una página de error por idioma, calcula el hash de cada script inline, escribe una CSP por ruta en _headers y genera el sitemap.',
        en: 'Leaves one error page per language, hashes every inline script, writes one CSP per route into _headers and generates the sitemap.',
      },
      controls: {
        es: [
          'CSP con hashes por ruta, sin unsafe-inline',
          'Falla si un borrador o su ruta llegan al build',
          'Falla si _headers pasa el límite de reglas',
        ],
        en: [
          'Per-route CSP with hashes, no unsafe-inline',
          'Fails if a draft or its route reaches the build',
          'Fails if _headers goes over the rule limit',
        ],
      },
    },
    {
      id: 'output',
      label: { es: 'Archivos estáticos', en: 'Static files' },
      kind: 'datastore',
      description: {
        es: 'La carpeta build/client: HTML por ruta, JavaScript y CSS con hash en el nombre, los datos de navegación y el _headers generado. Sin servidor de aplicación ni secretos.',
        en: 'The build/client folder: HTML per route, JavaScript and CSS with a hash in the name, navigation data and the generated _headers. No application server and no secrets.',
      },
    },
    {
      id: 'pages',
      label: { es: 'Cloudflare Pages', en: 'Cloudflare Pages' },
      kind: 'edge',
      description: {
        es: 'El hosting elegido. El sitio todavía no está desplegado: hoy lo sirve en local wrangler pages dev, que aplica el mismo _headers.',
        en: 'The chosen host. The site is not deployed yet: today wrangler pages dev serves it locally and applies the same _headers.',
      },
      controls: {
        es: ['CSP, HSTS, nosniff y X-Frame-Options desde _headers', 'noindex hasta el lanzamiento'],
        en: ['CSP, HSTS, nosniff and X-Frame-Options from _headers', 'noindex until launch'],
      },
    },
    {
      id: 'browser',
      label: { es: 'Navegador', en: 'Browser' },
      kind: 'client',
      description: {
        es: 'Recibe HTML con contenido aunque no ejecute JavaScript y después hidrata. Al navegar pide solo el JavaScript y los datos de la ruta; el juego se descarga solo en su página.',
        en: 'Gets HTML with content even without running JavaScript, then hydrates. When navigating it requests only the JavaScript and data of the route; the game downloads only on its own page.',
      },
      controls: {
        es: ['Sin scripts de terceros', 'Fuentes servidas desde el mismo origen'],
        en: ['No third-party scripts', 'Fonts served from the same origin'],
      },
    },
  ],
  edges: [
    { from: 'content', to: 'build' },
    { from: 'build', to: 'postbuild' },
    { from: 'postbuild', to: 'output' },
    { from: 'output', to: 'pages' },
    { from: 'pages', to: 'browser' },
  ],
  boundaries: [
    { id: 'build-time', label: { es: 'Corre en el build', en: 'Runs at build time' }, nodes: ['build', 'postbuild'] },
  ],
  layout: {
    grid: [
      ['content', 'build', 'postbuild'],
      ['browser', 'pages', 'output'],
    ],
    vertical: ['content', 'build', 'postbuild', 'output', 'pages', 'browser'],
  },
}
