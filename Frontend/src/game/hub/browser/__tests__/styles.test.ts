// Blueprint 09 y 03 (tokens) con la CSP estricta: el CSS del navegador, de la guía y del mapa de red
// solo usa tokens (sin hex), sin URIs data: ni recursos externos, y respeta "reducir movimiento" donde
// algo se mueve.
import { describe, expect, it } from 'vitest'

// Vitest no entrega el texto de un CSS Module y el proyecto no trae @types/node: el fs de Node se pide
// al runtime (Node ≥ 20.16), con el único tipo que hace falta (como en os/__tests__/styles.test.ts).
interface NodeProcess {
  getBuiltinModule(id: 'node:fs'): { readFileSync(path: URL, encoding: 'utf8'): string }
}
const { process } = globalThis as unknown as { process: NodeProcess }
const read = (path: string) => process.getBuiltinModule('node:fs').readFileSync(new URL(path, import.meta.url), 'utf8')

const SHEETS = {
  browser: read('../BrowserApp.module.css'),
  guide: read('../guide/Guide.module.css'),
  network: read('../../apps/NetworkApp.module.css'),
}

describe('estilos del navegador, la guía y el mapa de red', () => {
  it.each(Object.entries(SHEETS))('%s: sin hex, sin data: ni url()', (_, css) => {
    expect(css).not.toMatch(/#[0-9a-f]{3,8}\b/i)
    expect(css).not.toMatch(/data:/i)
    expect(css).not.toMatch(/url\(/i)
  })

  it('lo que se anima se detiene con "reducir movimiento"', () => {
    expect(SHEETS.browser).toContain('@media (prefers-reduced-motion: reduce)')
    expect(SHEETS.network).toContain('@media (prefers-reduced-motion: reduce)')
    expect(SHEETS.guide).not.toMatch(/animation|transition/)
  })
})
