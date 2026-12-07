// Dirección del hub de 2026-10-19 ("la voz del PJ es genérica: una lo más humana posible"): genera los
// susurros del PJ como clips estáticos con un TTS neuronal abierto (Kokoro-82M, Apache-2.0) y los deja
// en public/voice/ con su manifiesto en src/game/hub/audio/voice-manifest.ts. Ver scripts/voice/README.md.
//
// - Una sola fuente del texto: las líneas salen de src/game/hub/speech.ts (Node ≥ 22.18 lo carga con
//   type stripping: solo tiene imports de tipos). Aquí solo hay cómo pronunciarlas (SAY_AS).
// - Solo rinde lo que cambió: texto (huella de clip-key.ts), voz, velocidad, parámetros o render.py
//   (huella `render`), o un archivo que falta. `--force` rinde todo; `--only pc-os.es,wifi` elige;
//   `--wav` deja también la voz cruda y el clip en WAV en la carpeta de trabajo (para escuchar).
// - El render (TTS, susurro, EQ, loudness, MP3) es Python (render.py), en un entorno aparte: VOICE_PYTHON
//   y VOICE_MODELS (o --python y --models). `--check` no necesita Python: falla si hay algo viejo.
// - Nombres con la huella del contenido (`pc-os.es.<sha256:10>.mp3`): se pueden cachear para siempre.
//   Los clips que ya no están en el manifiesto se borran.
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'
import * as prettier from 'prettier'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
const RENDER = path.join(root, 'scripts', 'voice', 'render.py')
const PUBLIC = path.join(root, 'public', 'voice')
const MANIFEST = path.join(root, 'src', 'game', 'hub', 'audio', 'voice-manifest.ts')

const { SPEECH } = await import(pathToFileURL(path.join(root, 'src', 'game', 'hub', 'speech.ts')).href)
const { textHash } = await import(pathToFileURL(path.join(root, 'src', 'game', 'hub', 'audio', 'clip-key.ts')).href)

/** Modelo, para el manifiesto y los créditos. */
const MODEL = 'Kokoro-82M v1.0 (ONNX de kokoro-onnx, model-files-v1.0)'

/**
 * La voz del PJ por idioma: nombre de voices-v1.0.bin, mezcla de estilos ("em_alex:0.7,am_michael:0.3")
 * o timbre/prosodia ("em_alex/am_fenrir": el timbre de Alex con la prosodia de un nativo en inglés; ver
 * render.py). Las dos comparten el timbre de em_alex para que sea la misma persona en los dos idiomas.
 * `--voice-es`, `--voice-en`, `--speed-es`, `--speed-en` las pisan para probar otras.
 */
const VOICES = {
  es: { voice: 'em_alex', lang: 'es', speed: 0.9 },
  en: { voice: 'em_alex/am_fenrir', lang: 'en-us', speed: 0.9 },
}

/**
 * Solo pronunciación (no cambia el texto que se muestra ni su huella): texto → cómo se le pasa al TTS.
 * - "wifi" en español latinoamericano se dice "uaifai"; espeak-ng lo leería "uifi".
 * - En español, Kokoro convierte algunos "…" en una vocal corta sin pausa ("red… la" sonaba "red e
 *   la"); con un punto hace la pausa y baja la entonación, que es lo que dice el "…". En inglés, "…" ya
 *   hace la pausa.
 */
const SAY_AS = {
  es: [
    ['wifi', 'uaifai'],
    ['…', '.'],
  ],
  en: [],
}

/** Parámetros de render.py que se pisan aquí (los demás, DEFAULTS de render.py). Entran en la huella. */
const PROCESSING = {}

const { values: args } = parseArgs({
  options: {
    python: { type: 'string', default: process.env.VOICE_PYTHON ?? 'python' },
    models: { type: 'string', default: process.env.VOICE_MODELS },
    force: { type: 'boolean', default: false },
    only: { type: 'string' },
    check: { type: 'boolean', default: false },
    keep: { type: 'boolean', default: false },
    wav: { type: 'boolean', default: false },
    'voice-es': { type: 'string' },
    'voice-en': { type: 'string' },
    'speed-es': { type: 'string' },
    'speed-en': { type: 'string' },
  },
})

for (const locale of /** @type {const} */ (['es', 'en'])) {
  const voice = args[`voice-${locale}`]
  const speed = args[`speed-${locale}`]
  if (voice) VOICES[locale].voice = voice
  if (speed) VOICES[locale].speed = Number(speed)
}

