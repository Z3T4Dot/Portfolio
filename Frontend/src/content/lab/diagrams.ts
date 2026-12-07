// Blueprint 08 §5.1 (diagrama 1: topología de un solo host físico con los puertos del compose upstream;
// diagrama 2: el recorrido de un evento FIM en cinco etapas) y §5.5 (árbol de decisión del analista),
// 03 §Diagramas y 05 (ArchitectureGraph). Topología confirmada por César el 2026-10-21: el agente y
// Docker Desktop corren en su estación de trabajo Windows 11. Sin el puerto 514/udp (sin confirmar) ni
// el detalle de Filebeat (sin validar). Las descripciones son texto plano: el panel del diagrama no
// interpreta comillas invertidas.
import type { ArchitectureGraph } from '../schema'

/** Diagrama 1: un solo equipo, el servicio del agente y Docker Desktop con los tres contenedores. */
const topology: ArchitectureGraph = {
  id: 'topology',
  title: { es: 'Topología del lab', en: 'Lab topology' },
  description: {
    es: 'Todo corre en un solo equipo, mi estación de trabajo Windows 11: el agente de Wazuh como servicio de Windows y Docker Desktop con los tres contenedores oficiales.',
    en: 'Everything runs on one machine, my Windows 11 workstation: the Wazuh agent as a Windows service and Docker Desktop with the three official containers.',
  },
  nodes: [
    {
      id: 'browser',
      label: { es: 'Navegador', en: 'Browser' },
      kind: 'client',
      description: {
        es: 'Desde aquí abro el dashboard, en el mismo equipo.',
        en: 'Where I open the dashboard, on the same machine.',
      },
    },
    {
      id: 'agent',
      label: { es: 'Agente de Wazuh', en: 'Wazuh agent' },
      kind: 'service',
      description: {
        es: 'Servicio de Windows, versión 4.14.7. Vigila el directorio de prueba con FIM en tiempo real y lee los canales de eventos de Windows que Wazuh trae por defecto. Envía sus eventos por 1514/tcp y se registró por 1515/tcp.',
        en: 'Windows service, version 4.14.7. It watches the test directory with real-time FIM and reads the Windows event channels Wazuh ships by default. It sends its events over 1514/tcp and enrolled over 1515/tcp.',
      },
    },
    {
      id: 'dashboard',
      label: { es: 'Wazuh dashboard', en: 'Wazuh dashboard' },
      kind: 'observability',
      description: {
        es: 'Contenedor oficial wazuh/wazuh-dashboard:4.14.7. Escucha en el 5601 del contenedor, publicado en el 443 del equipo. Consulta el indexer y la API del manager.',
        en: 'Official container wazuh/wazuh-dashboard:4.14.7. It listens on port 5601 in the container, published on port 443 of the machine. It queries the indexer and the manager API.',
      },
    },
    {
      id: 'manager',
      label: { es: 'Wazuh manager', en: 'Wazuh manager' },
      kind: 'service',
      description: {
        es: 'Contenedor oficial wazuh/wazuh-manager:4.14.7. Decodifica los eventos, los evalúa contra el ruleset por defecto y genera las alertas. Su API escucha en 55000/tcp.',
        en: 'Official container wazuh/wazuh-manager:4.14.7. It decodes the events, evaluates them against the default ruleset and raises the alerts. Its API listens on 55000/tcp.',
      },
    },
    {
      id: 'indexer',
      label: { es: 'Wazuh indexer', en: 'Wazuh indexer' },
      kind: 'datastore',
      description: {
        es: 'Contenedor oficial wazuh/wazuh-indexer:4.14.7. Guarda las alertas; el dashboard lo consulta por 9200/tcp.',
        en: 'Official container wazuh/wazuh-indexer:4.14.7. It stores the alerts; the dashboard queries it over 9200/tcp.',
      },
    },
  ],
  edges: [
    { from: 'agent', to: 'manager', label: { es: '1514 y 1515/tcp', en: '1514 and 1515/tcp' } },
    { from: 'browser', to: 'dashboard', label: { es: '443 → 5601', en: '443 → 5601' } },
    { from: 'dashboard', to: 'manager', label: { es: '55000/tcp', en: '55000/tcp' } },
    { from: 'manager', to: 'indexer', label: { es: 'alertas', en: 'alerts' } },
    { from: 'dashboard', to: 'indexer', label: { es: '9200/tcp', en: '9200/tcp' } },
  ],
  boundaries: [
    {
      id: 'host',
      label: { es: 'Estación de trabajo Windows 11', en: 'Windows 11 workstation' },
      nodes: ['browser', 'agent', 'dashboard', 'manager', 'indexer'],
    },
    { id: 'docker', label: { es: 'Docker Desktop', en: 'Docker Desktop' }, nodes: ['dashboard', 'manager', 'indexer'] },
  ],
  layout: {
    grid: [
      ['browser', null, 'agent'],
      ['dashboard', null, 'manager'],
      ['indexer', 'indexer', 'indexer'],
    ],
    vertical: ['browser', 'agent', 'dashboard', 'manager', 'indexer'],
  },
}

