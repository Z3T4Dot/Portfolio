// Contrato de la ronda 5 §4.1–4.3: la vista de consola de las dos máquinas, sobre el motor del shell
// (engine.ts). La usan la terminal del PC (escritorio) y la consola local de srv-01 (el portátil del
// rack, tty1). Dibuja, traduce y aplica los efectos; el motor decide.
//
// NOTA DE DISEÑO (la vista)
// - Sesiones apiladas: la de abajo es la máquina local; `ssh` apila una de srv-01 en la misma ventana
//   (cambia el prompt a ops@srv-01). `exit` la cierra ("logout" + "Connection to 10.0.9.10 closed.").
//   Si srv-01 se reinicia o se apaga, la conexión se cae ("closed by remote host"); si el PC pierde el
//   wifi, "Broken pipe".
// - Lo que depende del reloj del hub NO se fija con un efecto: se DERIVA al pintar (la salida del trabajo
//   en primer plano, lo que sigue `journalctl -f`, la caída de la sesión ssh, el login de tty1 después de
//   un reinicio) y se fija en el scrollback al escribir la línea siguiente o con Ctrl+C. Así no hay
//   setState dentro de efectos y la vista nunca se adelanta a la simulación.
// - Los trabajos viven en el store del hub: si se sale de la consola y se vuelve, la consola se vuelve a
//   enganchar al que sigue corriendo (su avance se ve de nuevo).
// - Cada línea se ejecuta con el estado del hub del MOMENTO de enviar (getSnapshot), no el de la última
//   pintura.
// - Accesible: la salida va en role="log" (aria-live polite); el arranque, fuera (no se anuncia letra a
//   letra). Input real con etiqueta y descripción de teclas. ↑/↓ historial, Tab completa (Mayús+Tab y Tab
//   con la línea vacía salen: sin trampa de foco), Ctrl+C interrumpe, Ctrl+L limpia, Escape borra la
//   línea, RePág/AvPág desplazan. Cursor de bloque en CSS cuando cabe; si no, el nativo.
// - El arranque de la terminal del PC se escribe rápido una sola vez; cualquier tecla lo salta y con
//   "reducir movimiento" es instantáneo.
import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useReducer,
  useRef,
  useState,
  type ChangeEvent,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
  type SubmitEvent,
  type SyntheticEvent,
} from 'react'
import { useMediaQuery } from '../../../hooks/useMediaQuery'
import { tr, type L10n, type Locale, type MissionId } from '../../core/types'
import { SERVER_USER, UNIT_DEFS } from '../server/sim/catalog'
import { interruptible, jobProgress } from '../server/sim/jobs'
import { accessLines, journalLine, queryJournal } from '../server/sim/journal'
import type { ConsoleId, Job, ServerSim, UnitId } from '../server/sim/types'
import { useHub, useHubStore } from '../state/HubProvider'
import { consequences, worldOf } from '../state/store'
import type { HubSnapshot } from '../state/types'
import {
  APP_NAMES,
  PC_COMMANDS,
  runShell,
  SRV_COMMANDS,
  type AppId,
  type FollowSource,
  type Line,
  type ShellContext,
  type ShellEffect,
} from './engine'
import { MAN } from './man'
import { completePath, isAuthEntry, type Machine } from './vfs'
import styles from './ShellView.module.css'

const NanoEditor = lazy(() => import('../server/NanoEditor').then((module) => ({ default: module.NanoEditor })))

export interface ShellViewProps {
  locale: Locale
  /** La máquina de esta consola: el PC (OpsOS) o srv-01 (tty1). */
  machine: Machine
  /** Quién inició sesión (el usuario del instalador del PC, u ops en srv-01). */
  user: string
  /** Dueño de los trabajos que se lanzan aquí: 'tty1' (rack) o 'pc' (también dentro de ssh). */
  console: ConsoleId
  /** Lo que se ve al abrir (banner, MOTD). */
  boot: readonly Line[]
  /** Escribe el arranque rápido una sola vez (terminal del PC). */
  typewriter?: boolean
  /** tty1: lo que se ve al volver al login después de un reinicio o de la reinstalación. */
  relogin?: (hostname: string) => readonly Line[]
  /** Texto de la barra (sesión). */
  title: string
  /** Lo que va a la derecha de la barra (etiqueta de datos simulados, volver a la sala). */
  barEnd?: ReactNode
  labels: { readonly log: L10n; readonly input: L10n }
  /** `exit` en la sesión local. */
  onExit: () => void
  /** `open <app>` (terminal del PC). */
  onOpen?: (app: AppId, url: string | undefined) => void
  /** `start <misión>` (terminal del PC). */
  onStart?: (mission: MissionId) => void
  /** Enfoca el input al montar. No se llama autoFocus: jsx-a11y-x/no-autofocus marcaría cada uso. */
  focusOnMount?: boolean
}

