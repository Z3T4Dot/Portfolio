// Blueprint 09 §11 y G10: textos de interfaz de las apps del escritorio del hub, con ES y EN lado a
// lado. Lo que es código o log (IPs, hosts, líneas del tail) no está aquí: no se traduce (G11). Los
// nombres y resúmenes de las misiones viven en el catálogo central (../missions).
import { tr, type L10n, type Locale, type RoutedMissionId } from '../../core/types'
import type { Missing } from '../state/types'

/** Rellena `{clave}` en un texto ya traducido. */
export function fill(text: string, values: Readonly<Record<string, string | number>>): string {
  return text.replace(/\{(\w+)\}/g, (match, key: string) => String(values[key] ?? match))
}

/** Número de la interfaz con el formato del idioma (§11). */
export const formatNumber = (value: number, locale: Locale): string => new Intl.NumberFormat(locale).format(value)

/** Porcentaje de 0–100 con el formato del idioma: "35 %" en ES, "35%" en EN (§11). */
export const formatPercent = (value: number, locale: Locale): string =>
  new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 0 }).format(value / 100)

export const appsCopy = {
  simulated: { es: 'Simulado', en: 'Simulated' },
  simulatedValue: { es: '{value} (simulado)', en: '{value} (simulated)' },

  /** Estado del servidor propio (ServerStatus) y de cada nodo del mapa. */
  status: {
    ok: { es: 'OK', en: 'OK' },
    degraded: { es: 'Degradado', en: 'Degraded' },
    down: { es: 'Caído', en: 'Down' },
  },

  points: {
    /** Abreviatura visible de la insignia; es la misma en ambos idiomas. */
    short: { es: 'PTS', en: 'PTS' },
    one: { es: '1 punto', en: '1 point' },
    many: { es: '{n} puntos', en: '{n} points' },
    value: { es: '{n} pts', en: '{n} pts' },
  },

  missions: {
    label: { es: 'Misiones', en: 'Missions' },
    mission: { es: 'Misión', en: 'Mission' },
    total: { es: 'Puntos: {n}', en: 'Points: {n}' },
    rewardsSoon: { es: 'Las recompensas llegan pronto.', en: 'Rewards are coming soon.' },
    reward: { es: 'Recompensa:', en: 'Reward:' },
    rewardValue: { es: '+{n} pts', en: '+{n} pts' },
    completed: { es: 'Completada · {points}', en: 'Completed · {points}' },
    started: { es: 'En progreso', en: 'In progress' },
    notPlayed: { es: 'Sin jugar', en: 'Not played' },
    soon: { es: 'Próximamente', en: 'Coming soon' },
    play: { es: 'Jugar', en: 'Play' },
    locked: {
      es: 'Tu servidor está caído: repáralo para jugar.',
      en: 'Your server is down: repair it to play.',
    },
    lockedNoServer: {
      es: 'Tu servidor no tiene sistema todavía: instálalo desde el portátil del rack para jugar.',
      en: 'Your server has no system yet: install it from the rack laptop to play.',
    },
    lockedNoOs: {
      es: 'Tu PC no tiene sistema operativo: instálalo en el escritorio de la sala para jugar.',
      en: 'Your PC has no operating system: install it at the desk in the room to play.',
    },
    lockedNoWifi: {
      es: 'Tu PC no tiene red: conéctalo al wifi (la clave está en el tablero de la sala) para jugar.',
      en: "Your PC has no network: connect it to the wifi (the password is on the room's board) to play.",
    },
    missingTitle: { es: 'Te falta:', en: "You're missing:" },
    note: {
      es: 'Las misiones se juegan dentro del juego: «Jugar» abre la misión y se opera desde la consola.',
      en: 'Missions are played inside the game: “Play” opens the mission and you operate from the console.',
    },
  },

  /** App Red (ronda 5, contrato §4.4): la topología real de la red de casa del PJ. */
  network: {
    caption: {
      es: 'Tu red de casa, como está ahora: el router casa-lab, tu PC por wifi y srv-01 por cable.',
      en: 'Your home network as it is right now: the casa-lab router, your PC over wifi and srv-01 over a cable.',
    },
    map: { es: 'Mapa de red', en: 'Network map' },
    flow: {
      es: 'Internet llega al router casa-lab (10.0.9.1). Del router salen el wifi hacia tu PC, ops-pc, y un cable que pasa por el switch hasta srv-01 (10.0.9.10).',
      en: 'The internet reaches the casa-lab router (10.0.9.1). From the router go the wifi to your PC, ops-pc, and a cable through the switch to srv-01 (10.0.9.10).',
    },
    offline: {
      es: 'Tu PC no tiene red: sin wifi queda aislado y no llega ni al router. El lado del cable (router, switch y srv-01) sigue como estaba; tu PC simplemente no lo ve.',
      en: "Your PC has no network: without wifi it is cut off and can't even reach the router. The wired side (router, switch and srv-01) stays as it was; your PC just can't see it.",
    },
    hint: { es: 'Elige un equipo para ver sus detalles.', en: 'Pick a machine to see its details.' },
    role: { es: 'Rol', en: 'Role' },
    ip: { es: 'IP', en: 'IP' },
    wanIp: { es: 'IP pública (WAN)', en: 'Public IP (WAN)' },
    iface: { es: 'Interfaz', en: 'Interface' },
    status: { es: 'Estado', en: 'Status' },
    version: { es: 'Versión de la API', en: 'API version' },
    services: { es: 'Servicios', en: 'Services' },
    serviceUp: { es: 'activo', en: 'up' },
    serviceDown: { es: 'caído', en: 'down' },
    port: { es: 'puerto {port}', en: 'port {port}' },
    // Estados de cada equipo, siempre en texto (no solo color, 1.4.1).
    stateUp: { es: 'en línea', en: 'online' },
    stateOnline: { es: 'conectado por wifi', en: 'connected over wifi' },
    stateOffline: { es: 'sin red', en: 'no network' },
    stateNoAddress: { es: 'sin IP', en: 'no IP' },
    stateNoOs: { es: 'sin sistema', en: 'no system' },
    stateInstalling: { es: 'instalándose · {percent}', en: 'installing · {percent}' },
    stateNoData: { es: 'sin datos', en: 'no data' },
    stateNoDataWhy: {
      es: 'Sin datos: tu PC no tiene red para preguntarle a srv-01.',
      en: 'No data: your PC has no network to ask srv-01.',
    },
    stateNoOsWhy: {
      es: 'srv-01 no tiene sistema todavía: se instala desde el portátil del rack.',
      en: 'srv-01 has no system yet: you install it from the rack laptop.',
    },
    stateUnreachable: { es: 'fuera de alcance (sin wifi)', en: 'out of reach (no wifi)' },
    // Tabla de enlaces: el texto alternativo del dibujo.
    links: { es: 'Enlaces', en: 'Links' },
    linkHead: { es: 'Enlace', en: 'Link' },
    mediumHead: { es: 'Medio', en: 'Medium' },
    linkStateHead: { es: 'Estado', en: 'State' },
    mediumWan: { es: 'WAN: la salida a internet (simulada)', en: 'WAN: the way out to the internet (simulated)' },
    mediumWifi: { es: 'wifi (radio)', en: 'wifi (radio)' },
    mediumInternal: { es: 'interno del router', en: 'inside the router' },
    mediumCable: { es: 'cable de red (eth0)', en: 'network cable (eth0)' },
    linkUp: { es: 'activo', en: 'up' },
    linkDown: { es: 'caído: el PC no está conectado al wifi', en: 'down: the PC is not on the wifi' },
    // Etiquetas cortas sobre el dibujo.
    markWan: { es: 'WAN', en: 'WAN' },
    markWifi: { es: 'wifi', en: 'wifi' },
    markWifiDown: { es: 'sin wifi', en: 'no wifi' },
    markCable: { es: 'cable', en: 'cable' },
    // Tráfico real (contrato §4.4): solo lo que pasó.
    lastTraffic: { es: 'Último tráfico:', en: 'Last traffic:' },
    noTraffic: {
      es: 'Todavía no pasó nada por la red. Prueba «ping -c 4 10.0.9.10» en la terminal.',
      en: 'Nothing has crossed the network yet. Try “ping -c 4 10.0.9.10” in the terminal.',
    },
    kindIcmp: { es: 'ping (ICMP)', en: 'ping (ICMP)' },
    kindHttp: { es: 'petición HTTP', en: 'HTTP request' },
    kindSsh: { es: 'sesión SSH', en: 'SSH session' },
    kindScp: { es: 'copia de archivo (scp)', en: 'file copy (scp)' },
    kindAb: { es: 'prueba de carga (ab)', en: 'load test (ab)' },
    kindLogs: { es: 'reenvío de logs', en: 'log forwarding' },
    lastLogs: { es: 'Reenvío de logs:', en: 'Log forwarding:' },
    agoSeconds: { es: 'hace {n} s (simulados)', en: '{n} s ago (simulated)' },
    agoMinutes: { es: 'hace {n} min (simulados)', en: '{n} min ago (simulated)' },
    still: {
      es: 'Movimiento reducido: el tráfico se cuenta aquí en texto, sin animación.',
      en: 'Reduced motion: traffic is reported here as text, with no animation.',
    },
  },

  /** App DNS (ampliación de la ronda 5): la zona lab.test del router, vista y editada desde el PC. */
  dns: {
    caption: {
      es: 'La zona lab.test vive en el router casa-lab: aquí la ves y la cambias desde tu PC. Los mismos registros usan nslookup, dig y el Navegador.',
      en: 'The lab.test zone lives on the casa-lab router: here you see and change it from your PC. nslookup, dig and the Browser use the same records.',
    },
    server: { es: 'Servidor DNS', en: 'DNS server' },
    zone: { es: 'Zona', en: 'Zone' },
    offline: {
      es: 'Sin red: la zona está en el router (10.0.9.1) y tu PC no llega a él. Conéctate al wifi para verla o cambiarla.',
      en: "No network: the zone is on the router (10.0.9.1) and your PC can't reach it. Join the wifi to see or change it.",
    },
    records: { es: 'Registros de lab.test', en: 'lab.test records' },
    name: { es: 'Nombre', en: 'Name' },
    type: { es: 'Tipo', en: 'Type' },
    address: { es: 'Dirección', en: 'Address' },
    ttl: { es: 'TTL', en: 'TTL' },
    origin: { es: 'Origen', en: 'Origin' },
    actions: { es: 'Acciones', en: 'Actions' },
    builtin: { es: 'router (fijo)', en: 'router (fixed)' },
    custom: { es: 'tuyo', en: 'yours' },
    remove: { es: 'Eliminar', en: 'Remove' },
    removeName: { es: 'Eliminar {host}', en: 'Remove {host}' },
    seconds: { es: '{n} s', en: '{n} s' },
    add: { es: 'Agregar o cambiar un registro A', en: 'Add or change an A record' },
    nameLabel: { es: 'Nombre', en: 'Name' },
    nameHint: {
      es: 'Un nombre corto (api) o terminado en .lab.test (api.lab.test).',
      en: 'A short name (api) or one ending in .lab.test (api.lab.test).',
    },
    addressLabel: { es: 'Dirección IPv4', en: 'IPv4 address' },
    addressHint: {
      es: 'Privada, de la casa: que empiece por 10, por 172.16 a 172.31, o por 192.168.',
      en: 'Private, home-network: starting with 10, with 172.16 to 172.31, or with 192.168.',
    },
    ttlLabel: { es: 'TTL (segundos)', en: 'TTL (seconds)' },
    ttlHint: {
      es: 'Cuánto pueden recordar otros la respuesta: de 30 a 86400.',
      en: 'How long others may remember the answer: 30 to 86400.',
    },
    save: { es: 'Guardar registro', en: 'Save record' },
    errName: {
      es: 'Usa letras, números y guiones, dentro de lab.test (por ejemplo api.lab.test).',
      en: 'Use letters, digits and hyphens, inside lab.test (for example api.lab.test).',
    },
    errEmpty: { es: 'Escribe un nombre.', en: 'Type a name.' },
    errReserved: {
      es: 'Ese nombre lo administra el router: elige otro.',
      en: 'The router manages that name: pick another one.',
    },
    errIpv4: {
      es: 'Escribe una IPv4: cuatro números de 0 a 255 separados por puntos.',
      en: 'Type an IPv4 address: four numbers from 0 to 255 separated by dots.',
    },
    errPrivate: {
      es: 'Solo direcciones privadas: esta zona es de la casa.',
      en: 'Private addresses only: this zone belongs to the home network.',
    },
    errTtl: { es: 'Un TTL entero entre 30 y 86400 segundos.', en: 'A whole-number TTL from 30 to 86400 seconds.' },
    errFull: {
      es: 'La zona ya tiene 32 registros tuyos: elimina alguno antes.',
      en: 'The zone already has 32 records of yours: remove one first.',
    },
    saved: {
      es: 'Guardado: {host} → {address} (TTL {ttl} s). Pruébalo con nslookup {host} o en el Navegador.',
      en: 'Saved: {host} → {address} (TTL {ttl} s). Try it with nslookup {host} or in the Browser.',
    },
    updated: {
      es: 'Actualizado: {host} → {address} (TTL {ttl} s).',
      en: 'Updated: {host} → {address} (TTL {ttl} s).',
    },
    removed: { es: 'Eliminado: {host}.', en: 'Removed: {host}.' },
    lookup: { es: 'Consultar un nombre', en: 'Look up a name' },
    lookupHint: {
      es: 'La misma respuesta que da nslookup en la terminal.',
      en: 'The same answer nslookup gives in the terminal.',
    },
    ask: { es: 'Consultar', en: 'Look up' },
    found: { es: '{name} → {address}', en: '{name} → {address}' },
    foundTtl: { es: '{name} → {address} (TTL {ttl} s)', en: '{name} → {address} (TTL {ttl} s)' },
    notFound: {
      es: 'NXDOMAIN: {name} no existe. El navegador mostraría ERR_NAME_NOT_RESOLVED.',
      en: 'NXDOMAIN: {name} does not exist. The browser would show ERR_NAME_NOT_RESOLVED.',
    },
    simplified: {
      es: 'Simplificado: solo registros A, un único servidor DNS y los cambios se ven al instante (en la vida real, quien guardó la respuesta vieja la usa hasta que vence su TTL).',
      en: 'Simplified: A records only, a single DNS server, and changes show up at once (in real life, whoever kept the old answer uses it until its TTL runs out).',
    },
  },

  logs: {
    region: {
      es: 'Journal de srv-01, reenviado al PC (simulado)',
      en: 'srv-01 journal, forwarded to the PC (simulated)',
    },
    filter: { es: 'Filtrar', en: 'Filter' },
    filterPlaceholder: { es: 'reservas-api, ERROR, nginx…', en: 'reservas-api, ERROR, nginx…' },
    live: { es: 'En vivo', en: 'Live' },
    count: { es: '{n} líneas', en: '{n} lines' },
    countFiltered: { es: '{shown} de {total} líneas', en: '{shown} of {total} lines' },
    empty: { es: 'Sin líneas todavía.', en: 'No lines yet.' },
    noMatch: { es: 'Ninguna línea coincide con el filtro.', en: 'No line matches the filter.' },
    announceMatches: { es: '{n} líneas coinciden.', en: '{n} lines match.' },
    // Reenvío de logs (dirección del owner: sin red, el PC no sabe nada de srv-01).
    offline: { es: 'Sin datos: el PC no tiene red', en: 'No data: the PC has no network' },
    offlineWhy: {
      es: 'El reenvío de logs se detuvo. Conecta el wifi (la clave está en el tablero).',
      en: 'The log forwarder stopped. Connect the wifi (the password is on the board).',
    },
    unreachable: {
      es: 'srv-01 no responde · último dato hace {n} min',
      en: 'srv-01 not responding · last data {n} min ago',
    },
    waiting: { es: 'Esperando datos de srv-01…', en: 'Waiting for data from srv-01…' },
    lastReceived: { es: 'Última línea recibida:', en: 'Last line received:' },
    terminalHint: {
      es: 'Esto es solo lectura. Para actuar, usa la terminal: ssh ops@10.0.9.10.',
      en: 'This is read-only. To act, use the terminal: ssh ops@10.0.9.10.',
    },
  },

  about: {
    system: {
      es: 'El sistema de las misiones es ficticio: una API de reservas e inventario sin marca. Sus IPs y dominios son de documentación (RFC 5737 y RFC 2606) o de red privada.',
      en: 'The missions’ system is fictional: a reservations and inventory API with no brand. Its IPs and domains are reserved for documentation (RFC 5737 and RFC 2606) or private networks.',
    },
    realLead: {
      es: 'Lo que sí construí está fuera del juego:',
      en: 'What I actually built lives outside the game:',
    },
    // De dónde sale cada misión jugable (César, 2026-10-21); los textos, en missionOrigins.
    originsTitle: { es: 'De dónde sale cada misión', en: 'Where each mission comes from' },
  },
} satisfies Record<string, L10n | Record<string, L10n>>

