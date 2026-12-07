// Blueprint 09 §4.2 (G5): RNG con semilla, mulberry32 (dominio público). Puro: recibe el estado y
// devuelve el valor en [0, 1) y el estado siguiente, así una semilla repite la misma secuencia.
export function rngNext(s: number): readonly [value: number, next: number] {
  const next = (s + 0x6d2b79f5) | 0
  let t = Math.imul(next ^ (next >>> 15), 1 | next)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return [((t ^ (t >>> 14)) >>> 0) / 4294967296, next]
}

/** Entero en [0, max) y el estado siguiente. */
export function rngInt(s: number, max: number): readonly [value: number, next: number] {
  const [value, next] = rngNext(s)
  return [Math.floor(value * max), next]
}