// --- Estado de la vista ---

interface Session {
  readonly machine: Machine
  readonly user: string
  readonly cwd: string
  /** El arranque de srv-01 que conoce: si cambia, la sesión ssh se cae y tty1 vuelve al login. */
  readonly boot: number
  /** ssh: a dónde y cómo entró (null = la sesión local). */
  readonly remote: { readonly address: string; readonly method: 'publickey' | 'password' } | null
}

type Entry =
  | { readonly kind: 'in'; readonly prompt: string; readonly text: string }
  | { readonly kind: 'line'; readonly line: Line }

interface Follow {
  readonly source: FollowSource
  readonly unit?: string
  /** Desde dónde se sigue: número de línea del journal o, en access.log, el tiempo simulado. */
  readonly cursor: number
}

interface ViewState {
  readonly boot: readonly Line[]
  readonly lines: readonly Entry[]
  /** Entradas descartadas antes de `lines[0]` (tope o clear): `offset + i` es una clave estable. */
  readonly offset: number
  readonly history: readonly string[]
  readonly sessions: readonly Session[]
  /** El trabajo en primer plano (id en la simulación). */
  readonly fg: number | null
  readonly follow: Follow | null
  readonly nano: { readonly unit: UnitId; readonly path: string; readonly initial: string } | null
}

type Action =
  | { readonly type: 'echo'; readonly prompt: string; readonly text: string; readonly remember: boolean }
  | { readonly type: 'out'; readonly lines: readonly Line[] }
  | { readonly type: 'settle'; readonly settled: Settled }
  | { readonly type: 'clear' }
  | { readonly type: 'cwd'; readonly cwd: string }
  | { readonly type: 'fg'; readonly id: number | null }
  | { readonly type: 'follow'; readonly follow: Follow | null }
  | { readonly type: 'nano'; readonly nano: ViewState['nano'] }
  | { readonly type: 'push'; readonly session: Session }
  | { readonly type: 'pop' }

/** Lo que se fija al escribir la próxima línea (o con Ctrl+C): lo derivado pasa al scrollback. */
interface Settled {
  readonly entries: readonly Entry[]
  readonly sessions: readonly Session[]
  readonly clearFg: boolean
  readonly clearFollow: boolean
}

const LINES_MAX = 400
const HISTORY_MAX = 100

function remember(history: readonly string[], text: string): readonly string[] {
  if (text.trim() === '' || history.at(-1) === text) return history
  const next = [...history, text]
  return next.length > HISTORY_MAX ? next.slice(next.length - HISTORY_MAX) : next
}

function append(state: ViewState, more: readonly Entry[]): ViewState {
  if (more.length === 0) return state
  const lines = [...state.lines, ...more]
  const drop = Math.max(0, lines.length - LINES_MAX)
  return { ...state, lines: drop > 0 ? lines.slice(drop) : lines, offset: state.offset + drop }
}

const asEntry = (line: Line): Entry => ({ kind: 'line', line })

function withTop(state: ViewState, change: (session: Session) => Session): ViewState {
  const top = state.sessions.at(-1)
  if (!top) return state
  return { ...state, sessions: [...state.sessions.slice(0, -1), change(top)] }
}

function reduce(state: ViewState, action: Action): ViewState {
  switch (action.type) {
    case 'echo': {
      const next = append(state, [{ kind: 'in', prompt: action.prompt, text: action.text }])
      return action.remember ? { ...next, history: remember(state.history, action.text) } : next
    }
    case 'out':
      return append(state, action.lines.map(asEntry))
    case 'settle': {
      const { settled } = action
      const next = append(state, settled.entries)
      return {
        ...next,
        sessions: settled.sessions,
        fg: settled.clearFg ? null : next.fg,
        follow: settled.clearFollow ? null : next.follow,
      }
    }
    case 'clear':
      return { ...state, boot: [], lines: [], offset: state.offset + state.lines.length }
    case 'cwd':
      return withTop(state, (session) => ({ ...session, cwd: action.cwd }))
    case 'fg':
      return { ...state, fg: action.id }
    case 'follow':
      return { ...state, follow: action.follow }
    case 'nano':
      return { ...state, nano: action.nano }
    case 'push':
      return { ...state, sessions: [...state.sessions, action.session] }
    case 'pop':
      return state.sessions.length > 1 ? { ...state, sessions: state.sessions.slice(0, -1) } : state
  }
}

// --- Lo derivado del reloj del hub ---

const out = (text: string, tone?: 'ok' | 'warn' | 'err' | 'dim'): Line =>
  tone ? { kind: 'out', text, tone } : { kind: 'out', text }

