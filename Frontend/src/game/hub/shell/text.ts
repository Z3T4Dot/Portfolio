// Contrato de la ronda 5 §4.1: las herramientas de texto de las dos consolas, para analizar logs de
// verdad con tuberías. Puras: reciben líneas y argumentos y devuelven líneas (o un error como el de la
// herramienta real). Suficientes para el juego: cat, ls, head -n, tail -n, grep (-i -v -c -E), wc -l,
// sort, uniq -c, cut -d -f, awk '{print $N}'.
export interface ToolResult {
  readonly lines: readonly string[]
  /** Mensaje de error (como el de la herramienta) y su código de salida. */
  readonly error?: string
  readonly exit: number
}

const ok = (lines: readonly string[]): ToolResult => ({ lines, exit: 0 })
const fail = (error: string, exit = 1): ToolResult => ({ lines: [], error, exit })

/** Separa banderas (`-n`, `-c`) de operandos; `valueFlags` toman el argumento siguiente. */
function flags(args: readonly string[], valueFlags: readonly string[] = []) {
  const set = new Set<string>()
  const values = new Map<string, string>()
  const operands: string[] = []
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i] ?? ''
    if (arg === '--') {
      operands.push(...args.slice(i + 1))
      break
    }
    if (arg.startsWith('-') && arg.length > 1 && !/^-\d+$/.test(arg)) {
      // -n5 (valor pegado) o -n 5.
      const letter = arg.slice(0, 2)
      if (valueFlags.includes(letter)) {
        const inline = arg.slice(2)
        values.set(letter, inline !== '' ? inline : (args[(i += 1)] ?? ''))
      } else {
        for (const ch of arg.slice(1)) set.add(`-${ch}`)
      }
    } else {
      operands.push(arg)
    }
  }
  return { set, values, operands }
}

export const head = (lines: readonly string[], args: readonly string[]): ToolResult => {
  const { values, operands } = flags(args, ['-n'])
  const raw = values.get('-n') ?? operands.find((o) => /^\d+$/.test(o)) ?? '10'
  const n = Number(raw)
  if (!Number.isInteger(n) || n < 0) return fail(`head: invalid number of lines: '${raw}'`)
  return ok(lines.slice(0, n))
}

export const tail = (lines: readonly string[], args: readonly string[]): ToolResult => {
  const { values } = flags(args, ['-n'])
  const raw = values.get('-n') ?? '10'
  const n = Number(raw.replace(/^\+/, ''))
  if (!Number.isInteger(n) || n < 0) return fail(`tail: invalid number of lines: '${raw}'`)
  return ok(n === 0 ? [] : lines.slice(-n))
}

export const wc = (lines: readonly string[], args: readonly string[]): ToolResult => {
  const { set } = flags(args)
  const count = String(lines.length)
  // -l: solo líneas (lo que usa el juego); sin bandera, imita "líneas palabras bytes".
  if (set.has('-l') || set.size === 0) return ok([set.has('-l') ? count : `  ${count}`])
  return ok([count])
}

export const sort = (lines: readonly string[], args: readonly string[]): ToolResult => {
  const { set } = flags(args)
  const sorted = [...lines].sort((a, b) =>
    set.has('-n') ? Number.parseFloat(a) - Number.parseFloat(b) || a.localeCompare(b) : a.localeCompare(b),
  )
  if (set.has('-r')) sorted.reverse()
  return ok(sorted)
}

export const uniq = (lines: readonly string[], args: readonly string[]): ToolResult => {
  const { set } = flags(args)
  const out: string[] = []
  let prev: string | null = null
  let n = 0
  for (const line of lines) {
    if (line === prev) {
      n += 1
      continue
    }
    if (prev !== null) out.push(set.has('-c') ? `${String(n).padStart(7)} ${prev}` : prev)
    prev = line
    n = 1
  }
  if (prev !== null) out.push(set.has('-c') ? `${String(n).padStart(7)} ${prev}` : prev)
  return ok(out)
}

export function grep(lines: readonly string[], args: readonly string[]): ToolResult {
  const { set, operands } = flags(args)
  const [pattern] = operands
  if (pattern === undefined) return fail('usage: grep [-icvE] PATTERN [FILE...]', 2)
  let regex: RegExp
  try {
    regex = new RegExp(
      set.has('-E') ? pattern : pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
      set.has('-i') ? 'i' : '',
    )
  } catch {
    return fail('grep: invalid pattern', 2)
  }
  const matched = lines.filter((line) => regex.test(line) !== set.has('-v'))
  if (set.has('-c')) return { lines: [String(matched.length)], exit: matched.length > 0 ? 0 : 1 }
  return { lines: matched, exit: matched.length > 0 ? 0 : 1 }
}

