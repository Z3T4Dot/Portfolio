// Blueprint 08 §6 (capturas: inventario, redacción y reglas de tratamiento) y §7.4 (evidencia con pie,
// clasificación y fuente siempre visibles). Las capturas redactadas viven en public/lab/; este archivo
// es su único inventario. Decisión de César (2026-10-21): se publican tres capturas redactadas; la del
// detalle del endpoint no se usa.
import type { Localized } from '../schema'

/** Capítulo del lab donde aparece la figura (anclas de 08 §7.3). */
export type LabFigureChapter = 'deployment' | 'detection' | 'investigation'

export interface LabFigure {
  id: 'agents' | 'overview' | 'threat-hunting-events'
  chapter: LabFigureChapter
  /** Variante grande (1600 px de ancho o el original si es menor), relativa al origen: `/lab/<id>-1600.webp`. */
  src: string
  /** `srcset` con las variantes de 800 y 1600 px. */
  srcSet: string
  /** Dimensiones de `src`, para reservar el espacio (11 §7, sin saltos de layout). */
  width: number
  height: number
  alt: Localized
  /** Qué muestra y por qué importa (1–2 frases). */
  caption: Localized
  /** Herramienta, fecha y ventana de tiempo. */
  source: Localized
  /** Qué se redactó o recortó, sin repetir los valores. */
  redactions: Localized<string[]>
  confidentiality: 'sanitized'
}

