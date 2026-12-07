// Contrato de la ronda 5 §4.1–4.3: el motor de la consola (shell) de las dos máquinas. TS puro, sin DOM
// ni reloj. Interpreta una línea (parse.ts), la ejecuta sobre la simulación de srv-01 (server/sim/) de
// solo lectura y devuelve las líneas a imprimir y los EFECTOS que la vista aplica: despachar acciones de
// la simulación (comandos reales), lanzar un trabajo en primer plano (ping/ab/curl/scp/reboot/deploy/
// restore/ticket, cuyo tiempo mueve el reloj del hub), abrir el editor nano, conectar el wifi, abrir una
// app del escritorio, entrar por ssh (apila una sesión) o salir. Nada se ejecuta de verdad.
//
// La salida del sistema queda en inglés (G11); las pistas y la ayuda se traducen (L10n). Es la misma
// simulación que ven el Monitor, los Logs y el mapa de red: una sola fuente.
//
// El PC (OpsOS) suma lo del escritorio: nmcli (y los alias wifi / connect <clave>), open <app>,
// missions / start <id>, ops-ticket (con el wifi) y pistas para los comandos de antes (send, deploy,
// stress, restore, firewall…), que ahora se hacen con las herramientas reales.
import type { L10n, MissionId } from '../../core/types'
import { isPlayable, MISSIONS as CATALOG } from '../missions'
import { NETWORKS, passwordMatches, WIFI_SSID } from '../net/wifi'
import {
  BACKUP_DIR,
  clockTime,
  DISK_BASE,
  longTime,
  megabytes,
  PC_IP,
  RELEASES_DIR,
  ROUTER_IP,
  SERVER_IP,
  spanText,
  tarballOf,
  UNIT_DEFS,
  unitByName,
  versionFromName,
  wall,
} from '../server/sim/catalog'
import { exchange, type HttpResponse } from '../server/sim/http'
import { journalLine, parsePriority, queryJournal, type JournalQuery } from '../server/sim/journal'
import { portState, reachSim, resolveName } from '../server/sim/net'
import type { ConsoleId, Job, ServerSim, SimAction, UnitId } from '../server/sim/types'
import { activeState, configOf, isServing, OVERRIDE_PATH, UNIT_PATH } from '../server/sim/units'
import { addRule, isSource, ufwStatus } from '../server/sim/ufw'
import { toDraft, type World } from '../server/sim/draft'
import type { Missing, WifiState } from '../state/types'
import { parseLine } from './parse'
import { applyTextTool, fileOperands, isTextTool } from './text'
import { listDir, readFile, resolvePath, type Machine, type VfsContext } from './vfs'
import { MAN, SRV_HELP, PC_HELP } from './man'
import { nearest } from './suggest'

export type Tone = 'ok' | 'warn' | 'err' | 'dim' | undefined

/** Una línea de salida: texto (sistema, inglés) con tono, una pista traducida o una fila de ayuda. */
export type Line =
  | { readonly kind: 'out'; readonly text: string; readonly tone?: Tone }
  | { readonly kind: 'hint'; readonly text: L10n }
  | { readonly kind: 'help'; readonly usage: string; readonly desc: L10n }

const out = (text: string, tone?: Tone): Line => ({ kind: 'out', text, tone })
const hint = (text: L10n): Line => ({ kind: 'hint', text })

/** Las ventanas del escritorio del PC que la consola puede abrir con `open` (el Monitor es 'server'). */
export type AppId = 'terminal' | 'server' | 'missions' | 'wifi' | 'browser' | 'network' | 'dns' | 'logs' | 'about'

/** Lo que la vista aplica tras ejecutar una línea. */
export type ShellEffect =
  | { readonly type: 'sim'; readonly action: SimAction }
  /** Lanza un trabajo y lo sigue en primer plano (su salida se pinta hasta terminar). */
  | { readonly type: 'job'; readonly action: Extract<SimAction, { type: 'job' }>; readonly cancellable: boolean }
  /** Interrumpe el trabajo en primer plano (Ctrl+C lo manda; aquí por si un comando lo pide). */
  | { readonly type: 'cancel'; readonly id: number }
  /** El wifi del PC: la vista lo despacha al hub (wifi/connect cuenta el acierto o el fallo; wifi/forget). */
  | { readonly type: 'wifi'; readonly op: 'connect'; readonly password: string }
  | { readonly type: 'wifi'; readonly op: 'disconnect' }
  /** Abre una ventana del escritorio (el navegador, opcionalmente en una dirección). */
  | { readonly type: 'open'; readonly app: AppId; readonly url?: string }
  /** Inicia una misión (misma forma que antes: quien monta la terminal navega). */
  | { readonly type: 'start'; readonly mission: MissionId }
  | { readonly type: 'exit' }
  /** Entra por ssh: la vista apila una sesión srv-01 dentro de la misma terminal. */
  | {
      readonly type: 'ssh'
      readonly user: string
      readonly address: string
      readonly method: 'publickey' | 'password'
    }
  /** Abre el editor nano sobre el drop-in de una unidad. */
  | { readonly type: 'nano'; readonly unit: UnitId; readonly path: string; readonly initial: string }
  /** Sigue el journal, auth.log o access.log hasta Ctrl+C (journalctl -f, tail -f). */
  | { readonly type: 'follow'; readonly source: FollowSource; readonly unit?: string }
  | { readonly type: 'clear' }

export type FollowSource = 'journal' | 'auth' | 'access'

export interface ShellResult {
  readonly lines: readonly Line[]
  readonly effects: readonly ShellEffect[]
  /** cwd nuevo (cd). */
  readonly cwd?: string
}

/** El estado del hub que la consola necesita para ejecutar una línea. */
export interface ShellContext {
  readonly machine: Machine
  readonly sim: ServerSim
  readonly world: World
  readonly user: string
  /** El nombre de la máquina donde corre esta consola (ops-pc, o el elegido para srv-01). */
  readonly hostname: string
  readonly cwd: string
  /** El PC tiene red (solo relevante en el PC). */
  readonly online: boolean
  /** Quién ve los trabajos que se lanzan: la consola del rack (tty1) o la terminal del PC (también en ssh). */
  readonly console?: ConsoleId
  /** La terminal (tty1, pts/0): para sudo en auth.log. */
  readonly tty?: string
  /** El historial de esta consola (para `history`). */
  readonly history?: readonly string[]
  /** El wifi del PC (nmcli). La clave nunca se imprime. */
  readonly wifi?: WifiState
  /** Lo que falta para jugar, en orden (missions, start). */
  readonly missing?: readonly Missing[]
}

/** Dueño de los trabajos: la consola que los muestra. */
const ownerOf = (ctx: ShellContext): ConsoleId => ctx.console ?? (ctx.machine === 'srv-01' ? 'tty1' : 'pc')

const vfsOf = (ctx: ShellContext): VfsContext => ({
  machine: ctx.machine,
  sim: ctx.sim,
  hostname: ctx.hostname,
  user: ctx.user,
})

/** El drop-in override.conf de una unidad (para `systemctl edit`). */
const OVERRIDE = (id: UnitId) => `/etc/systemd/system/${UNIT_DEFS[id].unit}.d/override.conf`

const TEMPLATE = (id: UnitId) =>
  `### Editing /etc/systemd/system/${UNIT_DEFS[id].unit}.d/override.conf\n### Anything between here and the comment below will become the contents of the drop-in file.\n\n\n### Lines below this comment will be discarded\n`

// ---------------------------------------------------------------------------------------------
// Entrada principal

export function runShell(state: ShellContext, input: string): ShellResult {
  const text = input.replace(/\s+$/, '')
  if (text.trim() === '') return { lines: [], effects: [] }
  const parsed = parseLine(text)
  if (!parsed.ok) return { lines: [out(`-bash: ${parsed.error}`, 'err')], effects: [] }
  const stages = parsed.pipeline.stages
  const [first] = stages
  if (!first) return { lines: [], effects: [] }

  // Un comando suelto o una tubería: el primero produce líneas y las herramientas de texto las filtran.
  const result = runPipeline(state, stages)
  // sudo en srv-01 queda en auth.log (como el real), con la ruta del binario.
  if (first.sudo && state.machine === 'srv-01' && SUDO_PATHS[first.name]) {
    const sudo: ShellEffect = {
      type: 'sim',
      action: {
        type: 'sudo',
        user: state.user,
        tty: state.tty ?? 'tty1',
        cwd: state.cwd,
        command: [SUDO_PATHS[first.name], ...first.args].join(' '),
      },
    }
    return { ...result, effects: [sudo, ...result.effects] }
  }
  return result
}

/** Dónde vive cada comando que se corre con sudo (para la línea COMMAND= de auth.log). */
const SUDO_PATHS: Readonly<Record<string, string>> = {
  systemctl: '/usr/bin/systemctl',
  journalctl: '/usr/bin/journalctl',
  ufw: '/usr/sbin/ufw',
  reboot: '/usr/sbin/reboot',
  poweroff: '/usr/sbin/poweroff',
  shutdown: '/usr/sbin/shutdown',
  'ops-deploy': '/usr/local/sbin/ops-deploy',
  'ops-restore': '/usr/local/sbin/ops-restore',
  rm: '/usr/bin/rm',
  truncate: '/usr/bin/truncate',
  cat: '/usr/bin/cat',
  tail: '/usr/bin/tail',
  grep: '/usr/bin/grep',
}

interface Cmd {
  readonly sudo: boolean
  readonly name: string
  readonly args: readonly string[]
}

// ---------------------------------------------------------------------------------------------
// Comandos comunes a las dos máquinas (luego, los de cada una)

function runSingle(ctx: ShellContext, cmd: Cmd): ShellResult {
  const { name, args } = cmd
  const srv = ctx.machine === 'srv-01'
  switch (name) {
    case 'help':
    case 'ayuda':
      return help(ctx)
    case 'clear':
    case 'cls':
      return { lines: [], effects: [{ type: 'clear' }] }
    case 'exit':
    case 'logout':
    case 'salir':
      // En srv-01, logout (la vista cierra la sesión ssh o vuelve a la sala desde tty1); en el PC, a la sala.
      return { lines: srv ? [out('logout')] : [hint(HINT.exitPc)], effects: [{ type: 'exit' }] }
    case 'whoami':
      return { lines: [out(ctx.user)], effects: [] }
    case 'hostname':
      return { lines: [out(ctx.hostname)], effects: [] }
    case 'uname':
      return {
        lines: [
          out(
            args.includes('-a')
              ? `Linux ${ctx.hostname} 6.8.0-45-generic #45-OpsServer SMP PREEMPT_DYNAMIC x86_64 GNU/Linux`
              : 'Linux',
          ),
        ],
        effects: [],
      }
    case 'date':
      return { lines: [out(longTime(ctx.sim.now))], effects: [] }
    case 'uptime':
      return { lines: [out(uptimeLine(ctx.sim))], effects: [] }
    case 'pwd':
      return { lines: [out(ctx.cwd)], effects: [] }
    case 'cd':
      return cd(ctx, args[0] ?? '~')
    case 'man':
      return manPage(args[0])
    case 'history':
    case 'historial':
      return {
        lines: (ctx.history ?? []).map((line, i) => out(`${String(i + 1).padStart(5)}  ${line}`)),
        effects: [],
      }
    case 'sudo':
      return { lines: [out('usage: sudo <command>', 'err')], effects: [] }
    case 'cat':
      return cat(ctx, args)
    case 'ls':
      return ls(ctx, args, false)
    case 'ping':
      return pingCmd(ctx, args)
    case 'curl':
      return curlCmd(ctx, args)
    case 'ab':
      return abCmd(ctx, args)
    case 'nslookup':
      return lookup(ctx, args, 'nslookup')
    case 'dig':
      return lookup(ctx, args, 'dig')
    case 'host':
      return lookup(ctx, args, 'host')
  }
  if (isTextTool(name)) return textFromFiles(ctx, cmd)
  if (srv) return runSrv(ctx, cmd)
  return runPc(ctx, cmd)
}

// ---------------------------------------------------------------------------------------------
// Tuberías de solo lectura (producers → text tools)

const toLines = (result: { lines: readonly Line[] }): string[] =>
  result.lines.filter((line): line is Extract<Line, { kind: 'out' }> => line.kind === 'out').map((line) => line.text)

