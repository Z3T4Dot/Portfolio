// Contrato de la ronda 5 (2026-10-19) §1–§3: los tipos de la simulación de srv-01 y de la red del
// laboratorio. Solo datos serializables (se guardan con el hub, 09 G8). El modelo está explicado en la
// cabecera de server/engine.ts. Todo es SIMULADO: nada de esto toca una máquina real.
import type { ServiceId } from '../../state/types'

/** Una unidad systemd de srv-01; el id corto es el `ServiceId` de siempre (web, api, db, cache). */
export type UnitId = ServiceId

/** `Restart=` de systemd (las que tienen sentido aquí). */
export type RestartPolicy = 'no' | 'on-success' | 'on-failure' | 'on-abnormal' | 'on-watchdog' | 'on-abort' | 'always'

/** Por qué quedó una unidad como quedó (`Result=` de systemd). */
export type UnitResult =
  'success' | 'exit-code' | 'signal' | 'core-dump' | 'watchdog' | 'oom-kill' | 'start-limit-hit' | 'timeout'

/**
 * Estados de una unidad, como `ActiveState`/`SubState` de systemd, en las combinaciones que existen
 * aquí: running (active/running), dead (inactive/dead), failed (failed/failed), auto-restart
 * (activating/auto-restart), start (activating/start) y stop (deactivating/stop).
 */
export type UnitPhase = 'running' | 'dead' | 'failed' | 'auto-restart' | 'start' | 'stop'

/** La configuración en vigor de una unidad (la base más el drop-in, tras el último daemon-reload). */
export interface UnitConfig {
  readonly restart: RestartPolicy
  /** ms (systemd: RestartSec=, por defecto 100ms). */
  readonly restartSec: number
  /** ms; 0 = sin watchdog. */
  readonly watchdogSec: number
  readonly startLimitBurst: number
  /** ms. */
  readonly startLimitIntervalSec: number
}

/** Un temporizador de la unidad: el reinicio automático pendiente o el arranque/parada en curso. */
export interface UnitTimer {
  readonly op: 'restart-wait' | 'start' | 'stop'
  /** Tiempo simulado (ms) en que se cumple. */
  readonly at: number
}

export interface UnitState {
  readonly phase: UnitPhase
  readonly result: UnitResult
  /** ms del último cambio de estado (para `since …; 2min ago`). */
  readonly since: number
  /** PID principal (0 si no corre). */
  readonly pid: number
  /** Vivo pero sin responder (cuelgue): systemd sigue diciendo active (running). */
  readonly hung: boolean
  /** ms en que se colgó (para el watchdog). */
  readonly hungAt: number
  /** WatchdogSec con el que arrancó el proceso (systemd se lo pasa al arrancar, WATCHDOG_USEC). */
  readonly procWatchdog: number
  readonly enabled: boolean
  /** NRestarts= (reinicios automáticos desde el último arranque manual o reset-failed). */
  readonly restarts: number
  /** Intentos de arranque recientes (ms), para el límite de arranques. Como mucho 8. */
  readonly starts: readonly number[]
  readonly timer: UnitTimer | null
  /** Memoria que perdió el build con fuga (MB); vuelve a 0 con cada arranque. */
  readonly leak: number
  /** El drop-in en disco (`override.conf`), o null si no hay. */
  readonly dropIn: string | null
  /** El drop-in cambió en disco y todavía no se hizo daemon-reload. */
  readonly stale: boolean
  readonly config: UnitConfig
}

/** Prioridad syslog (0 emerg … 7 debug), la de `journalctl -p`. */
export type Priority = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7

/** Una línea del journal de srv-01: la única fuente de journalctl, /var/log/syslog, Logs y Monitor. */
export interface JournalEntry {
  /** Número de secuencia (cursor), creciente. */
  readonly n: number
  /** ms simulados. */
  readonly t: number
  /** SYSLOG_IDENTIFIER: systemd, reservas-api, nginx, postgres, kernel, sshd, ops-deploy… */
  readonly id: string
  readonly pid: number
  readonly p: Priority
  /** La unidad a la que pertenece (para `journalctl -u`), o null. */
  readonly u: UnitId | null
  readonly m: string
}

/** Una línea (o varias iguales seguidas) del access.log de nginx. */
export interface AccessEntry {
  readonly t: number
  readonly ip: string
  readonly method: string
  readonly path: string
  readonly status: number
  readonly bytes: number
  readonly ua: string
  /** Repeticiones (ab manda miles iguales): el archivo las expande al leerlo. */
  readonly count: number
}

/** Hosts del laboratorio (contrato §1). */
export type HostId = 'ops-pc' | 'router' | 'srv-01' | 'internet'

