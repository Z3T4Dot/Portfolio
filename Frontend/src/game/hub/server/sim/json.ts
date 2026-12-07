// Contrato de la ronda 5 §4.2: el cuerpo que escribe el jugador se LEE, nunca se ejecuta. Un lector de
// JSON propio (descenso recursivo, sin eval ni JSON.parse) para tener los mensajes de error de Node 18
// siempre iguales en cualquier navegador ("Unexpected token } in JSON at position 27").

export type JsonValue = null | boolean | number | string | readonly JsonValue[] | { readonly [key: string]: JsonValue }

export type JsonResult =
  { readonly ok: true; readonly value: JsonValue } | { readonly ok: false; readonly error: string }

/** Tope de anidación: un cuerpo raro no puede agotar la pila. */
const MAX_DEPTH = 32

class JsonError extends Error {}

export function readJson(text: string): JsonResult {
  let i = 0
  const fail = (): never => {
    if (i >= text.length) throw new JsonError('Unexpected end of JSON input')
    throw new JsonError(`Unexpected token ${text[i] ?? ''} in JSON at position ${String(i)}`)
  }
  const space = () => {
    while (i < text.length && ' \t\n\r'.includes(text[i] ?? '')) i += 1
  }
  const literal = (word: string, value: JsonValue): JsonValue => {
    for (const char of word) {
      if (text[i] !== char) fail()
      i += 1
    }
    return value
  }
  const string = (): string => {
    i += 1 // la comilla
    let out = ''
    while (i < text.length) {
      const char = text[i] ?? ''
      if (char === '"') {
        i += 1
        return out
      }
      if (char === '\\') {
        const next = text[i + 1] ?? ''
        const simple: Record<string, string> = {
          '"': '"',
          '\\': '\\',
          '/': '/',
          b: '\b',
          f: '\f',
          n: '\n',
          r: '\r',
          t: '\t',
        }
        if (next in simple) {
          out += simple[next] ?? ''
          i += 2
          continue
        }
        if (next === 'u' && /^[0-9a-fA-F]{4}$/.test(text.slice(i + 2, i + 6))) {
          out += String.fromCharCode(parseInt(text.slice(i + 2, i + 6), 16))
          i += 6
          continue
        }
        i += 1
        fail()
      }
      if (char < ' ') fail()
      out += char
      i += 1
    }
    return fail()
  }
  const number = (): number => {
    const match = /^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/.exec(text.slice(i))
    if (!match) fail()
    const raw = match?.[0] ?? ''
    i += raw.length
    return Number(raw)
  }
  const value = (depth: number): JsonValue => {
    if (depth > MAX_DEPTH) throw new JsonError('Maximum nesting depth exceeded')
    space()
    const char = text[i]
    if (char === '{') {
      i += 1
      const out: Record<string, JsonValue> = {}
      space()
      if (text[i] === '}') {
        i += 1
        return out
      }
      for (;;) {
        space()
        if (text[i] !== '"') fail()
        const key = string()
        space()
        if (text[i] !== ':') fail()
        i += 1
        out[key] = value(depth + 1)
        space()
        if (text[i] === ',') {
          i += 1
          continue
        }
        if (text[i] === '}') {
          i += 1
          return out
        }
        fail()
      }
    }
    if (char === '[') {
      i += 1
      const out: JsonValue[] = []
      space()
      if (text[i] === ']') {
        i += 1
        return out
      }
      for (;;) {
        out.push(value(depth + 1))
        space()
        if (text[i] === ',') {
          i += 1
          continue
        }
        if (text[i] === ']') {
          i += 1
          return out
        }
        fail()
      }
    }
    if (char === '"') return string()
    if (char === 't') return literal('true', true)
    if (char === 'f') return literal('false', false)
    if (char === 'n') return literal('null', null)
    if (char === '-' || (char !== undefined && char >= '0' && char <= '9')) return number()
    return fail()
  }
  try {
    const result = value(0)
    space()
    if (i < text.length) fail()
    return { ok: true, value: result }
  } catch (error) {
    if (error instanceof JsonError) return { ok: false, error: error.message }
    throw error
  }
}

/** JSON compacto de un valor leído (para las respuestas de la API). */
export function writeJson(value: JsonValue): string {
  if (value === null) return 'null'
  if (typeof value === 'string') return `"${value.replace(/["\\]/g, (c) => `\\${c}`).replace(/\n/g, '\\n')}"`
  if (typeof value === 'number' || typeof value === 'boolean') return String(value)
  if (Array.isArray(value)) return `[${value.map(writeJson).join(',')}]`
  const record = value as Readonly<Record<string, JsonValue>>
  return `{${Object.entries(record)
    .map(([key, item]) => `${writeJson(key)}:${writeJson(item)}`)
    .join(',')}}`
}

export const isRecord = (value: JsonValue): value is Readonly<Record<string, JsonValue>> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
