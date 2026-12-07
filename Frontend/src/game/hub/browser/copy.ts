// Blueprint 09 G10 (ES y EN lado a lado) y G11 (lo que es sistema va en inglés y no se traduce: códigos
// de error, cabeceras HTTP, las páginas que sirven el router y srv-01): textos del navegador del PC.
// Lo que explica (qué significa un error, qué estás viendo) va traducido. La guía vive aparte
// (guide/content.ts) y se carga solo al abrirla.
import type { L10n } from '../../core/types'
import type { NetError } from './resolve'
import { GUIDE_INDEX } from './urls'

/** Rellena `{clave}` en un texto ya traducido; una clave sin valor queda a la vista. */
export function fill(text: string, values: Readonly<Record<string, string | number>>): string {
  return text.replace(/\{(\w+)\}/g, (match, key: string) => {
    const value = values[key]
    return value === undefined ? match : String(value)
  })
}

export const browserCopy = {
  /** Título de la ventana (para quien la monta en el escritorio). */
  title: { es: 'Navegador', en: 'Browser' },
  simulated: { es: 'Simulado', en: 'Simulated' },

  back: { es: 'Atrás', en: 'Back' },
  forward: { es: 'Adelante', en: 'Forward' },
  reload: { es: 'Recargar', en: 'Reload' },
  stop: { es: 'Detener', en: 'Stop' },
  home: { es: 'Inicio', en: 'Home' },
  address: { es: 'Dirección', en: 'Address' },
  toolbar: { es: 'Navegación', en: 'Navigation' },
  content: { es: 'Página', en: 'Page' },

  loading: { es: 'Cargando {url}…', en: 'Loading {url}…' },
  waiting: { es: 'Esperando respuesta de {host}…', en: 'Waiting for {host}…' },
  waitingLong: {
    es: 'Nadie contesta todavía. Un navegador real espera 20–30 s antes de rendirse; aquí, unos segundos.',
    en: 'Nobody has answered yet. A real browser waits 20–30 s before giving up; here, a few seconds.',
  },
  waitingProxy: {
    es: 'nginx contestó la conexión y espera a la API (hasta 10 s, su proxy_read_timeout). Si no llega nada, responderá 504.',
    en: 'nginx took the connection and is waiting for the API (up to 10 s, its proxy_read_timeout). If nothing comes, it will answer 504.',
  },
  loaded: { es: 'Página cargada: {title}', en: 'Page loaded: {title}' },
  failed: { es: 'No se pudo cargar: {code}', en: 'Could not load: {code}' },
  stopped: { es: 'Carga detenida.', en: 'Loading stopped.' },

  /** Lo que se dice de la conexión, delante de la dirección. */
  schemeFile: { es: 'Archivo local', en: 'Local file' },
  schemeHttp: { es: 'No seguro', en: 'Not secure' },
  schemeHttps: { es: 'Seguro', en: 'Secure' },
  schemeAbout: { es: 'OpsOS', en: 'OpsOS' },
  schemeHttpWhy: {
    es: 'HTTP sin cifrar: cualquiera en la red podría leer lo que viaja.',
    en: 'Unencrypted HTTP: anyone on the network could read what travels.',
  },

  netOnline: { es: 'Red: wlan0 · {ip}', en: 'Network: wlan0 · {ip}' },
  netOffline: {
    es: 'Sin red: solo abre lo que está en el disco (como la guía).',
    en: 'No network: only what is on disk opens (like the guide).',
  },

  /** Recuadro "Qué significa" (el modo de aprendizaje del navegador). */
  explain: { es: 'Qué significa', en: 'What it means' },
  frozen: {
    es: 'Es una foto del momento en que cargó: pulsa «Recargar» para pedirla otra vez.',
    en: 'It is a snapshot of the moment it loaded: press “Reload” to request it again.',
  },
} satisfies Record<string, L10n>

