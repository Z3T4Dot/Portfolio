// Casos de uso de detección del Wazuh SOC Lab (decisión de César, 2026-10-21; resuelve 08 §12.7): una
// ficha al estilo SOC por caso de uso. Solo UC-01 está ejecutado (08 §5.3 y §5.4: integridad de
// archivos en tiempo real, reglas por defecto de syscheck más una directiva propia). UC-02 (logons
// fallidos, contraparte real de la misión 02 de Cyber Ops, 08 §8) y UC-03 (una alerta real que César no
// generó, 08 §5.5) son PLANEADO: van solo en "Lo que viene", con la misma ficha, sin resultados ni
// `rule.id` (00, eje 1: nunca en la misma lista ni en el mismo bloque que lo REAL).
import type { LabUseCase, Localized, PlannedItem, PlannedLabUseCase } from '../schema'

/** Casos de uso ejecutados: la parte ejecutada de la página. */
export const labUseCases: readonly LabUseCase[] = [
  {
    id: 'UC-01',
    existence: 'real',
    name: { es: 'Integridad de archivos en tiempo real', en: 'File integrity in real time' },
    objective: {
      es: 'Saber cuándo cambia o desaparece un archivo de un directorio vigilado, en el momento en que pasa.',
      en: 'Know when a file in a watched directory changes or disappears, at the moment it happens.',
    },
    telemetry: {
      es: 'syscheck (FIM) del agente de Wazuh en Windows 11, en tiempo real sobre un directorio de prueba.',
      en: 'syscheck (FIM) in the Wazuh agent on Windows 11, in real time on a test directory.',
    },
    logic: {
      es: 'Las reglas de syscheck que Wazuh trae por defecto. Lo único mío es la directiva que vigila el directorio; no escribí reglas.',
      en: 'The default syscheck rules that ship with Wazuh. My only part is the directive that watches the directory; I wrote no rules.',
    },
    analyst: {
      es: '`Integrity checksum changed` y `File deleted` en el dashboard, con su `timestamp`, el endpoint y la ruta del archivo.',
      en: '`Integrity checksum changed` and `File deleted` in the dashboard, with their `timestamp`, the endpoint and the file path.',
    },
    response: {
      es: 'Correlacionar con la ventana de la prueba y, si era esperada, documentar y cerrar. En la prueba: baja, benigna, ejercicio de validación.',
      en: 'Correlate with the test window and, if it was expected, document and close. In the test: low, benign, a validation exercise.',
    },
    status: { es: 'Ejecutado una vez, en agosto de 2026.', en: 'Executed once, in August 2026.' },
    evidence: {
      text: {
        es: 'La directiva FIM, los comandos de la prueba y la tabla de lo esperado contra lo observado. Falta una captura de la alerta FIM con su `rule.id`.',
        en: 'The FIM directive, the test commands and the expected-versus-observed table. Missing: a screenshot of the FIM alert with its `rule.id`.',
      },
      chapters: ['detection', 'test', 'investigation'],
    },
  },
]

/** "Lo que viene" del lab: solo lo que César se comprometió a hacer (08 §7.7). */
export const labNext: {
  intro: Localized
  useCases: readonly PlannedLabUseCase[]
  items: readonly PlannedItem[]
} = {
  intro: {
    es: 'Me comprometí con dos casos de uso más y con repetir el primero para capturar lo que faltó. Todavía no los hice, así que no tienen resultados ni evidencia.',
    en: 'I committed to two more use cases and to running the first one again to capture what was missing. I have not done them yet, so they have no results and no evidence.',
  },
  useCases: [
    {
      id: 'UC-02',
      existence: 'planned',
      name: { es: 'Logons fallidos en Windows', en: 'Failed Windows logons' },
      objective: {
        es: 'Ver los inicios de sesión fallidos en mi endpoint e investigarlos con el mismo método. La misión 02 de Cyber Ops tendría así una contraparte real en el lab.',
        en: 'See the failed sign-ins on my endpoint and investigate them with the same method. Mission 02 of Cyber Ops would then have a real counterpart in the lab.',
      },
      telemetry: {
        es: 'El evento 4625 del registro Security de Windows, en mi endpoint.',
        en: 'Event 4625 from the Windows Security log, on my endpoint.',
      },
      logic: {
        es: 'Las reglas de Windows que Wazuh trae por defecto, sin reglas propias.',
        en: 'The default Windows rules that ship with Wazuh, with no custom rules.',
      },
      analyst: {
        es: 'Las alertas que generen los intentos fallidos que yo provoque, con su hora y la cuenta usada.',
        en: 'The alerts raised by the failed attempts I trigger, with their time and the account used.',
      },
      response: {
        es: 'Correlacionar los intentos con los que hice yo e investigar los que no coincidan.',
        en: 'Correlate the attempts with the ones I made and investigate any that do not match.',
      },
      evidence: { es: 'Ninguna todavía.', en: 'None yet.' },
    },
    {
      id: 'UC-03',
      existence: 'planned',
      name: { es: 'Investigar una alerta que no generé', en: 'Investigating an alert I did not generate' },
      objective: {
        es: 'Aplicar el método de investigación a una alerta cuya respuesta no conozco de antemano.',
        en: 'Apply the investigation method to an alert whose answer I do not know in advance.',
      },
      telemetry: {
        es: 'Una alerta real del lab que no provoqué yo, por ejemplo una «Windows audit failure event» de los canales de eventos de Windows.',
        en: 'A real lab alert I did not cause, for example a “Windows audit failure event” from the Windows event channels.',
      },
      logic: {
        es: 'La regla por defecto de Wazuh que la generó, sin cambiarla.',
        en: 'The default Wazuh rule that raised it, left unchanged.',
      },
      analyst: {
        es: 'La alerta con su `rule.id`, su `rule.level` y los eventos de la misma ventana de tiempo.',
        en: 'The alert with its `rule.id`, its `rule.level` and the events in the same time window.',
      },
      response: {
        es: 'Responder las mismas preguntas y clasificarla con el modelo de severidad del lab, sin saber el resultado antes.',
        en: 'Answer the same questions and classify it with the lab’s severity model, without knowing the outcome beforehand.',
      },
      evidence: { es: 'Ninguna todavía.', en: 'None yet.' },
    },
  ],
  items: [
    {
      existence: 'planned',
      text: {
        es: 'Repetir UC-01 y capturar la alerta de syscheck con su `rule.id` y su `rule.level`.',
        en: 'Run UC-01 again and capture the syscheck alert with its `rule.id` and `rule.level`.',
      },
    },
  ],
}
