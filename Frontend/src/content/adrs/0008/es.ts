// Blueprint 10 §Formato, 11 §8 (CSP con hashes, decisiones dentro de la política, cabeceras), 13
// §_headers, el spike D4 (sorpresas 6 y 7) y el código al 2026-10-20: scripts/lib/csp.ts,
// scripts/lib/headers.ts, scripts/postbuild.mjs, styles/fonts.css y game/hub/audio/synth.ts. Texto fuente.
import type { AdrProse } from '../../schema'

export const es = {
  context: [
    'La superficie de un sitio estático es pequeña: no hay servidor, datos de usuarios ni formularios. Los riesgos reales son un XSS por una dependencia o por un error mío, la cadena de suministro, filtrar información confidencial en el repositorio público y el abuso del pipeline de despliegue.',
    'React Router en modo framework escribe scripts inline en cada página, y cambian de una ruta a otra. La guía del framework resuelve la CSP con `nonce`, que se genera por petición en un servidor. En un sitio estático, un nonce fijo no protege nada.',
  ],
  decision: [
    "La CSP usa hashes. El postbuild recorre cada HTML con un parser, calcula el `sha256` de cada script inline ejecutable y escribe en `_headers` una regla por ruta con su política. La base es `default-src 'self'`, con `object-src`, `frame-src`, `worker-src` y `media-src` en `'none'`, más `base-uri 'none'`, `form-action 'none'` y `frame-ancestors 'none'`, sin `'unsafe-inline'`.",
    'No hay scripts de terceros, las fuentes se sirven desde el mismo origen y ninguna variable que llega al cliente es un secreto.',
  ],
  alternatives: [
    {
      option: '`nonce` por petición',
      whyNot: 'Necesita un servidor que lo genere en cada respuesta, y este sitio no lo tiene.',
    },
    {
      option: 'CSP en `<meta http-equiv>`',
      whyNot:
        'Los escáneres de cabeceras no la ven y `frame-ancestors` no se puede declarar ahí. Queda como plan B si falla la prueba de una sola CSP por respuesta en el preview.',
    },
    {
      option: "`default-src 'none'`",
      whyNot:
        'Con ella, Firefox bloquea el prefetch de `_.data` que hace `<Link prefetch="intent">`, porque esa petición se rige por `default-src`. Lo vi en el spike; por eso la base es `\'self\'` y el resto se cierra con directivas explícitas.',
    },
    {
      option: 'Trusted Types',
      whyNot:
        'Al navegar en el cliente, React asigna `innerHTML` al JSON-LD de `<Meta>`: Chromium y Firefox lo bloquean y la app deja de responder. Queda fuera mientras el JSON-LD se emita así.',
    },
    {
      option: "`'strict-dynamic'`",
      whyNot: "Todo el JavaScript es del mismo origen, así que `'self'` más los hashes alcanza y se lee más fácil.",
    },
    {
      option: 'Google Fonts en runtime',
      whyNot:
        'Sería un tercero en cada visita, una CSP más abierta y menos privacidad. Las fuentes salen de paquetes de Fontsource con versión fija, y Vite las sirve con un hash en el nombre.',
    },
  ],
  tradeoffs: {
    gains: [
      "Un script inyectado que no esté en la lista de hashes no corre, y no hay `'unsafe-inline'` ni para scripts ni para estilos.",
      'Las cabeceras se generan desde el código y se pueden probar en local con `wrangler pages dev`.',
    ],
    losses: [
      'Una regla de CSP por ruta en `_headers`, con el límite de reglas de Cloudflare Pages.',
      'Sin endpoint de reportes, las violaciones de CSP en producción no se observan. Solo las detectan los tests de extremo a extremo.',
      'Cualquier tercero que quiera agregar (analítica, un video, un widget) tiene que pasar por esta decisión.',
    ],
  },
  consequences: [
    'Cada regla de página quita la CSP global con `! Content-Security-Policy` antes de declarar la suya, porque Cloudflare une con coma los valores repetidos y dos CSP se intersectan.',
    'El postbuild falla si `_headers` pasa de 90 reglas o si una línea pasa de 2000 caracteres.',
    'La regla `/*` lleva `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, `Cross-Origin-Opener-Policy`, `Cross-Origin-Resource-Policy`, `X-Frame-Options` y HSTS en su primera etapa (`max-age=86400`), más `X-Robots-Tag: noindex` hasta el lanzamiento.',
    'ESLint prohíbe `style` inline y `dangerouslySetInnerHTML`, y Vite no incrusta assets como `data:` (`assetsInlineLimit: 0`).',
    '`upgrade-insecure-requests` solo se emite cuando el origen es https: en `http://localhost`, WebKit pediría los assets por https.',
    'La prueba de que cada respuesta lleva una sola CSP pasó en local. En un preview real de Cloudflare Pages sigue pendiente, porque el sitio no está desplegado.',
  ],
  revisitIf: [
    'Falla la prueba de una sola CSP por respuesta en el preview real: la CSP pasa a `<meta>` y lo anoto aquí.',
    'Hace falta un tercero, como analítica, un video o un servicio externo.',
    'Cambia la forma de emitir el JSON-LD y Trusted Types vuelve a ser posible.',
    'Llega un backend que pueda recibir reportes de CSP.',
  ],
  changes: [
    {
      date: '2026-10-06',
      text: "Después del spike, la plantilla pasó de `default-src 'none'` a `default-src 'self'` con los `'none'` explícitos, y Trusted Types quedó fuera de la primera versión.",
    },
    {
      date: '2026-10-19',
      text: "Cyber Ops suma sonido. El audio se sintetiza con Web Audio, y los únicos archivos (`/voice/`) se piden con `fetch` y se decodifican, sin `<audio>` ni workers, así que `media-src 'none'` y `worker-src 'none'` no cambian. `_headers` agrega una regla de caché para `/voice/*`.",
    },
  ],
} satisfies AdrProse
