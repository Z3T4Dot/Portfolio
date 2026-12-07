// Blueprint 08 §5 (cada capítulo: qué hay, evidencia, qué no hay; lo que no se puede afirmar), §3 y
// §7.3 (estado por capítulo: Ejecutado, Solo metodología, En redacción), §7.4 (evidencia con pie,
// clasificación y fuente; código solo verbatim) y §11 (lo que no se afirma en ninguna parte). Decisiones
// de César (2026-10-21): un solo equipo; lecciones 1, 2, 3 y 5 de 08 §5.7 (la 4 no se cuenta); el
// hardening y las credenciales del despliegue no están documentados y así se dice; la creación del
// archivo de prueba no se observó y el comando de borrado no quedó documentado. Las anclas son las de
// 08 §7.3, iguales en ambos idiomas. Las capturas llegan de figures.ts por su `chapter`.
import type { LabChapter } from '../schema'

const architecture: LabChapter = {
  id: 'architecture',
  title: { es: 'Arquitectura', en: 'Architecture' },
  status: 'executed',
  existence: 'real',
  body: {
    es: [
      'Todo corrió en un solo equipo, mi estación de trabajo con Windows 11. En ella instalé el agente de Wazuh como servicio de Windows y levanté en Docker Desktop los tres contenedores oficiales: manager, indexer y dashboard.',
      'El agente vigila en tiempo real un directorio de prueba y lee los canales de eventos de Windows que Wazuh configura por defecto. Envía cada evento al manager, que lo evalúa contra las reglas y genera las alertas. El indexer las guarda y el dashboard las consulta; yo entro al dashboard desde el navegador del mismo equipo.',
      'Dibujé los diagramas a nivel lógico. Los puertos son los del compose single-node de `wazuh/wazuh-docker`.',
    ],
    en: [
      'Everything ran on one machine, my Windows 11 workstation. On it I installed the Wazuh agent as a Windows service and ran the three official containers in Docker Desktop: manager, indexer and dashboard.',
      'The agent watches a test directory in real time and reads the Windows event channels that Wazuh configures by default. It sends each event to the manager, which evaluates it against the rules and raises the alerts. The indexer stores them and the dashboard queries them; I open the dashboard from a browser on the same machine.',
      'I drew the diagrams at a logical level. The ports are those of the single-node compose in `wazuh/wazuh-docker`.',
    ],
  },
  evidence: [
    {
      id: 'topology',
      kind: 'diagram',
      diagram: 'topology',
      // 08 §5.1: nota al pie del diagrama de topología.
      note: {
        es: 'Componentes oficiales de Wazuh; despliegue con wazuh/wazuh-docker.',
        en: 'Official Wazuh components; deployed with wazuh/wazuh-docker.',
      },
      caption: {
        es: 'Un solo host físico. El agente corre como servicio de Windows y los tres componentes de Wazuh, en contenedores del mismo equipo.',
        en: 'One physical host. The agent runs as a Windows service and the three Wazuh components run in containers on the same machine.',
      },
      classification: { existence: 'real', data: 'repository', confidentiality: 'public' },
      source: {
        es: 'Dibujo propio. Puertos y versiones del compose single-node de `wazuh/wazuh-docker`, tag `v4.14.7`.',
        en: 'My own drawing. Ports and versions from the single-node compose in `wazuh/wazuh-docker`, tag `v4.14.7`.',
      },
    },
    {
      id: 'event-path',
      kind: 'diagram',
      diagram: 'event-path',
      note: { es: 'Redibujado a nivel lógico.', en: 'Redrawn at a logical level.' },
      caption: {
        es: 'Lo que añade cada etapa a un evento de integridad de archivos, desde el cambio hasta la consulta del analista.',
        en: 'What each stage adds to a file-integrity event, from the change to the analyst review.',
      },
      classification: { existence: 'real', confidentiality: 'public' },
      source: {
        es: 'Dibujo propio a partir de la documentación del lab.',
        en: 'My own drawing, based on the lab documentation.',
      },
    },
  ],
  limits: {
    es: [
      'Un segundo endpoint: el lab tiene un solo agente.',
      'Una red aislada o un segmento de red propio.',
      'Sysmon u otra telemetría de procesos.',
      'Active Response o integraciones externas.',
    ],
    en: [
      'A second endpoint: the lab has a single agent.',
      'An isolated network or a network segment of its own.',
      'Sysmon or any other process telemetry.',
      'Active Response or external integrations.',
    ],
  },
}

