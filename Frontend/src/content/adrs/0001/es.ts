// Blueprint 10 §Formato y ADR-0001 (borrador de docs/adr/, 2026-10-06). Las cifras son las MEDIDAS del
// spike D4 (docs/spikes/d4-prerender.md), con su fecha y su método. Texto fuente; lo aprueba César (C5).
import type { AdrProse } from '../../schema'

export const es = {
  context: [
    'Este sitio es estático y bilingüe, con el idioma como prefijo de cada URL, y se va a servir desde Cloudflare Pages. No hay servidor que responda a cada petición.',
    'Lo primero que tenía que funcionar eran los previews sociales: los crawlers de LinkedIn y similares no ejecutan JavaScript. Después venía la indexación: HTML real por ruta, canonical, `hreflang` y una 404 con status real.',
    'Sin servidor no hay `nonce`, así que los scripts inline del framework necesitan una CSP con hashes calculados para cada ruta.',
    'El 2026-10-06 medí las dos opciones en un spike, con contenido de prueba y los dos builds servidos con `wrangler pages dev`. Con el user-agent de LinkedInBot, la SPA devolvía el mismo `<title>` en todas las URLs, sin `og:title` ni canonical, y con `<html lang="en">` también en las páginas en español. Sin JavaScript, una página de caso no mostraba texto. Una URL inexistente respondía 200.',
  ],
  decision: [
    'Uso React Router 8 en modo framework con prerender en build: `ssr: false`, `appDirectory: "src"` y una lista de rutas a prerenderizar que sale de la misma tabla que el sitemap. La CSP va por ruta, con hashes, en el `_headers` que escribe el postbuild.',
    'Antes de producción, un preview real de Cloudflare Pages tiene que mostrar exactamente una cabecera `Content-Security-Policy` por respuesta. Si falla, la CSP pasa a `<meta http-equiv>` en cada página, sin reabrir esta decisión.',
  ],
  alternatives: [
    {
      option: 'Vite SPA sin prerender',
      whyNot:
        'Gana en peso, en tiempo de build y en una CSP más simple, pero pierde lo que más necesitaba: previews por página, contenido sin JavaScript y 404 reales. Con un `404.html`, las rutas profundas válidas también responderían 404, porque no tienen archivo propio (lo deduje del comportamiento de Pages; no lo medí).',
    },
    {
      option: 'Script propio de prerender (modo librería con `createStaticHandler`)',
      whyNot:
        'Era escribir y mantener a mano el `<head>`, los assets, `modulepreload`, los datos de hidratación, la 404 y los `.data`. No hizo falta: el modo framework pasó los criterios de HTML por ruta, head estático e hidratación limpia.',
    },
    {
      option: "Next.js con `output: 'export'`",
      whyNot:
        'Cambia todo el stack, y los `headers` de `next.config` no se aplican en un export estático, que es justo donde necesito la CSP por ruta.',
    },
    {
      option: 'Astro con islas',
      whyNot:
        'Cambia el stack y el modelo de componentes, y Cyber Ops quedaría como una isla de React. Solo lo iba a evaluar si fallaban el modo framework y el script propio, así que no lo evalué a fondo.',
    },
    {
      option: '`vite-react-ssg` o `vite-plugin-ssg`',
      whyNot:
        'El primero exige `react-router-dom` 6, que no es compatible con React Router 8. El segundo estaba en su primera versión y no tenía madurez.',
    },
    {
      option: 'SPA con un servicio externo de prerender',
      whyNot: 'Suma un tercero y un costo, y los crawlers recibirían un HTML distinto del que ven las personas.',
    },
    {
      option: 'Modo framework con la CSP en `<meta>` desde el inicio',
      whyNot:
        'Es el plan B si falla la prueba del preview. No es la primera opción porque los escáneres de cabeceras no ven una CSP en `<meta>` y `frame-ancestors` no se puede declarar ahí.',
    },
  ],
  tradeoffs: {
    gains: [
      'HTML con contenido y `<head>` propio en cada ruta: previews, crawlers y lectura sin JavaScript.',
      '404 reales y localizadas, y `<html lang>` correcto en el HTML estático.',
      'Code splitting por ruta, `loader` que corre en el build y tipos generados por `react-router typegen`.',
    ],
    losses: [
      'En el spike, Home pedía 14,4 KiB gzip más de JavaScript que la SPA: 112,55 KiB frente a 98,14 KiB.',
      'El build tardaba unos 7 s frente a 2,2 s (mediana de cinco corridas en mi equipo).',
      'Un `entry.server.tsx` propio y un postbuild que hay que mantener.',
      'Una regla de CSP por ruta en `_headers`, con el límite de reglas de Pages a la vista.',
      'Acoplamiento a las convenciones del framework. Por ejemplo, `getStaticPaths()` de la versión 8.4.0 devuelve paths con parámetros y hay que filtrarlos.',
    ],
  },
  consequences: [
    'La app vive en `Frontend/src/` con `appDirectory: "src"`, y tiene `root.tsx`, `routes.ts` y `entry.server.tsx`.',
    '`entry.server.tsx` espera `allReady`. Con el entry por defecto, el prerender dejaba el contenido diferido fuera de `<main>`. Además, `react-router build` agregaba `isbot` y corría `npm install` con `NODE_ENV=production`, que en el spike borró las devDependencies.',
    'Los paths de prerender llevan siempre barra final, porque si no, no se escribe el `_.data`. Los paths con parámetros se filtran.',
    'La 404 es HTML estático sin hidratar: el host sirve el mismo `404.html` en cualquier URL, que en el cliente podría coincidir con otra ruta. Por eso no tiene selector de tema.',
    'Si falla el módulo de una ruta después de un deploy, React Router recarga una sola vez la página actual, no la de destino, y el visitante repite la navegación.',
    'El presupuesto inicial de 90 KB de JavaScript no se cumplía con ninguna de las dos opciones. Lo reemplazó ADR-0013.',
    'Al 2026-10-20 el sitio no está desplegado, así que la prueba de una sola CSP por respuesta en un preview real sigue pendiente.',
  ],
  revisitIf: [
    'Falla la prueba de la CSP en el preview real: paso a la CSP en `<meta>` y lo anoto aquí y en ADR-0008.',
    'Aparece una necesidad real de render por petición, como contenido dinámico o sesión.',
    'React Router deja de soportar `prerender` con `ssr: false` o el export `meta`.',
    'La cantidad de rutas acerca `_headers` al límite de 90 reglas que verifica el postbuild.',
    'El JavaScript del framework crece tanto que el techo de ADR-0013 no se puede cumplir sin cambiar de enfoque.',
  ],
  changes: [],
} satisfies AdrProse
