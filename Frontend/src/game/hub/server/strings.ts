// Blueprint 09 G10 y G11: textos del servidor propio (srv-01), ES y EN lado a lado. El motor emite ids;
// aquí está qué pasó y POR QUÉ (cada evento enseña un modo de falla, 09 §1.3). La terminal reutiliza
// estos textos: una sola fuente. Nombres de comandos, servicios y versiones son código: no se traducen.
// {host} es el nombre que se eligió al instalar el servidor (srv-01 por defecto): quien muestra el texto
// lo rellena (fill aquí; los argumentos de la línea en la terminal).
import type { L10n, Locale } from '../../core/types'
import type { ServerEventId, ServerStatus, ServiceId } from '../state/types'

export interface EventText {
  /** Qué pasó, corto (título de la línea del registro). */
  readonly title: L10n
  /** Por qué pasó y qué enseña. */
  readonly why: L10n
}

export const SERVER_EVENTS: Readonly<Record<ServerEventId, EventText>> = {
  pong: {
    title: { es: '{host} respondió al ping', en: '{host} answered the ping' },
    why: {
      es: 'Responder al ping solo prueba que la máquina está viva, no que la aplicación funcione.',
      en: 'Answering a ping only proves the machine is alive, not that the application works.',
    },
  },
  timeout: {
    title: { es: 'Sin respuesta', en: 'No response' },
    why: {
      es: 'El servidor está caído o su API no contesta: nadie procesó lo que mandaste.',
      en: "The server is down or its API isn't answering: nobody processed what you sent.",
    },
  },
  accepted: {
    title: { es: 'Aceptado', en: 'Accepted' },
    why: {
      es: 'El servidor lo procesó. Cada petición sube un poco la carga, y la carga baja con el tiempo.',
      en: 'The server processed it. Every request adds some load, and load goes down over time.',
    },
  },
  rejected: {
    title: { es: 'Payload rechazado', en: 'Payload rejected' },
    why: {
      es: 'Lo rechazó, pero tarde: el payload malformado llegó hasta la aplicación y le costó salud. Validar la entrada en el borde importa.',
      en: 'It was rejected, but late: the malformed payload reached the application and cost it health. Validating input at the edge matters.',
    },
  },
  crashed: {
    title: { es: '{host} se cayó', en: '{host} went down' },
    why: {
      es: 'Salud en 0, o la API y la base de datos caídas a la vez. Las misiones quedan bloqueadas hasta repararlo: restaura el respaldo.',
      en: 'Health hit 0, or the API and the database went down together. Missions are locked until you fix it: restore the backup.',
    },
  },
  overloaded: {
    title: { es: 'Sobrecarga', en: 'Overload' },
    why: {
      es: 'Sin límite de tasa, todo el tráfico llega al servidor. Desde 90 de carga se caen la caché y la API; saturado otra vez, también la base de datos.',
      en: 'Without rate limiting, all the traffic reaches the server. From 90 load the cache and the API go down; saturated again, the database too.',
    },
  },
  deployed: {
    title: { es: 'Versión desplegada', en: 'Version deployed' },
    why: {
      es: 'Código nuevo en marcha. Un hotfix sale con prisa y a veces trae una regresión; un despliegue no devuelve la salud perdida.',
      en: "New code running. A hotfix ships in a hurry and sometimes brings a regression; a deploy doesn't give back lost health.",
    },
  },
  'deploy-failed': {
    title: { es: 'La API no arranca', en: "The API won't start" },
    why: {
      es: 'El build tiene un error: la API falla al arrancar y la salud baja con cada minuto. Reiniciar no arregla un despliegue roto: restaura el respaldo.',
      en: "The build has a bug: the API fails on startup and health drops every minute. Restarting doesn't fix a broken deploy: restore the backup.",
    },
  },
  restarted: {
    title: { es: 'Reiniciado', en: 'Restarted' },
    why: {
      es: 'Reiniciar vacía la carga y levanta los procesos colgados, pero no repara el código ni el daño acumulado. Reiniciar por reflejo no es un arreglo.',
      en: "Restarting clears the load and brings hung processes back, but it doesn't repair the code or the accumulated damage. Restarting by reflex isn't a fix.",
    },
  },
  restored: {
    title: { es: 'Respaldo restaurado', en: 'Backup restored' },
    why: {
      es: 'Vuelve la versión estable v1.4.2 con salud 100 y todo arriba. Un respaldo que se puede restaurar es lo que salva la noche.',
      en: 'The stable v1.4.2 is back with health 100 and everything up. A backup you can actually restore is what saves the night.',
    },
  },
  degraded: {
    title: { es: 'Degradado', en: 'Degraded' },
    why: {
      es: 'Hay un servicio caído o la salud bajó de 60. Con salud bajo 40 empeora solo con el tiempo: actúa antes.',
      en: 'A service is down or health dropped below 60. Below 40 health it gets worse on its own over time: act early.',
    },
  },
  recovered: {
    title: { es: 'Recuperado', en: 'Recovered' },
    why: {
      es: 'Todos los servicios responden y la salud está sobre 60.',
      en: 'Every service answers and health is above 60.',
    },
  },
  'attack-blocked': {
    title: { es: 'Escaneo bloqueado', en: 'Probe blocked' },
    why: {
      es: 'El firewall registró el intento y no permitió que llegara a los servicios.',
      en: 'The firewall logged the probe and kept it away from the services.',
    },
  },
  'attack-detected': {
    title: { es: 'Actividad hostil detectada', en: 'Hostile activity detected' },
    why: {
      es: 'Un servicio quedó degradado. Revisa el journal, limita el acceso y corrige la causa antes de reiniciar.',
      en: 'A service degraded. Review the journal, restrict access, and fix the cause before restarting.',
    },
  },
  irreparable: {
    title: { es: 'Daño físico irreparable', en: 'Irreparable hardware damage' },
    why: {
      es: 'El ataque dañó el almacenamiento del servidor. Una copia no repara el hardware: llama al técnico y espera la reparación.',
      en: 'The attack damaged the server storage. A backup cannot repair hardware: call a technician and wait for the repair.',
    },
  },
  'technician-called': {
    title: { es: 'Técnico solicitado', en: 'Technician dispatched' },
    why: {
      es: 'La reparación está en curso. No se puede restaurar la copia hasta que el hardware vuelva a responder.',
      en: 'The repair is underway. A backup cannot be restored until the hardware responds again.',
    },
  },
  'technician-arrived': {
    title: { es: 'Hardware reparado', en: 'Hardware repaired' },
    why: {
      es: 'El servidor vuelve a encender, pero la aplicación sigue caída. Revisa el estado y restaura la copia si hace falta.',
      en: 'The server powers on again, but the application is still down. Check its state and restore the backup if needed.',
    },
  },
  'restore-started': {
    title: { es: 'Restauración en curso', en: 'Restore in progress' },
    why: {
      es: 'Se detuvieron los servicios dependientes mientras se verifica y recupera la copia. El progreso sigue aunque salgas de la consola.',
      en: 'Dependent services are stopped while the backup is verified and recovered. Progress continues if you leave the console.',
    },
  },
  'defense-changed': {
    title: { es: 'Regla de firewall actualizada', en: 'Firewall policy changed' },
    why: {
      es: 'La próxima decisión de red aplicará la política guardada; el firewall no corrige servicios que ya se dañaron.',
      en: 'The saved policy applies to new network traffic; a firewall does not repair services already damaged.',
    },
  },
}