const deployment: LabChapter = {
  id: 'deployment',
  title: { es: 'Despliegue', en: 'Deployment' },
  status: 'executed',
  existence: 'real',
  body: {
    es: [
      'El stack es el Wazuh 4.14.7 oficial, desplegado con el compose single-node del repositorio `wazuh/wazuh-docker`. Lo mío es la configuración del endpoint, las pruebas, la investigación y la documentación.',
      'Sobre mi clon del repositorio upstream hice un solo cambio funcional: fijé `enrollment.dns` en `localhost` en la configuración del dashboard, para que el asistente de alta de agentes apunte al mismo equipo.',
      'Instalé el agente 4.14.7 en Windows 11. Quedó registrado en el grupo `default` y activo.',
    ],
    en: [
      'The stack is the official Wazuh 4.14.7, deployed with the single-node compose from the `wazuh/wazuh-docker` repository. My part is the endpoint configuration, the tests, the investigation and the documentation.',
      'On my clone of the upstream repository I made a single functional change: I set `enrollment.dns` to `localhost` in the dashboard configuration, so the agent enrollment wizard points to the same machine.',
      'I installed agent 4.14.7 on Windows 11. It enrolled in the `default` group and reported as active.',
    ],
  },
  evidence: [
    {
      id: 'ports',
      kind: 'table',
      table: {
        title: {
          es: 'Puertos del compose single-node upstream que usa el lab',
          en: 'Ports from the upstream single-node compose that the lab uses',
        },
        columns: { es: ['Puerto', 'Contenedor', 'Para qué'], en: ['Port', 'Container', 'Used for'] },
        rows: [
          {
            cells: {
              es: ['`1514/tcp`', 'manager', 'El agente envía sus eventos.'],
              en: ['`1514/tcp`', 'manager', 'The agent sends its events.'],
            },
          },
          {
            cells: {
              es: ['`1515/tcp`', 'manager', 'El agente se registra.'],
              en: ['`1515/tcp`', 'manager', 'The agent enrolls.'],
            },
          },
          {
            cells: {
              es: ['`55000/tcp`', 'manager', 'El dashboard consulta la API del manager.'],
              en: ['`55000/tcp`', 'manager', 'The dashboard calls the manager API.'],
            },
          },
          {
            cells: {
              es: ['`9200/tcp`', 'indexer', 'El dashboard consulta las alertas guardadas.'],
              en: ['`9200/tcp`', 'indexer', 'The dashboard queries the stored alerts.'],
            },
          },
          {
            cells: {
              es: [
                '`443` → `5601`',
                'dashboard',
                'Entro desde el navegador: el 443 del equipo llega al 5601 del contenedor.',
              ],
              en: [
                '`443` → `5601`',
                'dashboard',
                'I open it from the browser: port 443 on the machine maps to 5601 in the container.',
              ],
            },
          },
        ],
      },
      caption: {
        es: 'Las conexiones del diagrama de topología, con el puerto de cada una.',
        en: 'The connections in the topology diagram, with the port for each one.',
      },
      classification: { existence: 'real', data: 'repository', confidentiality: 'public' },
      source: {
        es: 'Archivo compose single-node de `wazuh/wazuh-docker`, tag `v4.14.7`.',
        en: 'Single-node compose file in `wazuh/wazuh-docker`, tag `v4.14.7`.',
      },
    },
  ],
  limits: {
    es: [
      'No documenté los pasos que ejecuté: la generación de certificados, el arranque del compose y la instalación del agente quedaron sin registrar.',
      'El hardening del despliegue no está documentado: ni si cambié las credenciales por defecto ni cómo quedaron expuestos los puertos publicados. Sobre eso no afirmo nada.',
      'Un solo nodo por componente, sin clúster.',
      'La configuración completa del agente no está publicada. De ella solo cito la directiva FIM.',
    ],
    en: [
      'I did not document the steps I ran: certificate generation, starting the compose and installing the agent went unrecorded.',
      'The hardening of the deployment is not documented: neither whether I changed the default credentials nor how the published ports were exposed. I make no claim about it.',
      'A single node per component, with no cluster.',
      'The full agent configuration is not published. From it I only quote the FIM directive.',
    ],
  },
}