export function cut(lines: readonly string[], args: readonly string[]): ToolResult {
  const { values } = flags(args, ['-d', '-f'])
  const delim = values.get('-d') ?? '\t'
  const fieldSpec = values.get('-f')
  if (fieldSpec === undefined) return fail('cut: you must specify a list of bytes, characters, or fields', 1)
  const fields = fieldSpec.split(',').map((n) => Number(n))
  if (fields.some((n) => !Number.isInteger(n) || n < 1)) return fail(`cut: invalid field value`, 1)
  return ok(
    lines.map((line) => {
      const parts = line.split(delim)
      // Sin el delimitador, cut imprime la línea entera.
      if (parts.length === 1) return line
      return fields.map((f) => parts[f - 1] ?? '').join(delim)
    }),
  )
}

/** awk '{print $N}' (solo impresión de campos, separados por espacios). `$0` es la línea entera. */
export function awk(lines: readonly string[], args: readonly string[]): ToolResult {
  const { values, operands } = flags(args, ['-F'])
  const program = operands.join(' ')
  const sep = values.get('-F')
  const match = /^\{\s*print\s+(.+?)\s*\}$/.exec(program)
  if (!match) return fail("awk: the game supports only awk '{print $N}'", 2)
  const specs = (match[1] ?? '').split(',').map((s) => s.trim())
  return ok(
    lines.map((line) => {
      const fields = sep ? line.split(sep) : line.trim().split(/\s+/)
      return specs
        .map((spec) => {
          if (spec === '$0') return line
          const n = /^\$(\d+)$/.exec(spec)
          if (n) return fields[Number(n[1]) - 1] ?? ''
          return spec.replace(/^"(.*)"$/, '$1')
        })
        .join(' ')
    }),
  )
}

export type TextTool = 'head' | 'tail' | 'wc' | 'sort' | 'uniq' | 'grep' | 'cut' | 'awk'
export const TEXT_TOOLS: readonly TextTool[] = ['head', 'tail', 'wc', 'sort', 'uniq', 'grep', 'cut', 'awk']
export const isTextTool = (name: string): name is TextTool => (TEXT_TOOLS as readonly string[]).includes(name)

/** Banderas de cada herramienta que toman el argumento siguiente (`-n 3`, `-d :`, `-F ,`). */
const VALUE_FLAGS: Readonly<Record<TextTool, readonly string[]>> = {
  head: ['-n'],
  tail: ['-n'],
  wc: [],
  sort: [],
  uniq: [],
  grep: [],
  cut: ['-d', '-f'],
  awk: ['-F'],
}

/**
 * Separa los archivos de una herramienta usada como primer comando (`grep 'Failed password'
 * /var/log/auth.log`, `tail -n 3 access.log`): el patrón de grep y el programa de awk se quedan en los
 * argumentos; el resto de operandos son archivos. `follow` = tail -f.
 */
export function fileOperands(
  name: string,
  args: readonly string[],
): { readonly args: readonly string[]; readonly files: readonly string[]; readonly follow: boolean } {
  if (!isTextTool(name)) return { args, files: [], follow: false }
  const valueFlags = VALUE_FLAGS[name]
  const kept: string[] = []
  const files: string[] = []
  let follow = false
  // grep y awk: el primer operando es el patrón o el programa.
  let needsFirst = name === 'grep' || name === 'awk'
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i] ?? ''
    if (arg.startsWith('-') && arg.length > 1) {
      if (name === 'tail' && (arg === '-f' || arg === '-F' || arg === '--follow')) {
        follow = true
        continue
      }
      kept.push(arg)
      // -n 3 (el valor va aparte) se queda junto a su bandera.
      if (valueFlags.includes(arg) && i + 1 < args.length) kept.push(args[(i += 1)] ?? '')
      continue
    }
    if (needsFirst) {
      kept.push(arg)
      needsFirst = false
    } else files.push(arg)
  }
  return { args: kept, files, follow }
}

/** Aplica una herramienta de texto a las líneas de entrada; null si el comando no es una. */
export function applyTextTool(name: string, lines: readonly string[], args: readonly string[]): ToolResult | null {
  if (!isTextTool(name)) return null
  switch (name) {
    case 'head':
      return head(lines, args)
    case 'tail':
      return tail(lines, args)
    case 'wc':
      return wc(lines, args)
    case 'sort':
      return sort(lines, args)
    case 'uniq':
      return uniq(lines, args)
    case 'grep':
      return grep(lines, args)
    case 'cut':
      return cut(lines, args)
    case 'awk':
      return awk(lines, args)
  }
}
