// Blueprint 08 §9 (ensayo 1, "Una alerta no es un incidente", con el 5 fusionado: el nivel de una regla
// es una entrada) y 02 §Engineering Judgment. El título lleva "todavía": la frase exacta ya está en el
// texto de Cyber Ops, y el título de un `draft` no puede aparecer en el build (05, verificación 10).
// Respaldo: los capítulos de investigación, prueba controlada y respuesta del Wazuh SOC Lab (PÚBLICO).
// Publicado por decisión de César (2026-10-21): su respaldo es visible en producción.
import type { EssayEntry } from '../../schema'

export const meta = {
  slug: 'an-alert-is-not-an-incident',
  publication: 'published',
  title: { es: 'Una alerta todavía no es un incidente', en: 'An alert is not an incident yet' },
  thesis: {
    es: 'Una alerta dice que un evento coincidió con una regla; llamarla incidente exige investigarla primero.',
    en: 'An alert says an event matched a rule; calling it an incident takes an investigation first.',
  },
  description: {
    es: 'Cómo separo evento, alerta e incidente en mi laboratorio de Wazuh, por qué el nivel de una regla no es la severidad y cuándo la alerta ya es el incidente.',
    en: 'How I tell event, alert and incident apart in my Wazuh lab, why a rule level is not the severity, and when the alert already is the incident.',
  },
  pillars: ['security'],
  backing: [
    { type: 'lab', chapter: 'investigation' },
    { type: 'lab', chapter: 'test' },
    { type: 'lab', chapter: 'response' },
  ],
  updatedAt: '2026-10-21',
} satisfies EssayEntry