/** Diagrama 2: lo que añade cada etapa a un evento FIM, del cambio en el archivo al analista. */
const eventPath: ArchitectureGraph = {
  id: 'event-path',
  title: { es: 'Recorrido de un evento FIM', en: 'Path of one FIM event' },
  description: {
    es: 'Cinco etapas, del cambio en el archivo a la consulta en el dashboard, con lo que cada una añade.',
    en: 'Five stages, from the file change to the review in the dashboard, with what each one adds.',
  },
  nodes: [
    {
      id: 'change',
      label: { es: 'Cambio en el archivo', en: 'File change' },
      kind: 'event',
      description: {
        es: 'Set-Content sobreescribe test.txt en el directorio vigilado y su contenido cambia.',
        en: 'Set-Content overwrites test.txt in the watched directory and its content changes.',
      },
    },
    {
      id: 'agent',
      label: { es: 'El agente envía el evento', en: 'The agent sends the event' },
      kind: 'step',
      description: {
        es: 'syscheck, en tiempo real, calcula el nuevo checksum, lo compara con el anterior y envía el evento al manager.',
        en: 'syscheck, in real time, computes the new checksum, compares it with the previous one and sends the event to the manager.',
      },
    },
    {
      id: 'manager',
      label: { es: 'El manager genera la alerta', en: 'The manager raises the alert' },
      kind: 'step',
      description: {
        es: 'Decodifica el evento, lo evalúa contra las reglas por defecto y, si coincide con una, genera la alerta con su rule.id y su rule.level.',
        en: 'It decodes the event, evaluates it against the default rules and, if one matches, raises the alert with its rule.id and rule.level.',
      },
    },
    {
      id: 'indexer',
      label: { es: 'El indexer la guarda', en: 'The indexer stores it' },
      kind: 'step',
      description: {
        es: 'Guarda la alerta para que se pueda buscar desde el dashboard.',
        en: 'It stores the alert so it can be searched from the dashboard.',
      },
    },
    {
      id: 'analyst',
      label: { es: 'El analista la consulta', en: 'The analyst reviews it' },
      kind: 'outcome',
      description: {
        es: 'Abro la alerta en el dashboard y empieza la investigación.',
        en: 'I open the alert in the dashboard and the investigation starts.',
      },
    },
  ],
  edges: [
    { from: 'change', to: 'agent' },
    { from: 'agent', to: 'manager' },
    { from: 'manager', to: 'indexer' },
    { from: 'indexer', to: 'analyst' },
  ],
  layout: { grid: [['change', 'agent', 'manager', 'indexer', 'analyst']] },
}

