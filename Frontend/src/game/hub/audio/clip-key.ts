// Dirección del hub de 2026-10-19: la voz del PJ son clips pre-renderizados (public/voice/,
// scripts/voice/). Esta es la huella del texto de una línea: la escribe el generador en el manifiesto,
// la revisa el test del manifiesto (un texto nuevo en speech.ts sin clip nuevo falla) y la mira el motor
// antes de reproducir: un clip que no dice el texto actual no suena (habla la voz del sistema).
// Sin imports a propósito: Node la carga tal cual desde scripts/voice/generate.mjs.

/** FNV-1a de 32 bits sobre las unidades UTF-16 del texto en NFC, en 8 dígitos hex. No es criptográfica. */
export function textHash(text: string): string {
  const normalized = text.normalize('NFC')
  let hash = 0x811c9dc5
  for (let i = 0; i < normalized.length; i++) {
    hash ^= normalized.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193) >>> 0
  }
  return hash.toString(16).padStart(8, '0')
}