/** Tráfico que de verdad pasó (para animar el mapa de red): quién, a quién y qué. */
export interface TrafficEntry {
  readonly n: number
  readonly t: number
  readonly from: HostId
  readonly to: HostId
  readonly kind: 'icmp' | 'http' | 'ssh' | 'scp' | 'ab' | 'logs'
  /** Un ataque desde internet (el mapa lo pinta como hostil). Falta en el tráfico propio. */
  readonly attack?: AttackKind
  /** ufw lo descartó al llegar (el paquete llegó a srv-01, pero no pasó). */
  readonly blocked?: boolean
}

/**
 * Esquema de la base: v1 (el de v1.4.x), v2 (lo deja la migración de v1.5.0) o none (cluster recién
 * reconstruido por el técnico: vacío hasta restaurar un respaldo).
 */
export type DbSchema = 'v1' | 'v2' | 'none'

/** Una regla de ufw: puerto (o todos) y origen (IP o red CIDR, o cualquiera). */
export interface UfwRule {
  readonly action: 'allow' | 'deny' | 'limit'
  readonly port: number | null
  readonly from: string | null
}

/** El firewall de srv-01 (ufw: entrante denegado por defecto si está activo). */
export interface Ufw {
  readonly enabled: boolean
  readonly rules: readonly UfwRule[]
}

/** Ataques que llegan de internet (owner, 2026-10-19: "en cualquier momento, por delay y al azar"). */
export type AttackKind = 'port-scan' | 'ssh-bruteforce' | 'http-flood' | 'exploit'

export interface Attack {
  readonly kind: AttackKind
  /** IP (o red) de origen, de documentación (RFC 5737). */
  readonly source: string
  readonly started: number
  readonly ends: number
  /** Intentos que llegaron a srv-01 y los que bloqueó el firewall. */
  readonly hits: number
  readonly blocked: number
  /** Lo que logró (null = nada todavía). */
  readonly effect: 'hang' | 'crash' | 'compromise' | null
  /** Pasos de 2 s ya cumplidos. */
  readonly steps: number
  /**
   * Montado por una misión (acción `threat`): deja la evidencia completa (la fuerza bruta entra por una
   * cuenta secundaria con contraseña débil y deja persistencia) pero no daña srv-01 sin arreglo.
   */
  readonly staged?: boolean
}

export interface Threats {
  /** Cuándo llega el próximo ataque (ms simulados). */
  readonly next: number
  readonly active: Attack | null
  /** Ataques que ya pasaron. */
  readonly count: number
  /** El último que terminó (para el Monitor y la guía). */
  readonly last: Attack | null
}

/**
 * Daño que ningún comando arregla (owner, 2026-10-19: "que dependiendo la acción se dañe
 * irreparablemente y debas buscar un técnico"): el cluster de la base corrupto (reinicio forzado a mitad
 * de un restore o de una migración, disco lleno migrando) o el servidor comprometido (ataque con éxito).
 * El nivel sube si se insiste (reintentos sobre la base corrupta) y alarga la reparación.
 */
export interface Damage {
  readonly kind: 'database' | 'compromise'
  readonly level: 1 | 2 | 3
  readonly cause: string
  readonly at: number
  /** Intentos de arrancar la base después del daño (cada uno empeora el cluster). */
  readonly attempts: number
}

/** Un respaldo de la base en /var/backups/postgres. */
export interface DumpFile {
  readonly name: string
  readonly schema: DbSchema
  readonly reservations: number
  /** ms simulados en que se tomó (negativo: antes del turno). */
  readonly t: number
}

/** Quién lanzó un trabajo: la consola local del rack (tty1) o la terminal del PC (también por ssh). */
export type ConsoleId = 'tty1' | 'pc'

export type JobKind = 'ping' | 'curl' | 'ab' | 'scp' | 'unit' | 'reboot' | 'deploy' | 'restore' | 'ticket'

/** Una fase de un trabajo con su duración (ms). */
export interface JobPhase {
  readonly id: string
  readonly ms: number
}

/**
 * Un trabajo que lleva tiempo (contrato §3). Vive en el estado del hub (sobrevive a salir de la consola
 * y a recargar) y lo avanza el reloj del hub. `data` lleva lo propio de cada tipo.
 */
export interface Job {
  readonly id: number
  readonly kind: JobKind
  readonly owner: ConsoleId
  /** Máquina donde corre el comando (el PC o srv-01). */
  readonly host: 'ops-pc' | 'srv-01'
  readonly started: number
  readonly phases: readonly JobPhase[]
  /** Índice de la fase en curso (== phases.length al terminar). */
  readonly phase: number
  /** ms transcurridos dentro de la fase en curso. */
  readonly inPhase: number
  readonly done: boolean
  readonly exit: number
  /** Líneas ya fijas que imprimió el comando (salida del sistema, en inglés). */
  readonly out: readonly string[]
  readonly data: JobData
}