const sha256 = (data) => createHash('sha256').update(data).digest('hex')
const escapeRegExp = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** Una palabra se reemplaza entera (no dentro de otra); un signo, donde esté. */
function sayAs(text, locale) {
  let spoken = text
  for (const [from, to] of SAY_AS[locale]) {
    const before = /^\p{L}/u.test(from) ? '(?<!\\p{L})' : ''
    const after = /\p{L}$/u.test(from) ? '(?!\\p{L})' : ''
    spoken = spoken.replace(new RegExp(`${before}${escapeRegExp(from)}${after}`, 'giu'), to)
  }
  return spoken
}

/** Huella de cómo se rinde un idioma: render.py, la voz, la pronunciación y los parámetros. */
const renderScript = await readFile(RENDER)
const renderKey = (locale) =>
  sha256(
    Buffer.concat([renderScript, Buffer.from(JSON.stringify([VOICES[locale], SAY_AS[locale], PROCESSING]))]),
  ).slice(0, 10)

async function previousManifest() {
  if (!existsSync(MANIFEST)) return {}
  try {
    const module = await import(`${pathToFileURL(MANIFEST).href}?t=${String(Date.now())}`)
    return module.VOICE_DETAILS ?? {}
  } catch (error) {
    console.warn(`voice: no se pudo leer el manifiesto anterior (${String(error)}); se rinde todo`)
    return {}
  }
}

const previous = await previousManifest()
const only = new Set((args.only ?? '').split(',').filter(Boolean))
const chosen = (line, locale) => only.has(line) || only.has(`${line}.${locale}`)

/** Cada línea × idioma, con su estado. */
const entries = Object.entries(SPEECH).flatMap(([line, text]) =>
  Object.keys(VOICES).map((locale) => {
    const old = previous[line]?.[locale]
    const hash = textHash(text[locale])
    const key = renderKey(locale)
    const reasons = [
      ...(old ? [] : ['nuevo']),
      ...(old && old.textHash !== hash ? ['texto'] : []),
      ...(old && old.render !== key ? ['render'] : []),
      ...(old && !existsSync(path.join(PUBLIC, old.file)) ? ['archivo'] : []),
      ...(args.force || chosen(line, locale) ? ['pedido'] : []),
    ]
    return { line, locale, text: text[locale], hash, key, old, reasons }
  }),
)

const stale = entries.filter((entry) => entry.reasons.length > 0)

if (args.check) {
  for (const entry of stale) console.error(`voice: ${entry.line}.${entry.locale} viejo (${entry.reasons.join(', ')})`)
  if (stale.length > 0) process.exit(1)
  console.log(`voice: ${String(entries.length)} clips al día`)
  process.exit(0)
}

if (stale.length > 0) {
  if (!args.models) {
    console.error('voice: falta --models (o VOICE_MODELS): la carpeta con kokoro-v1.0.onnx y voices-v1.0.bin')
    process.exit(1)
  }
  await mkdir(PUBLIC, { recursive: true })
  const work = await mkdtemp(path.join(tmpdir(), 'portfolio-voice-'))
  const job = {
    models: path.resolve(args.models),
    out: work,
    processing: PROCESSING,
    clips: stale.map((entry) => ({
      id: `${entry.line}.${entry.locale}`,
      text: entry.text,
      say: sayAs(entry.text, entry.locale),
      ...VOICES[entry.locale],
      seed: parseInt(textHash(`${entry.line}.${entry.locale}:${entry.text}`), 16),
    })),
  }
  await writeFile(path.join(work, 'job.json'), JSON.stringify(job, null, 2))
  console.log(`voice: rindiendo ${String(stale.length)} clip(s) con ${args.python}…`)
  const renderArgs = ['-I', '-B', RENDER, path.join(work, 'job.json'), ...(args.wav ? ['--wav'] : [])]
  const result = spawnSync(args.python, renderArgs, {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'inherit'],
    maxBuffer: 16 * 1024 * 1024,
  })
  if (result.status !== 0) {
    console.error(`voice: render.py terminó con ${String(result.status ?? result.error)}`)
    process.exit(1)
  }
  const report = JSON.parse(result.stdout)
  // Lo que devolvió render.py, por id.
  const rendered = new Map(report.clips.map((clip) => [clip.id, clip]))
  for (const entry of stale) {
    const id = `${entry.line}.${entry.locale}`
    const clip = rendered.get(id)
    if (!clip) {
      console.error(`voice: render.py no devolvió ${id}`)
      process.exit(1)
    }
    const bytes = await readFile(path.join(work, `${id}.mp3`))
    const file = `${id}.${sha256(bytes).slice(0, 10)}.mp3`
    await writeFile(path.join(PUBLIC, file), bytes)
    entry.next = {
      file,
      textHash: entry.hash,
      render: entry.key,
      voice: VOICES[entry.locale].voice,
      speed: VOICES[entry.locale].speed,
      bytes: bytes.length,
      durationS: clip.durationS,
      lufs: clip.lufs,
      truePeakDbtp: clip.truePeakDbtp,
      hnrDb: clip.hnrDb,
    }
  }
  if (args.keep || args.wav) console.log(`voice: trabajo en ${work}`)
  else await rm(work, { recursive: true, force: true })
}

