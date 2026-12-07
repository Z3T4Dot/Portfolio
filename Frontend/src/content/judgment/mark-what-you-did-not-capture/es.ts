// Blueprint 02 §Engineering Judgment (afirmación, contexto, cuándo estaría equivocada, evidencia) y 05
// §Voz y honestidad. Hechos de 08 §5.3 (rule.id no capturados; la captura cuyo nombre no coincide con lo
// que muestra), §5.4 (esperado frente a observado) y §9; del contrato de autenticidad (00) y de
// content/schema.ts (`Pending`). Las reglas 550 y 553 se nombran como esperables, nunca como observadas
// (08 §11). Texto fuente.
import type { EssayProse } from '../../schema'

export const es = {
  claim: [
    'Si no registré un dato en el momento, lo marco como no capturado. No lo completo después con lo que probablemente fue. Un valor reconstruido se lee igual que uno observado, y quien lo lee no tiene forma de distinguirlos.',
    'La regla vale igual para la evidencia de un laboratorio y para las cifras de un caso de estudio. Lo que falta se dice que falta, y lo que se puede volver a medir se vuelve a medir.',
  ],
  context: [
    'Lo aprendí documentando una prueba en el Wazuh SOC Lab, mi laboratorio personal de detección. Configuré File Integrity Monitoring en tiempo real sobre `C:\\SentinelTest`, escribí y sobreescribí un archivo con PowerShell y después lo borré. En el momento no anoté el `rule.id` ni el `rule.level` de las alertas que generó la prueba.',
    'En el ruleset por defecto de Wazuh, esos cambios suelen corresponder a reglas como la 550, checksum cambiado, y la 553, archivo borrado. Pero no las vi en esta prueba. La documentación del lab dice «Not captured in this lab run», y el sitio no publica esos números como observados.',
    'La tabla de la prueba compara lo esperado con lo observado. La sobreescritura y el borrado aparecieron. La creación inicial del archivo, que esperaba ver, no apareció, y esa fila sigue en la tabla, marcada como no reportada.',
    'Al revisar el lab para este portafolio apareció un error mío en el sentido contrario. Una captura del repositorio se llama `file-integrity-event` y no muestra ningún evento de integridad de archivos: muestra la vista de eventos de Threat Hunting con eventos del agente, de Windows y de otros módulos. El nombre afirmaba algo que la imagen no contiene.',
  ],
  wrong: [
    'Estaría equivocada cuando la reconstrucción es determinista y se puede verificar. Si un archivo sigue igual, recalcular su hash da el mismo resultado que haberlo anotado. Un conteo hecho hoy sobre un commit fijo del repositorio vale lo mismo que uno hecho ese día. En esos casos reconstruyo y lo etiqueto: qué recalculé, cuándo y desde qué fuente.',
    'Las reglas 550 y 553 no entran en esa categoría. Qué regla dispara depende de la versión y de la configuración, y suponerlo sería escribir lo probable como observado.',
    'Y marcar un hueco no reemplaza cerrarlo. Si la prueba se puede repetir, lo que corresponde es repetirla y capturar la alerta completa. En el lab, esa es la tarea pendiente que más evidencia agregaría.',
  ],
  evidence: [
    'El capítulo de la prueba controlada del Wazuh SOC Lab documenta lo esperado frente a lo observado, con la fila que no se observó. El capítulo de detección documenta la configuración de File Integrity Monitoring y la evidencia que todavía falta.',
    'Este sitio aplica el mismo principio a su propio contenido. Cada proyecto declara si existe y qué tan confidencial es, y cada número declara su fuente: medido, del repositorio o simulado. Un número sin fuente no se publica. Un dato que todavía no tengo queda marcado como pendiente, y en producción no se muestra nada en su lugar. El ADR-0004 registra esa decisión y cómo se verifica.',
  ],
} satisfies EssayProse