/** Las opciones de curl que cambian lo que imprime (la terminal las formatea). */
export interface CurlFlags {
  /** -i: cabeceras y cuerpo. */
  readonly include: boolean
  /** -I: solo cabeceras (HEAD). */
  readonly head: boolean
  /** -v: la conversación entera (> y <). */
  readonly verbose: boolean
  /** -s: sin barra de progreso ni errores (salvo -S). */
  readonly silent: boolean
  /** -S: con -s, los errores sí. */
  readonly showError: boolean
  /** -f: un 4xx/5xx es un error (exit 22). */
  readonly fail: boolean
  /** -w: formato al terminar (%{http_code}, %{time_total}). */
  readonly writeOut: string | null
}

/** Lo propio de cada tipo de trabajo. */
export type JobData =
  | {
      readonly kind: 'ping'
      readonly target: string
      readonly ip: string
      readonly count: number
      /** rtt en µs por paquete; -1 sin respuesta; -2 destino inalcanzable. */
      readonly replies: readonly number[]
    }
  | {
      readonly kind: 'curl'
      readonly request: HttpRequestSpec
      readonly flags: CurlFlags
      /** La espera: cuándo termina sola (null = nunca) y en qué. */
      readonly stall: Extract<HttpOutcome, { kind: 'stall' }>
      /** Lo que pasó al terminar (null mientras espera o si se cortó con Ctrl+C). */
      readonly result: HttpOutcome | null
      /** Terminó por --max-time. */
      readonly timedOut: boolean
    }
  | {
      readonly kind: 'ab'
      readonly url: string
      readonly n: number
      readonly c: number
      readonly method: string
      readonly body: string | null
      readonly contentType: string | null
      /** -s: segundos de espera por respuesta (30 por defecto). */
      readonly timeout: number
      readonly sent: number
      readonly ok: number
      readonly non2xx: number
      readonly failed: number
      readonly docLength: number
      readonly server: string
      /** Tanda (1–10) en la que la API se colgó, o null. */
      readonly hangAt: number | null
      /** Error que cortó la prueba (apr_…), o null. */
      readonly error: string | null
      readonly longest: number
    }
  | {
      readonly kind: 'scp'
      readonly file: string
      readonly version: string
      readonly bytes: number
      /** Ruta final en srv-01. */
      readonly dest: string
      readonly failed: boolean
    }
  | {
      readonly kind: 'unit'
      readonly verb: 'start' | 'stop' | 'restart'
      readonly unit: UnitId
      readonly failed: boolean
    }
  | {
      readonly kind: 'reboot'
      /** -f / -i: sin apagado limpio o saltándose los bloqueos (puede dañar lo que estaba escribiendo). */
      readonly forced: boolean
      /** Apagar en vez de reiniciar (poweroff): srv-01 queda apagado hasta encenderlo en el rack. */
      readonly poweroff: boolean
    }
  | {
      readonly kind: 'ticket'
      /** Número de ticket del proveedor. */
      readonly ticket: number
      readonly damage: Damage['kind']
      readonly level: Damage['level']
      /** Por qué la visita dura lo que dura (salida del sistema, en inglés). */
      readonly why: readonly string[]
    }
  | {
      readonly kind: 'deploy'
      readonly version: string
      readonly from: string
      readonly checks: number
      readonly healthy: boolean | null
      readonly rolledBack: boolean
    }
  | {
      readonly kind: 'restore'
      readonly dump: string
      readonly aborted: boolean
      /** Reservas que había antes de restaurar (para decir cuántas se pierden). */
      readonly before: number
    }

/** Una petición HTTP como la arma curl (o el navegador del PC). */
export interface HttpRequestSpec {
  readonly method: string
  readonly url: string
  readonly headers: ReadonlyArray<readonly [string, string]>
  readonly body: string | null
  /** --max-time en ms (null = sin límite, como curl). */
  readonly maxTime: number | null
}

export interface HttpResponse {
  readonly status: number
  readonly reason: string
  readonly headers: ReadonlyArray<readonly [string, string]>
  readonly body: string
}

/**
 * Lo que pasa con una petición: una respuesta, un error de curl (código y mensaje sin "curl: (N) "),
 * o una espera (`stall`) que termina en `then` después de `after` ms (null = nunca: solo --max-time o
 * Ctrl+C la cortan). `ms` es lo que tardó.
 */
export type HttpOutcome =
  | { readonly kind: 'response'; readonly response: HttpResponse; readonly ms: number; readonly via: HostId }
  | { readonly kind: 'error'; readonly code: number; readonly message: string; readonly ms: number }
  | {
      readonly kind: 'stall'
      readonly stage: 'connect' | 'response'
      readonly host: string
      readonly port: number
      readonly after: number | null
      readonly then: HttpOutcome | null
    }

