// Rótulos y textos fijos de /security/ (08 §7.1, con el orden del 2026-10-19 de 02 §Navegación: Cyber Ops
// primero y el lab como el laboratorio real detrás) y de /security/wazuh-soc-lab/ (08 §7.2–§7.7). Llegan
// por los loaders y no por el bundle de i18n: así no pesan en el JS de las demás páginas (ADR-0013, el
// mismo criterio que content/home/copy.ts). El puente con Cyber Ops es el texto exacto de 08 §8.
import type { LabChapterStatus, Localized, PlannedItem } from '../schema'

export interface LabPageCopy {
  status: Record<LabChapterStatus, Localized>
  chapters: Localized // nombre de la navegación por capítulos
  onThisPage: Localized // el desplegable de móvil
  what: Localized
  evidence: Localized
  limits: Localized
  nextChapter: Localized // "Siguiente capítulo: {title}"
  nextBlock: Localized // enlace al final del último capítulo
  facts: { period: Localized; classification: Localized }
  summary: Localized
  scope: { title: Localized; executed: Localized; methodologyOnly: Localized; notDone: Localized }
  useCases: { title: Localized; intro: Localized }
  useCase: {
    objective: Localized
    telemetry: Localized
    logic: Localized
    analyst: Localized
    analystPlanned: Localized
    response: Localized
    status: Localized
    evidence: Localized
    chapters: Localized
  }
  next: Localized
  closing: Localized
  cyberOpsCta: Localized
  /** 08 §8, regla de redacción exacta para el CTA de la página del lab. */
  bridge: Localized
  item: {
    classification: Localized
    source: Localized
    redacted: Localized
    verbatim: Localized
    abridged: Localized
    copy: Localized
    copied: Localized
    copyFailed: Localized
    enlarge: Localized
    close: Localized
  }
}

export const labPageCopy = {
  status: {
    executed: { es: 'Ejecutado', en: 'Executed' },
    'methodology-only': { es: 'Solo metodología', en: 'Methodology only' },
    'in-progress': { es: 'En redacción', en: 'Being written' },
  },
  chapters: { es: 'Capítulos', en: 'Chapters' },
  onThisPage: { es: 'En esta página', en: 'On this page' },
  what: { es: 'Qué hay', en: 'What there is' },
  evidence: { es: 'Evidencia', en: 'Evidence' },
  limits: { es: 'Qué no hay', en: 'What is not there' },
  nextChapter: { es: 'Siguiente capítulo: {title}', en: 'Next chapter: {title}' },
  nextBlock: { es: 'Siguiente: lo que viene', en: 'Next: what comes next' },
  facts: {
    period: { es: 'Periodo', en: 'Period' },
    classification: { es: 'Clasificación', en: 'Classification' },
  },
  summary: { es: 'En 30 segundos', en: 'In 30 seconds' },
  scope: {
    title: { es: 'Alcance', en: 'Scope' },
    executed: { es: 'Ejecutado', en: 'Executed' },
    methodologyOnly: { es: 'Solo metodología', en: 'Methodology only' },
    notDone: { es: 'No hecho', en: 'Not done' },
  },
  useCases: {
    title: { es: 'Caso de uso', en: 'Use case' },
    intro: {
      es: 'La detección que ejecuté, en el formato de una ficha de caso de uso.',
      en: 'The detection I ran, written up as a use-case card.',
    },
  },
  useCase: {
    objective: { es: 'Objetivo', en: 'Objective' },
    telemetry: { es: 'Fuente de telemetría', en: 'Telemetry source' },
    logic: { es: 'Lógica de detección', en: 'Detection logic' },
    analyst: { es: 'Qué ve el analista', en: 'What the analyst sees' },
    analystPlanned: { es: 'Qué debería ver el analista', en: 'What the analyst should see' },
    response: { es: 'Respuesta', en: 'Response' },
    status: { es: 'Estado', en: 'Status' },
    evidence: { es: 'Evidencia', en: 'Evidence' },
    chapters: { es: 'En los capítulos', en: 'In the chapters' },
  },
  next: { es: 'Lo que viene', en: 'What comes next' },
  closing: { es: 'Siguiente paso', en: 'Next step' },
  cyberOpsCta: { es: 'Jugar Cyber Ops: misión 02', en: 'Play Cyber Ops: mission 02' },
  bridge: {
    es: 'La misión 02 usa registros simulados. No está conectada a Wazuh ni a ningún sistema real. Del Wazuh SOC Lab toma el método de investigación, no sus datos.',
    en: 'Mission 02 runs on simulated logs. It is not connected to Wazuh or to any live system. It takes the Wazuh SOC Lab’s investigation method, not its data.',
  },
  item: {
    classification: { es: 'Clasificación', en: 'Classification' },
    source: { es: 'Fuente', en: 'Source' },
    redacted: { es: 'Redactado', en: 'Redacted' },
    verbatim: { es: 'Verbatim', en: 'Verbatim' },
    abridged: { es: 'Abreviado', en: 'Abridged' },
    copy: { es: 'Copiar', en: 'Copy' },
    copied: { es: 'Copiado', en: 'Copied' },
    copyFailed: { es: 'Texto seleccionado: cópialo con el teclado', en: 'Text selected: copy it with the keyboard' },
    enlarge: { es: 'Ver a tamaño completo', en: 'View full size' },
    close: { es: 'Cerrar', en: 'Close' },
  },
} satisfies LabPageCopy