const detection: LabChapter = {
  id: 'detection',
  title: { es: 'Detección', en: 'Detection' },
  status: 'executed',
  existence: 'real',
  body: {
    es: [
      'Mi única decisión de detección fue qué vigilar y en qué modo. Agregué al agente una directiva que vigila el directorio de prueba en tiempo real: un cambio se reporta cuando ocurre, sin esperar al siguiente escaneo programado de syscheck.',
      'Todo lo demás que disparó vino de los módulos y del ruleset que Wazuh trae por defecto: los canales de eventos de Windows, Security Configuration Assessment con el benchmark CIS de Windows 11, la detección de vulnerabilidades y el inventario del sistema. No escribí reglas ni decoders.',
    ],
    en: [
      'My only detection decision was what to watch and in which mode. I added a directive to the agent that watches the test directory in real time: a change is reported when it happens, without waiting for the next scheduled syscheck scan.',
      'Everything else that fired came from the modules and the ruleset Wazuh ships by default: the Windows event channels, Security Configuration Assessment with the CIS benchmark for Windows 11, vulnerability detection and the system inventory. I wrote no rules or decoders.',
    ],
  },
  evidence: [
    {
      id: 'fim-directive',
      kind: 'code',
      label: { es: 'XML', en: 'XML' },
      code: '<directories realtime="yes">C:\\SentinelTest</directories>',
      verbatim: true,
      caption: {
        es: 'La única configuración de detección propia del lab: syscheck vigila este directorio en tiempo real.',
        en: 'The only detection setting of my own in the lab: syscheck watches this directory in real time.',
      },
      classification: { existence: 'real', confidentiality: 'public' },
      source: {
        es: 'Configuración del agente (`ossec.conf`), tal como la cita la documentación del lab.',
        en: 'Agent configuration (`ossec.conf`), as quoted in the lab documentation.',
      },
    },
    {
      id: 'default-rules',
      kind: 'table',
      table: {
        title: {
          es: 'Reglas por defecto de Wazuh que dispararon en el lab',
          en: 'Default Wazuh rules that fired in the lab',
        },
        columns: {
          es: ['`rule.id`', 'Descripción', '`rule.level`', 'Módulo'],
          en: ['`rule.id`', 'Description', '`rule.level`', 'Module'],
        },
        rows: [
          {
            cells: {
              es: ['503', 'Wazuh agent started', '3', 'Agente'],
              en: ['503', 'Wazuh agent started', '3', 'Agent'],
            },
          },
          {
            cells: {
              es: ['506', 'Wazuh agent stopped', '3', 'Agente'],
              en: ['506', 'Wazuh agent stopped', '3', 'Agent'],
            },
          },
          {
            cells: {
              es: ['60104', 'Windows audit failure event', '5', 'Eventos de Windows'],
              en: ['60104', 'Windows audit failure event', '5', 'Windows events'],
            },
          },
          {
            cells: {
              es: ['60642', 'Software protection service scheduled successfully', '3', 'Eventos de Windows'],
              en: ['60642', 'Software protection service scheduled successfully', '3', 'Windows events'],
            },
          },
          {
            cells: {
              es: ['19005', 'SCA summary: CIS Microsoft Windows 11 Enterprise Benchmark', '9', 'SCA'],
              en: ['19005', 'SCA summary: CIS Microsoft Windows 11 Enterprise Benchmark', '9', 'SCA'],
            },
          },
          {
            cells: {
              es: ['19014', 'Cambio de estado de un control CIS', '9', 'SCA'],
              en: ['19014', 'Status change of a CIS control', '9', 'SCA'],
            },
          },
          {
            cells: {
              es: [
                '23502 / 23504',
                'Vulnerabilidad resuelta / vulnerabilidad detectada en un paquete',
                '3 / 7',
                'Vulnerabilidades',
              ],
              en: [
                '23502 / 23504',
                'Vulnerability resolved / vulnerability detected in a package',
                '3 / 7',
                'Vulnerabilities',
              ],
            },
          },
        ],
      },
      caption: {
        es: 'Lo que disparó sin que yo escribiera ninguna regla. En SCA y vulnerabilidades la descripción va resumida, sin el puntaje, el control ni el paquete.',
        en: 'What fired without me writing a single rule. For SCA and vulnerabilities the description is summarized, without the score, the control or the package.',
      },
      classification: { existence: 'real', data: 'repository', confidentiality: 'public' },
      source: {
        es: 'Vista de eventos de Threat Hunting en el Wazuh Dashboard, captura del 2026-08-13.',
        en: 'Threat Hunting events view in the Wazuh Dashboard, screenshot from 2026-08-13.',
      },
    },
  ],
  figuresAt: 1,
  limits: {
    es: [
      'No tengo una captura de una alerta FIM. La captura que el lab llamó «file-integrity-event» muestra eventos de agente, de Windows, de SCA y de vulnerabilidades; ninguno es de syscheck.',
      'No registré los `rule.id` de los eventos FIM de la prueba. Quedan marcados como no capturados.',
      'Sin reglas ni decoders propios y sin mapeo MITRE ATT&CK propio.',
      'No probé la detección de autenticación ni la de procesos.',
      'La vista Threat Hunting del dashboard la usé solo para revisar los eventos del lab.',
    ],
    en: [
      'I have no screenshot of a FIM alert. The screenshot the lab called “file-integrity-event” shows agent, Windows, SCA and vulnerability events; none of them comes from syscheck.',
      'I did not record the `rule.id` of the FIM events in the test. They stay marked as not captured.',
      'No custom rules or decoders, and no custom MITRE ATT&CK mapping.',
      'I did not test authentication or process detection.',
      'I used the dashboard’s Threat Hunting view only to review the lab’s events.',
    ],
  },
}

