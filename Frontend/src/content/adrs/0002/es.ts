// Blueprint 10 §Formato, 00 §Alcance V1, 04 §Cómo evolucionaría con backend y 14 §V2 (disparadores y
// "qué no lo justifica"). Texto fuente; lo aprueba César (C5).
import type { AdrProse } from '../../schema'

export const es = {
  context: [
    'El sitio muestra mi trabajo: casos, un laboratorio de seguridad, un juego y estas páginas. Nada de eso necesita guardar datos de visitantes ni responder distinto a cada petición.',
    'Un backend suma superficie de ataque, operación (actualizaciones, backups, monitoreo) y costo. En un portafolio que mantengo solo, todo eso me toca a mí.',
    'Tengo un boceto de backend en `docs/future/`, marcado como planeado: un monolito modular en el mismo origen, bajo `/api`.',
  ],
  decision: [
    'La primera versión es un frontend estático: HTML prerenderizado servido como archivos, sin servidor de aplicación, base de datos ni secretos en runtime. Un backend entra solo cuando una funcionalidad concreta necesite estado en el servidor.',
  ],
  alternatives: [
    {
      option: 'Backend propio desde la primera versión',
      whyNot:
        'Ninguna funcionalidad de la primera versión lo necesita. La evidencia de backend ya está en los casos de estudio; tener uno solo para que el portafolio lo muestre no resuelve ningún problema del sitio.',
    },
    {
      option: 'Lógica en el edge (Cloudflare Workers) desde el inicio',
      whyNot:
        'Agrega código en el servidor sin una funcionalidad que lo pida. Si aparece una, Workers con Static Assets permite migrar sin cambiar el artefacto del build.',
    },
  ],
  tradeoffs: {
    gains: [
      'Una superficie de ataque pequeña y fácil de nombrar: archivos estáticos, cabeceras y la cadena de build.',
      'Nada que actualizar, respaldar ni monitorear en un servidor.',
      'El plan gratuito del hosting alcanza: no hay servidor que pagar.',
    ],
    losses: [
      'No hay formulario de contacto, ranking del juego ni datos de visitas.',
      'No hay telemetría de errores ni reportes de CSP en producción: un error en el navegador de un visitante no llega a ningún lado.',
      'El progreso del juego no pasa de un dispositivo a otro.',
    ],
  },
  consequences: [
    'Para contactarme hay un enlace `mailto:`.',
    'El progreso de Cyber Ops vive en `localStorage`: es por dispositivo y no hay ranking.',
    'Los errores en producción no se observan. Lo compensan en parte los tests de extremo a extremo, que corren contra el build servido en local.',
    'Las variables `VITE_*` se incrustan en el bundle y son públicas, así que ninguna puede ser un secreto.',
    'Si llega un backend, se sirve en el mismo origen bajo `/api`, sin CORS ni cookies de terceros, y las páginas siguen prerenderizadas.',
  ],
  revisitIf: [
    'Los recruiters no usan el `mailto:` o piden un formulario.',
    'Cyber Ops tiene tráfico recurrente y hay jugadores que volverían por un ranking.',
    'Personas de seguridad piden una prueba ejecutable de identidad y autorización que la descripción sanitizada de un caso no da.',
    'Un laboratorio de fallas simulado en el navegador se queda corto para mostrar la implementación real.',
    'Hace falta entender el embudo de contacto para decidir algo (ADR-0011).',
  ],
  changes: [],
} satisfies AdrProse