/** Página de inicio (about:home). */
export const homeCopy = {
  title: { es: 'Inicio', en: 'Home' },
  lede: {
    es: 'El navegador de OpsOS. Escribe una dirección arriba (por ejemplo 10.0.9.10) o elige un marcador.',
    en: 'The OpsOS browser. Type an address above (for example 10.0.9.10) or pick a bookmark.',
  },
  bookmarks: { es: 'Marcadores', en: 'Bookmarks' },
  offline: {
    es: 'Tu PC no tiene red: solo funcionará la guía, que está en el disco. Conéctate al wifi para lo demás.',
    en: 'Your PC has no network: only the guide works, because it is on disk. Join the wifi for the rest.',
  },
  noSearch: {
    es: 'No hay buscador: este navegador solo abre direcciones.',
    en: 'There is no search engine: this browser only opens addresses.',
  },
} satisfies Record<string, L10n>

export interface Bookmark {
  readonly url: string
  readonly title: L10n
  readonly note: L10n
}

export const BOOKMARKS: readonly Bookmark[] = [
  {
    url: GUIDE_INDEX,
    title: { es: 'Guía de OpsOS', en: 'OpsOS Guide' },
    note: {
      es: 'Aprende a usar la terminal, la red y el servidor. Está en el disco: funciona sin red.',
      en: 'Learn the terminal, the network and the server. It is on disk: it works offline.',
    },
  },
  {
    url: 'http://10.0.9.1/',
    title: { es: 'Router casa-lab', en: 'casa-lab router' },
    note: { es: 'Quién está conectado a tu red.', en: 'Who is connected to your network.' },
  },
  {
    url: 'http://10.0.9.10/',
    title: { es: 'srv-01: página de estado', en: 'srv-01: status page' },
    note: { es: 'La sirve nginx desde tu servidor.', en: 'Served by nginx from your server.' },
  },
  {
    url: 'http://10.0.9.10/api/health',
    title: { es: 'srv-01: salud de la API', en: 'srv-01: API health' },
    note: { es: 'El mismo JSON que devuelve curl.', en: 'The same JSON that curl returns.' },
  },
  {
    url: 'https://docs.ops.example/',
    title: { es: 'Documentación en línea', en: 'Online docs' },
    note: { es: 'Un sitio de la internet simulada.', en: 'A site on the simulated internet.' },
  },
  {
    url: 'https://ip.example/',
    title: { es: '¿Cuál es mi IP?', en: 'What is my IP?' },
    note: { es: 'Cómo te ve internet.', en: 'How the internet sees you.' },
  },
]

export interface ErrorText {
  /** Título de la página (como el de un navegador real). */
  readonly title: L10n
  /** Detalle con `{host}`. */
  readonly detail: L10n
  /** UNA línea: qué significa el error. */
  readonly means: L10n
  /** Qué probar. */
  readonly next: L10n
}

