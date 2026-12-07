// Anclas de las hojas de la Home (`id` de cada una). Aparte de data.ts porque el componente las usa y
// data.ts importa el contenido completo, que solo puede correr en el loader.
export const SHEET_IDS = {
  start: 'inicio',
  work: 'trabajo',
  judgment: 'criterio',
  failures: 'modos-de-falla',
  thinking: 'como-pienso',
  security: 'seguridad',
  timeline: 'sobre-mi',
  contact: 'contacto',
} as const