function runPipeline(ctx: ShellContext, stages: readonly Cmd[]): ShellResult {
  const [producer, ...rest] = stages
  if (!producer) return { lines: [], effects: [] }
  // `ls` en una tubería escribe una entrada por línea (como el real cuando la salida no es una terminal).
  const head = producer.name === 'ls' && rest.length > 0 ? ls(ctx, producer.args, true) : runSingle(ctx, producer)
  if (rest.length === 0) return head
  // Un comando con efecto (ssh, nano, un trabajo…) no tiene salida que filtrar: se ejecuta solo.
  if (head.effects.some((effect) => effect.type !== 'sim'))
    return { lines: [out(`-bash: ${producer.name}: the game can't pipe this command`, 'err')], effects: [] }
  let lines = toLines(head)
  const hints = head.lines.filter((line): line is Extract<Line, { kind: 'hint' }> => line.kind === 'hint')
  for (const stage of rest) {
    const applied = applyTextTool(stage.name, lines, stage.args)
    if (!applied) return { lines: [out(`-bash: ${stage.name}: command not found`, 'err')], effects: [] }
    if (applied.error) return { lines: [out(applied.error, 'err')], effects: [] }
    lines = [...applied.lines]
  }
  return { lines: [...lines.map((line) => out(line)), ...hints], effects: head.effects }
}

/** Una herramienta de texto con archivos (grep x /var/log/auth.log, tail -n 3 access.log, tail -f syslog). */
function textFromFiles(ctx: ShellContext, cmd: Cmd): ShellResult {
  const { args, files, follow } = fileOperands(cmd.name, cmd.args)
  if (follow && cmd.name === 'tail') return tailFollow(ctx, files[0])
  if (files.length === 0) {
    // Sin archivo, la herramienta real leería la entrada estándar: aquí se usa con una tubería.
    return {
      lines: [out(`${cmd.name}: the game needs a file or a pipe (… | ${cmd.name})`, 'err'), hint(HINT.pipe)],
      effects: [],
    }
  }
  const input: string[] = []
  for (const file of files) {
    const path = resolvePath(vfsOf(ctx), file, ctx.cwd)
    const content = readFile(vfsOf(ctx), path)
    if (content) input.push(...content)
    else if (listDir(vfsOf(ctx), path))
      return { lines: [out(`${cmd.name}: ${file}: Is a directory`, 'err')], effects: [] }
    else
      return {
        lines: [
          out(
            cmd.name === 'tail' || cmd.name === 'head'
              ? `${cmd.name}: cannot open '${file}' for reading: No such file or directory`
              : `${cmd.name}: ${file}: No such file or directory`,
            'err',
          ),
        ],
        effects: [],
      }
  }
  const applied = applyTextTool(cmd.name, input, args)
  if (!applied) return unknown(ctx, cmd.name, cmd.sudo)
  if (applied.error) return { lines: [out(applied.error, 'err')], effects: [] }
  // wc con un archivo dice cuál (como el real): "42 /var/log/syslog".
  const lines =
    cmd.name === 'wc' && files.length === 1 ? applied.lines.map((n) => `${n.trim()} ${files[0] ?? ''}`) : applied.lines
  return { lines: lines.map((line) => out(line)), effects: [] }
}

/** tail -f: sigue un log vivo hasta Ctrl+C (syslog y auth.log salen del journal; access.log de nginx). */
function tailFollow(ctx: ShellContext, file: string | undefined): ShellResult {
  if (!file)
    return { lines: [out('tail: the game needs a file to follow (tail -f /var/log/syslog)', 'err')], effects: [] }
  const path = resolvePath(vfsOf(ctx), file, ctx.cwd)
  const source: FollowSource | null =
    ctx.machine !== 'srv-01'
      ? null
      : path === '/var/log/syslog'
        ? 'journal'
        : path === '/var/log/auth.log'
          ? 'auth'
          : path === '/var/log/nginx/access.log'
            ? 'access'
            : null
  if (!source) {
    if (!readFile(vfsOf(ctx), path))
      return { lines: [out(`tail: cannot open '${file}' for reading: No such file or directory`, 'err')], effects: [] }
    // Un archivo que no cambia: tail -f muestra el final y espera; aquí, solo el final.
    return { lines: (readFile(vfsOf(ctx), path) ?? []).slice(-10).map((line) => out(line)), effects: [] }
  }
  const content = readFile(vfsOf(ctx), path) ?? []
  return { lines: content.slice(-10).map((line) => out(line)), effects: [{ type: 'follow', source }] }
}

// ---------------------------------------------------------------------------------------------
// Comunes a las dos máquinas: cat, ls, cd, ping, curl, ab, nslookup/dig/host

function cd(ctx: ShellContext, raw: string): ShellResult {
  const path = resolvePath(vfsOf(ctx), raw, ctx.cwd)
  if (listDir(vfsOf(ctx), path)) return { lines: [], effects: [], cwd: path }
  if (readFile(vfsOf(ctx), path)) return { lines: [out(`-bash: cd: ${raw}: Not a directory`, 'err')], effects: [] }
  return { lines: [out(`-bash: cd: ${raw}: No such file or directory`, 'err')], effects: [] }
}

function cat(ctx: ShellContext, args: readonly string[]): ShellResult {
  const files = args.filter((a) => !a.startsWith('-'))
  if (files.length === 0) return { lines: [out('cat: the game needs a file name', 'err')], effects: [] }
  const lines: Line[] = []
  for (const file of files) {
    const path = resolvePath(vfsOf(ctx), file, ctx.cwd)
    const content = readFile(vfsOf(ctx), path)
    if (content) lines.push(...content.map((line) => out(line)))
    else if (listDir(vfsOf(ctx), path)) lines.push(out(`cat: ${file}: Is a directory`, 'err'))
    else lines.push(out(`cat: ${file}: No such file or directory`, 'err'))
  }
  return { lines, effects: [] }
}

function ls(ctx: ShellContext, args: readonly string[], piped: boolean): ShellResult {
  const letters = new Set(args.filter((a) => /^-[a-zA-Z]+$/.test(a)).flatMap((a) => Array.from(a.slice(1))))
  const long = letters.has('l')
  const human = letters.has('h')
  const targets = args.filter((a) => !a.startsWith('-'))
  const path = resolvePath(vfsOf(ctx), targets[0] ?? '.', ctx.cwd)
  const dir = listDir(vfsOf(ctx), path)
  if (!dir) {
    if (readFile(vfsOf(ctx), path)) return { lines: [out(targets[0] ?? path)], effects: [] }
    return { lines: [out(`ls: cannot access '${targets[0] ?? path}': No such file or directory`, 'err')], effects: [] }
  }
  // Sin -a, ls no muestra lo que empieza con punto (., .., .ssh).
  const visible = dir.filter((entry) => (entry.name.startsWith('.') ? letters.has('a') : true))
  if (!long) {
    const names = visible.map((e) => e.name)
    // En una tubería, una entrada por línea (ls | grep | wc -l cuenta archivos); en pantalla, en fila.
    if (piped) return { lines: names.map((name) => out(name)), effects: [] }
    return { lines: names.length > 0 ? [out(names.join('  '))] : [], effects: [] }
  }
  const size = (n: number) => (human ? `${megabytes(n)}M`.replace('0.0M', '4.0K') : String(n))
  return {
    lines: visible.map((entry) =>
      out(
        `${entry.dir ? 'drwxr-xr-x' : '-rw-r--r--'} 1 ${ctx.user} ${ctx.user} ${size(entry.size).padStart(8)} ${entry.name}`,
      ),
    ),
    effects: [],
  }
}

function pingCmd(ctx: ShellContext, args: readonly string[]): ShellResult {
  let count = 4
  const rest: string[] = []
  for (let i = 0; i < args.length; i += 1) {
    if (args[i] === '-c') {
      count = Math.max(1, Math.min(10, Number(args[(i += 1)] ?? '4') || 4))
    } else rest.push(args[i] ?? '')
  }
  const target = rest[0]
  if (!target) return { lines: [out('ping: usage error: Destination address required', 'err')], effects: [] }
  if (ctx.machine === 'ops-pc' && !ctx.online) {
    // Sin red, un nombre ni siquiera resuelve (no hay DNS); una IP no tiene ruta.
    const literal = /^\d{1,3}(\.\d{1,3}){3}$/.test(target)
    return {
      lines: [
        out(
          literal ? 'ping: connect: Network is unreachable' : `ping: ${target}: Temporary failure in name resolution`,
          'err',
        ),
        hint(HINT.noWifi),
      ],
      effects: [],
    }
  }
  const resolved = resolveName(target, ctx.machine, ctx.world)
  if (!resolved) return { lines: [out(`ping: ${target}: Name or service not known`, 'err')], effects: [] }
  return {
    lines: [],
    effects: [
      {
        type: 'job',
        cancellable: true,
        action: {
          type: 'job',
          spec: { kind: 'ping', owner: ownerOf(ctx), host: ctx.machine, target, count },
        },
      },
    ],
  }
}

function curlCmd(ctx: ShellContext, args: readonly string[]): ShellResult {
  const parsed = parseCurl(ctx, args)
  if (!parsed.ok) return { lines: [out(parsed.error, 'err')], effects: [] }
  const { request, flags } = parsed
  if (ctx.machine === 'ops-pc' && !ctx.online && !/^https?:\/\/(127\.|localhost)/.test(request.url)) {
    // El error real lo da el modelo HTTP; aquí solo la pista.
  }
  // Se ejecuta en el modelo: si responde al instante, imprime ya; si espera, es un trabajo en primer plano.
  const outcome = exchange(toDraft(ctx.sim, ctx.world), ctx.machine, request)
  if (outcome.kind === 'stall') {
    return {
      lines: [],
      effects: [
        {
          type: 'job',
          cancellable: true,
          action: {
            type: 'job',
            spec: { kind: 'curl', owner: ownerOf(ctx), host: ctx.machine, request, flags },
          },
        },
      ],
    }
  }
  // Respuesta inmediata: imprime y despacha el efecto (para el access.log y el tráfico reales).
  return {
    lines: curlLines(outcome, flags),
    effects: [{ type: 'sim', action: { type: 'http', from: ctx.machine, request } }],
  }
}

function abCmd(ctx: ShellContext, args: readonly string[]): ShellResult {
  let n = 1
  let c = 1
  let timeout = 30
  let method = 'GET'
  let body: string | null = null
  let contentType: string | null = null
  let url = ''
  for (let i = 0; i < args.length; i += 1) {
    const a = args[i] ?? ''
    if (a === '-n') n = Number(args[(i += 1)] ?? '1') || 1
    else if (a === '-c') c = Number(args[(i += 1)] ?? '1') || 1
    else if (a === '-s') timeout = Number(args[(i += 1)] ?? '30') || 30
    else if (a === '-p') {
      const file = args[(i += 1)] ?? ''
      const content = readFile(vfsOf(ctx), resolvePath(vfsOf(ctx), file, ctx.cwd))
      if (!content) return { lines: [out(`ab: Cannot open POST data file (${file})`, 'err')], effects: [] }
      body = content.join('\n')
      method = 'POST'
    } else if (a === '-T') contentType = args[(i += 1)] ?? ''
    else if (!a.startsWith('-')) url = a
  }
  if (url === '')
    return {
      lines: [out('ab: wrong number of arguments\nUsage: ab [options] http://host[:port]/path', 'err')],
      effects: [],
    }
  if (c > n)
    return {
      lines: [out('ab: Cannot use concurrency level greater than total number of requests', 'err')],
      effects: [],
    }
  return {
    lines: [],
    effects: [
      {
        type: 'job',
        cancellable: true,
        action: {
          type: 'job',
          spec: {
            kind: 'ab',
            owner: ownerOf(ctx),
            host: ctx.machine,
            url,
            n,
            c,
            method,
            body,
            contentType,
            timeout,
          },
        },
      },
    ],
  }
}

