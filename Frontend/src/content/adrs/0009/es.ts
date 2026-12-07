// Blueprint 10 §Formato, 09 §2 (G1, G2, G5, G8 y sus alternativas), §3 (reescrito el 2026-10-19), §4 y
// §9, y el código al 2026-10-20: game/core/rng.ts, game/hub/server/sim, game/hub/missions/engines,
// game/hub/shell, game/hub/state, game/hub/scene, game/hub/audio y routes/cyber-ops.tsx. Texto fuente.
import type { AdrProse } from '../../schema'

export const es = {
  context: [
    'Cyber Ops es un juego de seguridad simulado: el jugador opera su propio servidor desde consolas, detecta incidentes y lo recupera. La mecánica es leer texto (logs, peticiones, salidas de comandos) y escribir comandos.',
    'El juego tiene que poder probarse sin navegador, jugarse con teclado y con lector de pantalla, y no pesar en el resto del sitio. No hay backend (ADR-0002).',
  ],
  decision: [
    'La lógica es TypeScript puro y determinista. La simulación del servidor, los motores de las misiones y el intérprete de la consola reciben un estado y una acción y devuelven el estado nuevo. No leen el reloj ni `Math.random`: el tiempo entra como una acción y el azar sale de un RNG con semilla (mulberry32) que vive en el estado. React solo dibuja.',
    'Las vistas son DOM: HTML, SVG y CSS. La sala es un cuarto 3D hecho con transformaciones de CSS, y cada objeto que se puede usar es un botón HTML. El progreso se guarda solo en `localStorage`, y el juego entra por import dinámico desde su ruta.',
  ],
  alternatives: [
    {
      option: 'La lógica dentro de los componentes',
      whyNot: 'Los tests necesitarían DOM, y la misma semilla no garantizaría la misma partida.',
    },
    {
      option: 'Una librería de juegos',
      whyNot: 'Trae su propio modelo y su peso para un juego que es, sobre todo, texto.',
    },
    {
      option: 'Canvas 2D o WebGL',
      whyNot:
        'Leer logs y peticiones es la mecánica. En el DOM eso trae accesibilidad, selección de texto, zoom, traducción y las fuentes del sitio sin trabajo extra; en Canvas habría que construir un árbol accesible paralelo.',
    },
    {
      option: 'Un backend con ranking',
      whyNot: 'Exige servidor, moderación y protección contra trampas, y la primera versión no tiene backend.',
    },
    {
      option: 'Sin persistencia',
      whyNot: 'Guardar el avance es útil y no contiene datos personales. Perderlo al recargar no aporta nada.',
    },
  ],
  tradeoffs: {
    gains: [
      'Partidas repetibles: los tests de los motores corren en Node, sin DOM, con la misma semilla.',
      'El HTML prerenderizado ya trae la sala y la lista de misiones; el progreso guardado se lee después de hidratar, así que el HTML y la primera pintura coinciden.',
      'El código del juego no viaja a las demás páginas.',
    ],
    losses: [
      'Una capa más entre el motor y la vista: stores externos que React lee con `useSyncExternalStore`.',
      'El progreso es por dispositivo y se pierde si se borran los datos del navegador.',
      'Una sala 3D hecha con CSS tiene límites que un motor gráfico no tendría.',
    ],
  },
  consequences: [
    'El estado del juego, la misión en curso, la disposición del escritorio y la preferencia de sonido van en claves separadas de `localStorage`, y se validan a mano al leerlas. Si el almacenamiento está bloqueado, el juego funciona igual, sin guardar.',
    'Los instaladores y el escritorio son chunks aparte, que se piden al entrar al PC o al rack.',
    'El reloj simulado del servidor corre al ritmo real mientras la página está visible y se pausa cuando la pestaña queda oculta.',
    'Todos los datos del juego son simulados y se dicen así. No hay integración con Wazuh ni con ningún servicio.',
    'ESLint impide que `game/` importe features, contenido o rutas.',
  ],
  revisitIf: [
    'Se construye un backend y tiene sentido un ranking.',
    'Una vista necesita más elementos en movimiento de los que el DOM mueve con fluidez.',
  ],
  changes: [
    {
      date: '2026-10-19',
      text: 'El juego se reescribió como un hub: una sala 3D en CSS, un escritorio con ventanas y consolas, y un servidor simulado contra el que se juegan las misiones. El diseño anterior tenía tres misiones, cada una en su página. Hoy hay tres misiones jugables y otras seis anunciadas como próximas.',
    },
    {
      date: '2026-10-19',
      text: 'El juego tiene sonido, sintetizado con Web Audio, encendido por defecto y con un control en la sala para apagarlo. Nada suena antes de un gesto del visitante. Reemplaza la decisión del blueprint 09 de no tener sonido en la primera versión.',
    },
  ],
} satisfies AdrProse