const test: LabChapter = {
  id: 'test',
  title: { es: 'Prueba controlada', en: 'Controlled test' },
  status: 'executed',
  existence: 'real',
  body: {
    es: [
      'Para validar el camino completo usé un cambio con resultado conocido. Con PowerShell escribí un archivo en el directorio vigilado y después lo sobreescribí con otro contenido, lo que cambia su checksum. Más tarde borré el archivo.',
      'No usé malware, exploits ni herramientas ofensivas. La prueba valida el pipeline con cambios que hice yo, en un directorio desechable de mi propio equipo.',
      'En el dashboard aparecieron la sobreescritura, como `Integrity checksum changed`, y el borrado, como `File deleted`. El evento de creación del archivo no se observó. El comando con el que borré el archivo no quedó documentado.',
    ],
    en: [
      'To validate the full path I used a change with a known outcome. With PowerShell I wrote a file in the watched directory and then overwrote it with different content, which changes its checksum. Later I deleted the file.',
      'I used no malware, exploits or offensive tools. The test validates the pipeline with changes I made myself, in a disposable directory on my own machine.',
      'The dashboard showed the overwrite, as `Integrity checksum changed`, and the deletion, as `File deleted`. The file creation event was not observed. The command I used to delete the file was not documented.',
    ],
  },
  evidence: [
    {
      id: 'test-commands',
      kind: 'code',
      label: { es: 'PowerShell', en: 'PowerShell' },
      code: [
        'Set-Content "C:\\SentinelTest\\test.txt" "SENTINEL TEST 001"',
        'Set-Content "C:\\SentinelTest\\test.txt" "SENTINEL TEST 002"',
      ].join('\n'),
      verbatim: true,
      caption: {
        es: 'La escritura inicial y la sobreescritura que cambia el contenido y el checksum.',
        en: 'The initial write and the overwrite that changes the content and the checksum.',
      },
      classification: { existence: 'real', confidentiality: 'public' },
      source: {
        es: 'Comandos de la prueba en la documentación del lab, sin sus comentarios.',
        en: 'Test commands from the lab documentation, without their comments.',
      },
    },
    {
      id: 'expected-observed',
      kind: 'table',
      table: {
        title: {
          es: 'Eventos esperados y observados en la prueba',
          en: 'Expected and observed events in the test',
        },
        columns: { es: ['Acción', 'Evento esperado', 'Observado'], en: ['Action', 'Expected event', 'Observed'] },
        rows: [
          {
            cells: {
              es: ['Primera escritura', 'Archivo creado', 'No observado'],
              en: ['First write', 'File created', 'Not observed'],
            },
          },
          {
            cells: {
              es: ['Sobreescritura', '`Integrity checksum changed`', 'Sí'],
              en: ['Overwrite', '`Integrity checksum changed`', 'Yes'],
            },
          },
          {
            cells: {
              es: ['Borrado', '`File deleted`', 'Sí. El comando de borrado no quedó documentado.'],
              en: ['Deletion', '`File deleted`', 'Yes. The delete command was not documented.'],
            },
          },
        ],
      },
      caption: {
        es: 'Lo esperado contra lo observado, incluida la fila que no se observó.',
        en: 'Expected against observed, including the row that was not observed.',
      },
      classification: { existence: 'real', confidentiality: 'public' },
      source: {
        es: 'Documentación de la prueba en el lab, agosto de 2026.',
        en: 'Test documentation in the lab, August 2026.',
      },
    },
  ],
  limits: {
    es: [
      'Una sola ejecución, con un archivo y un directorio. No prueba volumen ni cambios simultáneos.',
      'No hay captura de los eventos de la prueba ni sus `rule.id`.',
      'Sin telemetría de procesos: el evento no dice qué proceso escribió el archivo.',
      'Un cambio conocido prueba el camino esperado. No dice nada de evasión.',
    ],
    en: [
      'A single run, with one file and one directory. It does not test volume or concurrent changes.',
      'There is no screenshot of the test events and no `rule.id` for them.',
      'No process telemetry: the event does not say which process wrote the file.',
      'A known change tests the expected path. It says nothing about evasion.',
    ],
  },
}