const COPY = {
  keys: {
    es: 'Enter ejecuta. Las flechas arriba y abajo recorren el historial, Tab completa, Ctrl+C interrumpe, Ctrl+L limpia la pantalla y Escape borra la línea.',
    en: 'Enter runs it. The up and down arrows walk the history, Tab completes, Ctrl+C interrupts, Ctrl+L clears the screen and Escape clears the line.',
  },
  interrupt: {
    es: 'No se puede interrumpir ahora: la base quedaría restaurada a medias.',
    en: "Can't interrupt now: the database would be left half-restored.",
  },
  wrote: {
    es: 'Guardado; systemd recargado. El cambio ya está en vigor.',
    en: 'Saved; systemd reloaded. The change is in effect.',
  },
  running: { es: 'Ctrl+C para interrumpir', en: 'Ctrl+C to interrupt' },
  booting: { es: 'srv-01 arrancando…', en: 'srv-01 booting…' },
  following: { es: 'siguiendo · Ctrl+C para parar', en: 'following · Ctrl+C to stop' },
  netLost: {
    es: 'El PC perdió el wifi: la sesión ssh se cortó.',
    en: 'The PC lost the wifi: the ssh session was cut.',
  },
  closedByRemote: {
    es: 'srv-01 se reinició o se apagó: la conexión se cerró desde el otro lado.',
    en: 'srv-01 rebooted or powered off: the connection was closed from the other side.',
  },
} satisfies Record<string, L10n>

/** Por qué se cae la sesión ssh de arriba, o null si sigue. */
function dropOf(session: Session, sim: ServerSim, online: boolean): 'remote' | 'network' | null {
  if (!session.remote) return null
  if (sim.host !== 'up' || sim.boot !== session.boot) return 'remote'
  if (!online) return 'network'
  return null
}

function dropLines(address: string, why: 'remote' | 'network'): Line[] {
  return why === 'network'
    ? [out('client_loop: send disconnect: Broken pipe', 'err'), { kind: 'hint', text: COPY.netLost }]
    : [
        out(`Connection to ${address} closed by remote host.`, 'warn'),
        out(`Connection to ${address} closed.`),
        { kind: 'hint', text: COPY.closedByRemote },
      ]
}

const toneOf = (p: number): 'err' | 'warn' | undefined => (p <= 3 ? 'err' : p === 4 ? 'warn' : undefined)

/** Lo que trae el seguimiento (journalctl -f, tail -f) desde su cursor. */
function followLines(follow: Follow, sim: ServerSim, hostname: string): Line[] {
  switch (follow.source) {
    case 'journal':
      return queryJournal(sim, follow.unit !== undefined ? { unit: follow.unit } : {})
        .filter((entry) => entry.n > follow.cursor)
        .map((entry) => out(journalLine(entry, hostname), toneOf(entry.p)))
    case 'auth':
      return sim.journal
        .filter((entry) => isAuthEntry(entry) && entry.n > follow.cursor)
        .map((entry) => out(journalLine(entry, hostname), toneOf(entry.p)))
    case 'access':
      return accessLines(sim.access.filter((entry) => entry.t > follow.cursor)).map((line) => out(line))
  }
}

interface Pending extends Settled {
  /** La línea de avance del trabajo (se reescribe; no se fija). */
  readonly progress: string | null
  /** Un trabajo corre en primer plano o se sigue un log: no hay prompt. */
  readonly busy: boolean
}

/** Lo que hay que mostrar después del scrollback, derivado del estado del hub en este momento. */
function pendingOf(
  state: ViewState,
  sim: ServerSim,
  online: boolean,
  hostname: string,
  relogin: ShellViewProps['relogin'],
): Pending {
  const top = state.sessions.at(-1)
  const base = state.sessions[0]
  const none: Pending = {
    entries: [],
    sessions: state.sessions,
    clearFg: false,
    clearFollow: false,
    progress: null,
    busy: false,
  }
  if (!top || !base) return none
  // La sesión ssh se cayó: manda sobre todo lo demás (lo que corría allí ya no se ve).
  const drop = dropOf(top, sim, online)
  if (drop && top.remote) {
    return {
      entries: dropLines(top.remote.address, drop).map(asEntry),
      sessions: state.sessions.slice(0, -1),
      clearFg: state.fg !== null,
      clearFollow: state.follow !== null,
      progress: null,
      busy: false,
    }
  }
  const entries: Entry[] = []
  const job: Job | undefined = state.fg === null ? undefined : sim.jobs.find((candidate) => candidate.id === state.fg)
  const running = job !== undefined && !job.done
  if (job) entries.push(...job.out.map((text) => asEntry(out(text))))
  if (state.follow) entries.push(...followLines(state.follow, sim, hostname).map(asEntry))
  let sessions = state.sessions
  // tty1 después de un arranque nuevo de srv-01 (reinicio, encendido, reinstalación): login otra vez.
  if (
    !running &&
    state.sessions.length === 1 &&
    base.machine === 'srv-01' &&
    sim.host === 'up' &&
    sim.boot !== base.boot
  ) {
    entries.push(...(relogin?.(hostname) ?? []).map(asEntry))
    sessions = [{ ...base, boot: sim.boot, cwd: `/home/${base.user}` }]
  }
  return {
    entries,
    sessions,
    // Un trabajo que ya no existe (la simulación guarda pocos terminados) o que terminó se suelta.
    clearFg: state.fg !== null && !running,
    clearFollow: false,
    progress: running ? jobProgress(job) : null,
    busy: running || state.follow !== null,
  }
}

