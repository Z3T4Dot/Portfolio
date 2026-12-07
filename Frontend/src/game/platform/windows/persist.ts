// Blueprint 09 §9 (persistencia solo en localStorage, G8): la disposición del escritorio. Pasa por el
// adaptador seguro del sitio (lib/storage): nunca lanza. Lo guardado puede venir corrupto o escrito a
// mano, así que cada ventana se valida por separado y lo que no cumple se ignora.
import { safeLocal, type SafeStorage } from '../../../lib/storage'
import type { Layout, Win, WinState } from './layout'

const VERSION = 1
const STATES: ReadonlySet<string> = new Set<WinState>(['open', 'minimized', 'maximized', 'closed'])
/** Límite generoso en unidades de referencia: descarta valores absurdos sin rechazar ventanas fuera de sitio. */
const LIMIT = 100_000

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const isString = (value: unknown): value is string => typeof value === 'string'

const isState = (value: unknown): value is WinState => isString(value) && STATES.has(value)

const finite = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value)

function parseWin(value: unknown): Win | null {
  if (!isRecord(value)) return null
  const { x, y, w, h, z, state, wasMax } = value
  if (!finite(x) || !finite(y) || !finite(w) || !finite(h) || !finite(z) || !isState(state)) return null
  if (Math.abs(x) > LIMIT || Math.abs(y) > LIMIT || w <= 0 || h <= 0 || w > LIMIT || h > LIMIT) return null
  return { x, y, w, h, z, state, wasMax: wasMax === true }
}

/** Solo las ventanas conocidas y válidas; `null` si no hay nada útil. */
export function parseLayout(raw: string, ids: readonly string[]): Partial<Record<string, Win>> | null {
  let data: unknown
  try {
    data = JSON.parse(raw)
  } catch {
    return null
  }
  if (!isRecord(data) || data.v !== VERSION || !isRecord(data.windows)) return null
  const windows = data.windows
  const out: Partial<Record<string, Win>> = {}
  let found = false
  for (const id of ids) {
    const win = parseWin(windows[id])
    if (win) {
      out[id] = win
      found = true
    }
  }
  return found ? out : null
}

const round = (n: number) => Math.round(n * 100) / 100

export function serializeLayout(layout: Layout): string {
  const windows = Object.fromEntries(
    Object.entries(layout).map(([id, win]) => [
      id,
      {
        x: round(win.x),
        y: round(win.y),
        w: round(win.w),
        h: round(win.h),
        z: win.z,
        state: win.state,
        wasMax: win.wasMax,
      },
    ]),
  )
  return JSON.stringify({ v: VERSION, windows })
}

export function loadLayout(
  key: string,
  ids: readonly string[],
  storage: SafeStorage = safeLocal,
): Partial<Record<string, Win>> | null {
  const raw = storage.read(key, isString)
  return raw === null ? null : parseLayout(raw, ids)
}

export function saveLayout(key: string, layout: Layout, storage: SafeStorage = safeLocal): void {
  storage.write(key, serializeLayout(layout))
}
