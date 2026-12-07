// Blueprint 09 §4.3 (SVG para lo que es dibujo) y dirección del hub (2026-10-19): el pixel art de la sala
// se escribe como filas de texto, un carácter por píxel, y se dibuja con <rect>. Cada tramo horizontal de
// una misma tinta es un solo rect, y el mismo tramo en filas seguidas se funde en uno más alto: menos
// nodos en el HTML prerenderizado. Las tintas son nombres; el color lo pone el CSS con los tokens --cx-*.
export type Ink =
  | 'night'
  | 'wall'
  | 'deep'
  | 'prussian'
  | 'cobalt'
  | 'sky'
  | 'mist'
  | 'white'
  | 'lamp'
  | 'lampSoft'
  | 'ok'
  | 'threat'
  | 'skin'
  | 'skinShade'
  | 'hair'

/** Un carácter por tinta. El punto es transparente. */
export const PALETTE: Readonly<Record<string, Ink>> = {
  n: 'night',
  w: 'wall',
  d: 'deep',
  p: 'prussian',
  c: 'cobalt',
  k: 'sky',
  m: 'mist',
  W: 'white',
  l: 'lamp',
  L: 'lampSoft',
  o: 'ok',
  t: 'threat',
  s: 'skin',
  S: 'skinShade',
  h: 'hair',
}

/** Un rectángulo del dibujo, en píxeles de la ilustración. */
export interface Px {
  readonly x: number
  readonly y: number
  readonly w: number
  readonly h: number
  readonly ink: Ink
}

export const rect = (x: number, y: number, w: number, h: number, ink: Ink): Px => ({ x, y, w, h, ink })

/** Tramo en construcción: crece hacia abajo mientras las filas lo repitan. */
interface Run {
  x: number
  y: number
  w: number
  h: number
  ink: Ink
}

/** Filas de texto → rects, con la esquina superior izquierda en (x, y). `scale` agranda cada píxel. */
export function sprite(rows: readonly string[], x: number, y: number, scale = 1): Px[] {
  const width = rows[0]?.length ?? 0
  if (rows.some((row) => row.length !== width)) throw new Error('Un sprite tiene filas de distinto ancho')
  const out: Run[] = []
  // Tramos de la fila anterior, por columna, ancho y tinta: si la fila siguiente repite uno, crece.
  let above = new Map<string, Run>()
  rows.forEach((row, r) => {
    const here = new Map<string, Run>()
    for (let c = 0; c < row.length;) {
      const char = row.charAt(c)
      let end = c + 1
      while (row.charAt(end) === char) end++
      if (char !== '.') {
        const ink = PALETTE[char]
        if (!ink) throw new Error(`Tinta desconocida en un sprite: "${char}"`)
        const key = `${String(c)}:${String(end - c)}:${char}`
        const run = above.get(key) ?? { x: x + c * scale, y: y + r * scale, w: (end - c) * scale, h: 0, ink }
        if (run.h === 0) out.push(run)
        run.h += scale
        here.set(key, run)
      }
      c = end
    }
    above = here
  })
  return out
}

/** Glifos de 3×5: dígitos, dos puntos, espacio y las letras del marcador de puntos (PTS). */
const GLYPHS: Readonly<Record<string, readonly string[]>> = {
  '0': ['###', '#.#', '#.#', '#.#', '###'],
  '1': ['.#.', '##.', '.#.', '.#.', '###'],
  '2': ['###', '..#', '###', '#..', '###'],
  '3': ['###', '..#', '.##', '..#', '###'],
  '4': ['#.#', '#.#', '###', '..#', '..#'],
  '5': ['###', '#..', '###', '..#', '###'],
  '6': ['###', '#..', '###', '#.#', '###'],
  '7': ['###', '..#', '.#.', '.#.', '.#.'],
  '8': ['###', '#.#', '###', '#.#', '###'],
  '9': ['###', '#.#', '###', '..#', '###'],
  ':': ['.', '#', '.', '#', '.'],
  ' ': ['...', '...', '...', '...', '...'],
  P: ['##.', '#.#', '##.', '#..', '#..'],
  T: ['###', '.#.', '.#.', '.#.', '.#.'],
  S: ['.##', '#..', '.#.', '..#', '##.'],
}

/** Texto en pixel art (los glifos de arriba), con un píxel (escalado) entre caracteres. */
export function digits(text: string, x: number, y: number, ink: Ink, scale = 1): Px[] {
  const char = Object.keys(PALETTE).find((key) => PALETTE[key] === ink) ?? '.'
  const out: Px[] = []
  let left = x
  for (const glyph of text) {
    const rows = GLYPHS[glyph]
    if (!rows) throw new Error(`Sin glifo para "${glyph}"`)
    out.push(
      ...sprite(
        rows.map((row) => row.replaceAll('#', char)),
        left,
        y,
        scale,
      ),
    )
    left += ((rows[0]?.length ?? 0) + 1) * scale
  }
  return out
}
