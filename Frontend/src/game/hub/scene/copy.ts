// Dirección del hub de Cyber Ops (2026-10-19): textos de la sala, con ES y EN lado a lado (G10). El cuarto
// 3D es decorativo (aria-hidden): lo que muestra lo cuentan la descripción y la línea de estado, y el estado
// de cada equipo va también en el nombre de su botón (1.1.1, 1.4.1). Las pantallas del cuarto muestran el
// estado real (instalación del PC y del servidor, salud, misiones), nunca código genérico.
import type { L10n } from '../../core/types'
import type { ServerStatus } from '../state/types'

/** Reemplaza cada {clave} del texto por su valor. */
export const fill = (text: string, values: Readonly<Record<string, string | number>>) =>
  text.replace(/\{(\w+)\}/g, (match, key: string) => (key in values ? String(values[key]) : match))

export const sceneCopy = {
  name: { es: 'Vista de la sala', en: 'Room view' },
  description: {
    es: 'Un cuarto de noche, el dormitorio y estudio de alguien que sabe de sistemas, que se recorre en primera persona. Al fondo, el escritorio con tres monitores, la torre negra de vidrio del PC, un soporte con audífonos de estudio y una persona con audífonos que teclea, sentada de espaldas; a la izquierda del escritorio, una lámpara, y en el rincón, una planta. Bajo la ventana, una estación de sonido con dos parlantes. Sobre el escritorio, un reloj que marca las 23:47, el marcador de puntos y un póster con el diagrama de la red de la casa. En la pared izquierda, el tablero con las nueve misiones y la nota del wifi; más adelante, la cama y la mesa de noche con su lámpara y un libro. A la derecha, el rack de servidores con tu servidor y una baliza de alarma encima, y un portátil que es su consola, un póster que pide calma y revisar los logs, la biblioteca con libros técnicos y el router, y un perchero con una chaqueta.',
    en: 'A room at night, the bedroom and studio of someone who knows systems, that you can walk through in first person. At the back, the desk with three monitors, the black glass PC tower, a stand with studio headphones and someone with headphones typing, seen from behind; to the left of the desk, a lamp, and in the corner, a plant. Under the window, a sound station with two speakers. Above the desk, a clock reading 23:47, the points counter and a poster with the home network diagram. On the left wall, the board with the nine missions and the wifi note; further forward, the bed and the nightstand with its lamp and a book. On the right, the server rack with your server and an alarm beacon on top, and a laptop that is its console, a poster asking you to keep calm and check the logs, the bookshelf with tech books and the router, and a coat hook with a jacket.',
  },
  keys: {
    es: 'Con el foco en la sala: W, A, S, D o las flechas para caminar (con Mayús, más rápido), Q y E para girar, R y F para mirar arriba o abajo, 0 para volver a la vista inicial. Arrastra para mirar alrededor. Cada objeto con nombre es un botón.',
    en: 'With focus in the room: W, A, S, D or the arrow keys to walk (hold Shift to go faster), Q and E to turn, R and F to look up or down, 0 to reset the view. Drag to look around. Each named object is a button.',
  },
  hint: {
    es: 'Arrastra para mirar · WASD o flechas para caminar · toca un objeto',
    en: 'Drag to look · WASD or arrows to walk · tap an object',
  },
  camera: { es: 'Cámara', en: 'Camera' },
  walk: { es: 'Caminar', en: 'Walk' },
  forward: { es: 'Adelante', en: 'Forward' },
  back: { es: 'Atrás', en: 'Back' },
  left: { es: 'Izquierda', en: 'Left' },
  right: { es: 'Derecha', en: 'Right' },
  reset: { es: 'Vista inicial', en: 'Reset view' },
  lamp: { es: 'Lámpara', en: 'Lamp' },
  spots: {
    window: { es: 'Ventana: la noche', en: 'Window: the night' },
    board: { es: 'Tablero: {done} de {total} misiones', en: 'Board: {done} of {total} missions' },
    soundOn: { es: 'Estación de sonido: sonido activado', en: 'Sound station: sound on' },
    soundOff: { es: 'Estación de sonido: sonido desactivado', en: 'Sound station: sound off' },
    pcNone: { es: 'PC: sin sistema operativo', en: 'PC: no operating system' },
    pcInstalling: { es: 'PC: instalando, {pct} %', en: 'PC: installing, {pct}%' },
    pcReady: { es: 'PC: entrar al escritorio', en: 'PC: go to the desktop' },
    rackNone: { es: 'Tu servidor: consola, sin sistema', en: 'Your server: console, no system' },
    rackInstalling: { es: 'Tu servidor: instalando, {pct} %', en: 'Your server: installing, {pct}%' },
    rackReady: { es: 'Tu servidor: {state} ({health} %)', en: 'Your server: {state} ({health}%)' },
  },
  server: {
    ok: { es: 'en línea', en: 'online' },
    degraded: { es: 'degradado', en: 'degraded' },
    down: { es: 'caído', en: 'down' },
  } satisfies Record<ServerStatus, L10n>,
  /** Línea de estado (parte de la descripción de la sala). */
  status: {
    pcNone: { es: 'El PC no tiene sistema operativo.', en: 'The PC has no operating system.' },
    pcInstalling: { es: 'El PC está instalando OpsOS ({pct} %).', en: 'The PC is installing OpsOS ({pct}%).' },
    pcReady: { es: 'El PC tiene OpsOS, con la sesión de {user}.', en: 'The PC runs OpsOS, logged in as {user}.' },
    pcReadyAnon: { es: 'El PC tiene OpsOS.', en: 'The PC runs OpsOS.' },
    pcOffline: {
      es: 'El PC no tiene red: la clave del wifi está en el tablero.',
      en: 'The PC has no network: the wifi password is on the board.',
    },
    serverNone: {
      es: 'Tu servidor {host} no tiene sistema: su consola es el portátil junto al rack.',
      en: 'Your server {host} has no system: its console is the laptop next to the rack.',
    },
    serverInstalling: {
      es: 'Tu servidor {host} se está instalando ({pct} %).',
      en: 'Your server {host} is being installed ({pct}%).',
    },
    serverReady: {
      es: 'Tu servidor {host} está {state}, con {health} % de salud y {load} % de carga.',
      en: 'Your server {host} is {state}, at {health}% health and {load}% load.',
    },
    progress: {
      es: 'Llevas {points} puntos y {done} de {total} misiones terminadas.',
      en: 'You have {points} points and {done} of {total} missions completed.',
    },
  },
  statusMood: {
    ok: { es: 'Sus luces brillan en verde.', en: 'Its lights glow green.' },
    degraded: { es: 'Sus luces parpadean en ámbar.', en: 'Its lights blink amber.' },
    down: {
      es: 'Sus luces están en rojo, sale humo del rack, la baliza de alarma gira en rojo sobre el rack y la persona dejó de teclear y se lleva las manos a la cabeza.',
      en: 'Its lights are red, smoke rises from the rack, the alarm beacon on top of the rack spins red, and the person has stopped typing and holds their head.',
    },
  } satisfies Record<ServerStatus, L10n>,
} as const

