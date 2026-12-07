// Blueprint 09 y 03 (tokens): el CSS del instalador solo usa tokens (sin hex) y, por la CSP estricta, ni
// URIs data: ni recursos externos.
import { describe, expect, it } from 'vitest'

// Vitest no entrega el texto de un CSS Module (ni con ?raw) y el proyecto no trae @types/node: el fs de
// Node se pide al runtime (Node ≥ 20.16), con el único tipo que hace falta (como en scene.test.ts).
interface NodeProcess {
  getBuiltinModule(id: 'node:fs'): { readFileSync(path: URL, encoding: 'utf8'): string }
}
const { process } = globalThis as unknown as { process: NodeProcess }
const css = process
  .getBuiltinModule('node:fs')
  .readFileSync(new URL('../OsInstaller.module.css', import.meta.url), 'utf8')

describe('instalador del SO: estilos', () => {
  it('sin hex: solo tokens', () => {
    expect(css).not.toMatch(/#[0-9a-f]{3,8}\b/i)
  })

  it('sin URIs data: ni url() (CSP)', () => {
    expect(css).not.toMatch(/data:/i)
    expect(css).not.toMatch(/url\(/i)
  })

  it('respeta "reducir movimiento"', () => {
    expect(css).toContain('@media (prefers-reduced-motion: reduce)')
  })
})
