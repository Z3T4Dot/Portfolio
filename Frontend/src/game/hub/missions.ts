// Catálogo de las nueve misiones (dirección de 2026-10-19). Las tres primeras son las de 09 §1.2 y
// §3.3; las seis nuevas siguen la misma tesis (cómo fallan los sistemas) y son un borrador hasta que
// César las apruebe. Los puntos son provisionales: las recompensas se definen después.
import { MISSION_IDS, type L10n, type MissionId } from '../core/types'

export interface MissionDef {
  id: MissionId
  /** "01" … "09". */
  number: string
  name: L10n
  /** Una línea: qué haces en la misión (09 §3.3). */
  summary: L10n
  /** Lo que enseña: el modo de falla. */
  lesson: L10n
  /** Puntos al terminarla (provisional). */
  reward: number
}

const DEFS: Record<MissionId, Omit<MissionDef, 'id' | 'number'>> = {
  firewall: {
    name: { es: 'Firewall', en: 'Firewall' },
    summary: {
      es: 'Filtra peticiones HTTP antes de que lleguen al servidor.',
      en: 'Filter HTTP requests before they reach the server.',
    },
    lesson: { es: 'Confiar en la entrada.', en: 'Trusting the input.' },
    reward: 100,
  },
  detection: {
    name: { es: 'Detección', en: 'Detection' },
    summary: {
      es: 'Encuentra un ataque en los logs y decide qué hacer.',
      en: 'Find an attack in the logs and decide what to do.',
    },
    lesson: {
      es: 'Una alerta no es un incidente, y un incidente puede no tener alerta.',
      en: 'An alert is not an incident, and an incident may have no alert.',
    },
    reward: 150,
  },
  recovery: {
    name: { es: 'Recuperación', en: 'Recovery' },
    summary: {
      es: 'Diagnostica un servicio que falla y recupéralo.',
      en: 'Diagnose a failing service and recover it.',
    },
    lesson: { es: 'La complejidad crea modos de falla.', en: 'Complexity creates failure modes.' },
    reward: 150,
  },
  authorization: {
    name: { es: 'Autorización', en: 'Authorization' },
    summary: {
      es: 'Decide quién puede hacer qué, y deniega cuando no se puede decidir.',
      en: 'Decide who can do what, and deny when you cannot decide.',
    },
    lesson: { es: 'Decidir los permisos en el cliente.', en: 'Deciding permissions on the client.' },
    reward: 150,
  },
  secrets: {
    name: { es: 'Secretos', en: 'Secrets' },
    summary: {
      es: 'Encuentra una credencial expuesta y rótala antes de que la usen.',
      en: 'Find an exposed credential and rotate it before someone uses it.',
    },
    lesson: { es: 'Un secreto en el repositorio ya no es secreto.', en: 'A secret in the repository is no secret.' },
    reward: 150,
  },
  dependencies: {
    name: { es: 'Dependencias', en: 'Dependencies' },
    summary: {
      es: 'Una librería vulnerable entró con una actualización: encuéntrala y contén el riesgo.',
      en: 'A vulnerable library came in with an update: find it and contain the risk.',
    },
    lesson: {
      es: 'Lo que no escribiste también corre en producción.',
      en: "What you didn't write also runs in production.",
    },
    reward: 200,
  },
  backup: {
    name: { es: 'Respaldo', en: 'Backup' },
    summary: {
      es: 'Restaura un respaldo y comprueba que de verdad sirve.',
      en: 'Restore a backup and check that it actually works.',
    },
    lesson: {
      es: 'Un respaldo que nunca se restauró es una esperanza, no un respaldo.',
      en: 'A backup that was never restored is a hope, not a backup.',
    },
    reward: 200,
  },
  load: {
    name: { es: 'Carga', en: 'Load' },
    summary: {
      es: 'El tráfico se multiplica: limita, encola y degrada sin caerte.',
      en: 'Traffic multiplies: limit, queue and degrade without going down.',
    },
    lesson: {
      es: 'Escalar la capa equivocada no arregla nada.',
      en: 'Scaling the wrong layer fixes nothing.',
    },
    reward: 250,
  },
  postmortem: {
    name: { es: 'Postmortem', en: 'Postmortem' },
    summary: {
      es: 'Reconstruye qué pasó, sin culpables, y decide qué cambiar.',
      en: 'Reconstruct what happened, without blame, and decide what to change.',
    },
    lesson: {
      es: 'Los sistemas no fallan porque a sus ingenieros no les importe.',
      en: "Systems don't fail because engineers don't care.",
    },
    reward: 250,
  },
}

export const MISSIONS: readonly MissionDef[] = MISSION_IDS.map((id, index) => ({
  id,
  number: String(index + 1).padStart(2, '0'),
  ...DEFS[id],
}))

export const missionById = (id: MissionId): MissionDef => {
  const found = MISSIONS.find((mission) => mission.id === id)
  if (!found) throw new Error(`Misión desconocida: ${id}`)
  return found
}

/**
 * Misiones jugables hoy: las que tienen motor en `missions/engines`. Lista LIGERA (sin importar los
 * motores, que tiran de la simulación): la usan la lista de misiones y el tablero para decidir «Jugar»
 * vs «Próximamente» sin cargar el código del juego. Debe coincidir con las claves de MISSION_ENGINES
 * (un test lo verifica). Reemplaza a ROUTED_MISSIONS (ya no hay rutas de misión, 09 §3.1).
 */
export const PLAYABLE_MISSIONS: readonly MissionId[] = ['firewall', 'detection', 'recovery']

export const isPlayable = (id: MissionId): boolean => (PLAYABLE_MISSIONS as readonly string[]).includes(id)
