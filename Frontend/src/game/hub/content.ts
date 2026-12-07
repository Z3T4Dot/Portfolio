// Blueprint 09 §3.3 (hub: introducción, datos simulados) y dirección del hub de 2026-10-19 (sala de
// noche con el PJ tecleando y un escritorio operable). Textos de la vista del hub con ES y EN lado a
// lado (G10); las piezas (escena, terminal, apps, ventanas) traen los suyos.
import type { L10n } from '../core/types'

export const hubCopy = {
  kicker: { es: 'Un juego de operaciones · Todo simulado', en: 'An operations game · Everything simulated' },
  title: { es: 'Cyber Ops', en: 'Cyber Ops' },
  // Lo que el juego es hoy (ronda 5): dos máquinas propias, la red, la consola, la defensa y la recuperación.
  lede: {
    es: 'Instalas y operas tu propio PC y tu propio servidor: conectas la red, entras a srv-01 por consola, lo pruebas, lo defiendes de ataques y lo recuperas cuando se cae. Las misiones se juegan dentro del juego. Todo es simulado: nada se instala ni se ejecuta de verdad.',
    en: 'You install and run your own PC and your own server: you connect the network, log into srv-01 from a console, test it, defend it from attacks and bring it back when it goes down. The missions are played inside the game. Everything is simulated: nothing is really installed or run.',
  },
  // De dónde sale el juego (César, 2026-10-21): cada caso nombrado está publicado en About (principios y
  // pilares) o en el Security Lab; nada aquí afirma un incidente real ni un dato.
  origin: {
    es: 'Cyber Ops está hecho con lo que he aprendido y practicado desde que empecé en tecnología. Cada misión parte de algo que hice: revisar una aplicación contra el OWASP Top 10, practicar la investigación de alertas en mi laboratorio de Wazuh y diagnosticar despliegues que dejaron de funcionar. Los sistemas y los datos son simulados; los problemas son los que aparecen cuando un sistema está en producción.',
    en: "Cyber Ops is built from what I've learned and practiced since I started in tech. Each mission starts from something I did: reviewing an application against the OWASP Top 10, practicing alert investigation in my Wazuh lab and diagnosing deployments that stopped working. The systems and the data are simulated; the problems are the ones that show up once a system is in production.",
  },
  simulatedSummary: { es: 'Datos simulados. ¿Qué significa?', en: 'Simulated data. What does it mean?' },
  simulated: {
    es: 'Todo lo que ves en Cyber Ops es simulado: peticiones, logs, métricas y sistemas. No hay conexión con Wazuh, con un SIEM ni con ningún servicio real. Los conceptos sí son reales, y cada misión termina con un enlace a trabajo que sí construí.',
    en: 'Everything in Cyber Ops is simulated: requests, logs, metrics and systems. Nothing here is connected to Wazuh, a SIEM or any real service. The concepts are real, and each mission ends with a link to work I actually built.',
  },
  stage: { es: 'Sala de operaciones', en: 'Operations room' },
  backToRoom: { es: 'Volver a la sala', en: 'Back to the room' },
  booting: { es: 'Encendiendo…', en: 'Powering on…' },
  simulatedTime: { es: 'hora simulada', en: 'simulated time' },
  serverMissing: {
    es: 'Tu servidor no tiene sistema todavía: instálalo desde el portátil del rack para poder jugar.',
    en: 'Your server has no system yet: install it from the rack laptop to play.',
  },
  serverDegraded: {
    es: 'Tu servidor está degradado: revisa la app Servidor antes de que se caiga.',
    en: 'Your server is degraded: check the Server app before it goes down.',
  },
  serverDown: {
    es: 'Tu servidor está caído: las misiones quedan bloqueadas hasta repararlo.',
    en: 'Your server is down: missions are locked until you repair it.',
  },
  missionsTitle: { es: 'Misiones', en: 'Missions' },
  realTitle: { es: 'Lo real', en: 'The real work' },
  securityLab: { es: 'Security Lab', en: 'Security Lab' },
  cases: { es: 'Casos de estudio', en: 'Case studies' },
  about: { es: 'Sobre mí: cómo trabajo', en: 'About me: how I work' },
  windows: {
    terminal: { es: 'Terminal', en: 'Terminal' },
    server: { es: 'Servidor', en: 'Server' },
    missions: { es: 'Misiones', en: 'Missions' },
    mission: { es: 'Misión', en: 'Mission' },
    network: { es: 'Red', en: 'Network' },
    dns: { es: 'DNS', en: 'DNS' },
    logs: { es: 'Logs', en: 'Logs' },
    about: { es: 'Datos simulados', en: 'Simulated data' },
  },
  desktop: {
    minimize: { es: 'Minimizar', en: 'Minimize' },
    maximize: { es: 'Maximizar', en: 'Maximize' },
    restore: { es: 'Restaurar', en: 'Restore' },
    close: { es: 'Cerrar', en: 'Close' },
    open: { es: 'Abrir {title}', en: 'Open {title}' },
    move: { es: 'Mover {title}', en: 'Move {title}' },
    resize: { es: 'Redimensionar {title}', en: 'Resize {title}' },
    taskbar: { es: 'Ventanas abiertas', en: 'Open windows' },
    hint: {
      es: 'Arrastra las ventanas por su barra. Con el teclado: enfoca la barra y usa las flechas para mover la ventana; Mayús+flechas la redimensionan y Alt+flechas da pasos más largos.',
      en: 'Drag windows by their title bar. With the keyboard: focus the title bar and use the arrows to move the window; Shift+arrows resize it and Alt+arrows takes bigger steps.',
    },
    resetLayout: { es: 'Ordenar ventanas', en: 'Reset layout' },
  },
} satisfies Record<string, L10n | Record<string, L10n>>
