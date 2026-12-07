// Blueprint 09 §15.1: motores de misión, puros y deterministas, sin DOM. Comprueban EFECTOS leídos de la
// simulación (ufw, release, salud) y las decisiones de la ventana.
import { describe, expect, it } from 'vitest'
import { initPlayableHub } from '../../state/store'
import type { HubSnapshot } from '../../state/types'
import type { UfwRule } from '../../server/sim/types'
import { MISSIONS, PLAYABLE_MISSIONS } from '../../missions'
import { MISSION_ENGINES } from '../engines'
import { buildFirewallScenario, checkFirewall } from '../engines/firewall'
import { checkDetection, ATTACKER_IP as DETECTION_ATTACKER_IP, detectionEngine } from '../engines/detection'
import { checkRecovery, HOTFIX, recoveryEngine } from '../engines/recovery'
import { RULE_PRESETS, evaluateRule } from '../engines/detection-rules'

const ALLOW_BASE: UfwRule[] = [
  { action: 'allow', port: 22, from: null },
  { action: 'allow', port: 80, from: null },
  { action: 'allow', port: 443, from: null },
]

const withUfw = (base: HubSnapshot, rules: UfwRule[]): HubSnapshot => ({
  ...base,
  sim: { ...base.sim, ufw: { enabled: true, rules } },
})

const withRelease = (base: HubSnapshot, release: string): HubSnapshot => ({
  ...base,
  sim: { ...base.sim, release },
})

describe('catálogo y registro', () => {
  it('PLAYABLE_MISSIONS coincide con las claves de MISSION_ENGINES', () => {
    expect([...PLAYABLE_MISSIONS].sort()).toEqual(Object.keys(MISSION_ENGINES).sort())
  })

  it('cada recompensa del motor coincide con el catálogo', () => {
    for (const id of PLAYABLE_MISSIONS) {
      const engine = MISSION_ENGINES[id]
      const def = MISSIONS.find((m) => m.id === id)
      expect(engine?.reward).toBe(def?.reward)
    }
  })
})

describe('Misión 01 · Firewall', () => {
  const seed = 1234
  const scenario = buildFirewallScenario(seed)

  it('el escenario es determinista por semilla', () => {
    expect(buildFirewallScenario(seed)).toEqual(scenario)
    expect(scenario.attackers.length).toBe(6)
    expect(scenario.legit.length).toBe(3)
  })

  it('sin bloquear y con v1.4.2 vulnerable: nada completo', () => {
    const base = withRelease(initPlayableHub(), 'v1.4.2')
    const p = checkFirewall(base, scenario)
    expect(p.complete).toBe(false)
    expect(p.statuses.find((s) => s.id === 'edge')?.done).toBe(false)
    expect(p.statuses.find((s) => s.id === 'fix')?.done).toBe(false)
  })

  it('bloquear la oleada + desplegar v1.4.3 sin falsos positivos = completo con 100', () => {
    const denies: UfwRule[] = scenario.attackers.map((a) => ({ action: 'deny', port: null, from: a.ip }))
    const base = withRelease(withUfw(initPlayableHub(), [...denies, ...ALLOW_BASE]), 'v1.4.3')
    const p = checkFirewall(base, scenario)
    expect(p.complete).toBe(true)
    expect(p.points).toBe(100)
  })

  it('bloquear un cliente legítimo cuesta el falso positivo', () => {
    const denies: UfwRule[] = [
      ...scenario.attackers.map((a) => ({ action: 'deny' as const, port: null, from: a.ip })),
      { action: 'deny', port: null, from: scenario.legit[0]?.ip ?? '203.0.113.10' },
    ]
    const base = withRelease(withUfw(initPlayableHub(), [...denies, ...ALLOW_BASE]), 'v1.4.3')
    const p = checkFirewall(base, scenario)
    expect(p.statuses.find((s) => s.id === 'no-fp')?.done).toBe(false)
    expect(p.complete).toBe(false)
  })

  it('el montaje despacha peticiones http de la oleada (legítimas + atacantes)', () => {
    const engine = MISSION_ENGINES.firewall
    const actions = engine?.stage(seed, initPlayableHub()) ?? []
    expect(actions.length).toBe(scenario.attackers.length + scenario.legit.length)
    expect(actions.every((a) => a.type === 'http')).toBe(true)
  })
})

