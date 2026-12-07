// Blueprint 09 §11 y G10: textos de interfaz de la ventana Misión y del aviso de éxito, ES y EN lado a
// lado. Los nombres/resúmenes de misión viven en el catálogo (../missions); el contenido de cada misión
// (briefing, objetivos, debrief) vive en su motor (./engines). Aquí solo el chrome compartido.
import type { L10n } from '../../core/types'

export const missionUi = {
  simulated: { es: 'Simulado', en: 'Simulated' },
  briefingTitle: { es: 'La situación', en: 'The situation' },
  objectivesTitle: { es: 'Objetivos', en: 'Objectives' },
  toolsHint: {
    es: 'Se juega desde la consola: terminal del PC y ssh a srv-01.',
    en: 'You play from the console: the PC terminal and ssh to srv-01.',
  },
  start: { es: 'Empezar', en: 'Start' },
  backToRoom: { es: 'Volver a la sala', en: 'Back to the room' },
  abandon: { es: 'Abandonar misión', en: 'Abandon mission' },
  next: { es: 'Siguiente misión', en: 'Next mission' },
  done: { es: 'Hecho', en: 'Done' },
  pending: { es: 'Pendiente', en: 'Pending' },
  hint: { es: 'Pista (resta puntos)', en: 'Hint (costs points)' },
  required: { es: 'obligatorio', en: 'required' },
  optional: { es: 'opcional', en: 'optional' },
  completed: { es: 'Misión completada', en: 'Mission complete' },
  completedShort: { es: 'Misión completada: {name}', en: 'Mission complete: {name}' },
  pts: { es: '+{n} pts', en: '+{n} pts' },
  total: { es: 'Total: {n} pts', en: 'Total: {n} pts' },
  reward: { es: 'Recompensa: hasta {n} pts', en: 'Reward: up to {n} pts' },
  progress: { es: '{n} de {total} pts', en: '{n} of {total} pts' },
  whatHappened: { es: 'Qué pasó', en: 'What happened' },
  idea: { es: 'La idea', en: 'The idea' },
  nextUp: { es: 'Lo que sigue', en: 'What comes next' },
  real: { es: 'Lo real (opcional)', en: 'The real thing (optional)' },
  choose: { es: 'Elige una misión en la lista para empezar.', en: 'Pick a mission from the list to start.' },
  // El aviso de éxito (MissionToast)
  seeDebrief: { es: 'Ver el resumen', en: 'See the debrief' },
  dismiss: { es: 'Cerrar', en: 'Dismiss' },
  // Paneles de escenario por misión
  scenarioWave: { es: 'La oleada (orígenes)', en: 'The wave (sources)' },
  scenarioLegit: { es: 'Clientes legítimos (no los bloquees)', en: 'Legitimate clients (do not block them)' },
  scenarioAuth: { es: 'auth.log del incidente', en: "Incident's auth.log" },
  scenarioNote: {
    es: 'Léela también en la consola: tail -f /var/log/nginx/access.log',
    en: 'Read it in the console too: tail -f /var/log/nginx/access.log',
  },
  scenarioAuthNote: {
    es: 'Léela también en la consola: grep sshd /var/log/auth.log',
    en: 'Read it in the console too: grep sshd /var/log/auth.log',
  },
} satisfies Record<string, L10n>

/** Rellena `{clave}` en un texto ya traducido. */
export function fillMission(text: string, values: Readonly<Record<string, string | number>>): string {
  return text.replace(/\{(\w+)\}/g, (match, key: string) => String(values[key] ?? match))
}
