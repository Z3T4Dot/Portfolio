// Blueprint 09 §8 (reescrito 2026-10-19): Misión 03 · Recuperación, contra srv-01, sin atacante. Un
// despliegue razonable (v1.4.4-hotfix) trae una fuga de memoria: bajo tráfico el proceso crece hasta que
// el cgroup lo mata (OOM) y, con auto-reinicio puesto por reflejo, entra en bucle hasta start-limit-hit.
// Síntoma (la API muere, 502) vs causa (la fuga). Mitigar primero: rollback. Los reflejos tienen
// consecuencias. Motor PURO: decisiones (causa, postmortem) + efectos (release, salud, reinicios).
import type { HubSnapshot } from '../../state/types'
import { probe } from '../../server/engine'
import { releaseOf } from '../../server/sim/catalog'
import { isServing } from '../../server/sim/units'
import type { SimAction } from '../../server/sim/types'
import type { MissionCheckContext, MissionEngine, MissionProgress, ObjectiveStatus } from '../types'

export const HOTFIX = 'v1.4.4-hotfix'

const OBJECTIVES = [
  {
    id: 'cause',
    required: true,
    points: 40,
    label: { es: 'Identifica la causa, no solo el síntoma', en: 'Identify the cause, not just the symptom' },
    detail: {
      es: 'journalctl -u reservas-api · systemctl status reservas-api · systemctl cat reservas-api. ¿Qué cambió?',
      en: 'journalctl -u reservas-api · systemctl status reservas-api · systemctl cat reservas-api. What changed?',
    },
    choice: {
      kind: 'single' as const,
      prompt: { es: '¿Cuál es la causa raíz?', en: 'What is the root cause?' },
      options: [
        {
          id: 'hotfix-leak',
          label: {
            es: 'El hotfix v1.4.4 tiene una fuga de memoria (OOM)',
            en: 'The v1.4.4 hotfix has a memory leak (OOM)',
          },
        },
        {
          id: 'traffic',
          label: { es: 'Un pico de tráfico legítimo', en: 'A spike of legitimate traffic' },
          harmful: true,
        },
        { id: 'db', label: { es: 'La base de datos está lenta', en: 'The database is slow' }, harmful: true },
        {
          id: 'attacker',
          label: { es: 'Un atacante tumbó la API', en: 'An attacker took the API down' },
          harmful: true,
        },
      ],
    },
  },
  {
    id: 'rollback',
    required: true,
    points: 40,
    label: {
      es: 'Mitiga con rollback a la versión anterior sana',
      en: 'Mitigate with a rollback to the previous good version',
    },
    detail: {
      es: 'sudo ops-deploy v1.4.3 (o v1.4.2). Volver atrás es la corrección; reiniciar no cambia la causa.',
      en: 'sudo ops-deploy v1.4.3 (or v1.4.2). Rolling back is the fix; restarting does not change the cause.',
    },
  },
  {
    id: 'stable',
    required: true,
    points: 40,
    label: { es: 'El servicio quedó sano y estable', en: 'The service is healthy and stable' },
    detail: {
      es: 'curl http://localhost/api/health → 200, sin nuevos OOM en el journal.',
      en: 'curl http://localhost/api/health → 200, no new OOM in the journal.',
    },
  },
  {
    id: 'postmortem',
    required: true,
    points: 30,
    label: { es: 'Escribe el postmortem (sin culpables)', en: 'Write the postmortem (blameless)' },
    choice: {
      kind: 'multi' as const,
      prompt: { es: 'Acciones de seguimiento (elige hasta 3)', en: 'Follow-up actions (pick up to 3)' },
      options: [
        {
          id: 'slo-deploy',
          label: { es: 'Deploys graduales con rollback por SLO', en: 'Gradual deploys with SLO-based rollback' },
        },
        {
          id: 'mem-alert',
          label: { es: 'Alerta de memoria / health antes del OOM', en: 'Memory / health alert before the OOM' },
        },
        {
          id: 'load-test',
          label: { es: 'Probar el hotfix bajo carga antes de desplegar', en: 'Load-test the hotfix before deploying' },
        },
        {
          id: 'runbook',
          label: {
            es: 'Runbook: ante OOM, rollback antes que reinicio',
            en: 'Runbook: on OOM, roll back before restarting',
          },
        },
        {
          id: 'blame',
          label: { es: 'Revisar quién aprobó el deploy', en: 'Review who approved the deploy' },
          harmful: true,
        },
      ],
    },
    hint: {
      es: 'Un postmortem sin culpables busca el modo de falla, no a la persona: evita "quién aprobó".',
      en: 'A blameless postmortem looks for the failure mode, not the person: avoid "who approved".',
    },
  },
] as const

const FOLLOWUPS = ['slo-deploy', 'mem-alert', 'load-test', 'runbook'] as const