function lookup(ctx: ShellContext, args: readonly string[], tool: 'nslookup' | 'dig' | 'host'): ShellResult {
  const names = args.filter((a) => !a.startsWith('+') && !a.startsWith('-'))
  const name = names[0]
  const short = args.includes('+short')
  if (!name) return { lines: [out(`${tool}: the game needs a name`, 'err')], effects: [] }
  if (ctx.machine === 'ops-pc' && !ctx.online)
    return {
      lines: [out(`;; connection timed out; no servers could be reached`, 'err'), hint(HINT.noWifi)],
      effects: [],
    }
  const resolved = resolveName(name, ctx.machine, ctx.world)
  const serverIp = ctx.machine === 'srv-01' ? '127.0.0.53' : ROUTER_IP
  if (!resolved) {
    if (tool === 'host') return { lines: [out(`Host ${name} not found: 3(NXDOMAIN)`, 'err')], effects: [] }
    return {
      lines: [
        out(`;; Got NXDOMAIN reply from ${serverIp}`, 'err'),
        out(`** server can't find ${name}: NXDOMAIN`, 'err'),
      ],
      effects: [],
    }
  }
  if (short) return { lines: [out(resolved.ip)], effects: [] }
  if (tool === 'host') return { lines: [out(`${name} has address ${resolved.ip}`)], effects: [] }
  if (tool === 'dig') {
    return {
      lines: [
        out(`; <<>> DiG 9.18.18 <<>> ${name}`, 'dim'),
        out(';; global options: +cmd', 'dim'),
        out(';; Got answer:', 'dim'),
        out(';; ->>HEADER<<- opcode: QUERY, status: NOERROR', 'dim'),
        out(''),
        out(';; QUESTION SECTION:'),
        out(`;${name}.\t\t\tIN\tA`),
        out(''),
        out(';; ANSWER SECTION:'),
        // El TTL es el del registro (la zona del router, internet o el que puso el jugador en la app DNS).
        out(`${name}.\t\t${String(resolved.ttl)}\tIN\tA\t${resolved.ip}`, 'ok'),
        out(''),
        out(`;; SERVER: ${serverIp}#53(${serverIp})`, 'dim'),
      ],
      effects: [],
    }
  }
  // Lo de internet no lo sabe el router de primera mano (como el real: "Non-authoritative answer").
  const foreign = resolved.host === 'internet' && !name.toLowerCase().endsWith('.lab.test')
  // -debug muestra el detalle de la respuesta, TTL incluido (sin él, nslookup no lo imprime).
  const debug = args.includes('-debug') || args.includes('-d2')
  return {
    lines: [
      out(`Server:\t\t${serverIp}`),
      out(`Address:\t${serverIp}#53`),
      out(''),
      ...(debug
        ? [
            out('------------', 'dim'),
            out('    QUESTIONS:', 'dim'),
            out(`\t${name}, type = A, class = IN`, 'dim'),
            out('    ANSWERS:', 'dim'),
            out(`    ->  ${name}`, 'dim'),
            out(`\tinternet address = ${resolved.ip}`, 'dim'),
            out(`\tttl = ${String(resolved.ttl)}`, 'dim'),
            out('------------', 'dim'),
          ]
        : []),
      ...(foreign ? [out('Non-authoritative answer:')] : []),
      out(`Name:\t${name}`, 'ok'),
      out(`Address: ${resolved.ip}`, 'ok'),
    ],
    effects: [],
  }
}

// ---------------------------------------------------------------------------------------------
// curl: parseo del request y formato de la respuesta

interface CurlFlags {
  include: boolean
  head: boolean
  verbose: boolean
  silent: boolean
  showError: boolean
  fail: boolean
  writeOut: string | null
}
interface ParsedCurl {
  readonly ok: true
  readonly request: {
    method: string
    url: string
    headers: ReadonlyArray<readonly [string, string]>
    body: string | null
    maxTime: number | null
  }
  readonly flags: CurlFlags
}
type CurlParse = ParsedCurl | { readonly ok: false; readonly error: string }

function parseCurl(ctx: ShellContext, args: readonly string[]): CurlParse {
  const flags: CurlFlags = {
    include: false,
    head: false,
    verbose: false,
    silent: false,
    showError: false,
    fail: false,
    writeOut: null,
  }
  const headers: Array<[string, string]> = []
  let method: string | null = null
  let body: string | null = null
  let url = ''
  let maxTime: number | null = null
  for (let i = 0; i < args.length; i += 1) {
    const a = args[i] ?? ''
    const next = () => args[(i += 1)] ?? ''
    if (a === '-i' || a === '--include') flags.include = true
    else if (a === '-I' || a === '--head') flags.head = true
    else if (a === '-v' || a === '--verbose') flags.verbose = true
    else if (a === '-s' || a === '--silent') flags.silent = true
    else if (a === '-S' || a === '--show-error') flags.showError = true
    else if (a === '-f' || a === '--fail') flags.fail = true
    else if (a === '-X' || a === '--request') method = next()
    else if (a === '-H' || a === '--header') {
      const raw = next()
      const idx = raw.indexOf(':')
      if (idx !== -1) headers.push([raw.slice(0, idx).trim(), raw.slice(idx + 1).trim()])
    } else if (a === '-d' || a === '--data' || a === '--data-raw' || a === '--data-binary') {
      const raw = next()
      if (raw.startsWith('@')) {
        const content = readFile(vfsOf(ctx), resolvePath(vfsOf(ctx), raw.slice(1), ctx.cwd))
        if (!content) return { ok: false, error: `Warning: Couldn't read data from file "${raw.slice(1)}"` }
        body = content.join('\n')
      } else body = raw
      method ??= 'POST'
    } else if (a === '--max-time' || a === '-m') {
      maxTime = (Number(next()) || 0) * 1000
    } else if (a === '-o' || a === '-w') {
      if (a === '-w') flags.writeOut = next()
      else next()
    } else if (!a.startsWith('-')) url = a
  }
  if (url === '') return { ok: false, error: "curl: try 'curl --help' for more information" }
  const hasType = headers.some(([k]) => k.toLowerCase() === 'content-type')
  if (body !== null && !hasType) headers.push(['Content-Type', 'application/x-www-form-urlencoded'])
  return { ok: true, request: { method: method ?? (flags.head ? 'HEAD' : 'GET'), url, headers, body, maxTime }, flags }
}

/** Formatea la respuesta como la imprimiría curl. */
export function curlLines(
  outcome:
    | { kind: 'response'; response: HttpResponse }
    | { kind: 'error'; code: number; message: string }
    | { kind: 'stall'; then: unknown },
  flags: CurlFlags,
): Line[] {
  if (outcome.kind === 'error') {
    if (flags.silent && !flags.showError) return []
    return [out(`curl: (${String(outcome.code)}) ${outcome.message}`, 'err')]
  }
  if (outcome.kind !== 'response') return []
  const { response } = outcome
  const lines: Line[] = []
  const headerTone: Tone = response.status < 400 ? 'ok' : response.status < 500 ? 'warn' : 'err'
  if (flags.include || flags.head) {
    lines.push(out(`HTTP/1.1 ${String(response.status)} ${response.reason}`, headerTone))
    for (const [key, value] of response.headers) lines.push(out(`${key}: ${value}`, 'dim'))
    lines.push(out(''))
  }
  if (!flags.head)
    for (const line of response.body.split('\n')) if (line !== '' || response.body !== '') lines.push(out(line))
  if (flags.writeOut) lines.push(out(writeOut(flags.writeOut, response)))
  return lines
}

const writeOut = (fmt: string, response: HttpResponse): string =>
  fmt
    .replace(/%\{http_code\}/g, String(response.status))
    .replace(/%\{content_type\}/g, response.headers.find(([k]) => k === 'Content-Type')?.[1] ?? '')
    .replace(/\\n/g, '')

// ---------------------------------------------------------------------------------------------
// srv-01: systemctl, journalctl, ufw, ops-deploy/restore/ticket, ss, df, free, ps, top, ip

function runSrv(ctx: ShellContext, cmd: Cmd): ShellResult {
  const { name, args, sudo } = cmd
  switch (name) {
    case 'systemctl':
      return systemctl(ctx, sudo, args)
    case 'journalctl':
      return journalctl(ctx, sudo, args)
    case 'ufw':
      return ufw(ctx, sudo, args)
    case 'ops-deploy':
      return opsDeploy(ctx, sudo, args)
    case 'ops-restore':
      return opsRestore(ctx, sudo, args)
    case 'ops-ticket':
      return opsTicket(ctx, args)
    case 'reboot':
      return reboot(ctx, sudo, args, false)
    case 'poweroff':
    case 'shutdown':
      return reboot(ctx, sudo, args, true)
    case 'rm':
      return rm(ctx, sudo, args)
    case 'truncate':
      return truncate(ctx, sudo, args)
    case 'ss':
      return { lines: ssLines(ctx).map((line) => out(line)), effects: [] }
    case 'df':
      return { lines: dfLines(ctx).map((line, i) => out(line, i === 0 ? 'dim' : undefined)), effects: [] }
    case 'free':
      return { lines: freeLines().map((line, i) => out(line, i === 0 ? 'dim' : undefined)), effects: [] }
    case 'ps':
      return { lines: psLines(ctx).map((line, i) => out(line, i === 0 ? 'dim' : undefined)), effects: [] }
    case 'top':
      return { lines: topLines(ctx).map((line) => out(line)), effects: [] }
    case 'ip':
      return { lines: ipSrv(args).map((line) => out(line)), effects: [] }
    case 'ssh':
      return {
        lines: [out(`ssh: you are already on ${ctx.hostname} (exit returns to where you came from)`, 'dim')],
        effects: [],
      }
  }
  return unknown(ctx, name, sudo)
}

function runPc(ctx: ShellContext, cmd: Cmd): ShellResult {
  const { name, args } = cmd
  switch (name) {
    case 'ip':
      return { lines: ipPc(ctx, args).map((line) => out(line)), effects: [] }
    case 'ssh':
      return ssh(ctx, args)
    case 'scp':
      return scp(ctx, args)
    case 'nmcli':
      return nmcli(ctx, args)
    case 'wifi':
    case 'wlan':
      return wifiStatus(ctx)
    case 'connect':
    case 'conectar': {
      const [arg] = args
      // Con un host (connect srv-01) sigue siendo ssh, como antes.
      if (arg !== undefined && isServerName(arg, ctx)) return ssh(ctx, [arg])
      if (arg === undefined)
        return { lines: [out('usage: connect <password>', 'err'), hint(HINT.connect)], effects: [] }
      return wifiConnect(ctx, WIFI_SSID, arg, true)
    }
    case 'open':
    case 'abrir':
      return openApp(args[0])
    case 'missions':
    case 'misiones':
      return missionsList(ctx)
    case 'start':
    case 'iniciar':
    case 'jugar':
    case 'play':
      return startMission(ctx, args[0])
    case 'about':
    case 'simulated':
    case 'simulado':
      return { lines: [hint(HINT.about)], effects: [{ type: 'open', app: 'about' }] }
    case 'ops-ticket':
      return pcTicket(ctx, args)
    case 'technician':
    case 'call-tech':
    case 'tecnico':
    case 'técnico':
      return pcTicket(ctx, ['open'])
    case 'df':
      return { lines: PC_DF.map((line, i) => out(line, i === 0 ? 'dim' : undefined)), effects: [] }
    case 'free':
      return { lines: freeLines().map((line, i) => out(line, i === 0 ? 'dim' : undefined)), effects: [] }
    case 'ps':
    case 'top':
      return { lines: PC_PS.map((line, i) => out(line, i === 0 ? 'dim' : undefined)), effects: [] }
  }
  // Los comandos de antes (send, deploy, stress…) y los que viven en srv-01: dicen cómo se hace ahora.
  const legacy = LEGACY[name]
  if (legacy) return { lines: [out(`-bash: ${name}: command not found`, 'err'), hint(legacy)], effects: [] }
  if (SRV_ONLY.has(name))
    return { lines: [out(`-bash: ${name}: command not found`, 'err'), hint(HINT.onServer)], effects: [] }
  return unknown(ctx, name, cmd.sudo)
}

function unknown(ctx: ShellContext, name: string, sudo = false): ShellResult {
  const names = ctx.machine === 'srv-01' ? SRV_COMMANDS : PC_COMMANDS
  const suggestion = nearest(name, names)
  return {
    lines: [
      out(sudo ? `sudo: ${name}: command not found` : `-bash: ${name}: command not found`, 'err'),
      suggestion !== null
        ? hint({
            es: `¿Quisiste decir ${suggestion}? (help lista los comandos)`,
            en: `Did you mean ${suggestion}? (help lists the commands)`,
          })
        : hint(ctx.machine === 'srv-01' ? HINT.srvHelp : HINT.pcHelp),
    ],
    effects: [],
  }
}

/** Comandos de cada consola (completado con Tab y sugerencias). Son código: no se traducen. */
export const SRV_COMMANDS: readonly string[] = [
  'systemctl',
  'journalctl',
  'ufw',
  'ops-deploy',
  'ops-restore',
  'ops-ticket',
  'reboot',
  'poweroff',
  'curl',
  'ping',
  'ab',
  'nslookup',
  'dig',
  'host',
  'ss',
  'df',
  'free',
  'ps',
  'top',
  'uptime',
  'ip',
  'cat',
  'ls',
  'cd',
  'pwd',
  'rm',
  'truncate',
  'grep',
  'head',
  'tail',
  'wc',
  'sort',
  'uniq',
  'cut',
  'awk',
  'man',
  'help',
  'clear',
  'history',
  'whoami',
  'hostname',
  'uname',
  'date',
  'exit',
  'logout',
  'sudo',
]

export const PC_COMMANDS: readonly string[] = [
  'help',
  'open',
  'missions',
  'start',
  'exit',
  'nmcli',
  'wifi',
  'connect',
  'ip',
  'ping',
  'nslookup',
  'dig',
  'host',
  'curl',
  'ab',
  'ssh',
  'scp',
  'ops-ticket',
  'cat',
  'ls',
  'cd',
  'pwd',
  'grep',
  'head',
  'tail',
  'wc',
  'sort',
  'uniq',
  'cut',
  'awk',
  'df',
  'free',
  'man',
  'clear',
  'history',
  'whoami',
  'hostname',
  'uname',
  'date',
  'uptime',
  'about',
]

