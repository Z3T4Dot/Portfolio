// Blueprint 10 §Formato, 09 §2 (G3, G4), §6.7 y §20 (punto 3), y el código al 2026-10-20:
// game/hub/missions (MissionApp, MissionToast), game/hub/os y game/hub/server/setup (instaladores sin
// límite de tiempo) y game/hub/state/HubProvider.tsx (reloj simulado). Texto fuente; lo aprueba César (C5).
import type { AdrProse } from '../../schema'

export const es = {
  context: [
    'El primer diseño de la Misión 01 era en tiempo real: paquetes que cruzaban la pantalla y se bloqueaban con reflejos. Una mecánica así choca con WCAG 2.2.1 (tiempo ajustable) y no se puede jugar con lector de pantalla.',
    'La propuesta original era ofrecer un modo sin límite de tiempo como equivalente accesible, con el mismo contenido y puntajes separados.',
  ],
  decision: [
    'Ninguna misión tiene límite de tiempo. Se juegan desde las consolas del juego, leyendo logs y escribiendo comandos, al ritmo de cada jugador. La comprobación de cada objetivo lee el estado de la simulación, no el reloj.',
  ],
  alternatives: [
    {
      option: 'Tiempo real, con un modo sin límite como equivalente',
      whyNot:
        'Era la propuesta original. Obligaba a mantener dos modos y dos puntajes, y el modo en tiempo real no se podía seguir con lector de pantalla.',
    },
    {
      option: 'Solo ajustar la velocidad',
      whyNot: 'Sigue pidiendo reflejos y no resuelve el uso con lector de pantalla.',
    },
    {
      option: 'Declarar el tiempo como esencial',
      whyNot:
        'Las misiones tratan de leer y decidir; el tiempo no es esencial para eso, así que la excepción de WCAG no aplica.',
    },
  ],
  tradeoffs: {
    gains: [
      'Un solo modo que probar y un solo puntaje.',
      'Se juega entero con teclado y con lector de pantalla, porque los logs y los objetivos son texto.',
    ],
    losses: ['El juego pierde el componente de reflejos.'],
  },
  consequences: [
    'Los objetivos y el cierre de cada misión se anuncian en una región `role="status"`.',
    'Las instalaciones del PC y del servidor muestran un indicador de progreso que no exige nada en un tiempo dado.',
    'El reloj simulado del servidor corre al ritmo real mientras la página está visible y se pausa cuando la pestaña queda oculta.',
  ],
  revisitIf: [
    'Una misión nueva necesita tiempo real: vuelve el modo sin límite como equivalente.',
    'El reloj simulado del servidor llega a decidir el resultado de una misión.',
  ],
  changes: [
    {
      date: '2026-10-19',
      text: 'La Misión 01 se reescribió para jugarse dentro del juego, contra el servidor simulado y desde la consola. Sin tiempo real, el modo sin límite pasó a ser el único y ya no hay puntajes separados.',
    },
  ],
} satisfies AdrProse
