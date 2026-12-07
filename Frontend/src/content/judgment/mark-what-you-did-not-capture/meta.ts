// Blueprint 08 §9 (ensayo 3, "Marca lo que no capturaste; no lo reconstruyas") y 00 (contrato de
// autenticidad, el mismo principio en este sitio). Título acortado para caber en 60 caracteres con el
// sufijo del sitio (12); la segunda mitad va en la tesis. Respaldo: los capítulos de prueba controlada
// y de detección del Wazuh SOC Lab (PÚBLICO) y el ADR-0004 (contrato de autenticidad, 10), que se
// enlaza solo cuando esté publicado. Publicado por decisión de César (2026-10-21): el lab es visible en
// producción.
import type { EssayEntry } from '../../schema'

export const meta = {
  slug: 'mark-what-you-did-not-capture',
  publication: 'published',
  title: { es: 'Marca lo que no capturaste', en: 'Mark what you did not capture' },
  thesis: {
    es: 'Lo que no registré en el momento lo marco como no capturado; reconstruirlo después lo haría pasar por observado.',
    en: 'What I did not record at the time I mark as not captured; rebuilding it later would pass it off as observed.',
  },
  description: {
    es: 'Por qué en mi laboratorio de Wazuh marqué como no capturado lo que no registré, en lugar de completarlo, y cuándo reconstruir un dato sí es válido.',
    en: 'Why in my Wazuh lab I marked as not captured what I did not record, instead of filling it in, and when rebuilding a value is legitimate.',
  },
  pillars: ['security', 'engineering'],
  backing: [
    { type: 'lab', chapter: 'test' },
    { type: 'lab', chapter: 'detection' },
    { type: 'adr', slug: '0004' },
  ],
  updatedAt: '2026-10-21',
} satisfies EssayEntry
