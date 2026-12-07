// Blueprint 09 §1.4 (todo es simulado; IPs de rangos reservados, dominios .test) y dirección del hub de
// 2026-10-19: modelo puro del instalador del SO ficticio del PC del PJ. Sin React ni DOM: pasos,
// validación del usuario, disco, red del PC y el plan de instalación con sus tiempos.
// La vista (OsInstaller.tsx) dibuja y traduce; aquí no hay textos de interfaz (G10: viven en copy.ts).
// Ronda 5 (contrato §1): durante la instalación el PC NO tiene red. Su única tarjeta es la del wifi
// (wlan0) y el wifi se conecta después, desde el escritorio, con la clave del tablero de la sala. El
// instalador lo dice como uno real: detecta wlan0, sin conexión y sin IP, y la única opción es "Conectar
// más tarde" (no pide la clave). Nada del servidor del rack: es otra máquina, con su propia instalación.
import type { Locale } from '../../core/types'

/** Los siete pasos, en orden. */
export const STEPS = ['boot', 'welcome', 'disk', 'network', 'user', 'install', 'done'] as const
export type StepId = (typeof STEPS)[number]

export const LOCALES: readonly Locale[] = ['es', 'en']

// ------------------------------------------------------------------------------------- Teclado

/** Distribución del teclado: decorativa, no cambia nada del teclado real. */
export const KEYBOARDS = ['latam', 'es', 'us', 'uk'] as const
export type KeyboardId = (typeof KEYBOARDS)[number]

export const defaultKeyboard = (locale: Locale): KeyboardId => (locale === 'es' ? 'latam' : 'us')

// ------------------------------------------------------------------------------------- Disco

/** Disco simulado de 128 GB, dibujado en bloques de 4 GB (32 "píxeles"). */
export const DISK_GB = 128
export const BLOCK_GB = 4

export type DiskMode = 'all' | 'keep'
export type PartId = 'system' | 'data' | 'free'

export interface Partition {
  readonly id: PartId
  readonly gb: number
}

const LAYOUTS: Readonly<Record<DiskMode, readonly Partition[]>> = {
  all: [
    { id: 'system', gb: 32 },
    { id: 'data', gb: 96 },
  ],
  keep: [
    { id: 'system', gb: 32 },
    { id: 'data', gb: 64 },
    { id: 'free', gb: 32 },
  ],
}

export const diskLayout = (mode: DiskMode): readonly Partition[] => LAYOUTS[mode]

/** Un bloque por cada BLOCK_GB, con la partición a la que pertenece. */
export const diskBlocks = (layout: readonly Partition[]): readonly PartId[] =>
  layout.flatMap((part) => Array.from({ length: part.gb / BLOCK_GB }, () => part.id))

// ------------------------------------------------------------------------------------- Red

/**
 * La red del PC al instalar (contrato §1): una tarjeta wifi, `wlan0`, sin conexión y sin dirección (la
 * IP la da el router por DHCP cuando el wifi se conecta, ya en el escritorio). No hay puerto de cable.
 */
export const PC_NET = { hostname: 'ops-pc', iface: 'wlan0' } as const

/** Cómo conectar el PC, como en un instalador real: la opción de cable está, pero no hay puerto. */
export const NET_CHOICES = ['later', 'wired'] as const
export type NetChoice = (typeof NET_CHOICES)[number]

/** Lo único posible durante la instalación: conectar el wifi más tarde, desde el escritorio. */
export const netChoiceAvailable = (choice: NetChoice): boolean => choice === 'later'

// ------------------------------------------------------------------------------------- Usuario

export const USER_DEFAULT = 'operator'
export const USER_MIN = 3
export const USER_MAX = 16

export type UserError =
  | { readonly kind: 'empty' }
  | { readonly kind: 'chars'; readonly chars: readonly string[] }
  | { readonly kind: 'short' }
  | { readonly kind: 'long' }

export type UserCheck = { readonly ok: true; readonly user: string } | { readonly ok: false; readonly error: UserError }

/**
 * Nombre de usuario del SO: 3 a 16 caracteres, letras sin tilde, dígitos, guion y guion bajo (como un
 * usuario de un sistema tipo Unix). Los espacios de los extremos se ignoran.
 */
export function checkUser(raw: string): UserCheck {
  const user = raw.trim()
  if (user === '') return { ok: false, error: { kind: 'empty' } }
  const chars = [...new Set(user.replace(/[A-Za-z0-9_-]/g, ''))]
  if (chars.length > 0) return { ok: false, error: { kind: 'chars', chars } }
  if (user.length < USER_MIN) return { ok: false, error: { kind: 'short' } }
  if (user.length > USER_MAX) return { ok: false, error: { kind: 'long' } }
  return { ok: true, user }
}

// ------------------------------------------------------------------------------------- Instalación

export type TaskId = 'copy' | 'encrypt' | 'user' | 'network' | 'tools' | 'bootloader' | 'cleanup'

export interface Task {
  readonly id: TaskId
  /** Duración en tiempo real (ms). La instalación entera dura entre 6 y 8 s. */
  readonly ms: number
}

// Sin red: todo viene en el medio de instalación (nada se descarga) y no se habla con ningún otro
// equipo. 'network' solo deja wlan0 configurada y sin conexión. Con cifrado suma 7,6 s; sin él, 6,6 s.
const TASKS: readonly Task[] = [
  { id: 'copy', ms: 2000 },
  { id: 'encrypt', ms: 1000 },
  { id: 'user', ms: 800 },
  { id: 'network', ms: 800 },
  { id: 'tools', ms: 1600 },
  { id: 'bootloader', ms: 800 },
  { id: 'cleanup', ms: 600 },
]

/** Tareas de la instalación; cifrar el disco agrega una. */
export const installPlan = (encrypt: boolean): readonly Task[] =>
  encrypt ? TASKS : TASKS.filter((task) => task.id !== 'encrypt')

export const planMs = (plan: readonly Task[]): number => plan.reduce((sum, task) => sum + task.ms, 0)

export interface Progress {
  /** 0–100, entero. */
  readonly percent: number
  /** Índice de la tarea en curso; `plan.length` cuando terminó. */
  readonly current: number
  readonly done: boolean
}

/** Progreso tras `elapsed` ms. */
export function progressAt(plan: readonly Task[], elapsed: number): Progress {
  const total = planMs(plan)
  const time = Math.min(Math.max(elapsed, 0), total)
  let start = 0
  let current = plan.length
  for (const [index, task] of plan.entries()) {
    if (time < start + task.ms) {
      current = index
      break
    }
    start += task.ms
  }
  return { percent: total === 0 ? 100 : Math.floor((time / total) * 100), current, done: time >= total }
}
