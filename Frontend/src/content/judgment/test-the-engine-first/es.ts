// Blueprint 02 §Engineering Judgment (afirmación, contexto, cuándo estaría equivocada, evidencia) y 05
// §Voz y honestidad. Hechos de la sección de implementación del caso de la plataforma (confirmada por
// César) y de 07-current-projects/quantum-erp-rental.md §3 y §9, E4; conteo DEL REPOSITORIO del
// 2026-10-05. Texto fuente.
import type { EssayProse } from '../../schema'

export const es = {
  claim: [
    'Un componente propio que nunca corrió de punta a punta no está probado, aunque sus pruebas unitarias pasen. Antes de que algo con valor dependa de él, lo hago correr completo, por el camino feliz y con fallas, y no construyo encima hasta cerrar los problemas que aparezcan.',
    'En la práctica, eso es un spike que funciona como compuerta: termina con una tabla de resultados y una decisión. Si el componente no pasa, el trabajo que iba a apoyarse en él espera.',
  ],
  context: [
    'Lo aprendí con el motor de workflows de la plataforma de operaciones que diseñé en Brandex. El motor vive dentro del runtime. El primer flujo de negocio que iba a correr sobre él era la redención de beneficios del portal interno: reservar stock, congelar saldo, esperar la decisión de un administrador y después capturar o liberar.',
    'Antes de construir ese flujo, un spike obligatorio mostró que el motor nunca había corrido de punta a punta. Encontró tres bugs: un paso fallido terminaba marcado como completado, el listener de eventos nunca arrancaba y había eventos duplicados. También encontró cinco huecos de diseño.',
    'Uno de los huecos era de autorización: los pasos de un workflow no pasaban por el mismo control que una llamada del frontend, así que un workflow podía saltarse los permisos. Otro era de correlación: cuando llega el evento que reanuda una ejecución, tiene que despertar solo la ejecución que corresponde.',
    'Corregí los bugs y cerré los huecos de autorización, correlación y transporte antes de tocar saldo o stock. Hoy los filtros de una espera se resuelven al suspender, y si un filtro queda vacío, el paso falla. El consumo de eventos confirma cada mensaje solo después de procesarlo, reclama los pendientes al volver a suscribirse y descarta duplicados por id de evento. El flujo de redención quedó implementado de punta a punta y verificado contra el entorno desplegado.',
  ],
  wrong: [
    'La regla tiene un costo: el spike retrasa el primer flujo de negocio. Cuando lo que está en juego es poco y se puede deshacer, como un prototipo interno sin saldo ni inventario, construir el primer flujo ya es la prueba, y un spike aparte solo demora lo que ese flujo habría enseñado.',
    'Tampoco aplica igual a un componente maduro de terceros, con años de uso. Ahí lo que hay que probar es la integración y la configuración propias, no el motor.',
    'Y un spike solo prueba lo que uno sabe preguntarle. El motor tiene 40 métodos de prueba unitarios, pero ninguna prueba de integración contra un Redis real. Algunas partes del diseño siguen sin implementarse: el lenguaje de los workflows acepta políticas de reintento que el ejecutor no aplica, y una espera por tiempo suspende la ejecución sin que nada la reanude. El caso las presenta como diseñadas y no implementadas.',
  ],
  evidence: [
    'La sección de implementación del caso de estudio de la plataforma cuenta el spike, los bugs y los huecos, y separa lo que el motor hace de lo que solo está diseñado. La sección de seguridad explica por qué cada paso de workflow pasa hoy por el mismo PEP que una llamada del frontend.',
    'Los métodos de prueba del motor son un conteo del repositorio del 5 de octubre de 2026.',
  ],
} satisfies EssayProse
