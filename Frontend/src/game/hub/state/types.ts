// Contrato del estado del hub de Cyber Ops (dirección de 2026-10-19): el sistema operativo instalado en
// el PC del PJ, el servidor propio del rack (conectado al PC, se puede dañar y su daño tiene
// consecuencias), los puntos y las misiones terminadas. Lo comparten la escena, el escritorio, la
// terminal y las apps. Persistente en localStorage del visitante (G8). Todo es simulado.
// Ronda 5 (contrato del 2026-10-19): srv-01 se simula a nivel de sistema (`sim`: unidades systemd,
// trabajos con tiempo, journal, red); `server` queda como su resumen derivado (server/engine.ts).
import type { MissionId } from '../../core/types'
import type { SimAction } from '../server/sim/types'
import type { ServerSim } from '../server/sim/types'

export type ServerStatus = 'ok' | 'degraded' | 'down'
export type ServiceId = 'web' | 'api' | 'db' | 'cache'

/**
 * Las acciones de siempre sobre el servidor, ahora macros instantáneas sobre el modelo de srv-01 (las
 * usan pruebas de la sala y del sonido). El juego actúa desde las consolas con `{ type: 'sim' }`.
 */
export type ServerAction =
  | { type: 'ping' }
  | { type: 'send'; payload: 'request' | 'malformed' | 'flood' }
  | { type: 'deploy'; build: 'stable' | 'hotfix' | 'broken' }
  | { type: 'stress'; level: 1 | 2 | 3 }
  | { type: 'restart' }
  | { type: 'restore' }
  | { type: 'technician' }
  | { type: 'firewall'; enabled: boolean }
  /** Paso del tiempo simulado: la carga baja y un servicio degradado puede empeorar. */
  | { type: 'tick' }

/** Ids de lo que pasó (la vista los traduce). */
export type ServerEventId =
  | 'pong'
  | 'timeout'
  | 'accepted'
  | 'rejected'
  | 'crashed'
  | 'overloaded'
  | 'deployed'
  | 'deploy-failed'
  | 'restarted'
  | 'restored'
  | 'degraded'
  | 'recovered'
  | 'attack-blocked'
  | 'attack-detected'
  | 'irreparable'
  | 'technician-called'
  | 'technician-arrived'
  | 'restore-started'
  | 'defense-changed'

/**
 * Resumen de srv-01 que leen la sala, el sonido y el mapa. Lo deriva `summarize()` del modelo `sim`
 * (server/sim/) después de cada paso; nunca es la fuente. El firewall (ufw), los ataques, el daño
 * irreparable y las operaciones con tiempo (restore, técnico) viven en `sim`, y las vistas los leen de
 * ahí; aquí solo queda el estado agregado de siempre.
 */
export interface ServerSnapshot {
  status: ServerStatus
  /** 0–100: salud del servidor. 0 = caído. */
  health: number
  /** 0–100: carga actual. */
  load: number
  services: ReadonlyArray<{ id: ServiceId; up: boolean }>
  /** Versión desplegada ('v1.4.2'), simulada. */
  version: string
  /** Últimos eventos, el más reciente al final (máximo 50). */
  events: ReadonlyArray<{ id: ServerEventId; at: number }>
  /** Veces que se cayó (para el debrief y los puntos). */
  crashes: number
}

export interface MissionRecord {
  completed: boolean
  points: number
  /** Empezada y sin terminar (el tablero la pinta en amarillo). Opcional (agregado al contrato). */
  started?: boolean
}

/**
 * El wifi de la casa (dirección de 2026-10-19): la clave está escrita en una nota del tablero de la
 * sala y hay que escribirla en el PC después de instalar su sistema. Una clave por jugador, generada
 * con la semilla del hub (G5) y guardada con el resto del estado. Simulado.
 */
export interface WifiState {
  ssid: string
  password: string
  connected: boolean
  /** Intentos fallidos desde el último acierto (la app los muestra; nunca bloquea). */
  failures: number
}

/** Lo que le falta al jugador para poder jugar las misiones, en el orden en que conviene hacerlo. */
export type Missing = 'pc-os' | 'wifi' | 'server-os' | 'server-down'

/**
 * Instalación de un equipo (dirección de 2026-10-19: el servidor del rack tiene su propia instalación,
 * distinta de la del PC, y las pantallas de la sala muestran lo que de verdad está pasando).
 */
export type SetupPhase = 'none' | 'installing' | 'ready'

/** Perfil del servidor elegido en su instalación (simulado). */
export interface ServerProfile {
  hostname: string // 'srv-01'
  role: 'web' | 'api' | 'all-in-one'
  raid: 'raid1' | 'none'
  sshKeys: boolean
  firewall: boolean
}

