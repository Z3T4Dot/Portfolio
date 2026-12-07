// Contrato de la ronda 5 §4.1: el intérprete de línea de ambas consolas. Puro, sin DOM. Tokeniza con
// comillas (simples y dobles), separa por tuberías `|`, y reconoce `sudo` al principio. No ejecuta
// nada: devuelve la estructura para que el despachador (commands.ts) la interprete sobre la simulación.
// Mantiene las comillas fuera del token (como bash) y respeta el escape `\` fuera de comillas simples.

export interface Token {
  /** El texto ya sin comillas. */
  readonly value: string
  /** ¿Venía entre comillas? (un argumento vacío "" cuenta como presente). */
  readonly quoted: boolean
}

export type TokenizeResult =
  { readonly ok: true; readonly tokens: readonly Token[] } | { readonly ok: false; readonly error: string }

/** Parte una línea en palabras respetando comillas. Error si una comilla queda abierta. */
export function tokenize(input: string): TokenizeResult {
  const tokens: Token[] = []
  let value = ''
  let has = false
  let quoted = false
  let quote: '"' | "'" | null = null
  const push = () => {
    if (has) tokens.push({ value, quoted })
    value = ''
    has = false
    quoted = false
  }
  for (let i = 0; i < input.length; i += 1) {
    const char = input[i] ?? ''
    if (quote) {
      if (char === quote) {
        quote = null
        continue
      }
      if (quote === '"' && char === '\\' && '"\\$`'.includes(input[i + 1] ?? '')) {
        value += input[i + 1] ?? ''
        i += 1
        continue
      }
      value += char
      has = true
      continue
    }
    if (char === '"' || char === "'") {
      quote = char
      has = true
      quoted = true
      continue
    }
    if (char === '\\') {
      value += input[i + 1] ?? ''
      has = true
      i += 1
      continue
    }
    if (char === ' ' || char === '\t') {
      push()
      continue
    }
    value += char
    has = true
  }
  if (quote) return { ok: false, error: `unexpected EOF while looking for matching \`${quote}'` }
  push()
  return { ok: true, tokens }
}

export interface Command {
  /** `sudo` al principio (solo srv-01 lo usa; en el PC es innecesario). */
  readonly sudo: boolean
  readonly name: string
  readonly args: readonly string[]
  /** Argumentos con la marca de comilla (para `curl -d` que distingue "" de ausente). */
  readonly tokens: readonly Token[]
}

export interface Pipeline {
  readonly stages: readonly Command[]
}

export type ParseResult =
  { readonly ok: true; readonly pipeline: Pipeline } | { readonly ok: false; readonly error: string }

/** Divide los tokens en etapas por `|` y arma cada comando (quita `sudo` inicial). */
export function parseLine(input: string): ParseResult {
  const result = tokenize(input)
  if (!result.ok) return result
  const stages: Command[] = []
  let current: Token[] = []
  const flush = (): string | null => {
    if (current.length === 0)
      return stages.length === 0 && input.trim() === '' ? null : 'syntax error near unexpected token `|`'
    let tokens = current
    let sudo = false
    if (tokens[0]?.value === 'sudo' && !tokens[0].quoted) {
      sudo = true
      tokens = tokens.slice(1)
    }
    const [head, ...rest] = tokens
    if (!head) return 'syntax error near unexpected token `|`'
    stages.push({ sudo, name: head.value, args: rest.map((token) => token.value), tokens: rest })
    current = []
    return null
  }
  for (const token of result.tokens) {
    if (token.value === '|' && !token.quoted) {
      const error = flush()
      if (error) return { ok: false, error }
    } else {
      current.push(token)
    }
  }
  if (current.length > 0) {
    const error = flush()
    if (error) return { ok: false, error }
  }
  return { ok: true, pipeline: { stages } }
}