const investigation: LabChapter = {
  id: 'investigation',
  title: { es: 'Investigación', en: 'Investigation' },
  status: 'executed',
  existence: 'real',
  body: {
    es: [
      'Ver un evento en el dashboard es el punto de partida. Para cada uno respondo las mismas preguntas: qué pasó, en qué endpoint, cuándo, qué lo detectó, qué evidencia adicional hay y si hace falta escalar.',
      'Separo tres términos. Un evento es telemetría que envía el agente. Una alerta es un evento que coincidió con una regla. Un incidente es una alerta que, después de investigarla, se confirma como no autorizada o maliciosa.',
      'El orden es validar el evento, identificar el endpoint, reconstruir la línea de tiempo, reunir contexto, asignar la severidad y decidir. El `rule.level` me sirve para priorizar, pero la severidad final la pongo con el contexto.',
      'Apliqué el método al cambio de la prueba. El `timestamp` coincidía con la ventana en que ejecuté los comandos, así que lo clasifiqué como bajo y benigno, un ejercicio de validación.',
    ],
    en: [
      'Seeing an event in the dashboard is where the work starts. For each one I answer the same questions: what happened, on which endpoint, when, what detected it, what other evidence there is and whether it needs escalation.',
      'I keep three terms apart. An event is telemetry the agent sends. An alert is an event that matched a rule. An incident is an alert that, after investigation, is confirmed as unauthorized or malicious.',
      'The order is: validate the event, identify the endpoint, rebuild the timeline, gather context, assign severity and decide. I use `rule.level` to prioritize, but I set the final severity from the context.',
      'I applied the method to the change from the test. The `timestamp` matched the window in which I ran the commands, so I classified it as low and benign, a validation exercise.',
    ],
  },
  evidence: [
    {
      id: 'decision-tree',
      kind: 'diagram',
      diagram: 'decision-tree',
      note: { es: 'Redibujado a nivel lógico.', en: 'Redrawn at a logical level.' },
      caption: {
        es: 'La decisión que sigue a cada alerta. En la prueba, la respuesta a la primera pregunta fue sí: documentar y cerrar.',
        en: 'The decision that follows each alert. In the test, the answer to the first question was yes: document and close.',
      },
      classification: { existence: 'real', confidentiality: 'public' },
      source: {
        es: 'Dibujo propio del árbol de decisión de la metodología de respuesta del lab.',
        en: 'My own drawing of the decision tree in the lab’s response methodology.',
      },
    },
    {
      id: 'alert-fields',
      kind: 'code',
      label: { es: 'Campos de la alerta', en: 'Alert fields' },
      code: ['timestamp', 'agent.id', 'agent.name', 'rule.id', 'rule.level', 'rule.description', 'location'].join('\n'),
      verbatim: true,
      caption: {
        es: 'Los campos que reviso en cada evento. Además miro los datos de syscheck: ruta, checksum y tipo de evento.',
        en: 'The fields I check on every event. I also look at the syscheck data: path, checksum and event type.',
      },
      classification: { existence: 'real', confidentiality: 'public' },
      source: {
        es: 'Método de investigación del lab. Nombres de campo tal como los muestra Wazuh.',
        en: 'The lab’s investigation method. Field names as Wazuh shows them.',
      },
    },
    {
      id: 'questions',
      kind: 'table',
      table: {
        title: {
          es: 'Las preguntas de la investigación, aplicadas a la prueba',
          en: 'The investigation questions, applied to the test',
        },
        columns: { es: ['Pregunta', 'Respuesta en la prueba'], en: ['Question', 'Answer for the test'] },
        rows: [
          {
            cells: {
              es: [
                '¿Qué pasó?',
                'Cambió el contenido de un archivo vigilado, y con él su checksum, dentro del directorio de prueba.',
              ],
              en: [
                'What happened?',
                'The content of a watched file changed, and with it its checksum, inside the test directory.',
              ],
            },
          },
          {
            cells: {
              es: ['¿En qué endpoint?', 'En el único del lab, mi estación de trabajo.'],
              en: ['On which endpoint?', 'The only one in the lab, my workstation.'],
            },
          },
          {
            cells: {
              es: ['¿Cuándo?', 'El `timestamp` del evento coincide con la hora en que ejecuté `Set-Content`.'],
              en: ['When?', 'The event `timestamp` matches the time I ran `Set-Content`.'],
            },
          },
          {
            cells: {
              es: ['¿Qué lo detectó?', 'syscheck (FIM), en modo tiempo real.'],
              en: ['What detected it?', 'syscheck (FIM), in real-time mode.'],
            },
          },
          {
            cells: {
              es: [
                '¿Qué evidencia adicional hay?',
                'Los eventos anteriores y posteriores de la misma ruta y el estado de conexión del agente.',
              ],
              en: [
                'What other evidence is there?',
                'The earlier and later events for the same path and the agent connection state.',
              ],
            },
          },
          {
            cells: {
              es: ['¿Hace falta escalar?', 'No. Coincide con una prueba conocida y autorizada.'],
              en: ['Does it need escalation?', 'No. It matches a known, authorized test.'],
            },
          },
        ],
      },
      caption: {
        es: 'Cada pregunta del método con su respuesta para el cambio de la prueba.',
        en: 'Each question in the method with its answer for the change in the test.',
      },
      classification: { existence: 'real', confidentiality: 'public' },
      source: {
        es: 'Método de investigación del lab, aplicado a la prueba de agosto de 2026.',
        en: 'The lab’s investigation method, applied to the August 2026 test.',
      },
    },
    {
      id: 'severity',
      kind: 'table',
      table: {
        title: { es: 'Modelo de severidad del lab', en: 'Severity model of the lab' },
        columns: { es: ['Severidad', 'Cuándo la asigno'], en: ['Severity', 'When I assign it'] },
        rows: [
          {
            cells: {
              es: ['Baja', 'Actividad esperada o autorizada que disparó una regla.'],
              en: ['Low', 'Expected or authorized activity that happened to trigger a rule.'],
            },
          },
          {
            cells: {
              es: ['Media', 'Actividad sin explicar, sin evidencia de compromiso.'],
              en: ['Medium', 'Unexplained activity with no evidence of compromise.'],
            },
          },
          {
            cells: {
              es: ['Alta', 'Actividad no autorizada con un impacto de seguridad plausible.'],
              en: ['High', 'Unauthorized activity with a plausible security impact.'],
            },
          },
          {
            cells: {
              es: ['Crítica', 'Compromiso confirmado o actividad maliciosa en curso.'],
              en: ['Critical', 'Confirmed compromise or malicious activity in progress.'],
            },
          },
        ],
      },
      caption: {
        es: '`rule.level` es una entrada para priorizar. La severidad final también pesa qué tan crítico es el equipo, si la actividad estaba planeada, cuántas veces se repite y qué otros eventos hay en la misma ventana.',
        en: '`rule.level` is an input for prioritizing. The final severity also weighs how critical the machine is, whether the activity was planned, how often it repeats and what other events share the window.',
      },
      classification: { existence: 'real', confidentiality: 'public' },
      source: {
        es: 'Metodología de respuesta del lab, agosto de 2026.',
        en: 'The lab’s response methodology, August 2026.',
      },
    },
  ],
  limits: {
    es: [
      'Investigué un evento cuya respuesta ya conocía.',
      'El lab recibió alertas que yo no generé, como una «Windows audit failure event», y no las investigué.',
      'No hay correlación entre fuentes: el lab no tiene telemetría de procesos ni de red.',
      'No investigué ningún incidente real.',
    ],
    en: [
      'I investigated an event whose answer I already knew.',
      'The lab received alerts I did not generate, such as a “Windows audit failure event”, and I did not investigate them.',
      'There is no correlation across sources: the lab has no process or network telemetry.',
      'I did not investigate any real incident.',
    ],
  },
}

