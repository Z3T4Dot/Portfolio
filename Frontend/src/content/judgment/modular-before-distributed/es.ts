// Blueprint 02 §Engineering Judgment (afirmación, contexto, cuándo estaría equivocada, evidencia) y 05
// §Voz y honestidad. Hechos del caso de la plataforma (decisiones y lecciones confirmadas por César) y
// de 07-current-projects/quantum-erp-rental.md; conteo DEL REPOSITORIO del 2026-10-05. Texto fuente.
import type { EssayProse } from '../../schema'

export const es = {
  claim: [
    'Una frontera entre módulos tiene que hacerse cumplir. Poner cada módulo en su propio proceso es una forma de lograrlo, y es la más cara de operar. Hoy empezaría con un monolito modular o con pocos procesos, y sostendría las fronteras con pruebas de arquitectura que corren en CI.',
    'Llevaría un módulo a su propio proceso cuando aparezca una razón operacional concreta: aislar sus fallos, escalarlo o desplegarlo por separado, o atender una carga muy distinta a la del resto. Sin esa razón, distribuir agrega trabajo de operación y no agrega desacoplamiento.',
  ],
  context: [
    'Lo aprendí en la plataforma de operaciones que diseñé en Brandex. En su primera versión, un servicio central concentraba casi todo y el gateway le enviaba casi todas las rutas. Esa versión tuvo problemas de estabilidad, mantenibilidad y rendimiento, y me enseñó lo que cuesta el acoplamiento.',
    'Para la segunda versión diseñé un SDK y un runtime propios, de modo que los motores de negocio no se conocieran entre sí. El runtime resuelve cada petición, aplica la autorización y orquesta la ejecución. Las pruebas de arquitectura vigilan esa frontera en CI; por ejemplo, impiden que el runtime importe clases de dominio.',
    'Después llevé la frontera hasta 15 procesos independientes. No quería que dependiera solo de una convención de código. Buscaba aislamiento real de ejecución, la opción de desplegar y escalar cada capacidad por su cuenta y una arquitectura lista para crecer con más servicios y más personas. También quería validar el modelo en condiciones parecidas a las de un sistema distribuido.',
    'El costo apareció en la operación. Éramos tres personas con un solo servidor. Los 15 procesos sumaron complejidad que el desacoplamiento lógico no necesitaba, y el despliegue y el escalado independientes quedaron como posibilidad: el pipeline despliega las 15 imágenes juntas, en el mismo servidor. Lo que mantenía separados a los motores eran el SDK, el runtime y las pruebas de arquitectura, y eso lo conservaría igual.',
  ],
  wrong: [
    'Esta regla supone que la frontera se puede verificar dentro de un mismo proceso. Si el lenguaje o las herramientas no permiten escribir pruebas de arquitectura, o si nadie las mantiene, un monolito modular se va pareciendo al servicio central de la primera versión. En ese caso, un proceso aparte es la frontera más fácil de sostener, y eso fue parte de mi razonamiento al separar.',
    'También estaría equivocada si la razón operacional existe desde el primer día. Cuando se sabe desde el inicio que un componente tendrá una carga muy distinta o un ciclo de despliegue propio, separarlo más tarde cuesta más: el resto del código ya asumió llamadas locales, que comparten transacción y no fallan por la red.',
    'Y no aplica cuando lo que hay que aprender es el comportamiento distribuido. Un solo proceso no muestra qué pasa con un timeout entre servicios o con un mensaje que llega dos veces. Si eso es lo que se quiere validar, la distribución es el experimento, y su costo se acepta sabiendo para qué es.',
  ],
  evidence: [
    'El caso de estudio de la plataforma documenta las dos decisiones con su contexto, sus opciones y su costo: el SDK y el runtime con la frontera verificada en CI, y la separación en procesos independientes. En la segunda respondo si la repetiría, con los matices que explico aquí, y las lecciones del caso cuentan qué haría hoy.',
    'Las pruebas de arquitectura corren en el mismo CI que compila y prueba todo el backend en cada push y pull request. El número de servicios desplegables es un conteo del repositorio del 5 de octubre de 2026.',
    'Este sitio sigue la misma regla a menor escala. Es un solo frontend dividido en capas y features, y una regla de ESLint impide, por ejemplo, que una feature importe otra. El sitio todavía no tiene CI, así que hoy esa regla se verifica al ejecutar `npm run lint`. El ADR-0007 registra la decisión y cuándo revisarla: si el sitio crece al punto de necesitar paquetes separados.',
  ],
} satisfies EssayProse