/** Lo que solo existe en srv-01: en el PC, la pista dice cómo llegar (ssh). */
const SRV_ONLY: ReadonlySet<string> = new Set([
  'systemctl',
  'journalctl',
  'ufw',
  'ops-deploy',
  'ops-restore',
  'reboot',
  'poweroff',
  'shutdown',
  'ss',
  'truncate',
  'rm',
])

// --- systemctl ---

const UNITS: readonly UnitId[] = ['web', 'api', 'db', 'cache']

function unitArg(raw: string | undefined): UnitId | null {
  return raw === undefined ? null : unitByName(raw)
}

function systemctl(ctx: ShellContext, sudo: boolean, args: readonly string[]): ShellResult {
  const sub = args[0] ?? ''
  const rest = args.slice(1).filter((a) => !a.startsWith('-'))
  const target = rest[0]
  const need = (): ShellResult | null =>
    sudo
      ? null
      : {
          lines: [
            out(`Failed to ${sub} ${target ?? ''}: Interactive authentication required.`, 'err'),
            hint(HINT.useSudo),
          ],
          effects: [],
        }
  switch (sub) {
    case 'status':
      return systemctlStatus(ctx, unitArg(target))
    case 'is-active': {
      const id = unitArg(target)
      if (!id) return { lines: [out('inactive', 'dim')], effects: [] }
      return {
        lines: [out(activeState(ctx.sim.units[id]).active, isServing(ctx.sim.units[id]) ? 'ok' : 'warn')],
        effects: [],
      }
    }
    case 'list-units':
      return listUnits(ctx)
    case 'cat': {
      // Como el real: la unidad y, debajo, cada drop-in, cada uno con su ruta en un comentario.
      const id = unitArg(target)
      if (!id) return notFound(target)
      const unitText = readFile(vfsOf(ctx), UNIT_PATH(id)) ?? []
      const dropIn = ctx.sim.units[id].dropIn
      return {
        lines: [
          out(`# ${UNIT_PATH(id)}`, 'dim'),
          ...unitText.map((line) => out(line)),
          ...(dropIn === null
            ? []
            : [out(''), out(`# ${OVERRIDE_PATH(id)}`, 'dim'), ...dropIn.split('\n').map((line) => out(line))]),
        ],
        effects: [],
      }
    }
    case 'show':
      return show(ctx, args.slice(1))
    case 'start':
    case 'stop':
    case 'restart': {
      const id = unitArg(target)
      if (!id) return notFound(target)
      const gate = need()
      if (gate) return gate
      return {
        lines: [],
        effects: [
          {
            type: 'job',
            cancellable: false,
            action: { type: 'job', spec: { kind: 'unit', owner: ownerOf(ctx), verb: sub, unit: id } },
          },
        ],
      }
    }
    case 'enable':
    case 'disable': {
      const id = unitArg(target)
      if (!id) return notFound(target)
      const gate = need()
      if (gate) return gate
      const unitName = UNIT_DEFS[id].unit
      return {
        lines: [
          out(
            sub === 'enable'
              ? `Created symlink /etc/systemd/system/multi-user.target.wants/${unitName} → /usr/lib/systemd/system/${unitName}.`
              : `Removed "/etc/systemd/system/multi-user.target.wants/${unitName}".`,
            'dim',
          ),
        ],
        effects: [{ type: 'sim', action: { type: 'unit', op: sub, unit: id } }],
      }
    }
    case 'reset-failed': {
      const id = unitArg(target)
      if (!id) return notFound(target)
      return { lines: [], effects: [{ type: 'sim', action: { type: 'unit', op: 'reset-failed', unit: id } }] }
    }
    case 'daemon-reload':
      return { lines: [], effects: [{ type: 'sim', action: { type: 'daemon-reload' } }] }
    case 'edit': {
      const id = unitArg(target)
      if (!id) return notFound(target)
      const gate = need()
      if (gate) return gate
      if (!args.includes('--full') && !args.slice(1).some((a) => a.startsWith('-'))) {
        return {
          lines: [],
          effects: [{ type: 'nano', unit: id, path: OVERRIDE(id), initial: ctx.sim.units[id].dropIn ?? TEMPLATE(id) }],
        }
      }
      return {
        lines: [],
        effects: [{ type: 'nano', unit: id, path: OVERRIDE(id), initial: ctx.sim.units[id].dropIn ?? TEMPLATE(id) }],
      }
    }
    default:
      return { lines: [out(`Unknown command verb ${sub || "''"}.`, 'err'), hint(HINT.systemctl)], effects: [] }
  }
}

const notFound = (target: string | undefined): ShellResult => ({
  lines: [out(`Unit ${target ?? ''}.service could not be found.`, 'err')],
  effects: [],
})

function systemctlStatus(ctx: ShellContext, id: UnitId | null): ShellResult {
  if (!id) return notFound(undefined)
  const def = UNIT_DEFS[id]
  const unit = ctx.sim.units[id]
  const { active, sub } = activeState(unit)
  const tone: Tone = active === 'active' ? (unit.hung ? 'warn' : 'ok') : active === 'failed' ? 'err' : 'warn'
  const dot = active === 'failed' ? '×' : '●'
  const ago = spanText(ctx.sim.now - unit.since)
  const lines: Line[] = [
    out(`${dot} ${def.unit} - ${def.description}`, tone),
    out(
      `     Loaded: loaded (${id === 'api' ? '/etc/systemd/system' : '/usr/lib/systemd/system'}/${def.unit}; ${unit.enabled ? 'enabled' : 'disabled'}; preset: enabled)`,
      'dim',
    ),
  ]
  if (unit.dropIn !== null)
    lines.push(out(`    Drop-In: /etc/systemd/system/${def.unit}.d`, 'dim'), out(`             └─override.conf`, 'dim'))
  const result = unit.result === 'success' ? '' : ` (Result: ${unit.result})`
  lines.push(out(`     Active: ${active} (${sub})${result} since ${longTime(unit.since)}; ${ago} ago`, tone))
  if (unit.hung) lines.push(out(`     Health: not responding (event loop blocked)`, 'warn'))
  lines.push(out(`       Docs: file:///usr/share/doc/opsos/index.html`, 'dim'))
  if (unit.pid > 0) {
    lines.push(out(`   Main PID: ${String(unit.pid)} (${def.process})`))
    lines.push(
      out(`     Memory: ${String(def.memory + Math.round(unit.leak))}.0M${id === 'api' ? ' (max: 1.0G)' : ''}`, 'dim'),
    )
  }
  lines.push(out(`     CGroup: /system.slice/${def.unit}`, 'dim'))
  // Un par de líneas recientes del journal de esa unidad (como systemctl status).
  const recent = queryJournal(ctx.sim, { unit: id, lines: 6 })
  for (const entry of recent)
    lines.push(out(journalLine(entry, ctx.hostname), entry.p <= 3 ? 'err' : entry.p === 4 ? 'warn' : 'dim'))
  if (unit.result === 'start-limit-hit') lines.push(hint(HINT.startLimit))
  else if (active === 'failed') lines.push(hint(HINT.failed))
  else if (unit.hung) lines.push(hint(HINT.hung))
  return { lines, effects: [] }
}

function listUnits(ctx: ShellContext): ShellResult {
  const lines: Line[] = [out('  UNIT                     LOAD   ACTIVE   SUB      DESCRIPTION', 'dim')]
  for (const id of UNITS) {
    const unit = ctx.sim.units[id]
    const { active, sub } = activeState(unit)
    const def = UNIT_DEFS[id]
    const dot = active === 'failed' ? '×' : '●'
    lines.push(
      out(
        `${dot} ${def.unit.padEnd(24)} loaded ${active.padEnd(8)} ${sub.padEnd(8)} ${def.description}`,
        active === 'failed' ? 'err' : undefined,
      ),
    )
  }
  lines.push(out(''), out(`${String(UNITS.length)} loaded units listed.`, 'dim'))
  return { lines, effects: [] }
}

function show(ctx: ShellContext, args: readonly string[]): ShellResult {
  const props = args.filter((a) => a.startsWith('-p')).flatMap((a) => (a === '-p' ? [] : [a.slice(2)]))
  const pIndex = args.indexOf('-p')
  if (pIndex !== -1 && args[pIndex + 1]) props.push(args[pIndex + 1] ?? '')
  const id = unitArg(args.find((a) => !a.startsWith('-') && unitByName(a) !== null))
  if (!id) return notFound(undefined)
  const config = configOf(id, ctx.sim.units[id].dropIn)
  const all: Record<string, string> = {
    Restart: config.restart,
    RestartUSec: config.restart === 'no' ? '100ms' : spanText(config.restartSec),
    WatchdogUSec: config.watchdogSec === 0 ? 'infinity' : spanText(config.watchdogSec),
    StartLimitBurst: String(config.startLimitBurst),
    NRestarts: String(ctx.sim.units[id].restarts),
    ActiveState: activeState(ctx.sim.units[id]).active,
    MainPID: String(ctx.sim.units[id].pid),
  }
  const keys = props.length > 0 ? props : Object.keys(all)
  return { lines: keys.map((key) => out(`${key}=${all[key] ?? ''}`)), effects: [] }
}

// --- journalctl ---

function journalctl(ctx: ShellContext, sudo: boolean, args: readonly string[]): ShellResult {
  // Liberar disco: borra journals archivados (solo root).
  const vacuum = args.find((a) => a.startsWith('--vacuum-size') || a.startsWith('--vacuum-time'))
  if (vacuum) {
    if (!sudo)
      return {
        lines: [out('Failed to open /var/log/journal: Permission denied', 'err'), hint(HINT.useSudo)],
        effects: [],
      }
    const freed = Math.max(0, Math.min(6, ctx.sim.disk - (DISK_BASE - 6)))
    return {
      lines: [
        out('Vacuuming done, freed 0B of archived journals from /run/log/journal.', 'dim'),
        out(
          `Vacuuming done, freed ${String(Math.round(freed * 200))}.0M of archived journals from /var/log/journal.`,
          freed > 0 ? 'ok' : 'dim',
        ),
      ],
      effects: [{ type: 'sim', action: { type: 'disk', op: 'vacuum' } }],
    }
  }
  let unit: string | undefined
  let lineCount: number | undefined
  let priority: JournalQuery['priority']
  let boot = false
  let follow = false
  for (let i = 0; i < args.length; i += 1) {
    const a = args[i] ?? ''
    if (a === '-u' || a === '--unit') unit = args[(i += 1)] ?? ''
    else if (a.startsWith('--unit=')) unit = a.slice('--unit='.length)
    else if (a === '-n' || a === '--lines') lineCount = Number(args[(i += 1)] ?? '10') || 10
    else if (a.startsWith('-n')) lineCount = Number(a.slice(2)) || 10
    else if (a === '-f' || a === '--follow') follow = true
    else if (a === '-p' || a === '--priority') priority = parsePriority(args[(i += 1)] ?? '')
    else if (a.startsWith('-p')) priority = parsePriority(a.slice(2))
    else if (a === '-b') boot = true
  }
  if (unit !== undefined && unitByName(unit) === null && !/reservas|nginx|postgres|redis|ssh|ufw|ops-/.test(unit)) {
    return { lines: [out(`Failed to add match '_SYSTEMD_UNIT=${unit}': no such unit`, 'warn')], effects: [] }
  }
  const query: JournalQuery = {
    ...(unit !== undefined ? { unit } : {}),
    ...(priority !== undefined && priority !== null ? { priority } : {}),
    ...(boot ? { boot } : {}),
    lines: lineCount ?? (follow ? null : 40),
  }
  const entries = queryJournal(ctx.sim, query)
  const lines: Line[] = entries.map((entry) =>
    out(journalLine(entry, ctx.hostname), entry.p <= 3 ? 'err' : entry.p === 4 ? 'warn' : undefined),
  )
  if (follow) {
    // -f sigue hasta Ctrl+C: la vista re-pinta el journal nuevo (efecto follow).
    return { lines, effects: [{ type: 'follow', source: 'journal', ...(unit !== undefined ? { unit } : {}) }] }
  }
  if (entries.length === 0) lines.push(out('-- No entries --', 'dim'))
  return { lines, effects: [] }
}

// --- ufw ---

