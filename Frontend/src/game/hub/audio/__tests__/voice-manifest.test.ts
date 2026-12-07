// Dirección del hub de 2026-10-19: los susurros del PJ son clips pre-renderizados (public/voice/). Este
// test falla si el manifiesto quedó viejo: una línea o un idioma de speech.ts sin clip, un clip que dice
// otro texto (huella distinta), un archivo que falta, que no coincide con la huella de su nombre o que
// sobra. Arreglo: regenerar con `node scripts/voice/generate.mjs` (ver scripts/voice/README.md).
import { describe, expect, it } from 'vitest'
import { tr, type Locale } from '../../../core/types'
import { SPEECH } from '../../speech'
import { textHash } from '../clip-key'
import { VOICE_CLIPS, VOICE_DETAILS } from '../voice-manifest'

// El proyecto no trae @types/node: el fs y el crypto de Node se piden al runtime (Node ≥ 20.16), con
// los únicos tipos que hacen falta (como en scene.test.ts).
interface NodeProcess {
  getBuiltinModule(id: 'node:fs'): {
    readdirSync(path: URL): string[]
    readFileSync(path: URL): Uint8Array
    existsSync(path: URL): boolean
  }
  getBuiltinModule(id: 'node:crypto'): {
    createHash(algorithm: 'sha256'): { update(data: Uint8Array): { digest(encoding: 'hex'): string } }
  }
}
const { process } = globalThis as unknown as { process: NodeProcess }
const fs = process.getBuiltinModule('node:fs')
const crypto = process.getBuiltinModule('node:crypto')
const PUBLIC = new URL('../../../../../public/voice/', import.meta.url)

const LOCALES: readonly Locale[] = ['es', 'en']
/** Tope por clip: ~10 s a 48 kbps. Una línea más larga se parte o se acorta. */
const MAX_CLIP_BYTES = 64 * 1024
const REGENERATE = 'regenerar con `node scripts/voice/generate.mjs` (scripts/voice/README.md)'

describe('textHash', () => {
  it('FNV-1a de 32 bits, en hex, sobre el texto en NFC', () => {
    expect(textHash('')).toBe('811c9dc5')
    expect(textHash('a')).toBe('e40c292c')
    expect(textHash('é')).toBe(textHash('é'))
    expect(textHash(SPEECH['pc-os'].es)).not.toBe(textHash(SPEECH['pc-os'].en))
  })
})

describe('manifiesto de voz', () => {
  it('cada línea de speech.ts tiene su clip en cada idioma y el clip dice el texto actual', () => {
    const stale: string[] = []
    for (const [line, text] of Object.entries(SPEECH)) {
      for (const locale of LOCALES) {
        const clip = VOICE_CLIPS[line]?.[locale]
        if (!clip) stale.push(`${line}.${locale}: sin clip`)
        else if (clip.textHash !== textHash(tr(text, locale))) stale.push(`${line}.${locale}: el texto cambió`)
      }
    }
    expect(stale, REGENERATE).toEqual([])
  })

  it('no quedan clips de líneas que ya no existen', () => {
    expect(Object.keys(VOICE_CLIPS).sort(), REGENERATE).toEqual(Object.keys(SPEECH).sort())
    for (const locales of Object.values(VOICE_CLIPS)) expect(Object.keys(locales).sort()).toEqual(['en', 'es'])
  })

  it('cada archivo existe, se llama <línea>.<idioma>.<sha256:10>.mp3 con la huella de su contenido y no es enorme', () => {
    for (const [line, locales] of Object.entries(VOICE_CLIPS)) {
      for (const [locale, clip] of Object.entries(locales)) {
        const url = new URL(clip.file, PUBLIC)
        expect(fs.existsSync(url), `${clip.file} no está en public/voice/: ${REGENERATE}`).toBe(true)
        const bytes = fs.readFileSync(url)
        const hash = crypto.createHash('sha256').update(bytes).digest('hex').slice(0, 10)
        expect(clip.file).toBe(`${line}.${locale}.${hash}.mp3`)
        expect(bytes.length).toBeLessThanOrEqual(MAX_CLIP_BYTES)
        // MP3: cabecera ID3 o sincronismo de cuadro MPEG (11 bits en 1).
        const sync = bytes[0] === 0xff && ((bytes[1] ?? 0) & 0xe0) === 0xe0
        const id3 = bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33
        expect(sync || id3, `${clip.file} no parece un MP3`).toBe(true)
      }
    }
  })

  it('en public/voice/ solo están los clips del manifiesto (y los créditos)', () => {
    const files = Object.values(VOICE_CLIPS).flatMap((locales) => Object.values(locales).map((clip) => clip.file))
    expect(fs.readdirSync(PUBLIC).sort()).toEqual(['CREDITS.txt', ...files].sort())
  })

  it('el detalle (fuera del bundle) coincide con lo que usa el motor', () => {
    for (const [line, locales] of Object.entries(VOICE_CLIPS)) {
      for (const [locale, clip] of Object.entries(locales)) {
        expect(VOICE_DETAILS[line]?.[locale]).toMatchObject(clip)
      }
    }
  })
})
