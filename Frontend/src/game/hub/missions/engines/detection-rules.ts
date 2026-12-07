// Blueprint 09 §7.6 (adaptado 2026-10-19): el tuner de reglas de la Misión 02, SIMULADO y etiquetado (no
// es un SIEM real). Cada preset es una pseudorregla "alerta con N fallos en T minutos, agrupados por
// origen o cuenta, (ignorando o no la red interna)". Su resultado es el de evaluar esa regla contra un
// dataset fijo de 24 h simuladas con tres ataques (fuerza bruta rápida, password spraying, ataque lento)
// y ruido benigno; aquí se guarda ya calculado (dato, no cómputo en runtime) para mantenerlo estable y
// testeable. La lección: ninguna regla única cubre los tres ataques sin pagar ruido.
import type { L10n } from '../../../core/types'

export type RulePresetId = 'obvious' | 'by-source' | 'by-account' | 'all-three'

export interface RuleConfig {
  readonly threshold: number
  readonly windowMin: number
  readonly groupBy: 'source' | 'account'
  readonly excludeInternal: boolean
}

export interface RuleEvaluation {
  /** Qué ataques detecta: fuerza bruta rápida, password spraying, ataque lento. */
  readonly detected: { readonly fast: boolean; readonly spray: boolean; readonly slow: boolean }
  /** Alertas por actividad benigna al día (fatiga). */
  readonly benignPerDay: number
}

export interface RulePreset {
  readonly id: RulePresetId
  readonly label: L10n
  readonly note: L10n
  readonly config: RuleConfig
  readonly outcome: RuleEvaluation
}

export const RULE_PRESETS: readonly RulePreset[] = [
  {
    id: 'obvious',
    label: { es: '5 fallos en 1 min, por cuenta', en: '5 failures in 1 min, by account' },
    note: {
      es: 'Lo evidente: atrapa la fuerza bruta rápida, pero inunda de alertas benignas y pierde el resto.',
      en: 'The obvious one: catches fast brute force, but floods you with benign alerts and misses the rest.',
    },
    config: { threshold: 5, windowMin: 1, groupBy: 'account', excludeInternal: false },
    outcome: { detected: { fast: true, spray: false, slow: false }, benignPerDay: 42 },
  },
  {
    id: 'by-source',
    label: { es: '10 fallos en 10 min, por origen', en: '10 failures in 10 min, by source' },
    note: {
      es: 'Por origen: atrapa la fuerza bruta y el password spraying; pierde el ataque lento (rota IPs).',
      en: 'By source: catches brute force and password spraying; misses the slow attack (rotating IPs).',
    },
    config: { threshold: 10, windowMin: 10, groupBy: 'source', excludeInternal: false },
    outcome: { detected: { fast: true, spray: true, slow: false }, benignPerDay: 12 },
  },
  {
    id: 'by-account',
    label: { es: '10 fallos en 60 min, por cuenta', en: '10 failures in 60 min, by account' },
    note: {
      es: 'Por cuenta: atrapa la fuerza bruta y el ataque lento (misma cuenta); pierde el spraying (cuentas distintas).',
      en: 'By account: catches brute force and the slow attack (same account); misses spraying (different accounts).',
    },
    config: { threshold: 10, windowMin: 60, groupBy: 'account', excludeInternal: false },
    outcome: { detected: { fast: true, spray: false, slow: true }, benignPerDay: 15 },
  },
  {
    id: 'all-three',
    label: { es: '3 fallos en 60 min, por origen', en: '3 failures in 60 min, by source' },
    note: {
      es: 'Detectar los tres cuesta caro: más de 50 alertas benignas al día. El ruido tiene precio.',
      en: 'Catching all three is costly: more than 50 benign alerts a day. Noise has a price.',
    },
    config: { threshold: 3, windowMin: 60, groupBy: 'source', excludeInternal: false },
    outcome: { detected: { fast: true, spray: true, slow: true }, benignPerDay: 55 },
  },
]

export function evaluateRule(id: RulePresetId): RuleEvaluation {
  const preset = RULE_PRESETS.find((p) => p.id === id)
  if (!preset) throw new Error(`Preset de regla desconocido: ${id}`)
  return preset.outcome
}