export const errorCopy: Readonly<Record<NetError, ErrorText>> = {
  'internet-disconnected': {
    title: { es: 'Sin conexión', en: 'No internet' },
    detail: {
      es: 'No se puede abrir {host}: el PC no está conectado.',
      en: "Can't open {host}: the PC is not connected.",
    },
    means: {
      es: 'Tu PC no tiene red: sin wifi no llega a ningún lado, ni siquiera al router.',
      en: "Your PC has no network: without wifi it can't reach anything, not even the router.",
    },
    next: {
      es: 'Conéctate al wifi (app Wifi o `nmcli` en la terminal) y recarga. La guía funciona igual: está en el disco.',
      en: 'Join the wifi (Wifi app or `nmcli` in the terminal) and reload. The guide still works: it is on disk.',
    },
  },
  'name-not-resolved': {
    title: { es: 'No se puede acceder a este sitio', en: "This site can't be reached" },
    detail: { es: 'No se encontró la dirección IP de {host}.', en: "{host}'s IP address could not be found." },
    means: {
      es: 'El DNS no conoce ese nombre: no se pudo traducir a una dirección IP.',
      en: "DNS doesn't know that name: it couldn't be turned into an IP address.",
    },
    next: {
      es: 'Revisa cómo está escrito. Esta internet simulada solo conoce unos pocos sitios .example; en casa, srv-01 y casa-lab.',
      en: 'Check the spelling. This simulated internet only knows a few .example sites; at home, srv-01 and casa-lab.',
    },
  },
  'connection-refused': {
    title: { es: 'No se puede acceder a este sitio', en: "This site can't be reached" },
    detail: { es: '{host} rechazó la conexión.', en: '{host} refused to connect.' },
    means: {
      es: 'La máquina contestó, pero nada escucha en ese puerto: el servicio está detenido (o nunca existió).',
      en: 'The machine answered, but nothing listens on that port: the service is stopped (or never existed).',
    },
    next: {
      es: 'En srv-01, mira el servicio con `systemctl status nginx` y los puertos abiertos con `ss -tlnp`.',
      en: 'On srv-01, check the service with `systemctl status nginx` and the open ports with `ss -tlnp`.',
    },
  },
  'connection-timed-out': {
    title: { es: 'No se puede acceder a este sitio', en: "This site can't be reached" },
    detail: { es: '{host} tardó demasiado en responder.', en: '{host} took too long to respond.' },
    means: {
      es: 'Nadie contestó a tiempo: un cortafuegos que descarta los paquetes, un equipo que no existe o un servicio colgado.',
      en: 'Nobody answered in time: a firewall dropping the packets, a machine that does not exist or a hung service.',
    },
    next: {
      es: 'Si es tu servidor, prueba `ping` y `curl --max-time 5` desde la terminal para ver dónde se corta.',
      en: 'If it is your server, try `ping` and `curl --max-time 5` from the terminal to see where it stops.',
    },
  },
  'timed-out': {
    title: { es: 'No se puede acceder a este sitio', en: "This site can't be reached" },
    detail: { es: '{host} tardó demasiado en responder.', en: '{host} took too long to respond.' },
    means: {
      es: 'La conexión se abrió, pero el servicio nunca contestó: está vivo pero colgado.',
      en: 'The connection opened, but the service never answered: it is alive but hung.',
    },
    next: {
      es: 'En srv-01, `systemctl status` dirá «active (running)»: mira `journalctl -u reservas-api -n 20` y reinícialo.',
      en: 'On srv-01, `systemctl status` will say “active (running)”: check `journalctl -u reservas-api -n 20` and restart it.',
    },
  },
  'empty-response': {
    title: { es: 'No se puede acceder a este sitio', en: "This site can't be reached" },
    detail: { es: '{host} no envió ningún dato.', en: "{host} didn't send any data." },
    means: {
      es: 'Algo escucha en ese puerto, pero no habla HTTP: cerró la conexión sin responder.',
      en: "Something listens on that port, but it doesn't speak HTTP: it closed the connection without answering.",
    },
    next: {
      es: 'Ese puerto es de otro servicio (una base de datos, una caché): el navegador solo habla con servidores web.',
      en: 'That port belongs to another service (a database, a cache): the browser only talks to web servers.',
    },
  },
  'unsafe-port': {
    title: { es: 'No se puede acceder a este sitio', en: "This site can't be reached" },
    detail: { es: 'El navegador bloqueó el puerto de {host}.', en: 'The browser blocked the port for {host}.' },
    means: {
      es: 'Los navegadores se niegan a usar puertos de otros protocolos (como el 22 de ssh) para proteger esos servicios.',
      en: 'Browsers refuse to use ports of other protocols (like ssh’s 22) to protect those services.',
    },
    next: {
      es: 'Para entrar a srv-01 por el puerto 22, usa `ssh ops@10.0.9.10` en la terminal.',
      en: 'To reach srv-01 on port 22, use `ssh ops@10.0.9.10` in the terminal.',
    },
  },
  'address-unreachable': {
    title: { es: 'No se puede acceder a este sitio', en: "This site can't be reached" },
    detail: { es: 'No hay camino hasta {host}.', en: 'There is no way to reach {host}.' },
    means: {
      es: 'Hay red, pero nadie responde en esa dirección: el equipo está apagado, sin sistema o no existe.',
      en: 'There is a network, but nobody answers at that address: the machine is off, has no system or does not exist.',
    },
    next: {
      es: '¿srv-01 ya tiene su sistema? Se instala desde el portátil del rack.',
      en: 'Does srv-01 have its system yet? You install it from the rack laptop.',
    },
  },
  'invalid-url': {
    title: { es: 'Esa dirección no es válida', en: 'That address is not valid' },
    detail: { es: 'No se puede abrir «{host}».', en: 'Can’t open “{host}”.' },
    means: {
      es: 'Esto no parece una dirección, y este navegador no tiene buscador.',
      en: 'This does not look like an address, and this browser has no search engine.',
    },
    next: {
      es: 'Prueba con 10.0.9.10, o abre la guía desde el inicio.',
      en: 'Try 10.0.9.10, or open the guide from the home page.',
    },
  },
  'file-not-found': {
    title: { es: 'No se encontró el archivo', en: 'File not found' },
    detail: { es: 'No existe {host} en el disco del PC.', en: '{host} does not exist on the PC’s disk.' },
    means: {
      es: 'Ese archivo no está en el disco: puede que el nombre esté mal escrito.',
      en: 'That file is not on the disk: the name may be misspelled.',
    },
    next: {
      es: 'La guía empieza en file:///usr/share/doc/opsos/index.html.',
      en: 'The guide starts at file:///usr/share/doc/opsos/index.html.',
    },
  },
}