/** Lo que el PC sabe de srv-01 (lado del PC de la red). */
export interface PcSide {
  /** El PC ya aceptó la llave de host de srv-01 (known_hosts). */
  readonly knownHost: boolean
  /** Último dato que recibió el monitor del PC (ms), o null. */
  readonly lastContact: number | null
  /** Cursor del reenvío de logs: la última línea del journal que llegó al PC. */
  readonly shipped: number
  /** Últimas líneas recibidas por el reenvío (para mostrar la última sin red). */
  readonly shippedAt: number | null
}

/**
 * srv-01 y su red, lo que guarda el hub (contrato §1–§3). `host`: 'none' sin sistema, 'up' encendido,
 * 'down' apagado o reiniciando (entre el apagado y el arranque del kernel).
 */
export interface ServerSim {
  /** ms simulados desde el inicio del turno (23:47:00); avanza al ritmo real con la página visible. */
  readonly now: number
  readonly host: 'none' | 'up' | 'down'
  /** Cambia con cada arranque: las sesiones ssh de un arranque anterior se cortan. */
  readonly boot: number
  readonly bootAt: number
  readonly units: Readonly<Record<UnitId, UnitState>>
  /** Versión desplegada (el enlace `current`) y la anterior (para el rollback). */
  readonly release: string
  readonly previous: string | null
  /** Rutas absolutas de los tarballs de la API que hay en srv-01 (/srv/releases o el home de ops). */
  readonly releases: readonly string[]
  readonly db: { readonly schema: DbSchema; readonly reservations: number }
  readonly dumps: readonly DumpFile[]
  /** 0–100: carga (CPU) de la máquina. */
  readonly load: number
  readonly journal: readonly JournalEntry[]
  readonly seq: number
  readonly access: readonly AccessEntry[]
  readonly traffic: readonly TrafficEntry[]
  readonly jobs: readonly Job[]
  readonly nextJob: number
  readonly nextPid: number
  /** Estado del RNG con semilla (09 G5). */
  readonly rng: number
  readonly pc: PcSide
  readonly ufw: Ufw
  readonly threats: Threats
  /** Daño irreparable por comandos (hace falta el técnico), o null. */
  readonly damage: Damage | null
  /** Uso del disco raíz (%). Se llena con logs de un flood y respaldos; al 100 % nada escribe. */
  readonly disk: number
}

// --- Acciones del motor (SimAction) y el resultado de un paso (SimStep) ---
// Aquí (tipos puros) para que importar el TIPO no tire del motor pesado (jobs/http/attacks). JobSpec es
// un import de tipo (se borra al compilar).
import type { JobSpec } from './jobs'
import type { ServerEventId } from '../../state/types'

export type SimAction =
  | { readonly type: 'advance'; readonly ms: number }
  | {
      readonly type: 'http'
      readonly from: 'ops-pc' | 'srv-01'
      readonly request: HttpRequestSpec
      readonly ua?: string
      /** IP de origen que anota nginx (montaje de misiones: la oleada llega desde internet). */
      readonly clientIp?: string
    }
  | { readonly type: 'job'; readonly spec: JobSpec }
  | { readonly type: 'cancel'; readonly id: number }
  | { readonly type: 'unit'; readonly op: 'enable' | 'disable' | 'reset-failed'; readonly unit: UnitId }
  | { readonly type: 'daemon-reload' }
  | { readonly type: 'drop-in'; readonly unit: UnitId; readonly text: string | null; readonly reload: boolean }
  | { readonly type: 'known-host' }
  | { readonly type: 'ssh'; readonly op: 'login' | 'logout'; readonly method: 'publickey' | 'password' }
  | {
      readonly type: 'sudo'
      readonly user: string
      readonly tty: string
      readonly cwd: string
      readonly command: string
    }
  | { readonly type: 'ufw'; readonly op: 'enable' | 'disable' }
  | { readonly type: 'ufw'; readonly op: 'add'; readonly rule: UfwRule }
  | { readonly type: 'ufw'; readonly op: 'delete'; readonly index: number }
  | { readonly type: 'disk'; readonly op: 'vacuum' | 'truncate-access' }
  | { readonly type: 'disk'; readonly op: 'rm-dump'; readonly name: string }
  /** Montaje de misiones: un ataque que empieza YA (en vez de esperar al calendario con semilla). */
  | { readonly type: 'threat'; readonly kind: AttackKind; readonly source?: string }
  /** Montaje de misiones: una versión ya desplegada y viva (sin esperar ops-deploy), la API sigue sirviendo. */
  | { readonly type: 'release'; readonly version: string; readonly previous: string | null }

export interface SimStep {
  readonly sim: ServerSim
  readonly events: readonly ServerEventId[]
}