function ufw(ctx: ShellContext, sudo: boolean, args: readonly string[]): ShellResult {
  const sub = args[0] ?? ''
  if (!sudo && sub !== 'status')
    return { lines: [out('ERROR: You need to be root to run this script', 'err'), hint(HINT.useSudo)], effects: [] }
  switch (sub) {
    case 'status': {
      const numbered = args.includes('numbered')
      const verbose = args.includes('verbose')
      return { lines: ufwStatus(ctx.sim.ufw, numbered, verbose).map((line) => out(line)), effects: [] }
    }
    case 'enable':
      return {
        lines: [out('Firewall is active and enabled on system startup', 'ok')],
        effects: [{ type: 'sim', action: { type: 'ufw', op: 'enable' } }],
      }
    case 'disable':
      return {
        lines: [out('Firewall stopped and disabled on system startup', 'warn'), hint(HINT.ufwDisabled)],
        effects: [{ type: 'sim', action: { type: 'ufw', op: 'disable' } }],
      }
    case 'allow':
    case 'deny':
    case 'limit':
      return ufwRule(ctx, sub, args.slice(1))
    case 'delete': {
      const n = Number(args[1] ?? '')
      if (!Number.isInteger(n) || n < 1)
        return { lines: [out('ERROR: delete requires a rule number (see: ufw status numbered)', 'err')], effects: [] }
      if (n > ctx.sim.ufw.rules.length)
        return { lines: [out('ERROR: Could not delete non-existent rule', 'err')], effects: [] }
      return {
        lines: [out('Rule deleted', 'ok')],
        effects: [{ type: 'sim', action: { type: 'ufw', op: 'delete', index: n } }],
      }
    }
    case 'reload':
      return { lines: [out('Firewall reloaded', 'ok')], effects: [] }
    default:
      return { lines: [out(`ERROR: Invalid syntax`, 'err'), hint(HINT.ufw)], effects: [] }
  }
}

function ufwRule(ctx: ShellContext, action: 'allow' | 'deny' | 'limit', args: readonly string[]): ShellResult {
  // Formas: `ufw allow 22/tcp`, `ufw allow 80`, `ufw deny from 203.0.113.0/24`, `ufw deny from <ip> to any port 22`.
  let port: number | null = null
  let from: string | null = null
  for (let i = 0; i < args.length; i += 1) {
    const a = args[i] ?? ''
    if (a === 'from') from = args[(i += 1)] ?? ''
    else if (a === 'to' || a === 'any' || a === 'proto' || a === 'tcp' || a === 'udp') continue
    else if (a === 'port') port = Number(args[(i += 1)] ?? '') || null
    else if (/^\d+(\/tcp|\/udp)?$/.test(a)) port = Number(a.split('/')[0])
    else if (isSource(a)) from = a
  }
  if (from !== null && !isSource(from)) return { lines: [out(`ERROR: Bad source address`, 'err')], effects: [] }
  if (port === null && from === null)
    return { lines: [out('ERROR: Wrong number of arguments', 'err'), hint(HINT.ufw)], effects: [] }
  const rule = { action, port, from }
  const next = addRule(ctx.sim.ufw, rule)
  return {
    lines: [out(next.existed ? 'Skipping adding existing rule' : 'Rule added', next.existed ? 'dim' : 'ok')],
    effects: next.existed ? [] : [{ type: 'sim', action: { type: 'ufw', op: 'add', rule } }],
  }
}

// --- ops-deploy / ops-restore / ops-ticket ---

function opsDeploy(ctx: ShellContext, sudo: boolean, args: readonly string[]): ShellResult {
  if (!sudo) return { lines: [out('ops-deploy: must be run with sudo', 'err'), hint(HINT.useSudo)], effects: [] }
  const arg = args.find((a) => !a.startsWith('-'))
  if (!arg) return { lines: [out('usage: ops-deploy <version|tarball>', 'err'), hint(HINT.deploy)], effects: [] }
  const version = versionFromName(arg)
  if (!version) {
    const copiedSentencePeriod = arg.endsWith('.') && versionFromName(arg.slice(0, -1)) !== null
    const lines: Line[] = [out(`ops-deploy: unknown release '${arg}' (see ls ${RELEASES_DIR})`, 'err')]
    if (copiedSentencePeriod)
      lines.push(
        hint({
          es: 'El punto final es puntuación, no parte de la versión. Vuelve a escribir el comando sin el punto.',
          en: 'The trailing period is punctuation, not part of the version. Run the command again without it.',
        }),
      )
    return { lines, effects: [] }
  }
  if (!ctx.sim.releases.some((p) => p === `${RELEASES_DIR}/${tarballOf(version)}`)) {
    return {
      lines: [out(`ops-deploy: ${tarballOf(version)} is not in ${RELEASES_DIR}`, 'err'), hint(HINT.scpFirst)],
      effects: [],
    }
  }
  if (ctx.sim.damage)
    return {
      lines: [out('ops-deploy: refusing to deploy: the system needs repair first (ops-ticket open)', 'err')],
      effects: [],
    }
  return {
    lines: [],
    effects: [
      {
        type: 'job',
        cancellable: false,
        action: { type: 'job', spec: { kind: 'deploy', owner: ownerOf(ctx), version } },
      },
    ],
  }
}

function opsRestore(ctx: ShellContext, sudo: boolean, args: readonly string[]): ShellResult {
  if (!sudo) return { lines: [out('ops-restore: must be run with sudo', 'err'), hint(HINT.useSudo)], effects: [] }
  const arg = args.find((a) => !a.startsWith('-'))
  if (!arg)
    return { lines: [out(`usage: ops-restore <dump>  (see ls ${BACKUP_DIR})`, 'err'), hint(HINT.restore)], effects: [] }
  const dumpName = arg.split('/').pop() ?? arg
  const dump = ctx.sim.dumps.find((d) => d.name === dumpName)
  if (!dump) return { lines: [out(`ops-restore: no such dump '${arg}' (see ls ${BACKUP_DIR})`, 'err')], effects: [] }
  return {
    lines: [],
    effects: [
      {
        type: 'job',
        cancellable: true,
        action: { type: 'job', spec: { kind: 'restore', owner: ownerOf(ctx), dump: dumpName } },
      },
    ],
  }
}

function opsTicket(ctx: ShellContext, args: readonly string[]): ShellResult {
  const sub = args[0] ?? 'status'
  const active = ctx.sim.jobs.find((job) => !job.done && job.kind === 'ticket')
  if (sub === 'status') {
    if (active?.data.kind === 'ticket') {
      return {
        lines: [
          out(
            `ticket #${String(active.data.ticket)}: technician en route (${spanText(remaining(active))} remaining)`,
            'warn',
          ),
        ],
        effects: [],
      }
    }
    if (!ctx.sim.damage)
      return { lines: [out('ops-ticket: no open tickets; srv-01 has no hardware/OS damage.', 'dim')], effects: [] }
    return {
      lines: [out(`ops-ticket: damage detected (${ctx.sim.damage.kind}); open a ticket: ops-ticket open`, 'warn')],
      effects: [],
    }
  }
  if (sub !== 'open') return { lines: [out('usage: ops-ticket open|status', 'err')], effects: [] }
  if (active) return { lines: [out('ops-ticket: a ticket is already open (ops-ticket status)', 'dim')], effects: [] }
  if (!ctx.sim.damage) return { lines: [out('ops-ticket: nothing to repair; no ticket opened.', 'dim')], effects: [] }
  return {
    lines: [hint(HINT.ticket)],
    effects: [
      { type: 'job', cancellable: false, action: { type: 'job', spec: { kind: 'ticket', owner: ownerOf(ctx) } } },
    ],
  }
}

/** ops-ticket desde el PC: el portal del proveedor está en internet, así que necesita el wifi. */
function pcTicket(ctx: ShellContext, args: readonly string[]): ShellResult {
  if (!ctx.online)
    return {
      lines: [out('ops-ticket: cannot reach the provider: Network is unreachable', 'err'), hint(HINT.noWifi)],
      effects: [],
    }
  return opsTicket(ctx, args)
}

const remaining = (job: Job): number => {
  const total = job.phases.reduce((sum, phase) => sum + Math.max(0, phase.ms), 0)
  const done = job.phases.slice(0, job.phase).reduce((sum, phase) => sum + Math.max(0, phase.ms), 0) + job.inPhase
  return Math.max(0, total - done)
}

// --- liberar disco: rm de un respaldo, truncate del access.log ---

function rm(ctx: ShellContext, sudo: boolean, args: readonly string[]): ShellResult {
  const targets = args.filter((a) => !a.startsWith('-'))
  if (targets.length === 0)
    return { lines: [out("rm: missing operand\nTry 'rm --help' for more information.", 'err')], effects: [] }
  const lines: Line[] = []
  const effects: ShellEffect[] = []
  for (const target of targets) {
    const path = resolvePath(vfsOf(ctx), target, ctx.cwd)
    const exists = readFile(vfsOf(ctx), path) !== null || listDir(vfsOf(ctx), path) !== null
    if (!exists) {
      lines.push(out(`rm: cannot remove '${target}': No such file or directory`, 'err'))
      continue
    }
    const dump = ctx.sim.dumps.find((candidate) => `${BACKUP_DIR}/${candidate.name}` === path)
    if (!dump) {
      // En este laboratorio solo se borran respaldos: el resto del sistema está protegido.
      lines.push(out(`rm: cannot remove '${target}': Operation not permitted`, 'err'), hint(HINT.rmOnlyDumps))
      continue
    }
    if (!sudo) {
      lines.push(out(`rm: cannot remove '${target}': Permission denied`, 'err'), hint(HINT.useSudo))
      continue
    }
    effects.push({ type: 'sim', action: { type: 'disk', op: 'rm-dump', name: dump.name } })
  }
  return { lines, effects }
}

function truncate(ctx: ShellContext, sudo: boolean, args: readonly string[]): ShellResult {
  const sizeAt = args.indexOf('-s')
  const size = sizeAt === -1 ? args.find((a) => a.startsWith('--size='))?.slice(7) : args[sizeAt + 1]
  const files = args.filter((a, i) => !a.startsWith('-') && i !== sizeAt + 1)
  if (size === undefined || files.length === 0)
    return { lines: [out("truncate: you must specify either '--size' or '--reference'", 'err')], effects: [] }
  const [file = ''] = files
  const path = resolvePath(vfsOf(ctx), file, ctx.cwd)
  if (size !== '0')
    return { lines: [out('truncate: the game only supports -s 0 (empty the file)', 'err')], effects: [] }
  if (path !== '/var/log/nginx/access.log') {
    if (readFile(vfsOf(ctx), path) === null)
      return {
        lines: [out(`truncate: cannot open '${file}' for writing: No such file or directory`, 'err')],
        effects: [],
      }
    return { lines: [out(`truncate: cannot open '${file}' for writing: Operation not permitted`, 'err')], effects: [] }
  }
  if (!sudo)
    return {
      lines: [out(`truncate: cannot open '${file}' for writing: Permission denied`, 'err'), hint(HINT.useSudo)],
      effects: [],
    }
  return { lines: [], effects: [{ type: 'sim', action: { type: 'disk', op: 'truncate-access' } }] }
}

// --- reboot / poweroff ---

function reboot(ctx: ShellContext, sudo: boolean, args: readonly string[], poweroff: boolean): ShellResult {
  if (!sudo)
    return {
      lines: [
        out(
          `Call to ${poweroff ? 'PowerOff' : 'Reboot'} failed: Access denied (interactive authentication required)`,
          'err',
        ),
        hint(HINT.useSudo),
      ],
      effects: [],
    }
  const forced = args.includes('-f') || args.includes('--force') || args.includes('-i')
  return {
    lines: [],
    effects: [
      {
        type: 'job',
        cancellable: false,
        action: { type: 'job', spec: { kind: 'reboot', owner: ownerOf(ctx), forced, poweroff } },
      },
    ],
  }
}

// --- ssh / scp (PC) ---

/** ¿El argumento nombra a srv-01? (connect srv-01 sigue siendo ssh, como antes). */
const isServerName = (arg: string, ctx: ShellContext): boolean =>
  [SERVER_IP, 'srv-01', 'srv', 'srv01', ctx.world.hostname, `${ctx.world.hostname}.lab.test`].includes(
    arg.replace(/^[^@]*@/, '').toLowerCase(),
  )

/**
 * ssh desde el PC: necesita el wifi, que srv-01 conteste y que ufw deje pasar el 22. Entra como ops (el
 * usuario admin del servidor); con otro usuario, el servidor lo rechaza como el real. Llaves si el perfil
 * de instalación las pidió; si no, contraseña (la del instalador: el laboratorio la pone sola).
 */