export interface ServerSetup {
  phase: SetupPhase
  /** 0–1 mientras se instala; 1 al terminar. */
  progress: number
  /** Paso actual de la instalación (la vista lo traduce), o null. */
  step: string | null
  profile: ServerProfile | null
}

export interface DnsRecord {
  host: string
  address: string
  ttl: number
}

export interface HubSnapshot {
  /**
   * El PC del escritorio. `progress` existe solo mientras corre su instalador (0–1); las tres
   * pantallas de la sala lo muestran.
   */
  os: { installed: boolean; user: string | null; progress?: number | null }
  /**
   * La instalación del servidor del rack: corre en segundo plano (sigue aunque vuelvas a la sala) y el
   * portátil del rack la muestra. Opcional en el contrato para no romper estados guardados: si falta,
   * el servidor todavía no tiene sistema (fase 'none'; `setupOf()` del store lo resuelve). Mientras no
   * esté 'ready', `server` es solo un marcador (initServer()): srv-01 no atiende nada.
   */
  serverSetup?: ServerSetup
  /** Opcional en el contrato (estados guardados antiguos): el store lo genera si falta. */
  wifi?: WifiState
  /** Resumen de srv-01 (lo derivan las acciones a partir de `sim`; lo leen la sala, el sonido y el mapa). */
  server: ServerSnapshot
  /**
   * srv-01 a nivel de sistema y la red del laboratorio (ronda 5): unidades, trabajos con tiempo, journal,
   * access.log, respaldos y tráfico. También lleva el tiempo real del turno (`sim.now`, ms).
   */
  sim: ServerSim
  /** Registros A locales del juego; ausente en partidas anteriores al panel DNS. */
  dnsRecords?: readonly DnsRecord[]
  /** Puntos acumulados (las recompensas se definen después). Nunca negativos. */
  points: number
  missions: Readonly<Partial<Record<MissionId, MissionRecord>>>
  /** Pasos del reloj del hub (uno cada 5 s de `sim.now`); los eventos del resumen se anotan con él. */
  clock: number
  /**
   * Puntos que costó la caída que tiene al servidor abajo ahora; vuelve a 0 cuando se repara.
   * Opcional (agregado al contrato): lo escribe el store y lo lee `consequences()`.
   */
  lastPenalty?: number
}

export type HubAction =
  | { type: 'os/installed'; user: string }
  /** Avance del instalador del PC (0–1), o null si se cerró sin terminar. */
  | { type: 'os/progress'; progress: number | null }
  | { type: 'os/reset' }
  /** Empieza la instalación del servidor con el perfil elegido en el portátil del rack. */
  | { type: 'server/setup-start'; profile: ServerProfile }
  /** Avance de esa instalación (lo despacha el reloj del hub mientras dura). */
  | { type: 'server/setup-progress'; progress: number; step: string }
  | { type: 'server/setup-done' }
  | { type: 'server/setup-reset' }
  | { type: 'server'; action: ServerAction }
  /** Lo que hacen las consolas (comandos), el reloj del hub y el navegador sobre srv-01 y la red. */
  | { type: 'sim'; action: SimAction }
  | { type: 'mission/completed'; mission: MissionId; points: number }
  /** Una misión empezada (al iniciarla desde la terminal o la lista). */
  | { type: 'mission/started'; mission: MissionId }
  /** Intento de conectar el PC al wifi con la clave escrita (acierta o suma un fallo). */
  | { type: 'wifi/connect'; password: string }
  | { type: 'wifi/forget' }
  | { type: 'dns/upsert'; record: DnsRecord }
  | { type: 'dns/remove'; host: string }
  | { type: 'reset' }

/** Consecuencias del daño, derivadas del estado (las usan la escena y las apps). */
export interface HubConsequences {
  /**
   * Para jugar hacen falta las dos máquinas y la red (dirección de 2026-10-19): el PC con su sistema y
   * conectado al wifi, y el servidor instalado y en pie. Si falta cualquiera, no hay misiones.
   */
  missionsLocked: boolean
  /** Puntos que costó la última caída (para avisarlo en pantalla), o 0. */
  lastPenalty: number
  /**
   * El primer motivo del bloqueo (agregado al contrato): 'no-os' = el PC sin sistema; 'no-wifi' = el PC
   * sin red; 'no-server' = srv-01 sin sistema (o instalándose); 'down' = caído. Falta si no están
   * bloqueadas.
   */
  reason?: 'no-os' | 'no-wifi' | 'no-server' | 'down'
  /**
   * Todo lo que falta, en orden (agregado al contrato): el tablero hace el recuento y dice dónde
   * encontrar cada cosa, sin llevar al jugador directo a la pantalla.
   */
  missing?: readonly Missing[]
}

export interface HubStore {
  getSnapshot(): HubSnapshot
  subscribe(listener: () => void): () => void
  dispatch(action: HubAction): void
}