// --- Prompt y completado ---

function hostOf(session: Session, srvHost: string): string {
  return session.machine === 'srv-01' ? srvHost : 'ops-pc'
}

function promptOf(session: Session, srvHost: string): string {
  const home = `/home/${session.user}`
  const { cwd } = session
  const short = cwd === home ? '~' : cwd.startsWith(`${home}/`) ? `~/${cwd.slice(home.length + 1)}` : cwd
  return `${session.user}@${hostOf(session, srvHost)}:${short}$`
}

const UNIT_NAMES: readonly string[] = Object.values(UNIT_DEFS).map((def) => def.unit.replace(/\.service$/, ''))
const SYSTEMCTL_VERBS: readonly string[] = [
  'status',
  'start',
  'stop',
  'restart',
  'enable',
  'disable',
  'is-active',
  'list-units',
  'cat',
  'show',
  'edit',
  'daemon-reload',
  'reset-failed',
]

function commonPrefix(words: readonly string[]): string {
  const [first = ''] = words
  let end = first.length
  for (const word of words) while (end > 0 && !word.startsWith(first.slice(0, end))) end--
  return first.slice(0, end)
}

/** Completa la última palabra: comandos, ventanas (open), verbos y unidades (systemctl), páginas (man) o rutas. */
function complete(
  ctx: Pick<ShellContext, 'machine' | 'sim' | 'hostname' | 'user' | 'cwd'>,
  input: string,
): string | null {
  const text = input.replace(/^\s+/, '')
  const words = text.split(/\s+/)
  const lead = words[0] === 'sudo' ? 1 : 0
  const index = words.length - 1
  const last = words[index] ?? ''
  const before = text.slice(0, text.length - last.length)
  const command = words[lead] ?? ''
  let pool: readonly string[]
  if (index === lead) pool = ctx.machine === 'srv-01' ? SRV_COMMANDS : PC_COMMANDS
  else if ((command === 'open' || command === 'abrir') && index === lead + 1) pool = APP_NAMES
  else if (command === 'man' && index === lead + 1) pool = Object.keys(MAN)
  else if (command === 'systemctl' && index === lead + 1) pool = SYSTEMCTL_VERBS
  else if (command === 'systemctl' || (command === 'journalctl' && words[index - 1] === '-u')) pool = UNIT_NAMES
  else {
    const paths = completePath(
      { machine: ctx.machine, sim: ctx.sim, hostname: ctx.hostname, user: ctx.user },
      ctx.cwd,
      last,
    )
    const prefix = commonPrefix(paths)
    if (paths.length === 1 && paths[0] !== undefined && !paths[0].endsWith('/')) return `${before}${paths[0]} `
    return prefix.length > last.length ? `${before}${prefix}` : null
  }
  const matches = pool.filter((word) => word.startsWith(last))
  const [only] = matches
  if (matches.length === 1 && only !== undefined) return only === last ? `${before}${only} ` : `${before}${only} `
  const prefix = commonPrefix(matches)
  return prefix.length > last.length ? `${before}${prefix}` : null
}

// --- Arranque con efecto de máquina de escribir ---

const TICK_MS = 16
const CHARS_PER_TICK = 3

const lineString = (line: Line, locale: Locale): string =>
  line.kind === 'out'
    ? line.text
    : line.kind === 'hint'
      ? tr(line.text, locale)
      : `${line.usage}  ${tr(line.desc, locale)}`

/** Cuánto se ve de cada línea del arranque con `typed` caracteres escritos; null = todavía no empieza. */
function typewriter(texts: readonly string[], typed: number): Array<{ shown: string; typing: boolean } | null> {
  let end = 0
  return texts.map((text) => {
    const from = end
    end += text.length
    if (typed >= end) return { shown: text, typing: false }
    if (typed < from) return null
    return { shown: text.slice(0, typed - from), typing: true }
  })
}

const cx = (...names: ReadonlyArray<string | false | undefined>): string => names.filter(Boolean).join(' ')

interface Caret {
  readonly start: number
  readonly end: number
  /** El texto cabe en el input (sin desplazamiento interno): el bloque dibujado coincide con el cursor. */
  readonly fits: boolean
}