/**
 * De dónde sale cada misión jugable (César, 2026-10-21). Solo hechos publicados: el análisis contra el
 * OWASP Top 10 (pilar de seguridad en About), el método del Security Lab (08 §8: el método, no sus
 * datos) y los dos despliegues de los principios de About.
 */
export const missionOrigins: Readonly<Record<RoutedMissionId, L10n>> = {
  firewall: {
    es: 'Sale del análisis de seguridad de caja gris que hice contra el OWASP Top 10, verificando que cada hallazgo quedara cerrado. Por eso la misión se cierra al desplegar la corrección: bloquear IPs solo compra tiempo.',
    en: 'It comes from the gray-box security assessment I ran against the OWASP Top 10, checking that each finding was closed. That is why the mission ends when the fix is deployed: blocking IPs only buys time.',
  },
  detection: {
    es: 'Usa el método de mi laboratorio de Wazuh: separar evento, alerta e incidente, y tomar el nivel de la regla como punto de partida para la severidad. El ataque y sus registros son simulados; en el laboratorio no simulé fuerza bruta.',
    en: 'It uses the method from my Wazuh lab: telling events, alerts and incidents apart, and taking the rule level as a starting point for severity. The attack and its logs are simulated; I did not simulate brute force in the lab.',
  },
  recovery: {
    es: 'Sale de despliegues que me tocó diagnosticar: uno que dejó de levantar aunque las pruebas pasaban y otro que falló porque el repositorio de una imagen de terceros ya no existía. De ahí la regla de la misión: separar el síntoma de la causa antes de reiniciar nada.',
    en: "It comes from deployments I had to diagnose: one that stopped coming up even though the tests passed, and another that failed because a third-party image's repository no longer existed. Hence the mission's rule: separate the symptom from the cause before restarting anything.",
  },
}

/** "350 puntos" / "1 point", para el nombre accesible de una cifra de puntos. */
export const pointsLabel = (points: number, locale: Locale): string =>
  points === 1
    ? tr(appsCopy.points.one, locale)
    : fill(tr(appsCopy.points.many, locale), { n: formatNumber(points, locale) })

/** Dónde encontrar cada cosa que falta para jugar, sin llevar directo a la pantalla (mismo orden que
 * el tablero de la sala). */
export const missingCopy: Readonly<Record<Missing, L10n>> = {
  'pc-os': {
    es: 'El sistema del PC: en el escritorio de la sala, donde teclea el PJ.',
    en: "The PC's system: at the desk in the room, where the character types.",
  },
  wifi: {
    es: 'El wifi del PC: la clave está en la nota amarilla del tablero.',
    en: "The PC's wifi: the password is on the yellow note on the board.",
  },
  'server-os': {
    es: 'El sistema del servidor: en el portátil junto al rack.',
    en: "The server's system: on the laptop next to the rack.",
  },
  'server-down': {
    es: 'El servidor en pie: repáralo desde el panel del servidor en el PC.',
    en: 'The server back up: repair it from the server panel on the PC.',
  },
}