export const STATUS_TEXT: Readonly<Record<ServerStatus, L10n>> = {
  ok: { es: 'Operativo', en: 'Operational' },
  degraded: { es: 'Degradado', en: 'Degraded' },
  down: { es: 'Caído', en: 'Down' },
}

/** Rol de cada servicio (el id es código y se muestra tal cual). */
export const SERVICE_ROLE: Readonly<Record<ServiceId, L10n>> = {
  web: { es: 'servidor web', en: 'web server' },
  api: { es: 'lógica de la aplicación', en: 'application logic' },
  db: { es: 'base de datos', en: 'database' },
  cache: { es: 'caché', en: 'cache' },
}

/** Interfaz de la app Servidor (cromo localizado, G11). */
export const serverCopy = {
  simulated: { es: 'simulado', en: 'simulated' },
  status: { es: 'Estado', en: 'Status' },
  version: { es: 'Versión', en: 'Version' },
  health: { es: 'Salud', en: 'Health' },
  load: { es: 'Carga', en: 'Load' },
  crashes: { es: 'Caídas', en: 'Crashes' },
  points: { es: 'Puntos', en: 'Points' },
  services: { es: 'Servicios', en: 'Services' },
  up: { es: 'arriba', en: 'up' },
  down: { es: 'caído', en: 'down' },
  meterText: { es: '{value} de 100', en: '{value} of 100' },
  actions: { es: 'Acciones', en: 'Actions' },
  operations: { es: 'Operación desde la consola', en: 'Operate from the console' },
  operation: { es: 'Progreso de tarea', en: 'Task progress' },
  restoreProgress: { es: 'Verificando y restaurando la copia', en: 'Verifying and restoring backup' },
  technicianProgress: { es: 'Reparación física en curso', en: 'Hardware repair in progress' },
  remaining: { es: 'Tiempo estimado restante: {seconds} s', en: 'Estimated time remaining: {seconds}s' },
  openGuide: { es: 'Leer la guía: servicios y systemctl', en: 'Read the guide: services and systemctl' },
  consoleHint: {
    es: 'Las pruebas y cambios se hacen en la terminal: ssh ops@10.0.9.10, luego ufw, systemctl u ops-restore.',
    en: 'Tests and changes run in the terminal: ssh ops@10.0.9.10, then ufw, systemctl or ops-restore.',
  },
  technicianHint: {
    es: 'Un daño físico no se arregla con comandos: abre un ticket con ops-ticket open desde la terminal.',
    en: 'A hardware fault is not fixed by commands: open a ticket with ops-ticket open in the terminal.',
  },
  firewall: { es: 'Firewall', en: 'Firewall' },
  underAttack: {
    es: 'Ataque en curso: {kind} desde {source}. Defiéndete en la terminal (ufw).',
    en: 'Attack in progress: {kind} from {source}. Defend in the terminal (ufw).',
  },
  enabled: { es: 'activo', en: 'enabled' },
  disabled: { es: 'inactivo', en: 'disabled' },
  groupTest: { es: 'Probar', en: 'Test' },
  groupSend: { es: 'Enviar', en: 'Send' },
  groupSendNote: { es: 'Esto puede dañarlo.', en: 'This can damage it.' },
  groupDeploy: { es: 'Desplegar', en: 'Deploy' },
  groupLoad: { es: 'Carga', en: 'Load' },
  groupOperate: { es: 'Operar', en: 'Operate' },
  ping: { es: 'Ping', en: 'Ping' },
  request: { es: 'Petición válida', en: 'Valid request' },
  malformed: { es: 'Payload malformado', en: 'Malformed payload' },
  flood: { es: 'Inundar (flood)', en: 'Flood' },
  stable: { es: 'Build estable', en: 'Stable build' },
  hotfix: { es: 'Hotfix (parche)', en: 'Hotfix' },
  broken: { es: 'Build roto', en: 'Broken build' },
  stress: { es: 'Estrés {level}', en: 'Stress {level}' },
  restart: { es: 'Reiniciar', en: 'Restart' },
  restore: { es: 'Restaurar respaldo', en: 'Restore backup' },
  log: { es: 'Registro de {host}', en: '{host} log' },
  logEmpty: {
    es: 'Sin eventos todavía. Prueba con un ping.',
    en: 'No events yet. Try a ping.',
  },
  why: { es: 'Por qué', en: 'Why' },
  downBanner: {
    es: 'Tu servidor está caído: las misiones están bloqueadas hasta que lo repares desde la terminal.',
    en: 'Your server is down: missions stay locked until you repair it from the terminal.',
  },
  penalty: { es: '−{points} puntos.', en: '−{points} points.' },
  // Instalación del rack (dirección de 2026-10-19): hasta que termine, srv-01 no atiende nada.
  noSystem: {
    es: '{host} no tiene sistema todavía: instálalo desde el portátil del rack.',
    en: '{host} has no system yet: install it from the laptop next to the rack.',
  },
  installing: {
    es: '{host} se está instalando: puedes mirarlo en el portátil del rack.',
    en: '{host} is installing: you can watch it on the rack laptop.',
  },
  setupProgress: { es: 'Avance', en: 'Progress' },
  setupPercent: { es: '{percent} %', en: '{percent}%' },
  setupStep: { es: 'Paso {n} de {total}:', en: 'Step {n} of {total}:' },
  setupLocked: {
    es: 'Mientras tanto no responde a nada y las misiones están bloqueadas: sin servidor no hay misiones.',
    en: "Meanwhile it doesn't answer anything and missions are locked: no server, no missions.",
  },
  openInstaller: { es: 'Ir al portátil del rack', en: 'Go to the rack laptop' },
  // Wifi (dirección de 2026-10-19): el PC llega a srv-01 por la red; sin ella, no lo ve.
  noNetwork: {
    es: 'Sin red: conéctate al wifi primero (la clave está en el tablero de la sala).',
    en: "No network: connect to the wifi first (the password is on the room's board).",
  },
  noNetworkWhy: {
    es: '{host} está en la red del laboratorio (10.0.9.0/24): sin wifi, el PC no llega a él.',
    en: "{host} is on the lab network (10.0.9.0/24): without wifi, the PC can't reach it.",
  },
  openWifi: { es: 'Abrir Wifi', en: 'Open Wifi' },
} satisfies Record<string, L10n>

/** Rellena `{clave}`. Un valor que falta deja el marcador a la vista. */
export function fill(text: string, values: Readonly<Record<string, string | number>>): string {
  return text.replace(/\{(\w+)\}/g, (match, key: string) => {
    const value = values[key]
    return value === undefined ? match : String(value)
  })
}

/** Hora simulada del turno: el minuto 0 es 23:47 (09, hub). */
export function clockText(minutes: number, locale: Locale): string {
  const total = (((23 * 60 + 47 + Math.floor(minutes)) % 1440) + 1440) % 1440
  const h = Math.floor(total / 60)
  const m = String(total % 60).padStart(2, '0')
  if (locale === 'es') return `${String(h).padStart(2, '0')}:${m}`
  const h12 = h % 12 === 0 ? 12 : h % 12
  return `${String(h12)}:${m} ${h < 12 ? 'am' : 'pm'}`
}