/** Al montar: el trabajo de esta consola que sigue corriendo (para verlo de nuevo al volver). */
function runningJob(sim: ServerSim, machine: Machine, console: ConsoleId): number | null {
  const job = [...sim.jobs].reverse().find(
    (candidate) =>
      !candidate.done &&
      candidate.host === machine &&
      // La pantalla del rack muestra cualquier reinicio (lo haya pedido quien lo haya pedido).
      (candidate.owner === console || (machine === 'srv-01' && candidate.kind === 'reboot')),
  )
  return job?.id ?? null
}

export function ShellView({
  locale,
  machine,
  user,
  console,
  boot,
  typewriter: typeBoot = false,
  relogin,
  title,
  barEnd,
  labels,
  onExit,
  onOpen,
  onStart,
  focusOnMount = false,
}: ShellViewProps) {
  const { snapshot, dispatch: hubDispatch } = useHub()
  const store = useHubStore()
  /** El estado del hub en este momento (no el de la última pintura). */
  const fresh = useCallback((): HubSnapshot => store?.getSnapshot() ?? snapshot, [store, snapshot])
  const sim = snapshot.sim
  const world = useMemo(() => worldOf(snapshot), [snapshot])
  const srvHost = world.hostname
  const t = useCallback((text: L10n) => tr(text, locale), [locale])
  const id = useId()
  const inputId = `${id}-input`
  const keysId = `${id}-keys`
  const runningId = `${id}-running`
  const inputRef = useRef<HTMLInputElement>(null)
  const screenRef = useRef<HTMLDivElement>(null)

  const [state, send] = useReducer(reduce, undefined, (): ViewState => ({
    boot,
    lines: [],
    offset: 0,
    history: [],
    sessions: [{ machine, user, cwd: `/home/${user}`, boot: sim.boot, remote: null }],
    fg: runningJob(sim, machine, console),
    follow: null,
    nano: null,
  }))
  const [value, setValue] = useState('')
  const [caret, setCaret] = useState<Caret>({ start: 0, end: 0, fits: true })
  const [recall, setRecall] = useState<{ readonly index: number; readonly draft: string } | null>(null)

  const pending = pendingOf(state, sim, world.online, srvHost, relogin)
  const sessions = pending.sessions
  const top = sessions.at(-1) ?? state.sessions[0]
  const prompt = top ? promptOf(top, srvHost) : ''

  // Arranque: rápido una sola vez; cualquier tecla lo salta; con "reducir movimiento", instantáneo.
  const reduceMotion = useMediaQuery('(prefers-reduced-motion: reduce)')
  const [typed, setTyped] = useState(0)
  const [skipped, setSkipped] = useState(false)
  const bootTexts = state.boot.map((line) => lineString(line, locale))
  const total = bootTexts.reduce((sum, text) => sum + text.length, 0)
  const introDone = !typeBoot || reduceMotion || skipped || typed >= total
  const shown = typewriter(bootTexts, introDone ? total : typed)

  // Al terminar queda en Infinity: un cambio de idioma con un texto más largo no lo vuelve a escribir.
  useEffect(() => {
    if (introDone) return undefined
    const timer = setInterval(() => {
      setTyped((n) => (n + CHARS_PER_TICK >= total ? Number.POSITIVE_INFINITY : n + CHARS_PER_TICK))
    }, TICK_MS)
    return () => {
      clearInterval(timer)
    }
  }, [introDone, total])

  // La última línea siempre a la vista.
  const pendingCount = pending.entries.length
  useEffect(() => {
    const screen = screenRef.current
    if (screen) screen.scrollTop = screen.scrollHeight
  }, [state.lines, pendingCount, pending.progress, typed])

  // Al montar (si se pide) y siempre al cerrar nano: el foco vuelve a la línea de comandos.
  const refocus = useRef(false)
  useEffect(() => {
    if (state.nano) return
    if (focusOnMount || refocus.current) inputRef.current?.focus({ preventScroll: true })
    refocus.current = false
  }, [focusOnMount, state.nano])

  const skip = () => {
    if (!introDone) setSkipped(true)
  }

  /** Fija lo derivado (salida del trabajo terminado, caída de ssh, login de tty1) en el scrollback. */
  const settle = (): readonly Session[] => {
    const now = fresh()
    const current = pendingOf(state, now.sim, worldOf(now).online, worldOf(now).hostname, relogin)
    if (current.entries.length > 0 || current.clearFg || current.clearFollow || current.sessions !== state.sessions)
      send({ type: 'settle', settled: current })
    return current.sessions
  }

  const sync = (input: HTMLInputElement) => {
    const end = input.value.length
    setCaret({
      start: input.selectionStart ?? end,
      end: input.selectionEnd ?? end,
      fits: input.scrollWidth <= input.clientWidth,
    })
  }

  /** Reemplaza la línea (historial, completado, Escape) y deja el cursor al final. */
  const setLine = (text: string) => {
    setValue(text)
    setCaret({ start: text.length, end: text.length, fits: true })
    requestAnimationFrame(() => {
      if (inputRef.current) sync(inputRef.current)
    })
  }

  const apply = (effects: readonly ShellEffect[], session: Session, sessionsNow: readonly Session[]) => {
    for (const effect of effects) {
      switch (effect.type) {
        case 'sim':
          hubDispatch({ type: 'sim', action: effect.action })
          break
        case 'job': {
          const jobId = fresh().sim.nextJob
          hubDispatch({ type: 'sim', action: effect.action })
          const after = fresh().sim
          // Dentro de ssh, reiniciar o apagar srv-01 corta la conexión en el acto (después del aviso de wall).
          if (session.remote && (after.host !== 'up' || after.boot !== session.boot)) {
            const job = after.jobs.find((candidate) => candidate.id === jobId)
            const wall = (job?.out ?? []).filter((text) => !text.trimStart().startsWith('Stopping'))
            send({
              type: 'settle',
              settled: {
                entries: [
                  ...wall.map((text) => asEntry(out(text))),
                  ...dropLines(session.remote.address, 'remote').map(asEntry),
                ],
                sessions: sessionsNow.slice(0, -1),
                clearFg: true,
                clearFollow: true,
              },
            })
          } else send({ type: 'fg', id: jobId })
          break
        }
        case 'cancel':
          hubDispatch({ type: 'sim', action: { type: 'cancel', id: effect.id } })
          break
        case 'wifi':
          if (effect.op === 'connect') hubDispatch({ type: 'wifi/connect', password: effect.password })
          else hubDispatch({ type: 'wifi/forget' })
          break
        case 'open':
          onOpen?.(effect.app, effect.url)
          break
        case 'start':
          hubDispatch({ type: 'mission/started', mission: effect.mission })
          onStart?.(effect.mission)
          break
        case 'exit':
          if (session.remote) {
            hubDispatch({ type: 'sim', action: { type: 'ssh', op: 'logout', method: session.remote.method } })
            send({ type: 'out', lines: [out(`Connection to ${session.remote.address} closed.`)] })
            send({ type: 'pop' })
          } else onExit()
          break
        case 'ssh':
          send({
            type: 'push',
            session: {
              machine: 'srv-01',
              user: effect.user,
              cwd: `/home/${SERVER_USER}`,
              boot: fresh().sim.boot,
              remote: { address: effect.address, method: effect.method },
            },
          })
          break
        case 'nano':
          send({ type: 'nano', nano: { unit: effect.unit, path: effect.path, initial: effect.initial } })
          break
        case 'follow': {
          const now = fresh().sim
          send({
            type: 'follow',
            follow: {
              source: effect.source,
              ...(effect.unit !== undefined ? { unit: effect.unit } : {}),
              cursor: effect.source === 'access' ? now.now : now.seq,
            },
          })
          break
        }
        case 'clear':
          send({ type: 'clear' })
          break
      }
    }
  }

  const contextFor = (session: Session, now: HubSnapshot, line: string): ShellContext => {
    const nowWorld = worldOf(now)
    return {
      machine: session.machine,
      sim: now.sim,
      world: nowWorld,
      user: session.user,
      hostname: hostOf(session, nowWorld.hostname),
      cwd: session.cwd,
      online: nowWorld.online,
      console,
      tty: session.remote ? 'pts/0' : console === 'tty1' ? 'tty1' : 'pts/1',
      history: remember(state.history, line),
      missing: consequences(now).missing ?? [],
      ...(now.wifi ? { wifi: now.wifi } : {}),
    }
  }

  const onSubmit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault()
    skip()
    if (pending.busy) return
    // Lo derivado (salida del trabajo anterior, caída de ssh, login nuevo) pasa al scrollback.
    const sessionsNow = settle()
    const session = sessionsNow.at(-1)
    if (!session) return
    const line = value
    send({ type: 'echo', prompt: promptOf(session, worldOf(fresh()).hostname), text: line, remember: true })
    setRecall(null)
    setLine('')
    if (line.trim() === '') return
    const result = runShell(contextFor(session, fresh(), line), line)
    send({ type: 'out', lines: result.lines })
    if (result.cwd !== undefined) send({ type: 'cwd', cwd: result.cwd })
    apply(result.effects, session, sessionsNow)
  }

  const interrupt = () => {
    if (state.follow) {
      const now = fresh()
      send({
        type: 'settle',
        settled: {
          entries: [...followLines(state.follow, now.sim, srvHost).map(asEntry), asEntry(out('^C', 'dim'))],
          sessions: state.sessions,
          clearFg: false,
          clearFollow: true,
        },
      })
      return
    }
    const job = state.fg === null ? undefined : fresh().sim.jobs.find((candidate) => candidate.id === state.fg)
    if (!job || job.done) {
      // Sin nada corriendo, Ctrl+C descarta la línea (como bash: "^C" y prompt nuevo).
      settle()
      send({ type: 'echo', prompt, text: `${value}^C`, remember: false })
      setLine('')
      return
    }
    // Un apagado no se interrumpe; un restore pasado el punto sin retorno, tampoco (lo dice).
    if (job.kind === 'reboot') return
    if (!interruptible(job)) {
      send({ type: 'out', lines: [{ kind: 'hint', text: COPY.interrupt }] })
      return
    }
    hubDispatch({ type: 'sim', action: { type: 'cancel', id: job.id } })
    const after = fresh().sim.jobs.find((candidate) => candidate.id === job.id)
    if (after && !after.done) {
      // systemctl, ops-deploy y ops-ticket dejan de esperar; lo pedido sigue su curso en srv-01.
      send({
        type: 'settle',
        settled: {
          entries: [...after.out.map((text) => asEntry(out(text))), asEntry(out('^C', 'dim'))],
          sessions: state.sessions,
          clearFg: true,
          clearFollow: false,
        },
      })
    }
  }

  const onChange = (event: ChangeEvent<HTMLInputElement>) => {
    setValue(event.currentTarget.value)
    sync(event.currentTarget)
  }

  const onSelect = (event: SyntheticEvent<HTMLInputElement>) => {
    sync(event.currentTarget)
  }

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    skip()
    if (event.nativeEvent.isComposing) return
    if (event.ctrlKey && !event.altKey && !event.metaKey) {
      const key = event.key.toLowerCase()
      if (key === 'c') {
        // Con texto seleccionado, Ctrl+C copia (como en una terminal gráfica).
        const input = event.currentTarget
        if (input.selectionStart !== input.selectionEnd) return
        event.preventDefault()
        interrupt()
        return
      }
      if (key === 'l') {
        event.preventDefault()
        send({ type: 'clear' })
        return
      }
    }
    if (pending.busy) return
    const { history } = state
    switch (event.key) {
      case 'ArrowUp': {
        if (history.length === 0) return
        event.preventDefault()
        const index = recall === null ? history.length - 1 : Math.max(0, recall.index - 1)
        setRecall({ index, draft: recall?.draft ?? value })
        setLine(history[index] ?? '')
        return
      }
      case 'ArrowDown': {
        if (recall === null) return
        event.preventDefault()
        const index = recall.index + 1
        if (index >= history.length) {
          setRecall(null)
          setLine(recall.draft)
        } else {
          setRecall({ index, draft: recall.draft })
          setLine(history[index] ?? '')
        }
        return
      }
      case 'Tab': {
        // Con la línea vacía, o con Mayús, Tab mueve el foco como siempre (sin trampa de foco).
        if (event.shiftKey || event.altKey || event.ctrlKey || event.metaKey || value.trim() === '' || !top) return
        event.preventDefault()
        const now = fresh()
        const next = complete(
          { machine: top.machine, sim: now.sim, hostname: hostOf(top, srvHost), user: top.user, cwd: top.cwd },
          value,
        )
        if (next !== null) setLine(next)
        return
      }
      case 'Escape':
        // Con la línea vacía, Escape sigue hacia arriba (el escritorio puede usarlo).
        if (value === '') return
        event.preventDefault()
        event.stopPropagation()
        setRecall(null)
        setLine('')
        return
      case 'PageUp':
      case 'PageDown': {
        const screen = screenRef.current
        if (!screen) return
        event.preventDefault()
        const page = Math.max(screen.clientHeight * 0.9, 1)
        screen.scrollTop += event.key === 'PageUp' ? -page : page
        return
      }
    }
  }

  // Clic en cualquier parte: el foco va al input. Comodidad de ratón (con teclado se llega por Tab). No
  // roba el foco a botones ni deshace una selección de texto.
  const onClick = (event: MouseEvent<HTMLDivElement>) => {
    skip()
    if (event.target instanceof Element && event.target.closest('button, a, input, textarea, select')) return
    if (window.getSelection()?.isCollapsed === false) return
    inputRef.current?.focus({ preventScroll: true })
  }

  const nano = state.nano
  if (nano) {
    return (
      <Suspense fallback={<div className={styles.shell} />}>
        <NanoEditor
          locale={locale}
          path={nano.path}
          initial={nano.initial}
          onWrite={(text) => {
            hubDispatch({ type: 'sim', action: { type: 'drop-in', unit: nano.unit, text, reload: true } })
            send({
              type: 'out',
              lines: [out(`[ wrote ${nano.path} ]`, 'ok'), { kind: 'hint', text: COPY.wrote }],
            })
          }}
          onExit={() => {
            refocus.current = true
            send({ type: 'nano', nano: null })
          }}
        />
      </Suspense>
    )
  }

  const block = caret.start === caret.end && caret.end === value.length && caret.fits
  const remote = top?.remote ?? null
  const booting = machine === 'srv-01' && sim.host !== 'up'

  return (
    // eslint-disable-next-line jsx-a11y-x/click-events-have-key-events, jsx-a11y-x/no-static-element-interactions -- ver onClick
    <div className={styles.shell} onClick={onClick}>
      <div className={styles.bar}>
        <span className={styles.session} translate="no">
          {title}
          {remote ? ` → ssh ${top?.user ?? SERVER_USER}@${remote.address}` : ''}
        </span>
        {barEnd ? <span className={styles.barEnd}>{barEnd}</span> : null}
      </div>

      <div ref={screenRef} className={styles.screen}>
        {state.boot.length > 0 && (
          <div className={styles.lines}>
            {state.boot.map((line, i) => {
              const part = shown[i]
              if (!part) return null
              return (
                <div
                  key={i}
                  className={cx(
                    styles.line,
                    line.kind === 'out' && line.tone && styles[line.tone],
                    line.kind === 'hint' && styles.hint,
                  )}
                  lang={line.kind === 'out' && locale !== 'en' ? 'en' : undefined}
                >
                  {part.shown === '' ? ' ' : part.shown}
                  {part.typing && <span className={styles.typing} aria-hidden="true" />}
                </div>
              )
            })}
          </div>
        )}

        <div role="log" aria-live="polite" aria-label={t(labels.log)} className={styles.lines}>
          {state.lines.map((entry, i) => (
            <EntryView key={state.offset + i} entry={entry} locale={locale} />
          ))}
          {/* Lo derivado del reloj (trabajo en primer plano, journalctl -f, caída de ssh, login nuevo):
              con la misma clave que tendrá al fijarse, para que no se vuelva a anunciar. */}
          {pending.entries.map((entry, i) => (
            <EntryView key={state.offset + state.lines.length + i} entry={entry} locale={locale} />
          ))}
        </div>
        {pending.progress !== null ? (
          <div className={cx(styles.line, styles.dim)} translate="no" lang={locale === 'en' ? undefined : 'en'}>
            {pending.progress}
          </div>
        ) : null}

        {/* Mientras corre un trabajo el input sigue ahí (sin prompt y de solo lectura): el foco no se
            pierde y Ctrl+C llega, como en una terminal real. */}
        {pending.busy ? (
          <p id={runningId} className={styles.running}>
            {t(state.follow ? COPY.following : booting ? COPY.booting : COPY.running)}
          </p>
        ) : null}
        <form className={styles.promptRow} onSubmit={onSubmit}>
          <label htmlFor={inputId} className="visually-hidden">
            {t(labels.input)}
          </label>
          {pending.busy ? null : (
            <span className={styles.prompt} aria-hidden="true" translate="no">
              {prompt}
            </span>
          )}
          <span className={styles.field}>
            <input
              ref={inputRef}
              id={inputId}
              // El escritorio y la sala enfocan este campo al abrir la consola.
              data-autofocus
              className={cx(styles.input, block && styles.blockCaret)}
              type="text"
              value={value}
              onChange={onChange}
              onSelect={onSelect}
              onKeyDown={onKeyDown}
              readOnly={pending.busy}
              aria-describedby={pending.busy ? `${runningId} ${keysId}` : keysId}
              autoComplete="off"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              enterKeyHint="go"
              maxLength={512}
              translate="no"
            />
            {block && (
              <span className={styles.mirror} aria-hidden="true">
                <span className={styles.ghost}>{value}</span>
                {/* La clave reinicia el parpadeo con cada cambio: fijo al escribir, parpadea al esperar. */}
                <span key={value} className={styles.cursor} />
              </span>
            )}
          </span>
        </form>
        <span id={keysId} className="visually-hidden">
          {t(COPY.keys)}
        </span>
      </div>
    </div>
  )
}

function EntryView({ entry, locale }: { entry: Entry; locale: Locale }) {
  if (entry.kind === 'in') {
    return (
      <div className={styles.line}>
        <span className={styles.prompt} aria-hidden="true" translate="no">
          {entry.prompt}{' '}
        </span>
        <span translate="no">{entry.text}</span>
      </div>
    )
  }
  return <LineView line={entry.line} locale={locale} />
}

export function LineView({ line, locale }: { line: Line; locale: Locale }) {
  if (line.kind === 'hint') return <div className={cx(styles.line, styles.hint)}>{tr(line.text, locale)}</div>
  if (line.kind === 'help') {
    return (
      <div className={cx(styles.line, styles.helpRow)}>
        <span className={styles.helpUsage} translate="no">
          {line.usage}
        </span>
        <span className={styles.helpDesc}>{tr(line.desc, locale)}</span>
      </div>
    )
  }
  // Salida del sistema: en inglés en las dos versiones (G11), marcada para lectores de pantalla.
  return (
    <div
      className={cx(styles.line, line.tone && styles[line.tone])}
      lang={locale === 'en' ? undefined : 'en'}
      translate="no"
    >
      {line.text === '' ? ' ' : line.text}
    </div>
  )
}