describe('Misión 02 · Detección', () => {
  const base = initPlayableHub()
  const cut = withUfw(base, [{ action: 'deny', port: null, from: DETECTION_ATTACKER_IP }, ...ALLOW_BASE])

  it('respuestas correctas + corte del origen en ufw = obligatorios completos', () => {
    const answers = {
      'key-event': ['accepted'],
      classify: ['incident'],
      severity: ['critical'],
      respond: ['block-source', 'contain', 'preserve'],
    }
    const p = checkDetection(cut, answers)
    expect(p.complete).toBe(true)
    expect(p.points).toBeGreaterThanOrEqual(130)
  })

  it('monta la fuerza bruta que describe el briefing con la IP que el jugador debe bloquear', () => {
    expect(detectionEngine.stage(1, base)).toEqual([
      { type: 'threat', kind: 'ssh-bruteforce', source: DETECTION_ATTACKER_IP },
    ])
  })

  it('sin cortar el origen en ufw, la respuesta no cuenta como completa', () => {
    const answers = {
      'key-event': ['accepted'],
      classify: ['incident'],
      severity: ['critical'],
      respond: ['block-source', 'contain', 'preserve'],
    }
    const p = checkDetection(base, answers) // base: ufw no niega al atacante
    expect(p.statuses.find((s) => s.id === 'respond')?.done).toBe(false)
    expect(p.complete).toBe(false)
  })

  it('una acción dañina (reiniciar) penaliza la respuesta', () => {
    const answers = {
      'key-event': ['accepted'],
      classify: ['incident'],
      severity: ['critical'],
      respond: ['block-source', 'contain', 'preserve', 'reboot'],
    }
    const p = checkDetection(cut, answers)
    expect(p.statuses.find((s) => s.id === 'respond')?.done).toBe(false)
  })

  it('el tuner opcional da puntos solo con un equilibrio (≥ 2 ataques, poca fatiga)', () => {
    const good = checkDetection(cut, { tune: ['by-source'] })
    expect(good.statuses.find((s) => s.id === 'tune')?.done).toBe(true)
    const noisy = checkDetection(cut, { tune: ['all-three'] })
    expect(noisy.statuses.find((s) => s.id === 'tune')?.done).toBe(false)
    const weak = checkDetection(cut, { tune: ['obvious'] })
    expect(weak.statuses.find((s) => s.id === 'tune')?.done).toBe(false)
  })
})

describe('tuner de reglas (simulado)', () => {
  it('cada preset tiene las propiedades que describe', () => {
    const count = (id: (typeof RULE_PRESETS)[number]['id']) =>
      Object.values(evaluateRule(id).detected).filter(Boolean).length
    expect(count('obvious')).toBe(1)
    expect(count('by-source')).toBe(2)
    expect(count('by-account')).toBe(2)
    expect(count('all-three')).toBe(3)
    // Detectar los tres cuesta mucho ruido.
    expect(evaluateRule('all-three').benignPerDay).toBeGreaterThan(50)
  })

  it('al menos dos presets logran ≥ 2 ataques con fatiga aceptable, con trade-offs distintos', () => {
    const good = RULE_PRESETS.filter(
      (p) => Object.values(p.outcome.detected).filter(Boolean).length >= 2 && p.outcome.benignPerDay <= 20,
    )
    expect(good.length).toBeGreaterThanOrEqual(2)
    expect(good.find((p) => p.outcome.detected.spray)).toBeTruthy()
    expect(good.find((p) => p.outcome.detected.slow)).toBeTruthy()
  })
})

describe('Misión 03 · Recuperación', () => {
  const base = initPlayableHub()

  it('con el hotfix vivo: rollback pendiente', () => {
    const hotfix = withRelease(base, HOTFIX)
    const p = checkRecovery(hotfix, { cause: ['hotfix-leak'], postmortem: ['slo-deploy'] })
    expect(p.statuses.find((s) => s.id === 'rollback')?.done).toBe(false)
    expect(p.complete).toBe(false)
  })

  it('causa correcta + rollback a versión sana + estable + postmortem = completo', () => {
    const sane = withRelease(base, 'v1.4.3')
    const p = checkRecovery(sane, {
      cause: ['hotfix-leak'],
      postmortem: ['slo-deploy', 'mem-alert'],
    })
    expect(p.statuses.find((s) => s.id === 'rollback')?.done).toBe(true)
    expect(p.statuses.find((s) => s.id === 'stable')?.done).toBe(true)
    expect(p.complete).toBe(true)
    expect(p.points).toBe(150)
  })

  it('monta el hotfix vivo y deja definido el release sano para rollback', () => {
    expect(recoveryEngine.stage(1, base)).toEqual([{ type: 'release', version: HOTFIX, previous: 'v1.4.3' }])
  })

  it('rechaza postmortems con más de tres acciones o con culpabilización', () => {
    const sane = withRelease(base, 'v1.4.3')
    for (const postmortem of [
      ['slo-deploy', 'mem-alert', 'load-test', 'runbook'],
      ['slo-deploy', 'blame'],
    ]) {
      const p = checkRecovery(sane, { cause: ['hotfix-leak'], postmortem })
      expect(p.statuses.find((s) => s.id === 'postmortem')?.done).toBe(false)
      expect(p.complete).toBe(false)
    }
  })

  it('reinicios por reflejo restan en el desglose', () => {
    const sane = withRelease(base, 'v1.4.3')
    const looping: HubSnapshot = {
      ...sane,
      sim: { ...sane.sim, units: { ...sane.sim.units, api: { ...sane.sim.units.api, restarts: 3 } } },
    }
    const p = checkRecovery(looping, { cause: ['hotfix-leak'], postmortem: ['slo-deploy'] })
    expect(p.breakdown.some((b) => b.id === 'penalty' && b.points < 0)).toBe(true)
    expect(p.points).toBeLessThan(150)
  })

  it('elegir la causa equivocada no completa', () => {
    const sane = withRelease(base, 'v1.4.3')
    const p = checkRecovery(sane, { cause: ['traffic'], postmortem: ['slo-deploy'] })
    expect(p.statuses.find((s) => s.id === 'cause')?.done).toBe(false)
    expect(p.complete).toBe(false)
  })
})
