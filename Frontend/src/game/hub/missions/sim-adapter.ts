// Blueprint 09 §3.4 (reescrito 2026-10-19): el ÚNICO punto de contacto entre las misiones y la simulación
// de srv-01. Las misiones no editan server/ ni state/: montan su escenario despachando acciones de la
// simulación a través de este adaptador. Lo que la simulación todavía no sabe hacer se pide al integrador
// (ver el reporte) y se añade AQUÍ, en un solo sitio.
//
// Acciones de montaje de la simulación (SimAction, server/sim/types.ts), ya disponibles:
//  1. `{ type: 'http', from, request, ua?, clientIp? }`: la petición queda en el access.log de nginx con la
//     IP de origen real (la oleada de la Misión 01, que hay que negar con ufw). La usa engines/firewall.ts.
//  2. `{ type: 'threat', kind, source? }`: un ataque que empieza YA (server/sim/attacks.ts, marcado
//     `staged`). Una fuerza bruta montada acierta aunque el perfil sea solo con llaves: entra por la cuenta
//     secundaria `backup` (contraseña débil) y deja persistencia (useradd sysbackup, cron) en
//     /var/log/auth.log, sin dejar a srv-01 con daño irreparable. Pensada para la Misión 02.
//  3. `{ type: 'release', version, previous }`: una versión queda viva sin esperar ops-deploy (el tarball en
//     /srv/releases, la API sigue sirviendo; una fuga, como la de v1.4.4-hotfix, cuenta desde ya). Pensada
//     para la Misión 03.
import type { MissionId } from '../../core/types'
import type { HubAction, HubSnapshot } from '../state/types'
import { engineFor } from './engines'

/** Semilla del escenario de una misión, derivada del estado del hub (G5), estable durante la partida. */
export function missionSeed(snapshot: HubSnapshot, id: MissionId): number {
  // Un número por misión para que las tres no compartan la misma oleada.
  const salt = id.split('').reduce((acc, ch) => (acc * 31 + ch.charCodeAt(0)) | 0, 0)
  return (snapshot.sim.rng ^ salt) >>> 0
}

/**
 * Monta el escenario de una misión: pide al motor sus acciones de montaje y las despacha a la simulación.
 * Devuelve cuántas acciones se aplicaron (0 si el motor no necesita preparar estado de simulación).
 */
export function stageMission(
  dispatch: (action: HubAction) => void,
  snapshot: HubSnapshot,
  id: MissionId,
  seed: number,
): number {
  const engine = engineFor(id)
  if (!engine) return 0
  const actions = engine.stage(seed, snapshot)
  for (const action of actions) dispatch({ type: 'sim', action })
  return actions.length
}
