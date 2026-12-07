// Blueprint 09 §3.2 y §6–§8 (reescritos 2026-10-19): tipos de las misiones jugadas DENTRO del juego.
// El motor de cada misión es puro (G1): monta un escenario determinista (semilla, G5), define objetivos
// y los comprueba leyendo la simulación de srv-01 (server/sim/), no comandos tecleados. Sin DOM ni azar.
import type { L10n, MissionId } from '../../core/types'
import type { HubSnapshot } from '../state/types'
import type { SimAction } from '../server/sim/types'

/** Fases de una misión dentro de la ventana (§3.2). */
export type MissionPhase = 'briefing' | 'playing' | 'debrief'

/** Una opción de una decisión de analista (clasificar, causa raíz, respuesta, postmortem). */
export interface ChoiceOption {
  readonly id: string
  readonly label: L10n
  /** Línea de ayuda bajo la opción. */
  readonly note?: L10n
  /** Elegirla es contraproducente o dañino (resta / se marca en el postmortem). */
  readonly harmful?: boolean
}

/** Una decisión que el jugador toma en la ventana (lo que no tiene comando de consola propio). */
export interface Choice {
  readonly kind: 'single' | 'multi'
  readonly prompt: L10n
  readonly options: readonly ChoiceOption[]
}

/**
 * Un objetivo de la misión. Si trae `choice`, el jugador decide en la ventana; si no, se cumple por un
 * EFECTO en la simulación (reglas de ufw, versión desplegada, salud, journal). `points` es lo que suma
 * si queda verde; `required` decide si hace falta para completar.
 */
export interface ObjectiveDef {
  readonly id: string
  readonly required: boolean
  readonly points: number
  /** Texto corto de la casilla (siempre dice el estado, no solo color). */
  readonly label: L10n
  /** Cómo se hace (pista de consola visible, sin costo). */
  readonly detail?: L10n
  /** Pista a pedido; abrirla resta puntos la primera vez. */
  readonly hint?: L10n
  readonly choice?: Choice
}

/** Estado de un objetivo tras comprobar la simulación y las decisiones del jugador. */
export interface ObjectiveStatus {
  readonly id: string
  readonly done: boolean
  /** Puntos conseguidos en este objetivo (0..points). */
  readonly points: number
}

/** Una entrada del desglose de puntos (un objetivo o una penalización). */
export interface BreakdownEntry {
  readonly id: string
  readonly label: L10n
  readonly points: number
}

/** Resultado de comprobar la misión en un instante. */
export interface MissionProgress {
  readonly statuses: readonly ObjectiveStatus[]
  /** Entradas del desglose de puntos (id del objetivo o una penalización, y sus puntos). */
  readonly breakdown: readonly BreakdownEntry[]
  readonly points: number
  /** Todos los objetivos obligatorios en verde. */
  readonly complete: boolean
}

/** Lo que el jugador respondió en las decisiones de la ventana, por id de objetivo. */
export type MissionAnswers = Readonly<Record<string, readonly string[]>>

/** Estado persistido de una misión en curso (localStorage `cyber-ops.mission`, §9). */
export interface MissionRun {
  readonly id: MissionId
  readonly phase: MissionPhase
  /** Semilla del escenario (del hub al empezar, G5). */
  readonly seed: number
  /** `sim.now` al montar: acota las lecturas del journal/access.log a lo ocurrido en la misión. */
  readonly startedAt: number
  readonly answers: MissionAnswers
  readonly hintsUsed: readonly string[]
  /** Fijado al completar: el desglose con el que se cerró (para el debrief, aunque cambie la sim). */
  readonly result?: {
    readonly points: number
    readonly breakdown: readonly BreakdownEntry[]
    readonly outcome: 'success' | 'partial'
  }
}

/** Lo que el motor necesita para comprobar: la foto del hub y el estado de la misión. */
export interface MissionCheckContext {
  readonly snapshot: HubSnapshot
  readonly run: MissionRun
}

/** Textos del debrief de una misión (qué pasó, la idea, la transición). */
export interface MissionDebrief {
  /** Qué pasó: el modo de falla, en 2–4 frases. */
  readonly what: readonly L10n[]
  /** La idea / tesis. */
  readonly idea: L10n
  /** La frase puente a la siguiente misión (o el cierre, en la última). */
  readonly transition: L10n
}

/** Enlace de salida al portafolio (opcional, «Lo real»). Se resuelve con el `href` del sitio. */
export interface MissionExit {
  /** Id de ruta del sitio (lo resuelve el integrador: securityLab, cases, about). */
  readonly route: MissionExitRoute
  /** Ancla dentro de la página, igual en ambos idiomas (p. ej. `about-principles`). */
  readonly hash?: string
  readonly label: L10n
  readonly note: L10n
}

export type MissionExitRoute = 'securityLab' | 'cases' | 'about'

/** Las URLs de salida, ya en el idioma de la página. */
export type MissionExitLinks = Readonly<Record<MissionExitRoute, string>>

/** Contenido de briefing de una misión. */
export interface MissionBriefing {
  /** 2–3 frases de la situación. */
  readonly situation: readonly L10n[]
  /** Qué está simulado (etiqueta permanente, §1.4). */
  readonly simulated: L10n
}

/** El motor puro de una misión (§4.2 adaptado). */
export interface MissionEngine {
  readonly id: MissionId
  /** Recompensa máxima (del catálogo, missions.ts). */
  readonly reward: number
  readonly briefing: MissionBriefing
  readonly objectives: readonly ObjectiveDef[]
  readonly debrief: MissionDebrief
  readonly exits: readonly MissionExit[]
  /** Acciones de la simulación para montar el escenario (las aplica el adaptador). */
  stage(seed: number, snapshot: HubSnapshot): readonly SimAction[]
  /** Comprueba el progreso leyendo la simulación y las decisiones. Puro. */
  check(ctx: MissionCheckContext): MissionProgress
}
