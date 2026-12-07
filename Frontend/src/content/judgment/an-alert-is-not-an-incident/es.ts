// Blueprint 02 §Engineering Judgment (afirmación, contexto, cuándo estaría equivocada, evidencia) y 05
// §Voz y honestidad. Hechos de 08 §1, §2 (atribución del stack), §5.4–§5.6 y §9; el contraejemplo es el
// de 08 §9. No se afirma nada de 08 §11 (sin threat hunting, sin incidente real, sin Active Response).
// Texto fuente.
import type { EssayProse } from '../../schema'

export const es = {
  claim: [
    'Una alerta dice que un evento coincidió con una regla. Para llamarla incidente hace falta algo más: investigarla y confirmar que lo ocurrido no estaba autorizado o fue malicioso. Hasta entonces, trato toda alerta como no confirmada.',
    'Con la severidad pasa algo parecido. El nivel que trae la regla es una entrada para empezar, y la severidad final la decido con el contexto que reúne la investigación.',
  ],
  context: [
    'Lo practiqué en el Wazuh SOC Lab, un laboratorio personal que construí en agosto de 2026. El stack es el Wazuh 4.14.7 oficial, desplegado con el compose single-node del repositorio `wazuh/wazuh-docker`, con un agente en un endpoint con Windows 11. Lo mío es la configuración del endpoint, las pruebas, la investigación y la documentación.',
    'Configuré File Integrity Monitoring en tiempo real sobre un directorio de prueba y generé cambios controlados con PowerShell. La sobreescritura y el borrado del archivo aparecieron en el dashboard; la creación inicial, no. Después escribí el método: validar el evento, identificar el endpoint, reconstruir la línea de tiempo, reunir contexto, asignar la severidad y decidir.',
    'El documento de respuesta del lab separa los términos. Un evento es telemetría. Una alerta es un evento que coincidió con una regla. Un incidente es una alerta que, después de investigarla, se confirma como no autorizada o maliciosa. Con esa separación investigué el cambio de la prueba: coincidía con la ventana en que yo lo hice, y lo clasifiqué como bajo y benigno, un ejercicio de validación.',
    'El lab también recibió alertas que yo no generé, de los módulos que Wazuh trae por defecto. Una fue la regla 60104, «Windows audit failure event». No la investigué, así que, según este mismo criterio, sigue siendo una alerta sin clasificar.',
  ],
  wrong: [
    'Estaría equivocada con señales de alta fidelidad. Si alguien abre un archivo señuelo que nadie tiene motivos para tocar, o usa un honeytoken, la alerta ya es el incidente. Esperar a una investigación completa antes de contener es el error, porque esa señal se diseñó para no dar falsos positivos.',
    'También se vuelve una excusa cuando las alertas se acumulan sin revisar. Separar alerta de incidente sirve si cada alerta se investiga o se descarta con una razón escrita. Si nadie las mira, la distinción solo sirve para no actuar.',
  ],
  evidence: [
    'El capítulo de investigación del Wazuh SOC Lab muestra la distinción entre evento, alerta e incidente, las preguntas que respondo para cada alerta y el modelo de severidad de cuatro niveles. El capítulo de la prueba controlada muestra los cambios que generé y lo que se observó.',
    'La evidencia tiene límites que conviene decir. Investigué un evento cuya respuesta ya conocía; aplicar el método a una alerta que no generé es otra prueba, y todavía no la hice. En el capítulo de respuesta, la contención y la erradicación figuran como metodología, sin ejecutar.',
  ],
} satisfies EssayProse