/** Lo que muestran las pantallas del cuarto (texto real, en el idioma de la página). */
export const screenCopy = {
  noSignal: { es: 'Sin señal', en: 'No signal' },
  noOs: { es: 'No se encontró un sistema operativo', en: 'No operating system found' },
  insertMedia: { es: 'Inserta el medio de instalación', en: 'Insert install media' },
  installingOs: { es: 'Instalando OpsOS… {pct} %', en: 'Installing OpsOS… {pct}%' },
  dontTurnOff: { es: 'No apagues el equipo', en: "Don't turn off the computer" },
  osSteps: [
    { es: 'Particiones', en: 'Partitions' },
    { es: 'Sistema base', en: 'Base system' },
    { es: 'Usuario', en: 'User' },
    { es: 'Arranque', en: 'Bootloader' },
  ],
  missions: { es: 'Misiones {done}/{total}', en: 'Missions {done}/{total}' },
  monitor: { es: 'Monitor', en: 'Monitor' },
  noData: { es: 'Sin datos: el PC no tiene red', en: 'No data: the PC has no network' },
  health: { es: 'salud', en: 'health' },
  load: { es: 'carga', en: 'load' },
  serverLineNone: { es: '{host}: sin sistema', en: '{host}: no system' },
  serverLineInstalling: { es: '{host}: instalando {pct} %', en: '{host}: installing {pct}%' },
  serverLineOffline: { es: '{host}: sin datos (el PC no tiene red)', en: '{host}: no data (the PC has no network)' },
  serverLineReady: {
    es: '{host}: {state} · salud {health} % · carga {load} %',
    en: '{host}: {state} · health {health}% · load {load}%',
  },
  noNetwork: {
    es: 'Sin red · conecta el wifi (la clave está en el tablero)',
    en: 'No network · connect the wifi (the password is on the board)',
  },
  offline: { es: 'sin red', en: 'offline' },
  online: { es: 'en red', en: 'online' },
  laptopNone: { es: '{host} · sin sistema', en: '{host} · no system' },
  connectConsole: { es: 'Conecta la consola para instalar', en: 'Connect the console to install' },
  installingServer: { es: 'Instalando OpsServer… {pct} %', en: 'Installing OpsServer… {pct}%' },
} as const