export const recoveryEngine: MissionEngine = {
  id: 'recovery',
  reward: 150,
  briefing: {
    situation: [
      {
        es: 'Al día siguiente. Hace unos minutos se desplegó un hotfix "urgente" (v1.4.4), sin probar bajo carga. La API empieza a caerse sola. No hay atacante.',
        en: 'The next day. A few minutes ago an "urgent" hotfix (v1.4.4) went out, untested under load. The API starts dying on its own. There is no attacker.',
      },
      {
        es: 'Distingue el síntoma (la API muere, 502) de la causa (la fuga). Mitiga primero con un rollback; los reflejos (reiniciar, auto-reinicio) tienen consecuencias.',
        en: 'Tell the symptom (the API dies, 502) from the cause (the leak). Mitigate first with a rollback; reflexes (restarting, auto-restart) have consequences.',
      },
    ],
    simulated: {
      es: 'Todo es simulado: srv-01, la fuga y el tiempo. El hotfix v1.4.4 ya está desplegado; investiga antes de actuar.',
      en: 'Everything is simulated: srv-01, the leak and the timing. The v1.4.4 hotfix is already deployed; investigate before acting.',
    },
  },
  objectives: OBJECTIVES.map((o) => ({ ...o })),
  debrief: {
    what: [
      {
        es: 'El hotfix perdía memoria con cada petición; el cgroup lo mataba (OOM). Con Restart=always sin arreglar la causa, entró en bucle hasta que systemd se rindió.',
        en: 'The hotfix leaked memory on every request; the cgroup killed it (OOM). With Restart=always and no fix, it looped until systemd gave up.',
      },
      {
        es: 'El rollback a la versión anterior detuvo la sangría. Reiniciar por reflejo no cambiaba la causa.',
        en: 'Rolling back to the previous version stopped the bleeding. Restarting by reflex did not change the cause.',
      },
    ],
    idea: {
      es: 'Los sistemas no fallan porque a sus ingenieros no les importe. Fallan porque la complejidad crea modos de falla.',
      en: "Systems don't fail because engineers don't care. They fail because complexity creates failure modes.",
    },
    transition: {
      es: 'La ingeniería no es solo construir sistemas. Es entender cómo fallan.',
      en: "Engineering isn't only about building systems. It's about understanding how they fail.",
    },
  },
  exits: [
    // De dónde sale la misión (apps/copy.ts, missionOrigins): los dos despliegues de "Cómo trabajo".
    // Antes llevaba a los modos de falla de un caso que sigue en borrador (D7).
    {
      route: 'about',
      hash: 'about-principles',
      label: { es: 'Cómo trabajo: el síntoma y la causa', en: 'How I work: symptom and cause' },
      note: {
        es: 'En el juego, la falla fue simulada. Aquí, los dos despliegues reales de los que sale esta misión.',
        en: 'In the game, the failure was simulated. Here are the two real deployments this mission comes from.',
      },
    },
  ],
  stage(): readonly SimAction[] {
    // La misión empieza después del despliegue: el hotfix ya está vivo y v1.4.3 queda disponible para
    // rollback. El jugador diagnostica y recupera, sin tener que ejecutar una acción fuera del escenario.
    return [{ type: 'release', version: HOTFIX, previous: 'v1.4.3' }]
  },
  check({ snapshot, run }: MissionCheckContext): MissionProgress {
    return checkRecovery(snapshot, run.answers)
  },
}

const answerOf = (answers: Readonly<Record<string, readonly string[]>>, id: string): readonly string[] =>
  answers[id] ?? []

export function checkRecovery(
  snapshot: HubSnapshot,
  answers: Readonly<Record<string, readonly string[]>>,
): MissionProgress {
  const def = (id: string) => OBJECTIVES.find((o) => o.id === id)
  const sim = snapshot.sim
  const api = sim.units.api
  const release = releaseOf(sim.release)

  const causeOk = answerOf(answers, 'cause')[0] === 'hotfix-leak'
  // Rollback: la versión viva es una sana (sin fuga ni rota), distinta del hotfix, y la API sirve.
  const rolledBack = release !== null && !release.leaks && !release.broken && sim.release !== HOTFIX && isServing(api)
  // Estable: el health check está en verde.
  const stable = probe(sim) === 'ok'

  const chosen = new Set(answerOf(answers, 'postmortem'))
  const followUps = FOLLOWUPS.filter((id) => chosen.has(id)).length
  const harmfulFollowup = chosen.has('blame')
  const postmortemDone = followUps >= 1 && followUps <= 3 && chosen.size <= 3 && !harmfulFollowup

  // Acciones contraproducentes: reinicios automáticos por reflejo y el bucle de arranque.
  let penalty = 0
  if (api.restarts > 0) penalty -= 15
  if (api.result === 'start-limit-hit') penalty -= 15
  penalty = Math.max(-30, penalty)

  const statuses: ObjectiveStatus[] = [
    { id: 'cause', done: causeOk, points: causeOk ? 40 : 0 },
    { id: 'rollback', done: rolledBack, points: rolledBack ? 40 : 0 },
    { id: 'stable', done: stable, points: stable ? 40 : 0 },
    { id: 'postmortem', done: postmortemDone, points: postmortemDone ? 30 : 0 },
  ]
  const breakdown = statuses.map((s) => ({
    id: s.id,
    label: def(s.id)?.label ?? { es: s.id, en: s.id },
    points: s.points,
  }))
  if (penalty < 0) {
    breakdown.push({
      id: 'penalty',
      label: {
        es: 'Acciones contraproducentes (reinicio por reflejo / bucle)',
        en: 'Counterproductive actions (restart reflex / loop)',
      },
      points: penalty,
    })
  }
  const points = Math.max(0, statuses.reduce((sum, s) => sum + s.points, 0) + penalty)
  const complete = statuses.every((s) => s.done)
  return { statuses, breakdown, points, complete }
}
