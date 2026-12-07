// Generado por scripts/voice/generate.mjs (ver scripts/voice/README.md). No editar a mano.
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

export const VOICE_MODEL = 'Kokoro-82M v1.0 (ONNX de kokoro-onnx, model-files-v1.0)'

export const VOICE_CLIPS: Readonly<Record<string, Readonly<Record<string, VoiceClip>>>> = {
  'pc-os': {
    es: { file: 'pc-os.es.bd5b570b64.mp3', textHash: '4101cdc5' },
    en: { file: 'pc-os.en.e401a1519f.mp3', textHash: '5a088a06' },
  },
  wifi: {
    es: { file: 'wifi.es.a37b6c33b8.mp3', textHash: '2ff319bb' },
    en: { file: 'wifi.en.1cd4614d59.mp3', textHash: '8305a947' },
  },
  'server-os': {
    es: { file: 'server-os.es.46e8efb574.mp3', textHash: '8110719b' },
    en: { file: 'server-os.en.95f3b4a946.mp3', textHash: '4d1e1b8c' },
  },
  'server-down': {
    es: { file: 'server-down.es.659e189d07.mp3', textHash: 'e7cab5ea' },
    en: { file: 'server-down.en.e348e3f66d.mp3', textHash: '124b4d6b' },
  },
}

export const VOICE_DETAILS: Readonly<Record<string, Readonly<Record<string, VoiceClipDetails>>>> = {
  'pc-os': {
    es: {
      file: 'pc-os.es.bd5b570b64.mp3',
      textHash: '4101cdc5',
      render: '423f7c1375',
      voice: 'em_alex',
      speed: 0.9,
      bytes: 19152,
      durationS: 3.134,
      lufs: -20,
      truePeakDbtp: -2.55,
      hnrDb: 1.19,
    },
    en: {
      file: 'pc-os.en.e401a1519f.mp3',
      textHash: '5a088a06',
      render: 'a7b9507f5d',
      voice: 'em_alex/am_fenrir',
      speed: 0.9,
      bytes: 23328,
      durationS: 3.817,
      lufs: -20,
      truePeakDbtp: -5.26,
      hnrDb: 0.82,
    },
  },
  wifi: {
    es: {
      file: 'wifi.es.a37b6c33b8.mp3',
      textHash: '2ff319bb',
      render: '423f7c1375',
      voice: 'em_alex',
      speed: 0.9,
      bytes: 29664,
      durationS: 4.883,
      lufs: -20,
      truePeakDbtp: -3.22,
      hnrDb: 0.14,
    },
    en: {
      file: 'wifi.en.1cd4614d59.mp3',
      textHash: '8305a947',
      render: 'a7b9507f5d',
      voice: 'em_alex/am_fenrir',
      speed: 0.9,
      bytes: 27936,
      durationS: 4.585,
      lufs: -20,
      truePeakDbtp: -4.59,
      hnrDb: 0.32,
    },
  },
  'server-os': {
    es: {
      file: 'server-os.es.46e8efb574.mp3',
      textHash: '8110719b',
      render: '423f7c1375',
      voice: 'em_alex',
      speed: 0.9,
      bytes: 30096,
      durationS: 4.947,
      lufs: -20,
      truePeakDbtp: -3.26,
      hnrDb: 0.01,
    },
    en: {
      file: 'server-os.en.95f3b4a946.mp3',
      textHash: '4d1e1b8c',
      render: 'a7b9507f5d',
      voice: 'em_alex/am_fenrir',
      speed: 0.9,
      bytes: 26496,
      durationS: 4.35,
      lufs: -20,
      truePeakDbtp: -4.25,
      hnrDb: 0.12,
    },
  },
  'server-down': {
    es: {
      file: 'server-down.es.659e189d07.mp3',
      textHash: 'e7cab5ea',
      render: '423f7c1375',
      voice: 'em_alex',
      speed: 0.9,
      bytes: 17568,
      durationS: 2.878,
      lufs: -20,
      truePeakDbtp: -3.59,
      hnrDb: -0.17,
    },
    en: {
      file: 'server-down.en.e348e3f66d.mp3',
      textHash: '124b4d6b',
      render: 'a7b9507f5d',
      voice: 'em_alex/am_fenrir',
      speed: 0.9,
      bytes: 14688,
      durationS: 2.387,
      lufs: -20,
      truePeakDbtp: -5.01,
      hnrDb: -0.35,
    },
  },
}
