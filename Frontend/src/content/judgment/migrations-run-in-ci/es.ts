// Blueprint 02 §Engineering Judgment (afirmación, contexto, cuándo estaría equivocada, evidencia) y 05
// §Voz y honestidad. Hechos de la sección de implementación y de las lecciones del caso de la plataforma
// (confirmadas por César), del principio de About y de 07-current-projects/quantum-erp-rental.md §9, E6;
// conteo DEL REPOSITORIO del 2026-10-05. Texto fuente.
import type { EssayProse } from '../../schema'

export const es = {
  claim: [
    'Si ninguna prueba aplica las migraciones sobre una base de datos limpia, el primer entorno que las prueba es producción. Una suite puede pasar completa sin haber ejecutado una sola línea de SQL. Las pruebas que no tocan la base de datos no pueden fallar por una migración rota, por buenas que sean.',
    'Por eso considero validado un despliegue solo cuando el sistema levanta desde cero en CI, con una base vacía, todas las migraciones aplicadas en orden y el proceso real de arranque.',
  ],
  context: [
    'Lo aprendí con un deploy de la plataforma de operaciones que diseñé en Brandex. El deploy dejó de levantar. Los 352 tests pasaban porque ninguno tocaba SQL real, y dos migraciones no aplicaban sobre una base vacía. No afectó a usuarios.',
    'En esa plataforma, cada servicio tiene su propia base de datos lógica y aplica sus propias migraciones. Diagnostiqué el fallo y agregué una compuerta de CI que aplica todas las migraciones sobre un Postgres limpio. También agregué otra que verifica que cada servicio esté en la matriz de CI y en los archivos de Compose.',
    'Esas compuertas quedaron junto a las demás del despliegue. El pipeline aplica las migraciones sobre un PostgreSQL 16 vacío, corre la suite completa, construye las imágenes, despliega y espera a que cada servicio esté sano. Si el sistema no puede levantar desde cero en CI, no doy el despliegue por validado. La compuerta agrega tiempo a cada despliegue, y ese tiempo no lo medí.',
  ],
  wrong: [
    'Una base limpia prueba la cadena de migraciones desde cero. No prueba una migración sobre los datos que ya existen. Agregar una columna obligatoria a una tabla que ya tiene filas, o crear un índice único donde hay duplicados, pasa la compuerta y falla en producción. Para esos cambios hay que ensayar sobre datos con la forma de los reales, y la regla tal como la escribí daría una confianza que no merece.',
    'Tampoco basta cuando el historial se consolida. Si las migraciones antiguas se reemplazan por una línea base, el CI recorre un camino que producción nunca recorrió, y producción sigue con el suyo. La compuerta pasa sobre un esquema al que producción llegó por otra ruta.',
    'Y en un prototipo con una base desechable, que se recrea desde cero en cada despliegue, la compuerta repite lo que el despliegue ya hace. Ahí cada despliegue ya es la prueba desde cero, y una compuerta aparte solo suma tiempo.',
  ],
  evidence: [
    'El caso de estudio de la plataforma cuenta el incidente en su sección de implementación, junto con las compuertas del pipeline, y lo retoma en las lecciones. La plataforma suma 120 migraciones entre todos sus servicios, según un conteo del repositorio del 5 de octubre de 2026.',
  ],
} satisfies EssayProse