function ssh(ctx: ShellContext, args: readonly string[]): ShellResult {
  const targetArg = args.find((a) => !a.startsWith('-'))
  if (!targetArg)
    return {
      lines: [out('usage: ssh [-p port] [user@]hostname [command]', 'err'), hint(HINT.sshUsage)],
      effects: [],
    }
  const at = targetArg.indexOf('@')
  // Sin usuario: ops, como dice ~/.ssh/config (User ops para srv-01 en este laboratorio).
  const user = at === -1 ? 'ops' : targetArg.slice(0, at) || 'ops'
  const host = at === -1 ? targetArg : targetArg.slice(at + 1)
  const isIp = /^\d{1,3}(\.\d{1,3}){3}$/.test(host)
  if (!ctx.online) {
    // Sin red, un nombre ni siquiera resuelve; una IP no tiene ruta.
    return {
      lines: [
        out(
          isIp
            ? `ssh: connect to host ${host} port 22: Network is unreachable`
            : `ssh: Could not resolve hostname ${host}: Temporary failure in name resolution`,
          'err',
        ),
        hint(HINT.noWifi),
      ],
      effects: [],
    }
  }
  const reach = reachSim(ctx.sim, ctx.world, 'ops-pc', host)
  if (!reach.ok) {
    if (reach.error === 'unresolved')
      return { lines: [out(`ssh: Could not resolve hostname ${host}: Name or service not known`, 'err')], effects: [] }
    const ip = reach.ip ?? host
    const reason = reach.error === 'timeout' ? 'Connection timed out' : 'No route to host'
    return {
      lines: [
        out(`ssh: connect to host ${ip} port 22: ${reason}`, 'err'),
        ...(ip === SERVER_IP ? [hint(ctx.sim.host === 'none' ? HINT.srvNoOs : HINT.srvDown)] : []),
      ],
      effects: [],
    }
  }
  if (reach.host !== 'srv-01') {
    // El router, el propio PC o internet: nadie con sshd para ti.
    const port = portState(ctx.sim, ctx.world, 'ops-pc', reach.host, 22)
    return {
      lines: [
        out(
          `ssh: connect to host ${reach.ip} port 22: ${port === 'filtered' ? 'Connection timed out' : 'Connection refused'}`,
          'err',
        ),
        hint(HINT.sshUsage),
      ],
      effects: [],
    }
  }
  if (portState(ctx.sim, ctx.world, 'ops-pc', 'srv-01', 22) === 'filtered')
    return {
      lines: [out(`ssh: connect to host ${SERVER_IP} port 22: Connection timed out`, 'err'), hint(HINT.sshFiltered)],
      effects: [],
    }
  const method = ctx.world.sshKeys ? 'publickey' : 'password'
  if (user !== 'ops')
    return {
      lines: [
        ...(method === 'password' ? [out(`${user}@${SERVER_IP}'s password: `)] : []),
        out(
          `${user}@${SERVER_IP}: Permission denied (${method === 'publickey' ? 'publickey' : 'publickey,password'}).`,
          'err',
        ),
        hint(HINT.sshUser),
      ],
      effects: [],
    }
  const first = !ctx.sim.pc.knownHost
  return {
    lines: [
      ...(first
        ? [
            out(`The authenticity of host '${SERVER_IP} (${SERVER_IP})' can't be established.`),
            out(`ED25519 key fingerprint is SHA256:k3Yq0bW1sC8pV9xF2nL7mR4tH6jD5gA0eZ1uQ8iO3wE.`),
            out('This key is not known by any other names.'),
            out('Are you sure you want to continue connecting (yes/no/[fingerprint])? yes'),
            out(`Warning: Permanently added '${SERVER_IP}' (ED25519) to the list of known hosts.`, 'warn'),
            hint(HINT.knownHost),
          ]
        : []),
      ...(method === 'password' ? [out(`ops@${SERVER_IP}'s password: `), hint(HINT.sshPassword)] : []),
      out(`Welcome to OpsServer 1.0 (simulated) (GNU/Linux 6.8.0-45-generic x86_64)`, 'ok'),
      out(''),
      out(
        `  System load:  ${(ctx.sim.load / 100).toFixed(2)}    Usage of /: ${String(Math.round(ctx.sim.disk))}% of 40GB    IPv4 address for eth0: ${SERVER_IP}`,
        'dim',
      ),
      out(''),
      hint(HINT.sshIn),
    ],
    effects: [
      ...(first ? [{ type: 'sim', action: { type: 'known-host' } } as const] : []),
      { type: 'sim', action: { type: 'ssh', op: 'login', method } },
      { type: 'ssh', user: 'ops', address: SERVER_IP, method },
    ],
  }
}

