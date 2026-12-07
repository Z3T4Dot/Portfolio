// Blueprint 09 §7 (reescrito 2026-10-19): Misión 02 · Detección, sobre los logs reales de srv-01. Una
// intrusión por SSH (fuerza bruta → éxito → persistencia) deja rastro en el auth.log. El jugador pivota
// con las herramientas de texto, encuentra el evento clave, clasifica y responde de forma proporcional
// (cortar el origen con ufw, de verdad). Motor PURO: decisiones en la ventana + un efecto real (ufw) +
// un tuner simulado y etiquetado. Datos simulados; nada atribuido al Wazuh SOC Lab que no hizo (§7.1).
import type { HubSnapshot } from '../../state/types'
import { ufwVerdict } from '../../server/sim/ufw'
import type { SimAction } from '../../server/sim/types'
import type { MissionCheckContext, MissionEngine, MissionProgress, ObjectiveStatus } from '../types'
import { evaluateRule, RULE_PRESETS, type RulePresetId } from './detection-rules'

/** La IP del atacante (documentación, RFC 5737). El jugador la corta con `ufw deny from`. */
export const ATTACKER_IP = '203.0.113.45'

/** Líneas del auth.log de la intrusión (código, no se traduce). Las lee el jugador en la consola/panel. */
export const TIMELINE: readonly string[] = [
  '01:58:12 srv-01 sshd[2211]: Accepted publickey for ops from 10.0.9.2 port 50122 ssh2',
  `02:12:31 srv-01 sshd[3001]: Invalid user admin from ${ATTACKER_IP} port 51001`,
  `02:12:33 srv-01 sshd[3002]: Failed password for invalid user test from ${ATTACKER_IP} port 51002 ssh2`,
  `02:12:36 srv-01 sshd[3003]: Failed password for invalid user oracle from ${ATTACKER_IP} port 51003 ssh2`,
  `02:12:40 srv-01 sshd[3010]: Failed password for ops from ${ATTACKER_IP} port 51010 ssh2`,
  `02:14:52 srv-01 sshd[3188]: Failed password for ops from ${ATTACKER_IP} port 51188 ssh2`,
  `02:14:55 srv-01 sshd[3190]: Accepted password for ops from ${ATTACKER_IP} port 52299 ssh2`,
  '02:16:10 srv-01 useradd[4251]: new user: name=sysbackup, UID=1002, home=/home/sysbackup',
  '02:17:30 srv-01 sshd[3190]: pam_unix(sshd:session): session opened for user sysbackup',
]