const response: LabChapter = {
  id: 'response',
  title: { es: 'Respuesta', en: 'Response' },
  status: 'methodology-only',
  existence: 'real',
  body: {
    es: [
      'Escribí el ciclo de respuesta del lab con el estado real de cada fase. La preparación y la detección con su análisis existen y las usé. La contención y la erradicación están escritas como método y no las ejecuté: el lab no tiene Active Response, así que cualquier contención sería manual, en el mismo endpoint.',
      'La recuperación la verifiqué a mano: el agente reconecta, la regla 503, «Wazuh agent started», aparece en el dashboard y el directorio de prueba vuelve a su estado.',
      'Cada investigación se registra con la misma plantilla: fecha y hora, endpoint, regla (`rule.id`, `rule.level` y `rule.description`), observación inicial, hallazgos, indicadores, acciones tomadas, estado de la contención y de la recuperación, clasificación final y lecciones.',
    ],
    en: [
      'I wrote the lab’s response cycle with the real state of each phase. Preparation and detection with its analysis exist and I used them. Containment and eradication are written as method and I did not carry them out: the lab has no Active Response, so any containment would be manual, on the endpoint itself.',
      'I verified recovery by hand: the agent reconnects, rule 503, “Wazuh agent started”, shows up in the dashboard and the test directory returns to its state.',
      'Every investigation is recorded with the same template: date and time, endpoint, rule (`rule.id`, `rule.level` and `rule.description`), initial observation, findings, indicators, actions taken, containment and recovery status, final classification and lessons.',
    ],
  },
  evidence: [
    {
      id: 'phases',
      kind: 'table',
      table: {
        title: { es: 'Fases de respuesta y su estado en el lab', en: 'Response phases and their state in the lab' },
        columns: { es: ['Fase', 'Estado', 'Qué hay en el lab'], en: ['Phase', 'State', 'What the lab has'] },
        statusColumn: 1,
        rows: [
          {
            status: 'executed',
            cells: {
              es: ['Preparación', 'El stack, el agente y la directiva FIM.'],
              en: ['Preparation', 'The stack, the agent and the FIM directive.'],
            },
          },
          {
            status: 'executed',
            cells: {
              es: ['Detección y análisis', 'Las reglas de Wazuh y el dashboard para encontrar y revisar eventos.'],
              en: ['Detection and analysis', 'Wazuh rules and the dashboard to find and review events.'],
            },
          },
          {
            status: 'methodology-only',
            cells: {
              es: ['Contención', 'Sin Active Response. Sería manual, en el endpoint.'],
              en: ['Containment', 'No Active Response. It would be manual, on the endpoint.'],
            },
          },
          {
            status: 'methodology-only',
            cells: {
              es: ['Erradicación', 'Pasos descritos, sin herramientas ni automatización.'],
              en: ['Eradication', 'Steps described, with no tooling or automation.'],
            },
          },
          {
            status: 'executed',
            cells: {
              es: [
                'Recuperación',
                'Verificación manual: el agente reconecta (regla 503) y el directorio vuelve a su estado.',
              ],
              en: ['Recovery', 'Manual check: the agent reconnects (rule 503) and the directory returns to its state.'],
            },
          },
          {
            status: 'executed',
            cells: {
              es: ['Post-incidente', 'La documentación del lab.'],
              en: ['Post-incident', 'The lab documentation.'],
            },
          },
        ],
      },
      caption: {
        es: 'Cada fase con su estado real. Lo que solo está escrito como método lleva esa etiqueta.',
        en: 'Each phase with its real state. What exists only as written method carries that label.',
      },
      classification: { existence: 'real', confidentiality: 'public' },
      source: {
        es: 'Metodología de respuesta del lab, agosto de 2026.',
        en: 'The lab’s response methodology, August 2026.',
      },
    },
  ],
  limits: {
    es: [
      'Sin Active Response, sin contención ejecutada y sin playbooks probados.',
      'Sin SOAR, sin sistema de tickets y sin guardias.',
      'Ninguna alerta del lab llegó a incidente, así que el ciclo completo nunca se recorrió.',
    ],
    en: [
      'No Active Response, no containment carried out and no tested playbooks.',
      'No SOAR, no ticketing system and no on-call rotation.',
      'No alert in the lab became an incident, so the full cycle was never run.',
    ],
  },
}

