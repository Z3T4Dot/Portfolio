// Blueprint 02 §Sitemap V1 y 04 §Estructura de carpetas (routes.ts: tabla de rutas con prefijo /:lang).
// Los segmentos salen de i18n/paths.ts, la misma fuente que los enlaces y el prerender.
import { type RouteConfig, index, route } from '@react-router/dev/routes'
import { allAdrs, adrs } from './content/adrs'
import { allEssays, essays } from './content/judgment'
import { projects } from './content/projects'
import { SHOW_DRAFTS } from './env'
import { DETAIL_SEGMENTS, PAGE_SEGMENTS } from './i18n/paths'

const page = PAGE_SEGMENTS

export default [
  // "/": página mínima bilingüe que redirige por preferencia (12).
  index('routes/root-index.tsx'),
  route(':lang', 'routes/lang-layout.tsx', [
    index('routes/home.tsx'),
    route(page.work, 'routes/work.tsx'),
    // Con ssr:false, React Router rechaza el build si una ruta con `loader` no tiene ningún path
    // prerenderizado. Mientras no haya casos `published` (todos pueden ser draft, 05), la ruta de
    // detalle no se registra en el build: /:lang/work/<slug>/ cae en la 404, que es lo correcto. En la
    // vista previa de desarrollo (SHOW_DRAFTS, siempre `false` en un build) sí, para revisar los draft.
    ...(projects.length > 0 || SHOW_DRAFTS ? [route(`${DETAIL_SEGMENTS.case}/:slug`, 'routes/case.tsx')] : []),
    route(page.securityHub, 'routes/security.tsx'),
    route(page.securityLab, 'routes/security-lab.tsx'),
    route(page.judgment, 'routes/judgment.tsx'),
    // Como la de los casos: la ruta de detalle existe solo si hay algo que prerenderizar (F8).
    ...(essays.length > 0 || (SHOW_DRAFTS && allEssays.length > 0)
      ? [route(`${DETAIL_SEGMENTS.essay}/:slug`, 'routes/essay.tsx')]
      : []),
    // Las misiones se juegan DENTRO del hub (09 §3.1, reescrito 2026-10-19): ya no hay rutas por misión
    // ni página de cierre. El hub es la única ruta del juego.
    route(page.cyberOpsHub, 'routes/cyber-ops.tsx'),
    route(page.about, 'routes/about.tsx'),
    route(page.contact, 'routes/contact.tsx'),
    route(page.architecture, 'routes/architecture.tsx'),
    ...(adrs.length > 0 || (SHOW_DRAFTS && allAdrs.length > 0)
      ? [route(`${DETAIL_SEGMENTS.adr}/:slug`, 'routes/adr.tsx')]
      : []),
  ]),
  // Catch-all: se prerenderiza en /404/, /es/404/ y /en/404/ y el postbuild lo mueve a 404.html.
  route('*', 'routes/not-found.tsx'),
] satisfies RouteConfig
