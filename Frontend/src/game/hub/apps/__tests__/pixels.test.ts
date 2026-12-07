// Iconos en pixel art (pixels.ts): todos de 16×16 y solo con tonos conocidos.
import { describe, expect, it } from 'vitest'
import { ART, artPaths, GRID, pixelPaths, type ArtId } from '../pixels'

describe('pixels', () => {
  it.each(Object.keys(ART) as ArtId[])('%s es una rejilla de 16×16 con tonos conocidos', (id) => {
    const rows = ART[id]
    expect(rows).toHaveLength(GRID)
    for (const row of rows) {
      expect(row).toHaveLength(GRID)
      expect(row).toMatch(/^[.a-e]+$/)
    }
    expect(artPaths(id).length).toBeGreaterThan(0)
  })

  it('une los píxeles contiguos del mismo tono en un tramo', () => {
    expect(pixelPaths(['.aab', 'a...'])).toEqual([
      { tone: 'ink', d: 'M1 0h2v1h-2zM0 1h1v1h-1z' },
      { tone: 'lamp', d: 'M3 0h1v1h-1z' },
    ])
  })
})