const OBJECTIVES = [
  {
    id: 'key-event',
    required: true,
    points: 40,
    label: { es: 'Encuentra el evento clave', en: 'Find the key event' },
    detail: {
      es: 'grep "Accepted password" /var/log/auth.log · ¿hubo un éxito tras los fallos? Ese es el que confirma.',
      en: 'grep "Accepted password" /var/log/auth.log · was there a success after the failures? That one confirms it.',
    },
    choice: {
      kind: 'single' as const,
      prompt: { es: '¿Qué evento confirma el compromiso?', en: 'Which event confirms the compromise?' },
      options: [
        {
          id: 'accepted',
          label: {
            es: '02:14:55 Accepted password for ops (tras los fallos)',
            en: '02:14:55 Accepted password for ops (after the failures)',
          },
        },
        {
          id: 'failed',
          label: { es: 'Cualquier "Failed password" (es un intento)', en: 'Any "Failed password" (it is an attempt)' },
          harmful: true,
        },
        {
          id: 'useradd',
          label: {
            es: '02:16:10 new user sysbackup (confirma, pero no es el primero)',
            en: '02:16:10 new user sysbackup (confirms, but not the first)',
          },
        },
      ],
    },
  },
  {
    id: 'classify',
    required: true,
    points: 20,
    label: { es: 'Clasifica la alerta', en: 'Classify the alert' },
    choice: {
      kind: 'single' as const,
      prompt: { es: 'Evento / alerta / incidente', en: 'Event / alert / incident' },
      options: [
        {
          id: 'expected',
          label: { es: 'Alerta esperada (actividad autorizada)', en: 'Expected alert (authorized activity)' },
          harmful: true,
        },
        {
          id: 'unexplained',
          label: {
            es: 'Alerta sin explicar (sin evidencia de compromiso)',
            en: 'Unexplained alert (no evidence of compromise)',
          },
        },
        {
          id: 'incident',
          label: { es: 'Incidente (evidencia de compromiso)', en: 'Incident (evidence of compromise)' },
        },
      ],
    },
  },
  {
    id: 'severity',
    required: true,
    points: 20,
    label: { es: 'Asigna la severidad', en: 'Set the severity' },
    detail: {
      es: 'El nivel de la regla es una señal inicial, no la severidad final.',
      en: 'The rule level is an initial signal, not the final severity.',
    },
    choice: {
      kind: 'single' as const,
      prompt: { es: 'Severidad', en: 'Severity' },
      options: [
        { id: 'low', label: { es: 'Baja', en: 'Low' }, harmful: true },
        { id: 'medium', label: { es: 'Media', en: 'Medium' } },
        { id: 'high', label: { es: 'Alta', en: 'High' } },
        { id: 'critical', label: { es: 'Crítica', en: 'Critical' } },
      ],
    },
  },
  {
    id: 'respond',
    required: true,
    points: 50,
    label: { es: 'Responde de forma proporcional', en: 'Respond proportionally' },
    detail: {
      es: 'Corta el origen de verdad: sudo ufw deny from 203.0.113.45 (y ufw limit 22/tcp). Marca aquí lo demás.',
      en: 'Cut the source for real: sudo ufw deny from 203.0.113.45 (and ufw limit 22/tcp). Check the rest here.',
    },
    choice: {
      kind: 'multi' as const,
      prompt: {
        es: 'Acciones (la de cortar el origen se verifica en ufw)',
        en: 'Actions (cutting the source is verified in ufw)',
      },
      options: [
        {
          id: 'block-source',
          label: { es: 'Cortar el origen en el firewall (ufw)', en: 'Cut the source in the firewall (ufw)' },
        },
        {
          id: 'contain',
          label: {
            es: 'Contener las cuentas (deshabilitar sysbackup, rotar ops)',
            en: 'Contain the accounts (disable sysbackup, rotate ops)',
          },
        },
        { id: 'preserve', label: { es: 'Preservar evidencia', en: 'Preserve evidence' } },
        { id: 'monitor', label: { es: 'Solo monitorear', en: 'Only monitor' } },
        { id: 'reboot', label: { es: 'Reiniciar el servidor', en: 'Reboot the server' }, harmful: true },
        { id: 'close', label: { es: 'Documentar y cerrar', en: 'Document and close' }, harmful: true },
      ],
    },
  },
  {
    id: 'tune',
    required: false,
    points: 20,
    label: { es: 'Ajusta una regla con buen equilibrio (opcional)', en: 'Tune a rule with a good balance (optional)' },
    detail: {
      es: 'Una sola regla no cubre fuerza bruta rápida, password spraying y ataque lento a la vez. Simulado.',
      en: 'A single rule cannot cover fast brute force, password spraying and a slow attack at once. Simulated.',
    },
    choice: {
      kind: 'single' as const,
      prompt: {
        es: 'Regla (simulada): alerta con N fallos en T min',
        en: 'Rule (simulated): alert on N failures in T min',
      },
      options: RULE_PRESETS.map((p) => ({ id: p.id, label: p.label, note: p.note })),
    },
  },
] as const

const REQUIRED_RESPONSE = ['block-source', 'contain', 'preserve'] as const

