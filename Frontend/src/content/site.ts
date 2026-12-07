// Blueprint 05 §Estructura (content/site.ts: nombre, posicionamiento, enlaces, contacto), 12 §Patrones
// de título, 01 §Perfil profesional (rol y posicionamiento) y 02 §Contact.
import type { ContactMeta, SiteMeta } from './schema'

// Tarea C4 (15). Datos entregados por César el 2026-12-07. Cada valor que sigue `pending` (LinkedIn
// y los CV) se ve como aviso solo en desarrollo, no se renderiza en producción y hace fallar el
// build de lanzamiento (`LAUNCH=true npm run build`, o INDEXABLE en seo/indexing.ts; ver
// scripts/lib/launch.ts).
// Anotado con el tipo (no `satisfies`) para que cada campo siga siendo "real o pendiente".
const contact: ContactMeta = {
  email: 'cesarandresa23@gmail.com',
  linkedin: { pending: 'URL del perfil de LinkedIn (C4)' },
  github: 'https://github.com/Z3T4Dot',
  // El PDF entregado el 2026-12-07 no se publica todavía: mezcla idiomas, y su cargo y sus fechas
  // no coinciden con los de About (00, contrato de autenticidad). Falta una versión por idioma.
  cv: {
    es: { pending: 'CV en PDF en español, en public/cv/ (C4)' },
    en: { pending: 'CV en PDF en inglés, en public/cv/ (C4)' },
  },
  location: { es: 'Medellín, Colombia (GMT-5)', en: 'Medellín, Colombia (GMT-5)' },
  timezone: 'America/Bogota',
  availability: {
    es: 'Trabajo actualmente en Brandex y estoy disponible para un cambio.',
    en: 'I currently work at Brandex and I am open to a change.',
  },
  roleSought: {
    es: 'Desarrollador de software enfocado en ciberseguridad (junior)',
    en: 'Software engineer focused on cybersecurity (junior)',
  },
}

export const site = {
  name: 'Cesar Acosta',
  givenName: 'Cesar',
  familyName: 'Acosta',
  // Decidido por César el 2026-10-07 (01): nunca "ingeniero" en español.
  role: { es: 'Desarrollador de software', en: 'Software engineer' },
  // Borrador de 01 adaptado al rol decidido; lo aprueba César (C5).
  positioning: {
    es: 'Construyo sistemas empresariales y me ocupo de cómo se protegen y de cómo fallan.',
    en: 'I build business systems and care about how they are secured and how they fail.',
  },
  contact,
} satisfies SiteMeta