/** El hub /security/ (08 §7.1). Página corta: orienta, no impresiona. */
export interface SecurityHubCopy {
  lede: Localized
  cyberOps: { title: Localized; body: Localized; tag: Localized }
  lab: { title: Localized; line: Localized; scope: Localized }
  cases: { title: Localized; intro: Localized; section: Localized }
  essays: { title: Localized }
  next: Localized
}

export const securityHubCopy = {
  lede: {
    es: 'Trato la seguridad de dos maneras: como una disciplina de diseño en los sistemas que construyo y como práctica blue team en un laboratorio propio.',
    en: 'I treat security in two ways: as a design discipline in the systems I build, and as blue-team practice in a lab of my own.',
  },
  cyberOps: {
    title: { es: 'Cyber Ops', en: 'Cyber Ops' },
    body: {
      es: 'Es el juego de seguridad que construí. En él operas tu propio servidor desde una consola, lo endureces y respondes a los incidentes que llegan hasta dejar el servicio de nuevo en pie. El servidor, los registros y los resultados son simulados, y el juego no está conectado a Wazuh ni a ningún sistema real.',
      en: 'It is the security game I built. In it you run your own server from a console, harden it and respond to the incidents that come in until the service is back up. The server, the logs and the outcomes are simulated, and the game is not connected to Wazuh or to any live system.',
    },
    tag: { es: 'Datos simulados', en: 'Simulated data' },
  },
  lab: {
    title: { es: 'Laboratorio', en: 'Lab' },
    line: {
      es: 'El laboratorio real detrás del juego: Wazuh en Docker con un agente en Windows 11, una prueba controlada de integridad de archivos y cómo la investigué.',
      en: 'The real lab behind the game: Wazuh in Docker with an agent on Windows 11, a controlled file-integrity test and how I investigated it.',
    },
    scope: { es: 'Alcance', en: 'Scope' },
  },
  cases: {
    title: { es: 'Seguridad en los casos', en: 'Security in the case studies' },
    intro: {
      es: 'Cada caso de estudio tiene su sección de seguridad: qué protege el sistema y cómo.',
      en: 'Each case study has its own security section: what the system protects and how.',
    },
    section: { es: '{title}: seguridad', en: '{title}: security' },
  },
  essays: { title: { es: 'Ensayos de seguridad', en: 'Security essays' } },
  next: { es: 'Lo que viene', en: 'What comes next' },
} satisfies SecurityHubCopy

/** "Lo que viene" del hub: solo PLANEADO (00, eje 1), en su propio bloque. Threat Modeling Lab, según 00 y 14. */
export const securityHubNext: readonly PlannedItem[] = [
  {
    existence: 'planned',
    text: {
      es: 'Threat Modeling Lab: el modelo de amenazas de este mismo sitio, con sus fronteras de confianza.',
      en: 'Threat Modeling Lab: the threat model of this very site, with its trust boundaries.',
    },
  },
]