const lessons: LabChapter = {
  id: 'lessons',
  title: { es: 'Lecciones aprendidas', en: 'Lessons learned' },
  status: 'in-progress',
  existence: 'real',
  body: {
    es: [
      'El documento de lecciones del lab quedó cortado después de su primer título. Estas cuatro salen de la evidencia de los capítulos anteriores y todavía las estoy redactando.',
    ],
    en: [
      'The lab’s lessons document stopped after its first heading. These four come from the evidence in the previous chapters, and I am still writing them.',
    ],
  },
  points: {
    es: [
      {
        title: 'Desplegar un SIEM no es tener detección.',
        text: 'Todo lo que disparó en el lab venía por defecto. Mi única decisión de detección fue qué directorio vigilar y en qué modo.',
      },
      {
        title: 'La evidencia se captura en el momento.',
        text: 'No registré los `rule.id` de la prueba y hoy no puedo reconstruirlos con certeza. Por eso figuran como no capturados.',
      },
      {
        title: 'El ruido viene de lo que no configuraste.',
        text: 'En la ventana de 24 horas de las capturas, un solo equipo sin actividad maliciosa acumuló alertas de SCA, de vulnerabilidades y de eventos de Windows, módulos que yo no configuré.',
      },
      {
        title: 'La evidencia se nombra por lo que muestra.',
        text: 'La captura que el lab llamó «file-integrity-event» no contiene ningún evento FIM. Su copia en este sitio lleva el nombre de lo que muestra: la vista de eventos de Threat Hunting.',
      },
    ],
    en: [
      {
        title: 'Deploying a SIEM is not the same as having detection.',
        text: 'Everything that fired in the lab came by default. My only detection decision was which directory to watch and in which mode.',
      },
      {
        title: 'Evidence is captured at the time.',
        text: 'I did not record the `rule.id` values from the test, and today I cannot rebuild them with certainty. That is why they are marked as not captured.',
      },
      {
        title: 'Noise comes from what you did not configure.',
        text: 'In the 24-hour window of the screenshots, a single machine with no malicious activity piled up alerts from SCA, vulnerabilities and Windows events, modules I did not configure.',
      },
      {
        title: 'Evidence is named after what it shows.',
        text: 'The screenshot the lab called “file-integrity-event” contains no FIM event. Its copy on this site is named after what it shows: the Threat Hunting events view.',
      },
    ],
  },
  evidence: [
    {
      id: 'lessons-evidence',
      kind: 'table',
      table: {
        title: { es: 'De dónde sale cada lección', en: 'Where each lesson comes from' },
        columns: { es: ['Lección', 'Evidencia en esta página'], en: ['Lesson', 'Evidence on this page'] },
        rows: [
          {
            anchor: 'detection',
            cells: {
              es: ['Desplegar un SIEM no es tener detección', 'Detección: la directiva FIM y las reglas por defecto'],
              en: [
                'Deploying a SIEM is not the same as having detection',
                'Detection: the FIM directive and the default rules',
              ],
            },
          },
          {
            anchor: 'test',
            cells: {
              es: ['La evidencia se captura en el momento', 'Prueba controlada: los `rule.id` no capturados'],
              en: ['Evidence is captured at the time', 'Controlled test: the `rule.id` values not captured'],
            },
          },
          {
            anchor: 'detection',
            cells: {
              es: ['El ruido viene de lo que no configuraste', 'Detección: lo que disparó por defecto'],
              en: ['Noise comes from what you did not configure', 'Detection: what fired by default'],
            },
          },
          {
            anchor: 'detection',
            cells: {
              es: ['La evidencia se nombra por lo que muestra', 'Detección: la captura que no contiene eventos FIM'],
              en: ['Evidence is named after what it shows', 'Detection: the screenshot that holds no FIM event'],
            },
          },
        ],
      },
      caption: {
        es: 'Cada lección apunta al capítulo donde está su evidencia.',
        en: 'Each lesson points to the chapter that holds its evidence.',
      },
      classification: { existence: 'real', confidentiality: 'public' },
      source: { es: 'Los capítulos de esta página.', en: 'The chapters on this page.' },
    },
  ],
  limits: {
    es: [
      'El lab no registra los problemas que encontré al montarlo ni cómo los resolví: sus documentos de troubleshooting y de metodología también quedaron cortados.',
    ],
    en: [
      'The lab does not record the problems I hit while setting it up or how I solved them: its troubleshooting and methodology documents also stopped short.',
    ],
  },
}

/** Los siete capítulos, en el orden del ciclo del lab (08 §7.2: numeración 1–7 permitida). */
export const labChapters: readonly LabChapter[] = [
  architecture,
  deployment,
  detection,
  test,
  investigation,
  response,
  lessons,
]