function scp(ctx: ShellContext, args: readonly string[]): ShellResult {
  const operands = args.filter((a) => !a.startsWith('-'))
  const [source, dest] = operands
  if (!source || !dest)
    return { lines: [out('usage: scp <file> ops@10.0.9.10:/srv/releases/', 'err'), hint(HINT.scp)], effects: [] }
  const file = resolvePath(vfsOf(ctx), source, ctx.cwd)
  const version = versionFromName(file.split('/').pop() ?? '')
  if (!version || !readFile(vfsOf(ctx), file))
    return { lines: [out(`scp: ${source}: No such file or directory`, 'err')], effects: [] }
  if (!ctx.online)
    return {
      lines: [out(`ssh: connect to host 10.0.9.10 port 22: Network is unreachable`, 'err'), hint(HINT.noWifi)],
      effects: [],
    }
  const match = /^ops@(?:10\.0\.9\.10|srv-01[^:]*):(.*)$/.exec(dest)
  if (!match)
    return { lines: [out(`scp: destination must be ops@10.0.9.10:/srv/releases/`, 'err'), hint(HINT.scp)], effects: [] }
  let path = match[1] ?? RELEASES_DIR
  if (path === '' || path.endsWith('/')) path = `${path || RELEASES_DIR}${tarballOf(version)}`.replace(/\/\//g, '/')
  return {
    lines: [],
    effects: [
      {
        type: 'job',
        cancellable: false,
        action: { type: 'job', spec: { kind: 'scp', owner: 'pc', version, dest: path } },
      },
    ],
  }
}

// --- read-only diagnostics ---

function ssLines(ctx: ShellContext): string[] {
  const lines = ['State      Recv-Q Send-Q Local Address:Port  Peer Address:Port Process']
  for (const id of UNITS) {
    const unit = ctx.sim.units[id]
    const def = UNIT_DEFS[id]
    if (unit.phase !== 'running') continue
    lines.push(
      `LISTEN     0      128    ${def.bind}:${String(def.port).padEnd(5)}  0.0.0.0:*          users:(("${def.process}",pid=${String(unit.pid)}))`,
    )
  }
  lines.push(`LISTEN     0      128    0.0.0.0:22          0.0.0.0:*          users:(("sshd",pid=742))`)
  return lines
}

function dfLines(ctx: ShellContext): string[] {
  const used = Math.round(ctx.sim.disk)
  const total = 40
  const usedGb = (total * used) / 100
  return [
    'Filesystem      Size  Used Avail Use% Mounted on',
    `/dev/md0         ${String(total)}G  ${usedGb.toFixed(0)}G  ${(total - usedGb).toFixed(0)}G  ${String(used)}% /`,
    'tmpfs           7.9G     0  7.9G   0% /dev/shm',
  ]
}

function freeLines(): string[] {
  return [
    '               total        used        free      shared  buff/cache   available',
    'Mem:         16384       2048        9216         128        5120       13900',
    'Swap:         2048           0        2048',
  ]
}

function psLines(ctx: ShellContext): string[] {
  const lines = ['USER         PID %CPU %MEM    VSZ   RSS TTY      STAT START   TIME COMMAND']
  lines.push(`root           1  0.0  0.1 168000 11000 ?        Ss   23:00   0:01 /sbin/init`)
  const minerUp = ctx.sim.damage?.kind === 'compromise'
  for (const id of UNITS) {
    const unit = ctx.sim.units[id]
    const def = UNIT_DEFS[id]
    if (unit.phase !== 'running') continue
    const cpu = id === 'api' && ctx.sim.load > 50 ? (ctx.sim.load / 10).toFixed(1) : '0.3'
    lines.push(
      `${def.user.padEnd(8)} ${String(unit.pid).padStart(5)}  ${cpu.padStart(3)}  ${((def.memory / 163.84) | 0).toString().padStart(2)}.0 ${String(def.memory * 6000).padStart(6)} ${String((def.memory + Math.round(unit.leak)) * 1024).padStart(6)} ?        Ssl  23:00   0:0${id === 'api' ? '4' : '1'} ${def.process}`,
    )
  }
  if (minerUp)
    lines.push(`ops         4277 ${ctx.sim.load.toFixed(1)}  0.2 920000 34000 ?        Rsl  23:55   3:12 ./kworkerds`)
  return lines
}

function topLines(ctx: ShellContext): string[] {
  const load = (ctx.sim.load / 100).toFixed(2)
  return [
    `top - ${clockTime(ctx.sim.now)} up ${spanText(ctx.sim.now - ctx.sim.bootAt + 3_600_000)},  1 user,  load average: ${load}, ${load}, ${load}`,
    'Tasks: 142 total,   1 running, 141 sleeping,   0 stopped,   0 zombie',
    `%Cpu(s): ${ctx.sim.load.toFixed(1)} us,  1.0 sy,  0.0 ni, ${(100 - ctx.sim.load - 1).toFixed(1)} id`,
    'MiB Mem :  16384.0 total,   9216.0 free,   2048.0 used,   5120.0 buff/cache',
    '',
    ...psLines(ctx).slice(0, 8),
    '',
  ]
}

/** `ip a` / `ip route` (y sus abreviaturas: ip addr, ip r…). */
const ipObject = (args: readonly string[]): 'addr' | 'route' | 'link' | null => {
  const [object = 'a'] = args.filter((a) => !a.startsWith('-'))
  if ('address'.startsWith(object) || object === 'addr') return 'addr'
  if ('route'.startsWith(object)) return 'route'
  if ('link'.startsWith(object)) return 'link'
  return null
}

const IP_USAGE = `Object "{x}" is unknown, try "ip help".`

function ipSrv(args: readonly string[]): string[] {
  switch (ipObject(args)) {
    case 'route':
      return [
        'default via 10.0.9.1 dev eth0 proto static',
        `10.0.9.0/24 dev eth0 proto kernel scope link src ${SERVER_IP}`,
      ]
    case 'link':
      return [
        '1: lo: <LOOPBACK,UP,LOWER_UP> mtu 65536 qdisc noqueue state UNKNOWN mode DEFAULT',
        '2: eth0: <BROADCAST,MULTICAST,UP,LOWER_UP> mtu 1500 qdisc fq_codel state UP mode DEFAULT',
      ]
    case 'addr':
      return [
        '1: lo: <LOOPBACK,UP,LOWER_UP> mtu 65536 qdisc noqueue state UNKNOWN',
        '    inet 127.0.0.1/8 scope host lo',
        '2: eth0: <BROADCAST,MULTICAST,UP,LOWER_UP> mtu 1500 qdisc fq_codel state UP',
        `    inet ${SERVER_IP}/24 brd 10.0.9.255 scope global eth0`,
        `       valid_lft forever preferred_lft forever`,
      ]
    case null:
      return [IP_USAGE.replace('{x}', args[0] ?? '')]
  }
}

function ipPc(ctx: ShellContext, args: readonly string[]): string[] {
  const up = ctx.online
  switch (ipObject(args)) {
    case 'route':
      // Sin wifi no hay ninguna ruta (ni siquiera la de la LAN): por eso "Network is unreachable".
      return up
        ? [
            'default via 10.0.9.1 dev wlan0 proto dhcp metric 600',
            `10.0.9.0/24 dev wlan0 proto kernel scope link src ${PC_IP} metric 600`,
          ]
        : []
    case 'link':
      return [
        '1: lo: <LOOPBACK,UP,LOWER_UP> mtu 65536 qdisc noqueue state UNKNOWN mode DEFAULT',
        up
          ? '2: wlan0: <BROADCAST,MULTICAST,UP,LOWER_UP> mtu 1500 qdisc noqueue state UP mode DORMANT'
          : '2: wlan0: <NO-CARRIER,BROADCAST,MULTICAST,UP> mtu 1500 qdisc noqueue state DOWN mode DORMANT',
      ]
    case 'addr':
      return [
        '1: lo: <LOOPBACK,UP,LOWER_UP> mtu 65536 qdisc noqueue state UNKNOWN',
        '    inet 127.0.0.1/8 scope host lo',
        ...(up
          ? [
              '2: wlan0: <BROADCAST,MULTICAST,UP,LOWER_UP> mtu 1500 qdisc noqueue state UP',
              `    inet ${PC_IP}/24 brd 10.0.9.255 scope global dynamic noprefixroute wlan0`,
              '       valid_lft 86154sec preferred_lft 86154sec',
            ]
          : ['2: wlan0: <NO-CARRIER,BROADCAST,MULTICAST,UP> mtu 1500 qdisc noqueue state DOWN']),
      ]
    case null:
      return [IP_USAGE.replace('{x}', args[0] ?? '')]
  }
}

/** El disco y los procesos del PC (otra máquina: no confundir con los de srv-01). */
const PC_DF = [
  'Filesystem      Size  Used Avail Use% Mounted on',
  '/dev/nvme0n1p2  238G   41G  185G  19% /',
  'tmpfs           7.8G   12M  7.8G   1% /dev/shm',
]

const PC_PS = [
  'USER         PID %CPU %MEM COMMAND',
  'root           1  0.0  0.1 /sbin/init',
  'root         688  0.0  0.1 /usr/sbin/NetworkManager --no-daemon',
  'root         702  0.0  0.0 /usr/sbin/wpa_supplicant -u -s -O /run/wpa_supplicant',
  'user        1412  1.2  2.3 opsos-desktop',
  'user        1530  0.3  0.4 opsos-terminal',
]

// ---------------------------------------------------------------------------------------------
// PC: el wifi (nmcli y los alias), las ventanas del escritorio y las misiones

/** Un UUID fijo para el perfil de la red de la casa (como el que guarda NetworkManager). */
const WIFI_UUID = '6f1c2a0e-3b7d-4e55-9a1f-0c2d9e8b7a41'

/** `nmcli` acepta abreviaturas (d, dev, device; c, con, connection): ¿`word` abrevia `full`? */
const abbrev = (word: string | undefined, full: string): boolean =>
  word !== undefined && word.length > 0 && full.startsWith(word)

function nmcli(ctx: ShellContext, args: readonly string[]): ShellResult {
  const words = args.filter((a) => !a.startsWith('-'))
  const [object, verb, third] = words
  if (object === undefined) return { lines: nmcliStatus(ctx).map((line) => out(line)), effects: [] }
  if (abbrev(object, 'device')) {
    if (verb === undefined || abbrev(verb, 'status'))
      return { lines: nmcliDevices(ctx).map((line, i) => out(line, i === 0 ? 'dim' : undefined)), effects: [] }
    if (abbrev(verb, 'wifi')) {
      if (third === undefined || abbrev(third, 'list'))
        return { lines: wifiList(ctx).map((line, i) => out(line, i === 0 ? 'dim' : undefined)), effects: [] }
      if (abbrev(third, 'connect')) {
        const ssid = words[3]
        const pwAt = words.indexOf('password')
        const password = pwAt === -1 ? undefined : words[pwAt + 1]
        if (ssid === undefined)
          return { lines: [out("Error: argument 'connect' requires an SSID.", 'err'), hint(HINT.connect)], effects: [] }
        return wifiConnect(ctx, ssid, password, false)
      }
      if (abbrev(third, 'rescan')) return { lines: [], effects: [] }
    }
    if (abbrev(verb, 'disconnect')) {
      const iface = words[2]
      if (iface !== 'wlan0') return { lines: [out(`Error: Device '${iface ?? ''}' not found.`, 'err')], effects: [] }
      if (!ctx.online)
        return {
          lines: [
            out(
              "Error: Device 'wlan0' (/org/freedesktop/NetworkManager/Devices/3) disconnecting failed: This device is not active",
              'err',
            ),
          ],
          effects: [],
        }
      return {
        lines: [out("Device 'wlan0' successfully disconnected.", 'ok'), hint(HINT.disconnected)],
        effects: [{ type: 'wifi', op: 'disconnect' }],
      }
    }
  }
  if (abbrev(object, 'connection') && (verb === undefined || abbrev(verb, 'show'))) {
    const rows = ['NAME      UUID                                  TYPE      DEVICE']
    if (ctx.online) rows.push(`${WIFI_SSID.padEnd(9)} ${WIFI_UUID}  wifi      wlan0`)
    rows.push('lo        9a2b3c4d-0000-4000-8000-00000000000a  loopback  lo')
    return { lines: rows.map((line, i) => out(line, i === 0 ? 'dim' : undefined)), effects: [] }
  }
  if (abbrev(object, 'general')) return { lines: nmcliStatus(ctx).map((line) => out(line)), effects: [] }
  return {
    lines: [
      out(`Error: argument '${words.join(' ')}' not understood. Try passing --help instead.`, 'err'),
      hint(HINT.nmcli),
    ],
    effects: [],
  }
}

function nmcliStatus(ctx: ShellContext): string[] {
  return ctx.online
    ? [
        `wlan0: connected to ${WIFI_SSID}`,
        `        wifi, 24:4B:FE:10:09:02, hw, mtu 1500`,
        `        ip4 default`,
        `        inet4 ${PC_IP}/24`,
        `        route4 default via ${ROUTER_IP} metric 600`,
        '',
        'DNS configuration:',
        `        servers: ${ROUTER_IP}`,
        '        domains: lab.test',
        `        interface: wlan0`,
      ]
    : ['wlan0: disconnected', '        wifi, 24:4B:FE:10:09:02, hw, mtu 1500', '', 'lo: connected (externally) to lo']
}

function nmcliDevices(ctx: ShellContext): string[] {
  return [
    'DEVICE  TYPE      STATE                   CONNECTION',
    ctx.online
      ? `wlan0   wifi      connected               ${WIFI_SSID}`
      : 'wlan0   wifi      disconnected            --',
    'lo      loopback  connected (externally)  lo',
  ]
}

const BARS = ['____', '▂___', '▂▄__', '▂▄▆_', '▂▄▆█'] as const

function wifiList(ctx: ShellContext): string[] {
  const rows = ['IN-USE  BSSID              SSID            MODE   CHAN  RATE        SIGNAL  BARS  SECURITY']
  NETWORKS.forEach((network, i) => {
    const mine = network.kind === 'home'
    const inUse = mine && ctx.online ? '*' : ' '
    const bssid = ['F4:6D:2F:10:09:01', '3C:A6:2F:7E:51:C2', 'A0:B5:3C:22:8E:17'][i] ?? '00:00:00:00:00:00'
    const chan = ['6', '36', '11'][i] ?? '1'
    const rate = network.kind === 'locked' ? '270 Mbit/s' : '130 Mbit/s'
    const signal = Math.max(9, network.signal * 22)
    const security = network.kind === 'out-of-range' ? '--' : 'WPA2'
    rows.push(
      `${inUse.padEnd(7)} ${bssid}  ${network.ssid.padEnd(15)} Infra  ${chan.padEnd(5)} ${rate.padEnd(11)} ${String(signal).padEnd(7)} ${BARS[network.signal] ?? '____'}  ${security}`,
    )
  })
  return rows
}

/**
 * Conectar el wifi. La clave se compara aquí (la misma función que el store) para imprimir lo que diría
 * NetworkManager; el efecto va igual, para que el hub cuente el acierto o el fallo. Nunca se imprime.
 */
function wifiConnect(ctx: ShellContext, ssid: string, password: string | undefined, friendly: boolean): ShellResult {
  const network = NETWORKS.find((candidate) => candidate.ssid === ssid)
  if (!network || network.kind === 'out-of-range')
    return { lines: [out(`Error: No network with SSID '${ssid}' found.`, 'err'), hint(HINT.wifiList)], effects: [] }
  if (password === undefined || password === '')
    return {
      lines: [
        out('Error: Connection activation failed: Secrets were required, but not provided.', 'err'),
        hint(HINT.connect),
      ],
      effects: [],
    }
  if (network.kind === 'locked')
    return {
      lines: [
        out('Error: Connection activation failed: Secrets were required, but not provided.', 'err'),
        hint(HINT.notYours),
      ],
      effects: [],
    }
  const joined = passwordMatches(ctx.wifi, password)
  const effect: ShellEffect = { type: 'wifi', op: 'connect', password }
  if (!joined)
    return {
      lines: [
        out('Error: Connection activation failed: Secrets were required, but not provided.', 'err'),
        hint(HINT.wrongPassword),
      ],
      effects: [effect],
    }
  return {
    lines: [
      out(`Device 'wlan0' successfully activated with '${WIFI_UUID}'.`, 'ok'),
      ...(friendly ? [hint(HINT.joined)] : []),
    ],
    effects: [effect],
  }
}

/** `wifi`: el estado del wifi en una línea (la clave no se muestra nunca) y cómo conectarse. */
function wifiStatus(ctx: ShellContext): ShellResult {
  if (ctx.online)
    return { lines: [out(`wlan0: connected to ${WIFI_SSID} · ${PC_IP}/24 · gateway ${ROUTER_IP}`, 'ok')], effects: [] }
  return { lines: [out(`wlan0: disconnected · ${WIFI_SSID} in range`, 'warn'), hint(HINT.connect)], effects: [] }
}

/** Ventanas por nombre (inglés y español; el Monitor es la app del servidor). */
const APP_BY_WORD: Readonly<Record<string, AppId>> = {
  terminal: 'terminal',
  monitor: 'server',
  server: 'server',
  servidor: 'server',
  srv: 'server',
  missions: 'missions',
  misiones: 'missions',
  wifi: 'wifi',
  wlan: 'wifi',
  browser: 'browser',
  navegador: 'browser',
  guide: 'browser',
  guia: 'browser',
  guía: 'browser',
  network: 'network',
  red: 'network',
  dns: 'dns',
  logs: 'logs',
  registros: 'logs',
  about: 'about',
  simulated: 'about',
  simulado: 'about',
}

/** Las que se ofrecen al completar `open <Tab>` y en los errores. */
export const APP_NAMES: readonly string[] = [
  'browser',
  'monitor',
  'logs',
  'network',
  'dns',
  'wifi',
  'missions',
  'terminal',
  'about',
]

const GUIDE_URL = 'file:///usr/share/doc/opsos/index.html'

function openApp(raw: string | undefined): ShellResult {
  if (raw === undefined) return { lines: [out(`usage: open <${APP_NAMES.join('|')}>`, 'err')], effects: [] }
  const word = raw.toLowerCase()
  const app = APP_BY_WORD[word]
  if (!app)
    return {
      lines: [out(`open: no application named '${raw}'`, 'err'), hint(HINT.apps)],
      effects: [],
    }
  const guide = word === 'guide' || word === 'guia' || word === 'guía'
  return { lines: [], effects: [guide ? { type: 'open', app, url: GUIDE_URL } : { type: 'open', app }] }
}

/** Sin tildes y en minúsculas: "Autorización" y "autorizacion" son la misma misión. */
const fold = (word: string): string =>
  word
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}+/gu, '')

const MISSION_BY_WORD = new Map<string, MissionId>(
  CATALOG.flatMap((mission) =>
    [mission.id, mission.number, String(Number(mission.number)), fold(mission.name.es), fold(mission.name.en)].map(
      (word) => [word, mission.id] as const,
    ),
  ),
)

const AVAILABLE: L10n = { es: 'disponible', en: 'available' }
const SOON: L10n = { es: 'próximamente', en: 'coming soon' }

function missionsList(ctx: ShellContext): ShellResult {
  const lines: Line[] = CATALOG.map((mission) => {
    const state = isPlayable(mission.id) ? AVAILABLE : SOON
    return {
      kind: 'help',
      usage: `${mission.number}  ${mission.id}`,
      desc: { es: `${mission.name.es} · ${state.es}`, en: `${mission.name.en} · ${state.en}` },
    }
  })
  const [first] = ctx.missing ?? []
  if (first !== undefined) lines.push(hint(LOCKED[first]))
  lines.push(hint(HINT.missionsHint))
  return { lines, effects: [] }
}

function startMission(ctx: ShellContext, raw: string | undefined): ShellResult {
  if (raw === undefined) return { lines: [out('usage: start <mission>', 'err'), hint(HINT.missionsHint)], effects: [] }
  const mission = MISSION_BY_WORD.get(fold(raw))
  if (!mission) return { lines: [out(`start: no mission named '${raw}'`, 'err'), hint(HINT.missionsHint)], effects: [] }
  if (!isPlayable(mission))
    return {
      lines: [
        hint({
          es: `${mission}: próximamente. Por ahora se juegan firewall, detection y recovery.`,
          en: `${mission}: coming soon. For now you can play firewall, detection and recovery.`,
        }),
      ],
      effects: [],
    }
  const [first] = ctx.missing ?? []
  if (first !== undefined) return { lines: [out(`start: ${mission}: locked`, 'err'), hint(LOCKED[first])], effects: [] }
  return {
    lines: [hint({ es: `Iniciando la misión ${mission}…`, en: `Starting mission ${mission}…` })],
    effects: [{ type: 'start', mission }],
  }
}

/** Por qué están bloqueadas las misiones (lo primero que falta) y qué hacer. */
const LOCKED: Readonly<Record<Missing, L10n>> = {
  'pc-os': { es: 'Bloqueadas: tu PC no tiene sistema operativo.', en: 'Locked: your PC has no operating system.' },
  wifi: {
    es: 'Bloqueadas: tu PC no tiene red. Conecta el wifi (la clave está en el tablero de la sala).',
    en: "Locked: your PC has no network. Connect the wifi (the password is on the room's board).",
  },
  'server-os': {
    es: 'Bloqueadas: srv-01 todavía no tiene sistema. Instálalo desde el portátil del rack.',
    en: 'Locked: srv-01 has no operating system yet. Install it from the rack laptop.',
  },
  'server-down': {
    es: 'Bloqueadas: srv-01 está caído. Entra (ssh ops@10.0.9.10 o la consola del rack) y levántalo.',
    en: 'Locked: srv-01 is down. Log in (ssh ops@10.0.9.10 or the rack console) and bring it back.',
  },
}