// Tratamiento (08 §6): copias de las capturas públicas del repo del lab, con bloques sólidos opacos
// (sin desenfoque ni pixelado), recortes, metadatos eliminados y WebP de 800/1600 px. Los textos no
// repiten ningún valor redactado. Los pies no cuentan la lección 4 (08 §12, pregunta 5, pendiente de
// César); la topología de una sola máquina la confirmó el 2026-10-21 y la cuenta el capítulo 1.
/** En el orden en que aparecen en la página. */
export const labFigures: readonly LabFigure[] = [
  {
    id: 'agents',
    chapter: 'deployment',
    src: '/lab/agents-1600.webp',
    srcSet: '/lab/agents-800.webp 800w, /lab/agents-1600.webp 1600w',
    width: 1600,
    height: 482,
    alt: {
      es: 'Vista Endpoints del Wazuh Dashboard. Tres gráficos de anillo: agentes por estado (uno activo; ninguno desconectado, pendiente ni sin conectar), sistema operativo (Windows) y grupo (default). Debajo, la tabla de agentes con una sola fila: ID 001, IP de loopback, grupo default, Windows 11, nodo node01, versión v4.14.7 y estado active. El nombre del equipo y el número de build de Windows están tapados con bloques sólidos.',
      en: 'Endpoints view of the Wazuh Dashboard. Three ring charts: agents by status (one active; none disconnected, pending or never connected), operating system (Windows) and group (default). Below, the agents table with a single row: ID 001, loopback IP, group default, Windows 11, node node01, version v4.14.7 and status active. The computer name and the Windows build number are covered with solid blocks.',
    },
    caption: {
      es: 'Registré un único endpoint, con Windows 11, y quedó activo en el manager con el agente 4.14.7 en el grupo por defecto. Es la única fuente de eventos del lab: todo lo que muestran las demás capturas sale de este agente.',
      en: 'I enrolled a single Windows 11 endpoint, and it came up active on the manager running agent 4.14.7 in the default group. It is the lab’s only event source: everything in the other screenshots comes from this agent.',
    },
    source: {
      es: 'Captura del Wazuh Dashboard, 2026-08-13',
      en: 'Wazuh Dashboard screenshot, 2026-08-13',
    },
    redactions: {
      es: ['Barra del navegador (URL, pestañas y extensiones)', 'Nombre del equipo', 'Número de build de Windows'],
      en: ['Browser bar (URL, tabs and extensions)', 'Computer name', 'Windows build number'],
    },
    confidentiality: 'sanitized',
  },
  {
    id: 'overview',
    chapter: 'detection',
    src: '/lab/overview-1600.webp',
    srcSet: '/lab/overview-800.webp 800w, /lab/overview-1600.webp 1600w',
    width: 1600,
    height: 247,
    alt: {
      es: 'Franja superior del Overview del Wazuh Dashboard. A la izquierda, el resumen de agentes: uno activo y ninguno desconectado. A la derecha, las alertas de las últimas 24 horas por severidad: 0 críticas (nivel 15 o más), 0 altas (12 a 14), 11 medias (7 a 11) y 168 bajas (0 a 6).',
      en: 'Top strip of the Wazuh Dashboard Overview. On the left, the agents summary: one active and none disconnected. On the right, alerts from the last 24 hours by severity: 0 critical (level 15 or higher), 0 high (12 to 14), 11 medium (7 to 11) and 168 low (0 to 6).',
    },
    caption: {
      es: 'Un solo endpoint, una ventana de 24 horas y solo reglas por defecto de Wazuh: no escribí reglas propias. La incluyo para mostrar cuántas alertas genera la configuración por defecto, no como un resultado de detección.',
      en: 'One endpoint, a 24-hour window and only Wazuh’s default rules: I did not write any rules of my own. I include it to show how many alerts the default configuration generates, not as a detection result.',
    },
    source: {
      es: 'Captura del Wazuh Dashboard, 2026-08-13, ventana de 24 h',
      en: 'Wazuh Dashboard screenshot, 2026-08-13, 24-hour window',
    },
    redactions: {
      es: [
        'Barra del navegador (URL, pestañas y extensiones)',
        'Rejilla de módulos de Wazuh, recortada (módulos por defecto que el lab no configuró)',
      ],
      en: [
        'Browser bar (URL, tabs and extensions)',
        'Grid of Wazuh modules, cropped out (default modules the lab did not configure)',
      ],
    },
    confidentiality: 'sanitized',
  },
  {
    id: 'threat-hunting-events',
    chapter: 'investigation',
    src: '/lab/threat-hunting-events-1600.webp',
    srcSet: '/lab/threat-hunting-events-800.webp 800w, /lab/threat-hunting-events-1600.webp 1600w',
    width: 1600,
    height: 679,
    alt: {
      es: 'Vista Events de Threat Hunting en el Wazuh Dashboard. Arriba, un histograma de eventos cada 30 minutos con un pico cerca de las 09:00. Debajo, 185 resultados en 24 horas y una tabla con las columnas timestamp, agent.name, rule.description, rule.level y rule.id; las filas visibles son de las reglas 60104 (Windows audit failure event), 60642 (Software protection service scheduled successfully), 503 (Wazuh agent started) y 506 (Wazuh agent stopped). El nombre del equipo está tapado en la miga de pan y en cada fila, y dos filas están cubiertas por completo con un bloque sólido.',
      en: 'Threat Hunting Events view in the Wazuh Dashboard. At the top, a histogram of events per 30 minutes with a peak around 09:00. Below, 185 hits over 24 hours and a table with the columns timestamp, agent.name, rule.description, rule.level and rule.id; the visible rows come from rules 60104 (Windows audit failure event), 60642 (Software protection service scheduled successfully), 503 (Wazuh agent started) and 506 (Wazuh agent stopped). The computer name is covered in the breadcrumb and in every row, and two rows are fully covered by a solid block.',
    },
    caption: {
      es: 'Es la vista de eventos de Threat Hunting, no la alerta FIM: esa alerta no la capturé durante la prueba. La uso para mostrar con qué datos trabaja el analista: timestamp, agent.name, rule.description, rule.level y rule.id de cada evento.',
      en: 'This is the Threat Hunting events view, not the FIM alert: I did not capture that alert during the test. I use it to show what the analyst works with: the timestamp, agent.name, rule.description, rule.level and rule.id of each event.',
    },
    source: {
      es: 'Captura del Wazuh Dashboard, 2026-08-13, ventana de 24 h',
      en: 'Wazuh Dashboard screenshot, 2026-08-13, 24-hour window',
    },
    redactions: {
      es: [
        'Barra del navegador (URL, pestañas y extensiones)',
        'Nombre del equipo, en la miga de pan y en cada fila',
        'Dos filas de SCA con el puntaje CIS del equipo, cubiertas por completo',
        'Filas de vulnerabilidades con CVE y aplicación instalada, recortadas junto con el final de la tabla',
      ],
      en: [
        'Browser bar (URL, tabs and extensions)',
        'Computer name, in the breadcrumb and in every row',
        'Two SCA rows with the computer’s CIS score, fully covered',
        'Vulnerability rows with a CVE and an installed application, cropped out along with the end of the table',
      ],
    },
    confidentiality: 'sanitized',
  },
]
