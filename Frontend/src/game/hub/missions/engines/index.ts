// Registro de los motores de misión (09 §6–§8). Solo las tres primeras tienen motor; las demás son
// "Próximamente" hasta que existan. Esta lista reemplaza a ROUTED_MISSIONS (ya no hay rutas de misión).
import type { MissionId } from '../../../core/types'
import { PLAYABLE_MISSIONS, isPlayable } from '../../missions'
import type { MissionEngine } from '../types'
import { firewallEngine } from './firewall'
import { detectionEngine } from './detection'
import { recoveryEngine } from './recovery'

export const MISSION_ENGINES: Partial<Record<MissionId, MissionEngine>> = {
  firewall: firewallEngine,
  detection: detectionEngine,
  recovery: recoveryEngine,
}

/** Misiones jugables (con motor): la lista ligera del catálogo, que debe coincidir con las claves aquí. */
export { PLAYABLE_MISSIONS, isPlayable }

export const engineFor = (id: MissionId): MissionEngine | null => MISSION_ENGINES[id] ?? null

export { firewallEngine, buildFirewallScenario, checkFirewall } from './firewall'
export {
  detectionEngine,
  checkDetection,
  TIMELINE as DETECTION_TIMELINE,
  ATTACKER_IP as DETECTION_ATTACKER_IP,
} from './detection'
export { recoveryEngine, checkRecovery, HOTFIX } from './recovery'
export { RULE_PRESETS, evaluateRule } from './detection-rules'