/** Los comandos de la terminal de antes: ahora se hace con herramientas reales; la pista dice cómo. */
const LEGACY_HINTS = {
  status: {
    es: 'Para ver srv-01: open monitor, o entra (ssh ops@10.0.9.10) y usa systemctl status.',
    en: 'To see srv-01: open monitor, or log in (ssh ops@10.0.9.10) and use systemctl status.',
  },
  srv: {
    es: 'Para ver srv-01: open monitor, o entra (ssh ops@10.0.9.10) y usa systemctl status.',
    en: 'To see srv-01: open monitor, or log in (ssh ops@10.0.9.10) and use systemctl status.',
  },
  send: {
    es: "Ahora se prueba con curl: curl -i -H 'Content-Type: application/json' -d @payloads/malformed.json http://10.0.9.10/api/reservations",
    en: "Now you test with curl: curl -i -H 'Content-Type: application/json' -d @payloads/malformed.json http://10.0.9.10/api/reservations",
  },
  deploy: {
    es: 'Sube el release (scp ~/builds/<tarball> ops@10.0.9.10:/srv/releases/) y en srv-01: sudo ops-deploy v1.4.3.',
    en: 'Upload the release (scp ~/builds/<tarball> ops@10.0.9.10:/srv/releases/), then on srv-01: sudo ops-deploy v1.4.3.',
  },
  stress: {
    es: 'Una prueba de carga es ab: ab -n 500 -c 20 http://10.0.9.10/api/rooms (mucha carga la cuelga).',
    en: 'A load test is ab: ab -n 500 -c 20 http://10.0.9.10/api/rooms (heavy load hangs it).',
  },
  restart: {
    es: 'En srv-01 (ssh ops@10.0.9.10): sudo systemctl restart reservas-api, o sudo reboot.',
    en: 'On srv-01 (ssh ops@10.0.9.10): sudo systemctl restart reservas-api, or sudo reboot.',
  },
  restore: {
    es: 'En srv-01 (ssh ops@10.0.9.10): sudo ops-restore /var/backups/postgres/<dump> (tarda).',
    en: 'On srv-01 (ssh ops@10.0.9.10): sudo ops-restore /var/backups/postgres/<dump> (it takes time).',
  },
  firewall: {
    es: 'El firewall de srv-01 es ufw: entra (ssh ops@10.0.9.10) y usa sudo ufw status.',
    en: "srv-01's firewall is ufw: log in (ssh ops@10.0.9.10) and use sudo ufw status.",
  },
} satisfies Record<string, L10n>
// Con los alias en español de antes, que apuntan a la misma pista.
const LEGACY: Readonly<Record<string, L10n>> = {
  ...LEGACY_HINTS,
  estado: LEGACY_HINTS.status,
  server: LEGACY_HINTS.srv,
  servidor: LEGACY_HINTS.srv,
  enviar: LEGACY_HINTS.send,
  desplegar: LEGACY_HINTS.deploy,
  estres: LEGACY_HINTS.stress,
  reiniciar: LEGACY_HINTS.restart,
  restaurar: LEGACY_HINTS.restore,
  rollback: LEGACY_HINTS.restore,
  cortafuegos: LEGACY_HINTS.firewall,
}

function uptimeLine(sim: ServerSim): string {
  return `${clockTime(sim.now)} up ${spanText(sim.now - sim.bootAt + 3_600_000)},  1 user,  load average: ${(sim.load / 100).toFixed(2)}, ${(sim.load / 100).toFixed(2)}, 0.08`
}

// --- help / man ---

function help(ctx: ShellContext): ShellResult {
  const groups = ctx.machine === 'srv-01' ? SRV_HELP : PC_HELP
  const lines: Line[] = []
  for (const group of groups) {
    lines.push(hint(group.title))
    for (const [usage, desc] of group.items) lines.push({ kind: 'help', usage, desc })
  }
  lines.push(hint(ctx.machine === 'srv-01' ? HINT.manMore : HINT.guideMore))
  return { lines, effects: [] }
}

function manPage(name: string | undefined): ShellResult {
  if (!name) return { lines: [out('What manual page do you want?', 'err')], effects: [] }
  const page = MAN[name]
  if (!page) return { lines: [out(`No manual entry for ${name}`, 'err')], effects: [] }
  return { lines: page.map((line) => out(line)), effects: [] }
}

const HINT = {
  noWifi: {
    es: 'Sin red: conecta el wifi. La clave está en el tablero de la sala.',
    en: "No network: connect the wifi. The password is on the room's board.",
  },
  srvHelp: {
    es: 'Escribe help para ver los comandos de srv-01, o man <cmd>.',
    en: 'Type help for srv-01 commands, or man <cmd>.',
  },
  pcHelp: { es: 'Escribe help para ver los comandos del PC.', en: 'Type help for the PC commands.' },
  useSudo: {
    es: 'Usa sudo: en este laboratorio ops puede sin contraseña (sudo <comando>).',
    en: 'Use sudo: here ops needs no password (sudo <command>).',
  },
  systemctl: {
    es: 'systemctl status|start|stop|restart|enable|edit <unidad> · list-units.',
    en: 'systemctl status|start|stop|restart|enable|edit <unit> · list-units.',
  },
  startLimit: {
    es: 'Se rindió por reiniciar demasiado: arregla la causa, luego systemctl reset-failed y start.',
    en: 'It gave up after too many restarts: fix the cause, then systemctl reset-failed and start.',
  },
  failed: {
    es: 'La unidad falló. Mira el journal: journalctl -u <unidad> -n 30.',
    en: 'The unit failed. Check the journal: journalctl -u <unit> -n 30.',
  },
  hung: {
    es: 'Viva pero sin responder: solo un WatchdogSec= la detecta (sudo systemctl edit).',
    en: 'Alive but not responding: only a WatchdogSec= catches it (sudo systemctl edit).',
  },
  ufw: {
    es: 'ufw status · allow 80/tcp · deny from <ip|red> · limit 22/tcp · delete <n>.',
    en: 'ufw status · allow 80/tcp · deny from <ip|net> · limit 22/tcp · delete <n>.',
  },
  ufwDisabled: {
    es: 'El firewall quedó apagado: todo puerto queda expuesto a la red.',
    en: 'The firewall is off: every port is exposed to the network.',
  },
  deploy: {
    es: 'Sube el tarball con scp. Después, en srv-01, escribe sudo ops-deploy v1.4.3 (sin punto final).',
    en: 'Upload the tarball with scp. Then, on srv-01, run sudo ops-deploy v1.4.3 (no trailing period).',
  },
  scpFirst: {
    es: 'Primero súbelo desde el PC: scp ~/builds/reservas-api-v1.4.3.tar.gz ops@10.0.9.10:/srv/releases/',
    en: 'Upload it from the PC first: scp ~/builds/reservas-api-v1.4.3.tar.gz ops@10.0.9.10:/srv/releases/',
  },
  restore: {
    es: 'Restaurar tarda: para la API, carga el dump y verifica. No se interrumpe a mitad.',
    en: 'Restore takes time: stops the API, loads the dump and verifies. No interrupting midway.',
  },
  scp: {
    es: 'scp ~/builds/<tarball> ops@10.0.9.10:/srv/releases/',
    en: 'scp ~/builds/<tarball> ops@10.0.9.10:/srv/releases/',
  },
  srvDown: {
    es: 'srv-01 no responde: enciéndelo/levántalo desde la consola del rack.',
    en: 'srv-01 is not answering: power it on from the rack console.',
  },
  ticket: {
    es: 'Técnico en camino: tarda, y deja la base vacía. Después, restaura un respaldo.',
    en: 'Technician on the way: it takes time and leaves the database empty. Then restore a backup.',
  },
  manMore: {
    es: 'man <cmd> explica un comando. La guía completa está en el navegador del PC.',
    en: 'man <cmd> explains a command. The full guide is in the PC browser.',
  },
  guideMore: {
    es: 'La guía completa (Guía de OpsOS) está en el navegador: open browser.',
    en: 'The full guide (OpsOS Guide) is in the browser: open browser.',
  },
  exitPc: { es: 'Volviendo a la sala…', en: 'Back to the room…' },
  pipe: {
    es: 'Dale un archivo (grep error /var/log/syslog) o úsala tras una tubería (journalctl | grep error).',
    en: 'Give it a file (grep error /var/log/syslog) or use it after a pipe (journalctl | grep error).',
  },
  connect: {
    es: 'Para conectarte: nmcli device wifi connect casa-lab password <clave> (o connect <clave>). La clave está en el tablero de la sala.',
    en: "To connect: nmcli device wifi connect casa-lab password <password> (or connect <password>). The password is on the room's board.",
  },
  wifiList: {
    es: 'Mira las redes al alcance: nmcli device wifi list.',
    en: 'See the networks in range: nmcli device wifi list.',
  },
  notYours: {
    es: 'Esa red es de un vecino: no tienes su clave. La tuya es casa-lab.',
    en: "That's a neighbour's network: you don't have its password. Yours is casa-lab.",
  },
  wrongPassword: {
    es: 'Clave incorrecta. Está escrita en una nota del tablero de tareas de la sala.',
    en: "Wrong password. It's written on a note on the room's task board.",
  },
  joined: {
    es: 'Conectado a casa-lab: tu PC es 10.0.9.2 y ya tiene red (ping srv-01, open monitor).',
    en: 'Connected to casa-lab: your PC is 10.0.9.2 and has network now (ping srv-01, open monitor).',
  },
  disconnected: {
    es: 'Sin wifi, el PC no tiene red: ni srv-01, ni el router, ni internet.',
    en: 'Without wifi the PC has no network: not srv-01, not the router, not the internet.',
  },
  nmcli: {
    es: 'nmcli device wifi list · device wifi connect casa-lab password <clave> · connection show · device disconnect wlan0.',
    en: 'nmcli device wifi list · device wifi connect casa-lab password <password> · connection show · device disconnect wlan0.',
  },
  apps: {
    es: 'Ventanas: browser, monitor, logs, network, dns, wifi, missions, terminal, about.',
    en: 'Windows: browser, monitor, logs, network, dns, wifi, missions, terminal, about.',
  },
  about: {
    es: 'Todo aquí es simulado: abriendo «Datos simulados», que explica qué significa.',
    en: 'Everything here is simulated: opening “Simulated data”, which explains what that means.',
  },
  missionsHint: {
    es: 'Para jugar una, escribe start y su nombre: start firewall.',
    en: 'To play one, type start and its name: start firewall.',
  },
  onServer: {
    es: 'Eso se hace en srv-01: entra con ssh ops@10.0.9.10 (o desde la consola del rack).',
    en: 'That runs on srv-01: log in with ssh ops@10.0.9.10 (or from the rack console).',
  },
  rmOnlyDumps: {
    es: 'En este laboratorio solo se pueden borrar respaldos: /var/backups/postgres/*.dump.',
    en: 'In this lab only backups can be deleted: /var/backups/postgres/*.dump.',
  },
  srvNoOs: {
    es: 'srv-01 todavía no tiene sistema (o se está instalando): míralo en el portátil del rack.',
    en: "srv-01 has no operating system yet (or it's installing): check the rack laptop.",
  },
  sshUsage: {
    es: 'Tu servidor es srv-01: ssh ops@10.0.9.10 (o ssh srv-01).',
    en: 'Your server is srv-01: ssh ops@10.0.9.10 (or ssh srv-01).',
  },
  sshFiltered: {
    es: 'ufw de srv-01 descarta el puerto 22: arréglalo desde la consola del rack (sudo ufw allow 22/tcp).',
    en: "srv-01's ufw drops port 22: fix it from the rack console (sudo ufw allow 22/tcp).",
  },
  sshUser: {
    es: 'En srv-01 el usuario administrador es ops: ssh ops@10.0.9.10.',
    en: 'On srv-01 the admin user is ops: ssh ops@10.0.9.10.',
  },
  knownHost: {
    es: 'Primera conexión: se guarda la huella del servidor (el juego responde yes por ti).',
    en: "First connection: the server's fingerprint is saved (the game answers yes for you).",
  },
  sshPassword: {
    es: 'Sin llaves en el perfil, ssh pide contraseña: el laboratorio usa la del instalador (no se muestra).',
    en: "Without keys in the profile, ssh asks for a password: the lab uses the installer's (not shown).",
  },
  sshIn: {
    es: 'Estás en srv-01 (ops@srv-01). help lista sus comandos; exit vuelve al PC.',
    en: "You're on srv-01 (ops@srv-01). help lists its commands; exit returns to the PC.",
  },
} satisfies Record<string, L10n>

export { HINT, wall }
