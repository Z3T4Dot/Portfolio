// Blueprint 08 §2 (atribución, verbatim), §3 (REAL · lab, PÚBLICO), §4 (agosto de 2026, sin inflar la
// duración) y §7.2 (cabecera: título, lede, metadatos como pares etiqueta/valor, línea de atribución; "En
// 30 segundos" y "Alcance"). 02 §Work: la fila del lab en /work enlaza a su página canónica. Topología
// confirmada por César (2026-10-21): todo en su estación de trabajo Windows 11. El repositorio público
// del lab no se enlaza todavía (08 §10.4).
import type { LabMeta } from '../schema'

export const labMeta = {
  slug: 'wazuh-soc-lab',
  existence: 'real',
  projectKind: 'lab',
  confidentiality: 'public',
  title: { es: 'Wazuh SOC Lab', en: 'Wazuh SOC Lab' },
  kind: { es: 'Laboratorio personal de detección', en: 'Personal detection lab' },
  role: {
    es: 'Lo monté solo: configuración del endpoint, pruebas, investigación y documentación',
    en: 'Set up on my own: endpoint configuration, tests, investigation and documentation',
  },
  problem: {
    es: 'Comprobar que un cambio en un endpoint Windows llega al dashboard de Wazuh y practicar cómo investigarlo.',
    en: 'Check that a change on a Windows endpoint reaches the Wazuh dashboard, and practice how to investigate it.',
  },
  period: { start: '2026-08', end: '2026-08' },
  lede: {
    es: 'Un laboratorio de detección en mi propia estación de trabajo: el stack oficial de Wazuh en Docker, un agente en Windows 11 y una prueba controlada de integridad de archivos que encontré e investigué en el dashboard.',
    en: 'A detection lab on my own workstation: the official Wazuh stack in Docker, an agent on Windows 11 and a controlled file-integrity test that I found and investigated in the dashboard.',
  },
  attribution: {
    es: 'El stack es el Wazuh 4.14.7 oficial, desplegado con el compose single-node del repositorio `wazuh/wazuh-docker`. Lo mío es la configuración del endpoint, las pruebas, la investigación y la documentación.',
    en: 'The stack is the official Wazuh 4.14.7, deployed with the single-node compose from the `wazuh/wazuh-docker` repository. My part is the endpoint configuration, the tests, the investigation and the documentation.',
  },
  facts: [
    { term: { es: 'Tipo', en: 'Type' }, detail: { es: 'Lab personal', en: 'Personal lab' } },
    {
      term: { es: 'Stack', en: 'Stack' },
      detail: { es: 'Wazuh 4.14.7 oficial en Docker', en: 'Official Wazuh 4.14.7 in Docker' },
    },
    { term: { es: 'Endpoint', en: 'Endpoint' }, detail: { es: 'Agente en Windows 11', en: 'Agent on Windows 11' } },
    { term: { es: 'Alcance', en: 'Scope' }, detail: { es: 'Un solo equipo', en: 'One machine' } },
  ],
  summary: {
    es: [
      'Monté un lab en un solo equipo, mi estación de trabajo con Windows 11: el Wazuh 4.14.7 oficial en Docker Desktop y un agente con File Integrity Monitoring en tiempo real sobre un directorio de prueba.',
      'Probé el camino completo con cambios controlados en PowerShell, los encontré en el dashboard y los investigué con un método escrito que separa evento, alerta e incidente.',
      'No escribí reglas ni decoders propios ni mapeo MITRE, y el lab no tiene Sysmon, Active Response ni simulaciones de ataque.',
    ],
    en: [
      'I set up a lab on one machine, my Windows 11 workstation: the official Wazuh 4.14.7 in Docker Desktop and an agent with real-time File Integrity Monitoring on a test directory.',
      'I tested the full path with controlled changes in PowerShell, found them in the dashboard and investigated them with a written method that tells event, alert and incident apart.',
      'I wrote no custom rules, decoders or MITRE mapping, and the lab has no Sysmon, no Active Response and no attack simulations.',
    ],
  },
  scope: {
    executed: {
      es: [
        'El pipeline del endpoint al dashboard',
        'FIM en tiempo real sobre un directorio de prueba',
        'Una prueba controlada con PowerShell',
        'La investigación de esa prueba',
      ],
      en: [
        'The pipeline from endpoint to dashboard',
        'Real-time FIM on a test directory',
        'One controlled test with PowerShell',
        'The investigation of that test',
      ],
    },
    methodologyOnly: { es: ['Contención', 'Erradicación'], en: ['Containment', 'Eradication'] },
    notDone: {
      es: [
        'Reglas o decoders propios',
        'Mapeo MITRE ATT&CK propio',
        'Sysmon',
        'Active Response',
        'Ataques simulados',
        'Un segundo endpoint',
      ],
      en: [
        'Custom rules or decoders',
        'Custom MITRE ATT&CK mapping',
        'Sysmon',
        'Active Response',
        'Simulated attacks',
        'A second endpoint',
      ],
    },
  },
  scopeLine: { es: 'Un endpoint, agosto de 2026', en: 'One endpoint, August 2026' },
} satisfies LabMeta
