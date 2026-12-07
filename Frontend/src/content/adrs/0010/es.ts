// Blueprint 10 §Formato, 00 D3, 13 §Hosting (comparación, recomendación, riesgos aceptados y primer
// preview real como gate) y el código al 2026-10-20 (package.json: serve:dist con wrangler pages dev).
// Texto fuente; lo aprueba César (C5).
import type { AdrProse } from '../../schema'

export const es = {
  context: [
    'El build produce una carpeta estática con un `_headers` que trae una CSP por ruta. El host tiene que aplicar esas cabeceras, servir una 404 real en cada idioma y permitir volver atrás rápido.',
    'El sitio todavía no está desplegado. Lo pruebo en local con `wrangler pages dev`, que lee los mismos `_headers` y `_redirects`.',
  ],
  decision: [
    'El sitio se va a servir desde Cloudflare Pages, en un proyecto de subida directa: el CI construye, verifica y sube la carpeta con `wrangler pages deploy`. No uso la integración con Git del host, que publica cada push sin mirar los chequeos.',
  ],
  alternatives: [
    {
      option: 'Netlify',
      whyNot:
        'Soporta `_headers` y previews de forma muy parecida, pero su plan gratuito funciona por créditos y el sitio se puede pausar si se agotan.',
    },
    {
      option: 'Vercel',
      whyNot:
        'El plan Hobby es solo para uso personal no comercial, y las cabeceras quedan en `vercel.json`, con más dependencia del proveedor.',
    },
    {
      option: 'GitHub Pages',
      whyNot:
        'No permite cabeceras propias: la CSP iría en `<meta>`, sin `frame-ancestors` ni HSTS propio. Un portafolio que habla de seguridad no puede servirse así.',
    },
    {
      option: 'Un VPS propio con Docker y Caddy',
      whyNot:
        'Mostraría operación de servidores, pero para un sitio estático es complejidad sin un problema que resolver, y las cabeceras quedarían escritas dos veces, en dos formatos.',
    },
  ],
  tradeoffs: {
    gains: [
      '`_headers` por ruta, que es lo que exige la CSP con hashes.',
      'Pages sirve el `404.html` más cercano con status 404, así que cada idioma tiene su 404 sin reglas extra.',
      'Previews por rama con `noindex` automático y rollback instantáneo, sin reconstruir.',
      'Salir es barato: el artefacto es una carpeta y dos archivos de texto con el mismo formato que usa Netlify.',
    ],
    losses: [
      'Un máximo de 100 reglas en `_headers`; el postbuild falla por encima de 90.',
      'Algunas funciones de la zona de Cloudflare inyectan scripts o reescriben HTML, como la ofuscación de correos o Rocket Loader, y hay que dejarlas apagadas.',
      'Registrador, DNS y hosting quedan en una sola cuenta.',
    ],
  },
  consequences: [
    'Antes del primer deploy a producción, un preview real tiene que comprobar que cada respuesta lleva una sola CSP, que las 404 responden 404 y que las cabeceras coinciden con las de `wrangler pages dev`.',
    'En local, wrangler agrega `Access-Control-Allow-Origin: *` a todas las respuestas. Falta ver si Pages también lo hace y, si es así, decidir si se quita.',
    'El token de despliegue tendrá un solo permiso (editar proyectos de Pages) y vivirá en los environments de GitHub, uno para previews y otro para producción.',
    'El proyecto de Pages no va a usar la analítica de Cloudflare (ADR-0011).',
  ],
  revisitIf: [
    'Hace falta lógica en el edge: el sitio pasa a Workers con Static Assets, sin cambiar el artefacto.',
    'Cloudflare deja de mantener Pages.',
    'La cantidad de rutas acerca `_headers` al límite de reglas.',
  ],
  changes: [],
} satisfies AdrProse