/** Diagrama 3: el árbol de decisión del analista (08 §5.5), redibujado. */
const decisionTree: ArchitectureGraph = {
  id: 'decision-tree',
  title: { es: 'Árbol de decisión del analista', en: 'Analyst decision tree' },
  description: {
    es: 'Qué hago con cada alerta: si la actividad era esperada, la documento y la cierro; si no, la investigo y decido con la evidencia.',
    en: 'What I do with each alert: if the activity was expected, I document and close it; if not, I investigate it and decide from the evidence.',
  },
  nodes: [
    {
      id: 'event',
      label: { es: 'Evento', en: 'Event' },
      kind: 'event',
      description: {
        es: 'Un evento o una alerta llega al dashboard.',
        en: 'An event or an alert reaches the dashboard.',
      },
    },
    {
      id: 'expected',
      label: { es: '¿La actividad era esperada?', en: 'Was the activity expected?' },
      kind: 'step',
      description: {
        es: 'La comparo con las pruebas planeadas y los cambios conocidos, por hora, endpoint y ruta.',
        en: 'I compare it with planned tests and known changes, by time, endpoint and path.',
      },
    },
    {
      id: 'close',
      label: { es: 'Documentar y cerrar', en: 'Document and close' },
      kind: 'outcome',
      description: {
        es: 'Lo que hice con la prueba del lab: baja, benigna, ejercicio de validación.',
        en: 'What I did with the lab test: low, benign, a validation exercise.',
      },
    },
    {
      id: 'investigate',
      label: { es: 'Investigar', en: 'Investigate' },
      kind: 'step',
      description: {
        es: 'Reconstruir la línea de tiempo y reunir contexto con los eventos de la misma ventana.',
        en: 'Rebuild the timeline and gather context from the events in the same window.',
      },
    },
    {
      id: 'compromise',
      label: { es: '¿Hay evidencia de compromiso?', en: 'Any evidence of compromise?' },
      kind: 'step',
      description: {
        es: 'La respuesta sale de lo que reunió la investigación, no del rule.level.',
        en: 'The answer comes from what the investigation gathered, not from the rule.level.',
      },
    },
    {
      id: 'monitor',
      label: { es: 'Monitorear o escalar', en: 'Monitor or escalate' },
      kind: 'outcome',
      description: {
        es: 'Sin evidencia de compromiso, la actividad queda en observación o pasa a quien deba decidir.',
        en: 'With no evidence of compromise, the activity stays under watch or goes to whoever has to decide.',
      },
    },
    {
      id: 'contain',
      label: { es: 'Contener', en: 'Contain' },
      kind: 'step',
      description: {
        es: 'Solo metodología en el lab: sin Active Response, la contención sería manual, en el endpoint.',
        en: 'Methodology only in the lab: with no Active Response, containment would be manual, on the endpoint.',
      },
    },
    {
      id: 'eradicate',
      label: { es: 'Erradicar', en: 'Eradicate' },
      kind: 'step',
      description: { es: 'Solo metodología en el lab.', en: 'Methodology only in the lab.' },
    },
    {
      id: 'recover',
      label: { es: 'Recuperar', en: 'Recover' },
      kind: 'step',
      description: {
        es: 'En el lab, una verificación manual: el agente reconecta y el directorio vuelve a su estado.',
        en: 'In the lab, a manual check: the agent reconnects and the directory returns to its state.',
      },
    },
    {
      id: 'document',
      label: { es: 'Documentar', en: 'Document' },
      kind: 'outcome',
      description: {
        es: 'Registrar la investigación con la plantilla del lab.',
        en: 'Record the investigation with the lab template.',
      },
    },
  ],
  edges: [
    { from: 'event', to: 'expected' },
    { from: 'expected', to: 'close', label: { es: 'sí', en: 'yes' } },
    { from: 'expected', to: 'investigate', label: { es: 'no', en: 'no' } },
    { from: 'investigate', to: 'compromise' },
    { from: 'compromise', to: 'monitor', label: { es: 'no', en: 'no' } },
    { from: 'compromise', to: 'contain', label: { es: 'sí', en: 'yes' } },
    { from: 'contain', to: 'eradicate' },
    { from: 'eradicate', to: 'recover' },
    { from: 'recover', to: 'document' },
  ],
  layout: {
    grid: [
      ['event', 'expected', 'close', null],
      [null, 'investigate', 'compromise', 'monitor'],
      ['document', 'recover', 'eradicate', 'contain'],
    ],
    vertical: [
      'event',
      'expected',
      'close',
      'investigate',
      'compromise',
      'monitor',
      'contain',
      'eradicate',
      'recover',
      'document',
    ],
  },
}

/** Los diagramas del lab, por id: los capítulos los citan con `{ kind: 'diagram', diagram: id }`. */
export const labDiagrams: readonly ArchitectureGraph[] = [topology, eventPath, decisionTree]
