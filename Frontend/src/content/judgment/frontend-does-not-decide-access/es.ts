// Blueprint 02 §Engineering Judgment (afirmación, contexto, cuándo estaría equivocada, evidencia) y 05
// §Voz y honestidad. Hechos del caso de la plataforma (decisión de autorización y sección de seguridad,
// confirmadas por César) y de 07-current-projects/quantum-erp-rental.md §9, E1. Texto fuente.
import type { EssayProse } from '../../schema'

export const es = {
  claim: [
    'Quién puede hacer qué se decide en el servidor, en cada petición y con datos que el propio servidor emite. El frontend puede usar esos permisos para no mostrar un botón que no va a funcionar. Eso mejora la interfaz, pero no protege nada: cualquiera puede llamar a la API sin pasar por ella.',
    'La regla tiene una segunda parte. La decisión pasa por el mismo punto sin importar de dónde venga la operación: una llamada desde la interfaz y un paso de un workflow piden permiso de la misma forma.',
  ],
  context: [
    'Lo aprendí en la plataforma de operaciones que diseñé en Brandex. En su primera versión, el frontend decidía el nivel de acceso de cada usuario a partir de un dato que el backend nunca emitía. El alcance por departamento nunca se evaluaba, y una de las vistas solo se alcanzaba con un selector pensado para desarrollo.',
    'En la segunda versión, el servicio de identidad es la fuente de verdad y decide cada permiso. Es el punto de decisión (PDP): combina al usuario, el permiso y el alcance por departamento, y si algo falla, deniega. El runtime aplica esa decisión (PEP) en cada petición, antes de despachar la operación al motor que corresponde. El PDP quedó dentro del servicio de identidad, con criterios escritos para extraerlo cuando haga falta, en lugar de un servicio de autorización propio desde el principio.',
    'Un spike sobre el motor de workflows encontró que sus pasos no pasaban por ese control. Era una vía para saltarse la autorización. La cerré antes de construir encima, y hoy cada paso de un workflow pasa por el mismo PEP que una llamada del frontend.',
    'El costo es la disponibilidad. Si el PDP no responde, la operación se deniega, así que todo lo que requiere permisos depende de él. Una caché de decisiones de vida corta le quita carga; si la caché falla, el runtime consulta al PDP y nunca permite ni niega por su cuenta. A cambio, un cambio de permisos puede tardar en aplicarse hasta que la caché vence.',
  ],
  wrong: [
    'Estaría equivocada en una aplicación que tiene que funcionar sin conexión. Ahí el cliente necesita decidir de forma provisional qué deja hacer, porque el servidor no está. La regla se sostiene a medias: el servidor vuelve a validar cada operación al sincronizar y puede rechazarla, y la interfaz tiene que estar preparada para deshacer algo que el usuario ya vio aceptado.',
    'También cuando el servidor no puede leer los datos, como en un sistema con cifrado de extremo a extremo. El acceso al contenido lo decide quién tiene la clave, y eso ocurre en el cliente. El servidor solo controla quién recibe los datos cifrados.',
    'Y centralizar cada decisión tiene un costo que no siempre se justifica. Para datos que cualquier usuario autenticado puede ver, consultar al PDP en cada lectura agrega una dependencia sin proteger nada adicional.',
  ],
  evidence: [
    'El caso de estudio de la plataforma describe la decisión de autorizar en el servidor, con sus opciones y su costo. Su sección de seguridad muestra el recorrido de una petición hasta el PEP y el PDP, y explica cómo se cerró la vía que dejaban abierta los pasos de workflow. La tabla de modos de falla registra qué pasa cuando el PDP no responde.',
    'La decisión también quedó registrada en un ADR del proyecto. El repositorio es privado, así que el caso la resume sin exponerlo.',
  ],
} satisfies EssayProse
