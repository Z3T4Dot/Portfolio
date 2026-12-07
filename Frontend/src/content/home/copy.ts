// Blueprint 00 (contrato de autenticidad: las cuatro líneas y sus definiciones) y dirección visual M1
// Cianotipo (2026-10-16): rótulos de la Home en hojas de plano. Sin datos de ningún proyecto: solo
// convenciones de dibujo y la prosa de la hoja de seguridad (2026-10-19: Cyber Ops es el escenario
// principal; el Security Lab, el laboratorio real detrás; 08 §1 para lo que el lab contiene).
// Inglés: borrador cuidado hasta la revisión de F9.
import type { HomeCopy } from '../schema'

export const homeCopy = {
  sheet: { es: 'Hoja {n} de {total}', en: 'Sheet {n} of {total}' },
  index: { es: 'Índice de hojas', en: 'Sheet index' },
  construction: {
    cap: { es: 'Altura de mayúsculas', en: 'Cap height' },
    xHeight: { es: 'Altura de x', en: 'x-height' },
    baseline: { es: 'Línea base · Archivo, 62 % de ancho, peso 900', en: 'Baseline · Archivo, 62% width, weight 900' },
  },
  alsoLab: {
    lead: { es: 'También', en: 'Also' },
    text: { es: 'el laboratorio real detrás del juego.', en: 'the real lab behind the game.' },
  },
  legend: {
    title: { es: 'Convenciones', en: 'Conventions' },
    real: { es: 'Existe y está construido.', en: 'It exists and is built.' },
    experiment: {
      es: 'Existe en parte; es una prueba, no un producto.',
      en: 'It partly exists; a test, not a product.',
    },
    planned: { es: 'Todavía no existe; es una posición futura.', en: 'It does not exist yet; a future position.' },
    sanitized: {
      es: 'Vista interrumpida: se omitió lo que no se puede publicar.',
      en: 'Broken view: what cannot be published was left out.',
    },
    foot: {
      es: 'Cada cifra indica su fuente y su fecha: medida, del repositorio o simulada.',
      en: 'Every figure states its source and date: measured, from the repository or simulated.',
    },
  },
  sanitizedNote: {
    es: 'Vista interrumpida: se omitió lo que no se puede publicar.',
    en: 'Broken view: what cannot be published was left out.',
  },
  status: {
    existence: { es: 'Existencia', en: 'Existence' },
    kind: { es: 'Tipo', en: 'Type' },
    confidentiality: { es: 'Confidencialidad', en: 'Confidentiality' },
  },
  titleBlock: {
    sheet: { es: 'Hoja', en: 'Sheet' },
    revision: { es: 'Revisión', en: 'Revision' },
    language: { es: 'Idioma', en: 'Language' },
    format: { es: 'Formato', en: 'Format' },
    formatValue: { es: 'A (√2)', en: 'A (√2)' },
  },
  plan: {
    scale: { es: 'Sin escala', en: 'Not to scale' },
    level: { es: 'Diagrama de nivel lógico', en: 'Logical-level diagram' },
  },
  cut: {
    title: { es: 'Corte A–A', en: 'Section A–A' },
    decision: { es: 'Decisión', en: 'Decision' },
    revisit: { es: 'Otra decisión', en: 'Another decision' },
  },
  failures: {
    title: { es: 'Cuadro de fallas', en: 'Failure schedule' },
    note: { es: 'Las primeras del caso', en: 'The first ones in the case' },
  },
  security: {
    title: { es: 'Juego y laboratorio', en: 'Game and lab' },
    note: { es: 'Juego simulado, laboratorio real', en: 'Simulated game, real lab' },
    gameSub: { es: 'Opera tu propio servidor y defiéndelo', en: 'Run your own server and defend it' },
    gameBody: {
      es: 'Lo construí con lo que he aprendido y practicado en seguridad y operación desde que empecé en tecnología. Instalas el sistema, endureces tu propio servidor y lo operas desde una consola: servicios, registros, despliegues y copias de seguridad. Luego llegan los incidentes: detectarlos, responder, recuperar el servicio y dejarlo listo para levantarse solo. El entorno y los resultados son simulados.',
      en: "I built it from what I've learned and practiced in security and operations since I started in tech. You install the system, harden your own server and run it from a console: services, logs, deploys and backups. Then the incidents arrive: detect them, respond, bring the service back and set it up to restart on its own. The environment and the outcomes are simulated.",
    },
    labName: { es: 'Security Lab', en: 'Security Lab' },
    labBody: {
      es: 'El laboratorio real detrás del juego: el stack oficial de Wazuh en Docker con un endpoint Windows, una prueba controlada de integridad de archivos y cómo la investigué, con la evidencia de cada paso y lo que no hice.',
      en: 'The real lab behind the game: the official Wazuh stack in Docker with one Windows endpoint, a controlled file-integrity test and how I investigated it, with the evidence for each step and what I did not do.',
    },
  },
  timeline: {
    drawn: { es: 'Dibujada a escala', en: 'Drawn to scale' },
    scale: { es: 'Escala: 1 mes', en: 'Scale: 1 month' },
    closed: { es: 'Termina en trazo: periodo cerrado', en: 'Ends in a tick: closed period' },
    open: { es: 'Termina en flecha abierta: en curso', en: 'Ends in an open arrow: ongoing' },
  },
  last: {
    title: { es: 'Última hoja', en: 'Last sheet' },
    note: { es: 'Cajetín', en: 'Title block' },
  },
} satisfies HomeCopy