/** Una línea por código HTTP: qué significa (el recuadro de las respuestas). */
export const httpMeaning: Readonly<Record<number, L10n>> = {
  200: { es: '200 OK: la petición salió bien.', en: '200 OK: the request went fine.' },
  404: {
    es: '404 Not Found: el servidor contestó, pero esa ruta no existe.',
    en: '404 Not Found: the server answered, but that path does not exist.',
  },
  405: {
    es: '405 Method Not Allowed: la ruta existe, pero no acepta ese método. El navegador solo pide con GET; para mandar datos (POST) se usa curl.',
    en: '405 Method Not Allowed: the path exists, but not for that method. The browser only sends GET; sending data (POST) takes curl.',
  },
  500: {
    es: '500 Internal Server Error: la API falló al procesar la petición. Si la respuesta habla del esquema o de una tabla, el código y la base de datos no coinciden (una migración a medias, o una base vacía).',
    en: '500 Internal Server Error: the API failed while handling the request. If the answer mentions the schema or a table, the code and the database don’t match (a half-done migration, or an empty database).',
  },
  502: {
    es: '502 Bad Gateway: contestó nginx, pero no pudo pasarle la petición a la API. La API está caída.',
    en: '502 Bad Gateway: nginx answered, but could not pass the request on to the API. The API is down.',
  },
  503: {
    es: '503 Service Unavailable: la API contesta, pero le falta algo de lo que depende (la base de datos).',
    en: '503 Service Unavailable: the API answers, but something it depends on is missing (the database).',
  },
  504: {
    es: '504 Gateway Time-out: nginx esperó a la API y no le contestó. La API está viva pero colgada.',
    en: '504 Gateway Time-out: nginx waited for the API and got no answer. The API is alive but hung.',
  },
}

export const httpFallback: L10n = {
  es: 'Un código de tres cifras: 2xx salió bien, 4xx el pedido está mal, 5xx falló el servidor.',
  en: 'A three-digit code: 2xx went fine, 4xx the request is wrong, 5xx the server failed.',
}

