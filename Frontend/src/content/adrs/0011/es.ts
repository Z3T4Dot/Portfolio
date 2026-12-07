// Blueprint 10 §Formato, 04 §Stack (Analítica: Plausible o Umami autohospedado como futuro), 11 §7 (sin
// datos de campo), 13 §Configuración de Cloudflare (sin Web Analytics ni inyección de analítica) y 14 §V2.
// Texto fuente; lo aprueba César (C5).
import type { AdrProse } from '../../schema'

export const es = {
  context: [
    'La analítica respondería quién visita el sitio y si llega a la página de contacto. Cualquier opción suma un script, una petición a otro origen o un servidor propio.',
    'El sitio no tiene backend ni scripts de terceros (ADR-0002, ADR-0008).',
  ],
  decision: [
    'La primera versión no tiene analítica. El proyecto de Cloudflare Pages, que todavía no existe, se va a crear sin Web Analytics, y la zona, sin inyección automática de scripts.',
  ],
  alternatives: [
    {
      option: 'Plausible o Umami autohospedados',
      whyNot:
        'Respetan la privacidad, pero necesitan un servidor que hoy no existe. Quedan para cuando haya un motivo concreto para medir.',
    },
    {
      option: 'La analítica de Cloudflare',
      whyNot:
        'Inyecta un script en el HTML servido, que la CSP con hashes bloquearía o que obligaría a abrir la política a un tercero.',
    },
  ],
  tradeoffs: {
    gains: ['Nada rastrea al visitante y no hace falta un banner de cookies.', 'La CSP sigue sin terceros.'],
    losses: [
      'No sé cuántas personas visitan el sitio ni qué recorridos siguen.',
      'No hay datos de campo de rendimiento: el INP real no se mide, y en laboratorio el sustituto es el TBT.',
    ],
  },
  consequences: [
    'Las decisiones de contenido salen de revisiones guiadas con personas, no de datos de uso.',
    'El juego no envía eventos a ningún lado.',
    'La evidencia de rendimiento que publique será de laboratorio, con su herramienta, su fecha y su método.',
  ],
  revisitIf: [
    'Hace falta medir el embudo de contacto para decidir algo concreto.',
    'Llega un backend propio y una analítica autohospedada ya no exige un servidor nuevo.',
  ],
  changes: [],
} satisfies AdrProse
