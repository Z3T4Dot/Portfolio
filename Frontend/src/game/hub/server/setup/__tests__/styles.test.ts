// Blueprint 09 y 03 (tokens): el CSS del instalador de srv-01 solo usa tokens (sin hex) y, por la CSP
// estricta, ni URIs data: ni recursos externos; lo que parpadea se detiene con "reducir movimiento".
import { describe, expect, it } from 'vitest'

// Vitest no entrega el texto de un CSS Module (ni con ?raw) y el proyecto no trae @types/node: el fs de
// Node se pide al runtime (Node ≥ 20.16), con el único tipo que hace falta (como en os/__tests__).
interface NodeProcess {
  getBuiltinModule(id: 'node:fs'): { readFileSync(path: URL, encoding: 'utf8'): string }
}
const { process } = globalThis as unknown as { process: NodeProcess }
/** El CSS sin comentarios (las notas de contraste citan los hex de la paleta, y eso no es CSS). */
const read = (file: string) =>
  process
    .getBuiltinModule('node:fs')
    .readFileSync(new URL(file, import.meta.url), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')

const FILES = ['../ServerInstaller.module.css', '../../ServerApp.module.css']

describe('instalador de srv-01: estilos', () => {
  it.each(FILES)('%s: sin hex, solo tokens', (file) => {
    expect(read(file)).not.toMatch(/#[0-9a-f]{3,8}\b/i)
  })

  it.each(FILES)('%s: sin URIs data: ni url() (CSP)', (file) => {
    const css = read(file)
    expect(css).not.toMatch(/data:/i)
    expect(css).not.toMatch(/url\(/i)
  })

  it('el cursor que parpadea se detiene con "reducir movimiento"', () => {
    const css = read('../ServerInstaller.module.css')
    expect(css).toContain('animation: cursor-blink')
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\) \{\s*\.cursor \{\s*animation: none;/)
  })
})
