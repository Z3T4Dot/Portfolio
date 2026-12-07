// Blueprint 03 §Color ("los componentes nunca usan hex; solo tokens") y 11 §8 (la CSP no permite data:
// ni recursos externos): los estilos de la feature solo usan tokens.
import { describe, expect, it } from 'vitest'

// Vitest no entrega el texto de un CSS Module y el proyecto no trae @types/node: el fs de Node se pide
// al runtime, con el único tipo que hace falta (como en game/hub/os/__tests__/styles.test.ts).
interface NodeProcess {
  getBuiltinModule(id: 'node:fs'): { readFileSync(path: URL, encoding: 'utf8'): string }
}
const { process } = globalThis as unknown as { process: NodeProcess }
const read = (file: string) =>
  process.getBuiltinModule('node:fs').readFileSync(new URL(`../${file}`, import.meta.url), 'utf8')

const FILES = ['AdrPage.module.css', 'ArchitecturePage.module.css', 'AdrStatusTag.module.css']

describe('estilos de la página de arquitectura y de los ADRs', () => {
  it.each(FILES)('%s: sin hex, sin data: ni url()', (file) => {
    const css = read(file)
    expect(css).not.toMatch(/#[0-9a-f]{3,8}\b/i)
    expect(css).not.toMatch(/data:|url\(/i)
  })
})
