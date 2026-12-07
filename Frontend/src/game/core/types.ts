// Blueprint 09 §4.2 y §5: tipos compartidos del juego. El motor no sabe de idioma: los textos viajan
// como L10n (G10, ES y EN lado a lado) y la vista elige el del sitio.
export type Locale = 'es' | 'en'
export type L10n = Readonly<Record<Locale, string>>

/**
 * Las nueve misiones (dirección de 2026-10-19: de 3 a 9). Las tres primeras son las de 09 y tienen su
 * ruta; las demás se anuncian como próximas hasta que existan. El orden es el recomendado, nunca un
 * bloqueo (G9).
 */
export const MISSION_IDS = [
  'firewall',
  'detection',
  'recovery',
  'authorization',
  'secrets',
  'dependencies',
  'backup',
  'load',
  'postmortem',
] as const
export type MissionId = (typeof MISSION_IDS)[number]

/** Misiones con página propia hoy (09 §3.1). */
export const ROUTED_MISSIONS = ['firewall', 'detection', 'recovery'] as const satisfies readonly MissionId[]
export type RoutedMissionId = (typeof ROUTED_MISSIONS)[number]
export const isRouted = (id: MissionId): id is RoutedMissionId => (ROUTED_MISSIONS as readonly string[]).includes(id)

/** Texto en el idioma pedido. */
export const tr = (text: L10n, locale: Locale): string => text[locale]