/** Recuadros de las páginas de estado y de los sitios de la internet simulada. */
export const pageCopy = {
  routerExplain: {
    es: 'El panel del router muestra quién está en tu red. ops-pc entró por wifi y el router le prestó su IP (DHCP); srv-01 va por cable con IP fija. La IP pública es la que ve internet: todos tus equipos salen con ella (NAT).',
    en: 'The router panel shows who is on your network. ops-pc joined over wifi and the router lent it its IP (DHCP); srv-01 is wired with a fixed IP. The public IP is the one the internet sees: all your machines go out with it (NAT).',
  },
  serverExplain: {
    es: 'Esta página la sirve nginx en srv-01, por el puerto 80. Es estática: un script la regenera cada minuto. Que cargue solo prueba que nginx funciona; la API se prueba aparte, en /api/health.',
    en: 'This page is served by nginx on srv-01, on port 80. It is static: a script rebuilds it every minute. Loading it only proves nginx works; the API is tested separately, at /api/health.',
  },
  docsTitle: { es: 'OpsOS · documentación en línea', en: 'OpsOS · online documentation' },
  docsLede: {
    es: 'Esta es la documentación pública de OpsOS en internet (simulada). La versión completa viene instalada en tu PC y funciona sin red:',
    en: 'This is the public OpsOS documentation on the (simulated) internet. The full version comes installed on your PC and works offline:',
  },
  docsLink: { es: 'abrir la Guía de OpsOS local', en: 'open the local OpsOS Guide' },
  docsNews: { es: 'Novedades', en: 'News' },
  docsNewsItems: {
    es: 'OpsOS 1.0 trae terminal, navegador, mapa de red y monitor, y una guía para aprender a usarlos.',
    en: 'OpsOS 1.0 ships a terminal, a browser, a network map and a monitor, plus a guide to learn them.',
  },
  ipTitle: { es: '¿Cuál es mi IP?', en: 'What is my IP?' },
  ipYours: { es: 'Tu IP pública es', en: 'Your public IP is' },
  ipExplain: {
    es: 'Dentro de casa tu PC es 10.0.9.2, una IP privada. Hacia internet sales con la IP del router: él traduce las direcciones (NAT). Por eso este sitio ve {wan} y no 10.0.9.2.',
    en: 'At home your PC is 10.0.9.2, a private IP. Towards the internet you go out with the router’s IP: it translates the addresses (NAT). That is why this site sees {wan} and not 10.0.9.2.',
  },
  json: { es: 'Respuesta JSON', en: 'JSON response' },
  siteLede: {
    es: 'Una página de la internet simulada del laboratorio: contesta, pero no tiene nada más.',
    en: 'A page on the lab’s simulated internet: it answers, but there is nothing else here.',
  },
  opsTitle: { es: 'OpsOS · el proyecto', en: 'OpsOS · the project' },
  opsLede: {
    es: 'OpsOS es un sistema operativo ficticio para aprender operaciones: terminal, red, servicios y servidores. Este sitio es parte de la internet simulada del laboratorio. La documentación está en:',
    en: 'OpsOS is a fictional operating system for learning operations: terminal, network, services and servers. This site is part of the lab’s simulated internet. The documentation lives at:',
  },
} satisfies Record<string, L10n>

/** Textos de la guía que no son su contenido (botones, etiquetas): el contenido llega aparte. */
export const guideCopy = {
  title: { es: 'Guía de OpsOS', en: 'OpsOS Guide' },
  loading: { es: 'Abriendo la guía…', en: 'Opening the guide…' },
  failed: {
    es: 'No se pudo abrir la guía. Recarga para intentarlo otra vez.',
    en: 'The guide could not be opened. Reload to try again.',
  },
  chapterOf: { es: 'Capítulo {n} de {total}', en: 'Chapter {n} of {total}' },
  contents: { es: 'Capítulos', en: 'Chapters' },
  index: { es: 'Índice de la guía', en: 'Guide contents' },
  prev: { es: 'Anterior: {title}', en: 'Previous: {title}' },
  next: { es: 'Siguiente: {title}', en: 'Next: {title}' },
  pager: { es: 'Otros capítulos', en: 'Other chapters' },
  copy: { es: 'Copiar', en: 'Copy' },
  copied: { es: 'Copiado: pégalo en la terminal.', en: 'Copied: paste it into the terminal.' },
  copyFailed: {
    es: 'No se pudo copiar. Lo dejé seleccionado: cópialo con Ctrl+C.',
    en: "Couldn't copy. I left it selected: copy it with Ctrl+C.",
  },
  onPc: { es: 'En tu PC', en: 'On your PC' },
  onSrv: { es: 'En srv-01', en: 'On srv-01' },
  fileLabel: { es: 'Archivo', en: 'File' },
  expected: { es: 'Lo que deberías ver (más o menos):', en: 'What you should see (roughly):' },
  replace: {
    es: 'Completa {arg} antes de pulsar Enter.',
    en: 'Fill in {arg} before pressing Enter.',
  },
  simplified: { es: 'Lo que simplificamos', en: 'What we simplify' },
  tip: { es: 'Consejo', en: 'Tip' },
  warn: { es: 'Ojo', en: 'Careful' },
} satisfies Record<string, L10n>