/** La vista del tablero (al tocarlo) y lo que muestra el tablero en la pared. */
export const boardCopy = {
  title: { es: 'Tablero de misiones', en: 'Mission board' },
  missions: { es: 'Misiones', en: 'Missions' },
  status: {
    done: { es: 'Completada', en: 'Completed' },
    started: { es: 'En progreso', en: 'In progress' },
    todo: { es: 'Sin completar', en: 'Not completed' },
    soon: { es: 'Próximamente', en: 'Coming soon' },
  },
  missingTitle: { es: 'Te falta', en: "You're missing" },
  ready: { es: 'Tienes todo para jugar las misiones.', en: 'You have everything you need to play the missions.' },
  /** Dónde encontrar cada cosa, sin llevar al jugador directo a la pantalla. */
  missing: {
    'pc-os': {
      es: 'Instala el sistema del PC: en el escritorio, frente a ti, donde teclea el PJ.',
      en: "Install the PC's system: at the desk in front of you, where the character types.",
    },
    wifi: {
      es: 'Conecta el wifi desde el PC: la clave está en la nota amarilla de este tablero.',
      en: 'Connect the wifi from the PC: the password is on the yellow note on this board.',
    },
    'server-os': {
      es: 'Instala el servidor: en el portátil junto al rack, a la derecha.',
      en: 'Install the server: on the laptop next to the rack, on the right.',
    },
    'server-down': {
      es: 'Repara el servidor: desde el panel del servidor en el PC.',
      en: 'Fix the server: from the server panel on the PC.',
    },
  },
  wifiTitle: { es: 'Wifi de la casa', en: 'Home wifi' },
  wifiNote: { es: 'WiFi {ssid} · clave: {password}', en: 'WiFi {ssid} · password: {password}' },
  network: { es: 'Red', en: 'Network' },
  password: { es: 'Clave', en: 'Password' },
  close: { es: 'Volver a la sala', en: 'Back to the room' },
} as const

/** Rótulos del cuarto (lomos de libros, pósters). Genéricos: sin marcas ni títulos reales. */
export const decorCopy = {
  books: [
    { es: 'Redes', en: 'Networks' },
    { es: 'Linux', en: 'Linux' },
    { es: 'Seguridad', en: 'Security' },
    { es: 'Algoritmos', en: 'Algorithms' },
    { es: 'SRE', en: 'SRE' },
  ],
  calm: { es: 'Mantén la calma y revisa los logs', en: 'Keep calm and check the logs' },
  network: { es: 'Red de casa', en: 'Home network' },
} as const

/** La vista de la noche, al tocar la ventana. */
export const nightCopy = {
  title: { es: 'La noche desde la ventana', en: 'The night from the window' },
  messages: { es: 'Mensajes', en: 'Messages' },
  previous: { es: 'Anterior', en: 'Previous' },
  next: { es: 'Siguiente', en: 'Next' },
  counter: { es: 'Mensaje {n} de {total}', en: 'Message {n} of {total}' },
  close: { es: 'Volver a la sala', en: 'Back to the room' },
} as const satisfies Record<string, L10n>

/** Líneas propias, sin atribuciones: sobre ingeniería y calma. */
export const NIGHT_MESSAGES: readonly L10n[] = [
  {
    es: 'Todo sistema falla en algún momento. La diferencia es qué tan rápido lo notas.',
    en: 'Every system fails at some point. The difference is how fast you notice.',
  },
  {
    es: 'Un buen log es una carta para quien esté de guardia a las tres de la mañana.',
    en: 'A good log is a letter to whoever is on call at three in the morning.',
  },
  {
    es: 'Respira antes de reiniciar. El problema no se va más rápido si corres.',
    en: "Breathe before you restart. The problem won't leave any faster if you rush.",
  },
  { es: 'Lo simple se puede arreglar a oscuras.', en: 'Simple things can be fixed in the dark.' },
  { es: 'Si todo es urgente, ninguna alerta lo es.', en: 'If everything is urgent, no alert is.' },
  {
    es: 'Probar el respaldo hoy es dormir tranquilo mañana.',
    en: 'Testing the backup today is sleeping well tomorrow.',
  },
  { es: 'Pregunta qué cambió. Casi siempre algo cambió.', en: 'Ask what changed. Something almost always did.' },
  { es: 'El error de hoy es la prueba que faltaba.', en: "Today's bug is the test that was missing." },
  {
    es: 'Un sistema que se explica solo es más fácil de cuidar.',
    en: 'A system that explains itself is easier to look after.',
  },
  { es: 'Descansar también es parte del turno.', en: 'Resting is part of the shift too.' },
]