export const detectionEngine: MissionEngine = {
  id: 'detection',
  reward: 150,
  briefing: {
    situation: [
      {
        es: 'Esa misma noche, una alerta: muchos fallos de inicio de sesión por SSH contra srv-01 desde un mismo origen. Una alerta no es un incidente: investiga.',
        en: 'That same night, an alert: many failed SSH logins against srv-01 from a single source. An alert is not an incident: investigate.',
      },
      {
        es: 'Pivota en el auth.log con grep/awk/sort/uniq, encuentra el evento clave, clasifica y responde. Corta el origen de verdad con ufw.',
        en: 'Pivot in the auth.log with grep/awk/sort/uniq, find the key event, classify and respond. Cut the source for real with ufw.',
      },
    ],
    simulated: {
      es: 'Registros simulados. No hay conexión con Wazuh ni con ningún SIEM real; del laboratorio se toma el método, no sus datos.',
      en: 'Simulated logs. No connection to Wazuh or any real SIEM; from the lab we take the method, not its data.',
    },
  },
  objectives: OBJECTIVES.map((o) => ({ ...o })),
  debrief: {
    what: [
      {
        es: 'El patrón: enumeración de usuarios, adivinación de contraseña, un éxito tras los fallos (el evento clave), persistencia con una cuenta nueva.',
        en: 'The pattern: user enumeration, password guessing, a success after the failures (the key event), persistence with a new account.',
      },
      {
        es: 'Tras el compromiso, el silencio también es una señal: si el agente deja de reportar, no es que no pase nada.',
        en: 'After the compromise, silence is also a signal: if the agent stops reporting, it does not mean nothing is happening.',
      },
    ],
    idea: {
      es: 'Una alerta dispara la investigación; el incidente lo decides tú. Y una sola regla siempre deja algo fuera.',
      en: 'An alert triggers the investigation; you decide the incident. And one rule always leaves something out.',
    },
    transition: {
      es: 'No todos los incidentes tienen un atacante. A veces basta un cambio razonable.',
      en: 'Not every incident has an attacker. Sometimes a reasonable change is enough.',
    },
  },
  exits: [
    {
      route: 'securityLab',
      label: { es: 'Wazuh SOC Lab', en: 'Wazuh SOC Lab' },
      note: {
        es: 'En el juego, todo fue simulado. Aquí está lo que construí y validé, y lo que todavía no.',
        en: 'In the game, everything was simulated. Here is what I built and validated, and what I have not.',
      },
    },
  ],
  stage(): readonly SimAction[] {
    // Inicia la intrusión en srv-01 al abrir la misión. Así la pista del panel y el auth.log real del
    // simulador describen el mismo incidente; ufw puede detener el ataque desde la terminal.
    return [{ type: 'threat', kind: 'ssh-bruteforce', source: ATTACKER_IP }]
  },
  check({ snapshot, run }: MissionCheckContext): MissionProgress {
    return checkDetection(snapshot, run.answers)
  },
}

const answerOf = (answers: Readonly<Record<string, readonly string[]>>, id: string): readonly string[] =>
  answers[id] ?? []

export function checkDetection(
  snapshot: HubSnapshot,
  answers: Readonly<Record<string, readonly string[]>>,
): MissionProgress {
  const def = (id: string) => OBJECTIVES.find((o) => o.id === id)
  const single = (id: string, correct: string) => answerOf(answers, id)[0] === correct

  const keyOk = single('key-event', 'accepted')
  const classOk = single('classify', 'incident')
  const sevOk = single('severity', 'critical')

  // Respuesta: las requeridas marcadas, ninguna dañina, y el corte del origen verificado en ufw.
  const chosen = new Set(answerOf(answers, 'respond'))
  const ufwCuts = ufwVerdict(snapshot.sim.ufw, ATTACKER_IP, 22) !== 'allow'
  const harmful = chosen.has('reboot') || chosen.has('close')
  // "block-source" solo cuenta si ufw de verdad niega al atacante.
  const effectiveRequired = REQUIRED_RESPONSE.filter(
    (id) => chosen.has(id) && (id !== 'block-source' || ufwCuts),
  ).length
  const respDone = effectiveRequired === REQUIRED_RESPONSE.length && !harmful
  const respPts = Math.max(0, Math.round((50 * effectiveRequired) / REQUIRED_RESPONSE.length) - (harmful ? 25 : 0))

  // Tuner (opcional): el preset elegido detecta ≥ 2 ataques con fatiga aceptable.
  const preset = answerOf(answers, 'tune')[0] as RulePresetId | undefined
  const tuneEval = preset ? evaluateRule(preset) : null
  const detected = tuneEval ? Object.values(tuneEval.detected).filter(Boolean).length : 0
  const tuneDone = tuneEval !== null && detected >= 2 && tuneEval.benignPerDay <= 20
  const tunePts = tuneDone ? 20 : 0

  const statuses: ObjectiveStatus[] = [
    { id: 'key-event', done: keyOk, points: keyOk ? 40 : 0 },
    { id: 'classify', done: classOk, points: classOk ? 20 : 0 },
    { id: 'severity', done: sevOk, points: sevOk ? 20 : 0 },
    { id: 'respond', done: respDone, points: respPts },
    { id: 'tune', done: tuneDone, points: tunePts },
  ]
  const breakdown = statuses.map((s) => ({
    id: s.id,
    label: def(s.id)?.label ?? { es: s.id, en: s.id },
    points: s.points,
  }))
  const points = statuses.reduce((sum, s) => sum + s.points, 0)
  const complete = statuses.filter((s) => def(s.id)?.required).every((s) => s.done)
  return { statuses, breakdown, points, complete }
}
