// Blueprint 02 §Engineering Judgment (afirmación, contexto, cuándo estaría equivocada, evidencia) y 05
// §Voz y honestidad. Hechos de la sección de seguridad y de los failure modes del caso de la plataforma
// (confirmados por César) y de 07-current-projects/quantum-erp-rental.md §6 y §9, E3. No se afirma qué
// motivó la detección de reutilización (07: PENDIENTE). Texto fuente.
import type { EssayProse } from '../../schema'

export const es = {
  claim: [
    'Un token de acceso firmado se verifica sin consultar a nadie, y por eso mismo cuesta retirarlo antes de que venza. La sesión real vive en el refresh token, que dura más y sirve para pedir tokens nuevos. Quien lo robe puede seguir pidiendo tokens mientras siga siendo válido.',
    'Por eso cada refresh token sirve una sola vez. Al usarlo, el servidor lo reemplaza por otro. Si alguien presenta uno que ya se usó, existen dos copias del mismo token y una no está en manos del usuario. Como no hay forma de saber cuál, se revocan todas las sesiones de esa cuenta y queda un evento de auditoría.',
  ],
  context: [
    'Lo apliqué al implementar la identidad de la plataforma de operaciones que diseñé en Brandex. Los tokens de acceso son JWT firmados con RS256, de vida corta, y la clave pública se publica en un endpoint JWKS. Los refresh tokens se guardan como hash, así que leer la base de datos no entrega tokens que se puedan usar.',
    'La rotación es atómica. Entre leer el token y reemplazarlo no puede colarse una segunda petición con el mismo valor, porque ese hueco es justo el que la detección necesita cerrar.',
    'El token de acceso lleva una versión de sesión que el gateway comprueba en cada petición. Así, cuando las sesiones se revocan, los tokens de acceso que ya circulaban dejan de servir aunque su firma siga siendo válida.',
    'Esa comprobación depende de Redis, y para su caída hay una decisión explícita: el gateway sigue validando la firma, omite el chequeo de revocación y deja un registro. Un token revocado sirve entonces hasta que vence. El riesgo queda acotado por la vida corta del token. La alternativa, fallar cerrado, haría que una caída de Redis dejara sin acceso a todos los usuarios.',
  ],
  wrong: [
    'La regla supone que un cliente legítimo usa cada refresh token una sola vez. Con redes inestables eso no se cumple: el cliente pide un token nuevo, el servidor rota, la respuesta se pierde y el cliente reintenta con el token anterior. Lo mismo pasa con varias pestañas que refrescan a la vez. La regla estricta trata a ese usuario como si le hubieran robado la sesión y lo saca de todas partes.',
    'Si esos cierres falsos se vuelven frecuentes, las salidas conocidas son una ventana corta en la que el token anterior todavía se acepta, o un cliente que coordina el refresco entre pestañas. Las dos debilitan la detección, y hay que decidir cuánto.',
    'Tampoco aporta lo mismo en un cliente confidencial, por ejemplo un backend que se autentica ante el servidor de identidad para refrescar. Ahí un refresh token robado no basta sin las credenciales del cliente, y rotar agrega estado y fallas a cambio de poco.',
  ],
  evidence: [
    'La sección de seguridad del caso de estudio de la plataforma describe la rotación atómica, la detección de reutilización con revocación de todas las sesiones y la versión de sesión que valida el gateway.',
    'La tabla de modos de falla del mismo caso registra qué pasa cuando Redis no responde en el borde: el gateway omite el chequeo de revocación, lo registra y sigue validando la firma, y un token revocado sigue siendo válido hasta que vence.',
  ],
} satisfies EssayProse