// Manifiesto: lo nuevo, o lo anterior si seguía al día. -------------------------------------------------
const details = {}
for (const entry of entries) {
  const next = entry.next ?? entry.old
  details[entry.line] ??= {}
  details[entry.line][entry.locale] = next
}

const clips = Object.fromEntries(
  Object.entries(details).map(([line, locales]) => [
    line,
    Object.fromEntries(
      Object.entries(locales).map(([locale, clip]) => [locale, { file: clip.file, textHash: clip.textHash }]),
    ),
  ]),
)

const source = `// Generado por scripts/voice/generate.mjs (ver scripts/voice/README.md). No editar a mano.
// Los susurros del PJ: por línea de speech.ts y por idioma, el clip de public/voice/ (con la huella de
// su contenido en el nombre) y la huella del texto que dice (clip-key.ts). El motor solo importa
// VOICE_CLIPS; VOICE_DETAILS (cómo se generó y sus medidas) queda fuera del bundle.
// Sin imports a propósito: el generador lo lee con Node.

export interface VoiceClip {
  /** Archivo en public/voice/ (servido en /voice/). */
  readonly file: string
  /** textHash() del texto que dice. */
  readonly textHash: string
}

export interface VoiceClipDetails extends VoiceClip {
  /** Huella de render.py, la voz y los parámetros con que se generó. */
  readonly render: string
  readonly voice: string
  readonly speed: number
  readonly bytes: number
  readonly durationS: number
  /** Loudness integrada (BS.1770) y pico verdadero del clip, antes del MP3. */
  readonly lufs: number
  readonly truePeakDbtp: number
  /** Relación armónico/ruido mediana en los tramos sonoros (voz baja: ~0–6 dB; voz normal: > 10). */
  readonly hnrDb: number
}

export const VOICE_MODEL = ${JSON.stringify(MODEL)}

export const VOICE_CLIPS: Readonly<Record<string, Readonly<Record<string, VoiceClip>>>> = ${JSON.stringify(clips)}

export const VOICE_DETAILS: Readonly<Record<string, Readonly<Record<string, VoiceClipDetails>>>> = ${JSON.stringify(details)}
`
const options = (await prettier.resolveConfig(MANIFEST)) ?? {}
await writeFile(MANIFEST, await prettier.format(source, { ...options, filepath: MANIFEST }))

// Los clips que ya no están en el manifiesto se borran. -------------------------------------------------
const keep = new Set(entries.map((entry) => (entry.next ?? entry.old).file))
for (const file of existsSync(PUBLIC) ? await readdir(PUBLIC) : []) {
  if (file.endsWith('.mp3') && !keep.has(file)) {
    await rm(path.join(PUBLIC, file))
    console.log(`voice: borrado ${file}`)
  }
}

// Resumen. ----------------------------------------------------------------------------------------------
let total = 0
for (const entry of entries) {
  const clip = entry.next ?? entry.old
  total += clip.bytes
  const mark = entry.next ? '*' : ' '
  console.log(
    `${mark} ${`${entry.line}.${entry.locale}`.padEnd(16)} ${String(clip.bytes).padStart(6)} B  ` +
      `${clip.durationS.toFixed(2)} s  ${clip.lufs.toFixed(1)} LUFS  ${clip.truePeakDbtp.toFixed(1)} dBTP  ` +
      `HNR ${clip.hnrDb.toFixed(1)} dB  ${clip.voice}`,
  )
}
console.log(`voice: ${String(entries.length)} clips, ${String(Math.round(total / 1024))} KB (* = rendido ahora)`)
