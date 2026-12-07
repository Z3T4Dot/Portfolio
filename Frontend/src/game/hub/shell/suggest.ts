// Contrato de la ronda 5 §4.1: "¿quisiste decir…?" cuando un comando no existe (como command-not-found
// de Ubuntu). Puro. Viene de la terminal de antes: distancia de edición con transposición de vecinos (OSA),
// así "strat" está a 1 de "start".

/** Distancia de edición con transposición de vecinos (OSA). */
export function distance(a: string, b: string): number {
  const width = b.length + 1
  const d = new Array<number>((a.length + 1) * width).fill(0)
  const at = (i: number, j: number): number => d[i * width + j] ?? 0
  for (let i = 0; i <= a.length; i++) d[i * width] = i
  for (let j = 0; j <= b.length; j++) d[j] = j
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      let value = Math.min(at(i - 1, j) + 1, at(i, j - 1) + 1, at(i - 1, j - 1) + cost)
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        value = Math.min(value, at(i - 2, j - 2) + 1)
      }
      d[i * width + j] = value
    }
  }
  return at(a.length, b.length)
}

/** El comando más cercano a distancia ≤ 2 (y menor que el largo de lo escrito: "x" no sugiere "ls"). */
export function nearest(word: string, names: readonly string[]): string | null {
  const folded = word.toLowerCase()
  let best: string | null = null
  let bestDistance = 3
  for (const candidate of names) {
    const d = distance(folded, candidate)
    if (d > 0 && d < bestDistance && d < folded.length) {
      best = candidate
      bestDistance = d
    }
  }
  return best
}
