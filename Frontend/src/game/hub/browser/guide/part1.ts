// Contrato de la ronda 5 (§5, capítulos 1–5): la Guía de OpsOS, para alguien que nunca usó una terminal.
// ES y EN lado a lado (G10). Los comandos son los del catálogo del contrato (§4) y se copian tal cual;
// las salidas son de sistema (en inglés, G11) y dicen "más o menos": la simulación puede variar detalles.
// Nada de marcas de productos: solo nombres de herramientas estándar (bash, curl, ssh, systemd, nginx…).
import type { Chapter } from './types'

const PING_OK = `PING 10.0.9.10 (10.0.9.10) 56(84) bytes of data.
64 bytes from 10.0.9.10: icmp_seq=1 ttl=64 time=2.84 ms
64 bytes from 10.0.9.10: icmp_seq=2 ttl=64 time=3.10 ms
64 bytes from 10.0.9.10: icmp_seq=3 ttl=64 time=2.97 ms
64 bytes from 10.0.9.10: icmp_seq=4 ttl=64 time=3.25 ms

--- 10.0.9.10 ping statistics ---
4 packets transmitted, 4 received, 0% packet loss, time 3004ms
rtt min/avg/max/mdev = 2.840/3.040/3.250/0.152 ms`

export const firstSteps: Chapter = {
  id: 'first-steps',
  title: { es: 'Primeros pasos', en: 'First steps' },
  summary: {
    es: 'Qué hay en la sala, por qué el PC y el servidor son máquinas distintas y cómo conectar el wifi.',
    en: 'What is in the room, why the PC and the server are different machines, and how to join the wifi.',
  },
  blocks: [
    {
      type: 'p',
      text: {
        es: 'Esta guía viene instalada con OpsOS, en el disco del PC. Por eso la puedes leer aunque el PC no tenga red: es un archivo (`file://`), no una página de internet.',
        en: 'This guide comes installed with OpsOS, on the PC’s disk. That is why you can read it even when the PC has no network: it is a file (`file://`), not a web page.',
      },
    },
    { type: 'h', text: { es: 'Qué hay en la sala', en: 'What is in the room' } },
    {
      type: 'list',
      items: [
        {
          es: 'El PC del escritorio: tu equipo de trabajo, con OpsOS. Desde aquí haces casi todo: terminal, navegador, mapa de red y monitor.',
          en: 'The PC on the desk: your workstation, running OpsOS. You do almost everything from here: terminal, browser, network map and monitor.',
        },
        {
          es: 'El servidor srv-01, en el rack: otra máquina, con su propio sistema (OpsServer). No tiene escritorio: se maneja solo con texto, desde su consola o por `ssh`.',
          en: 'The srv-01 server, in the rack: another machine with its own system (OpsServer). It has no desktop: you run it with text only, from its console or over `ssh`.',
        },
        {
          es: 'El portátil junto al rack: es la consola local de srv-01, como tener una pantalla y un teclado enchufados al servidor.',
          en: 'The laptop next to the rack: it is srv-01’s local console, like having a screen and keyboard plugged into the server.',
        },
        {
          es: 'El router casa-lab: da el wifi, une los equipos y sale a internet.',
          en: 'The casa-lab router: it provides the wifi, joins the machines and goes out to the internet.',
        },
        {
          es: 'El tablero de la pared: la clave del wifi está en una nota amarilla.',
          en: 'The board on the wall: the wifi password is on a yellow note.',
        },
      ],
    },
    { type: 'h', text: { es: 'Dos máquinas, dos instalaciones', en: 'Two machines, two installs' } },
    {
      type: 'p',
      text: {
        es: 'Instalar OpsOS en el PC no instala nada en srv-01, y al revés. Cada máquina tiene su disco, su sistema y sus usuarios: en el PC eres el usuario que creaste al instalar; en srv-01 entras como `ops`.',
        en: 'Installing OpsOS on the PC installs nothing on srv-01, and the other way round. Each machine has its own disk, system and users: on the PC you are the user you created at install time; on srv-01 you log in as `ops`.',
      },
    },
    { type: 'h', text: { es: 'Conectar el PC al wifi', en: 'Getting the PC on the wifi' } },
    {
      type: 'p',
      text: {
        es: 'El PC no tiene puerto de cable: solo wifi (`wlan0`). Hasta que te conectes no tiene dirección IP y no llega a nada, ni siquiera al router. Puedes conectarte con la app Wifi del escritorio o desde la terminal. Primero, mira qué redes hay:',
        en: 'The PC has no cable port: wifi only (`wlan0`). Until you connect it has no IP address and reaches nothing, not even the router. You can connect with the desktop’s Wifi app or from the terminal. First, see which networks are around:',
      },
    },
    {
      type: 'cmd',
      host: 'pc',
      cmd: 'nmcli device wifi list',
      out: `IN-USE  SSID       MODE   CHAN  SIGNAL  BARS  SECURITY
        casa-lab   Infra  6     72      ▂▄▆_  WPA2
        vecino-5G  Infra  36    30      ▂___  WPA2`,
    },
    {
      type: 'p',
      text: {
        es: 'Después conéctate a casa-lab con la clave del tablero:',
        en: 'Then join casa-lab with the password from the board:',
      },
    },
    {
      type: 'cmd',
      host: 'pc',
      cmd: 'nmcli device wifi connect casa-lab password ',
      arg: { es: '<clave>', en: '<password>' },
      out: "Device 'wlan0' successfully activated.",
    },
    {
      type: 'note',
      tone: 'tip',
      text: {
        es: 'La clave no aparece en ninguna pantalla del PC: está escrita en el tablero. Escríbela tal cual. También sirve el atajo `connect <clave>`.',
        en: 'The password appears on no PC screen: it is written on the board. Type it exactly. The shortcut `connect <password>` works too.',
      },
    },
    {
      type: 'p',
      text: { es: 'Comprueba que llegas a tu servidor:', en: 'Check that you can reach your server:' },
    },
    { type: 'cmd', host: 'pc', cmd: 'ping -c 4 10.0.9.10', out: PING_OK },
    {
      type: 'p',
      text: {
        es: 'Si srv-01 todavía no tiene sistema, no contestará: instálalo desde el portátil del rack. El siguiente capítulo explica la terminal paso a paso.',
        en: 'If srv-01 has no system yet, it won’t answer: install it from the rack laptop. The next chapter walks through the terminal step by step.',
      },
    },
    {
      type: 'note',
      tone: 'simplified',
      text: {
        es: 'Un wifi real también falla por señal, por el canal o por el router. Aquí solo hace falta la clave correcta.',
        en: 'Real wifi also fails because of signal, channel or the router. Here you only need the right password.',
      },
    },
  ],
}

export const terminal: Chapter = {
  id: 'terminal',
  title: { es: 'La terminal', en: 'The terminal' },
  summary: {
    es: 'Comandos, argumentos, pipes, Ctrl+C, Tab, el historial y `man`.',
    en: 'Commands, arguments, pipes, Ctrl+C, Tab, history and `man`.',
  },
  blocks: [
    {
      type: 'p',
      text: {
        es: 'La terminal es una conversación por texto con la máquina: escribes una orden, pulsas Enter y lees la respuesta. Lo que aparece antes del cursor es el prompt: dice quién eres, en qué máquina estás y en qué carpeta.',
        en: 'The terminal is a text conversation with the machine: you type an order, press Enter and read the answer. What shows before the cursor is the prompt: it says who you are, which machine you are on and in which folder.',
      },
    },
    {
      type: 'table',
      head: [
        { es: 'Parte del prompt', en: 'Prompt part' },
        { es: 'Qué significa', en: 'What it means' },
      ],
      rows: [
        ['`ana`', { es: 'tu usuario (el que creaste al instalar)', en: 'your user (the one you created at install)' }],
        ['`@ops-pc`', { es: 'la máquina: tu PC', en: 'the machine: your PC' }],
        ['`~`', { es: 'tu carpeta personal (home)', en: 'your home folder' }],
        [
          '`$`',
          {
            es: 'usuario normal (`#` sería root, el administrador)',
            en: 'a normal user (`#` would be root, the administrator)',
          },
        ],
      ],
    },
    { type: 'h', text: { es: 'Comando y argumentos', en: 'Command and arguments' } },
    {
      type: 'p',
      text: {
        es: 'La primera palabra es el comando; lo demás son argumentos que le dicen qué hacer. Las opciones empiezan con guion: en `ping -c 4 10.0.9.10`, `-c 4` significa «solo 4 paquetes» y `10.0.9.10` es a quién.',
        en: 'The first word is the command; the rest are arguments telling it what to do. Options start with a dash: in `ping -c 4 10.0.9.10`, `-c 4` means “only 4 packets” and `10.0.9.10` is who to ping.',
      },
    },
    { type: 'cmd', host: 'pc', cmd: 'ls', out: 'builds  payloads  README.txt' },
    {
      type: 'cmd',
      host: 'pc',
      cmd: 'ls builds',
      out: `reservas-api-v1.4.3.tar.gz
reservas-api-v1.4.4-hotfix.tar.gz
reservas-api-v1.5.0.tar.gz`,
    },
    {
      type: 'cmd',
      host: 'pc',
      cmd: 'cat README.txt',
      note: {
        es: '`cat` muestra un archivo entero. Este tiene los primeros pasos del laboratorio.',
        en: '`cat` prints a whole file. This one has the lab’s first steps.',
      },
    },
    { type: 'h', text: { es: 'Pipes: unir comandos', en: 'Pipes: chaining commands' } },
    {
      type: 'p',
      text: {
        es: 'La barra `|` (pipe) pasa la salida de un comando a la entrada del siguiente. Así se arman preguntas: «de esta lista, quédate con lo que diga 1.4, y cuéntalo».',
        en: 'The `|` bar (a pipe) feeds one command’s output into the next one’s input. That is how you build questions: “from this list, keep what says 1.4, and count it”.',
      },
    },
    {
      type: 'cmd',
      host: 'pc',
      cmd: 'ls builds | grep 1.4',
      out: `reservas-api-v1.4.3.tar.gz
reservas-api-v1.4.4-hotfix.tar.gz`,
    },
    { type: 'cmd', host: 'pc', cmd: 'ls builds | grep 1.4 | wc -l', out: '2' },
    {
      type: 'p',
      text: {
        es: 'Los pipes brillan con los logs del servidor ([[services]]): `grep` filtra líneas, `wc -l` cuenta, `sort | uniq -c` agrupa y `awk` saca una columna. En esta terminal, esas herramientas siempre van después de un `|`: primero algo que produzca líneas (`cat`, `ls`, `journalctl`) y después el filtro.',
        en: 'Pipes shine with the server logs ([[services]]): `grep` filters lines, `wc -l` counts, `sort | uniq -c` groups and `awk` pulls out a column. In this terminal those tools always come after a `|`: first something that produces lines (`cat`, `ls`, `journalctl`), then the filter.',
      },
    },
    { type: 'h', text: { es: 'Atajos que ahorran tiempo', en: 'Shortcuts that save time' } },
    {
      type: 'table',
      head: [
        { es: 'Tecla', en: 'Key' },
        { es: 'Qué hace', en: 'What it does' },
      ],
      rows: [
        [
          'Tab',
          {
            es: 'completa nombres de comandos, archivos y servicios (dos veces: muestra las opciones)',
            en: 'completes command, file and service names (twice: shows the options)',
          },
        ],
        ['↑ / ↓', { es: 'recorre lo que ya escribiste', en: 'walks through what you already typed' }],
        [
          'Ctrl+C',
          {
            es: 'interrumpe lo que está corriendo (`ping`, `journalctl -f`, `ab`, un `curl` que espera)',
            en: 'interrupts what is running (`ping`, `journalctl -f`, `ab`, a waiting `curl`)',
          },
        ],
        ['Ctrl+L', { es: 'limpia la pantalla (como `clear`)', en: 'clears the screen (like `clear`)' }],
      ],
    },
    { type: 'h', text: { es: 'Cuando no sabes algo', en: 'When you don’t know something' } },
    {
      type: 'p',
      text: {
        es: '`help` lista los comandos de la máquina en la que estás, con una línea cada uno. `man <comando>` muestra su manual corto.',
        en: '`help` lists the commands of the machine you are on, one line each. `man <command>` shows its short manual.',
      },
    },
    { type: 'cmd', host: 'pc', cmd: 'help' },
    { type: 'cmd', host: 'pc', cmd: 'man ping' },
    {
      type: 'note',
      tone: 'simplified',
      text: {
        es: 'Esta terminal entiende un subconjunto de bash: los comandos de esta guía y lo básico para leer archivos. Nada se ejecuta de verdad: todo es una simulación.',
        en: 'This terminal understands a subset of bash: the commands in this guide and the basics for reading files. Nothing really runs: it is all a simulation.',
      },
    },
  ],
}

export const network: Chapter = {
  id: 'network',
  title: { es: 'La red', en: 'The network' },
  summary: {
    es: 'IP, gateway, wifi o cable, `ip a`, `ping`, por qué sin wifi no hay red y qué significa cada error.',
    en: 'IP, gateway, wifi or cable, `ip a`, `ping`, why no wifi means no network, and what each error means.',
  },
  blocks: [
    { type: 'h', text: { es: 'Direcciones IP', en: 'IP addresses' } },
    {
      type: 'p',
      text: {
        es: 'Cada equipo de una red tiene una dirección IP, como el número de una casa. Aquí la red es `10.0.9.0/24`: todas las direcciones de `10.0.9.0` a `10.0.9.255`. El `/24` dice que los tres primeros números son la red y el último, el equipo.',
        en: 'Every machine on a network has an IP address, like a house number. Here the network is `10.0.9.0/24`: every address from `10.0.9.0` to `10.0.9.255`. The `/24` says the first three numbers are the network and the last one is the machine.',
      },
    },
    {
      type: 'table',
      head: [
        { es: 'Equipo', en: 'Machine' },
        { es: 'IP', en: 'IP' },
        { es: 'Cómo se conecta', en: 'How it connects' },
      ],
      rows: [
        ['casa-lab', '10.0.9.1', { es: 'es el router (gateway)', en: 'it is the router (gateway)' }],
        [
          'ops-pc',
          '10.0.9.2',
          { es: 'wifi; el router le presta la IP (DHCP)', en: 'wifi; the router lends it the IP (DHCP)' },
        ],
        ['srv-01', '10.0.9.10', { es: 'cable; IP fija', en: 'cable; fixed IP' }],
      ],
    },
    {
      type: 'p',
      text: {
        es: 'Son direcciones privadas: sirven dentro de casa, pero no existen en internet. Hacia fuera, todo sale con la IP pública del router, que traduce las direcciones (NAT). Compruébalo en [¿Cuál es mi IP?](https://ip.example/).',
        en: 'They are private addresses: they work inside the house but don’t exist on the internet. Going out, everything uses the router’s public IP, which translates the addresses (NAT). Check it at [What is my IP?](https://ip.example/).',
      },
    },
    { type: 'h', text: { es: 'Wifi o cable', en: 'Wifi or cable' } },
    {
      type: 'p',
      text: {
        es: 'El wifi viaja por radio: es cómodo, pero depende de la señal y de una clave. El cable es una conexión física: por eso srv-01 sigue en la red aunque tu PC pierda el wifi. Los servidores casi siempre van con cable.',
        en: 'Wifi travels by radio: it is convenient, but it depends on signal and a password. A cable is a physical link: that is why srv-01 stays on the network even when your PC loses the wifi. Servers are almost always wired.',
      },
    },
    { type: 'h', text: { es: 'Ver tu dirección: `ip a`', en: 'Seeing your address: `ip a`' } },
    {
      type: 'cmd',
      host: 'pc',
      cmd: 'ip a',
      out: `1: lo: <LOOPBACK,UP,LOWER_UP> mtu 65536 qdisc noqueue state UNKNOWN
    inet 127.0.0.1/8 scope host lo
2: wlan0: <BROADCAST,MULTICAST,UP,LOWER_UP> mtu 1500 qdisc noqueue state UP
    inet 10.0.9.2/24 brd 10.0.9.255 scope global dynamic wlan0`,
    },
    {
      type: 'p',
      text: {
        es: 'Busca la línea `inet` de `wlan0`: esa es tu IP. Sin wifi, `wlan0` dice `state DOWN` y no tiene línea `inet`. Solo queda `lo` (`127.0.0.1`, «loopback»): el PC hablando consigo mismo.',
        en: 'Look for `wlan0`’s `inet` line: that is your IP. Without wifi, `wlan0` says `state DOWN` and has no `inet` line. Only `lo` is left (`127.0.0.1`, “loopback”): the PC talking to itself.',
      },
    },
    {
      type: 'out',
      label: { es: 'Sin wifi:', en: 'Without wifi:' },
      text: `2: wlan0: <BROADCAST,MULTICAST> mtu 1500 qdisc noqueue state DOWN
    (no address — wlan0 is DOWN; connect the wifi)`,
    },
    { type: 'h', text: { es: 'La puerta de enlace (gateway)', en: 'The gateway' } },
    {
      type: 'p',
      text: {
        es: 'Para llegar a algo que no está en tu red, el PC se lo entrega al gateway, el router `10.0.9.1`, que sabe por dónde seguir. `ip route` lo muestra:',
        en: 'To reach something outside your network, the PC hands it to the gateway, the `10.0.9.1` router, which knows the way on. `ip route` shows it:',
      },
    },
    {
      type: 'cmd',
      host: 'pc',
      cmd: 'ip route',
      out: `default via 10.0.9.1 dev wlan0 proto dhcp metric 600
10.0.9.0/24 dev wlan0 proto kernel scope link src 10.0.9.2 metric 600`,
    },
    { type: 'h', text: { es: 'Por qué sin wifi no hay red', en: 'Why no wifi means no network' } },
    {
      type: 'p',
      text: {
        es: 'Tu PC no tiene cable: su única tarjeta de red es la del wifi. Sin wifi no hay dirección, ni gateway, ni camino a ningún lado. Lo que sigue funcionando es lo que está en el propio PC: esta guía, la terminal, tus archivos. srv-01 sigue encendido en el rack con su cable, pero tu PC no puede verlo; el mapa de red y el monitor se quedan sin datos.',
        en: 'Your PC has no cable: its only network card is the wifi one. Without wifi there is no address, no gateway, no way anywhere. What keeps working is what lives on the PC itself: this guide, the terminal, your files. srv-01 stays on in the rack with its cable, but your PC can’t see it; the network map and the monitor run out of data.',
      },
    },
    { type: 'h', text: { es: '`ping`: ¿me oyes?', en: '`ping`: can you hear me?' } },
    { type: 'cmd', host: 'pc', cmd: 'ping -c 4 10.0.9.10', out: PING_OK },
    {
      type: 'p',
      text: {
        es: '`ping` manda paquetes de eco (ICMP) y mide cuánto tardan en volver (`time=`). Sin `-c`, el ping real no se detiene nunca: lo paras con Ctrl+C. Aquí, por defecto, manda 4.',
        en: '`ping` sends echo packets (ICMP) and measures how long they take to come back (`time=`). Without `-c`, real ping never stops: you stop it with Ctrl+C. Here it sends 4 by default.',
      },
    },
    {
      type: 'note',
      tone: 'warn',
      text: {
        es: 'Que un servidor conteste al ping solo dice que la máquina está viva y conectada. No dice que sus servicios funcionen: para eso, prueba la API ([[api]]).',
        en: 'A server answering ping only says the machine is alive and connected. It doesn’t say its services work: for that, test the API ([[api]]).',
      },
    },
    { type: 'h', text: { es: 'Qué significa cada error', en: 'What each error means' } },
    {
      type: 'table',
      head: [
        { es: 'Error', en: 'Error' },
        { es: 'Qué significa', en: 'What it means' },
      ],
      rows: [
        [
          '`connect: Network is unreachable`',
          {
            es: 'tu PC no tiene red (sin wifi): no sabe por dónde mandar nada',
            en: 'your PC has no network (no wifi): it doesn’t know where to send anything',
          },
        ],
        [
          '`Destination Host Unreachable`',
          {
            es: 'hay red, pero nadie contesta en esa dirección: apagado, sin sistema o no existe',
            en: 'there is a network, but nobody answers at that address: off, no system or nonexistent',
          },
        ],
        [
          '`No route to host`',
          { es: 'lo mismo, visto por `ssh` o `curl`', en: 'the same, as seen by `ssh` or `curl`' },
        ],
        [
          '`Connection refused`',
          {
            es: 'la máquina contesta, pero nada escucha en ese puerto: el servicio está detenido',
            en: 'the machine answers, but nothing listens on that port: the service is stopped',
          },
        ],
        [
          '`Operation timed out`',
          {
            es: 'nadie contestó a tiempo: un cortafuegos que descarta, o un servicio colgado',
            en: 'nobody answered in time: a firewall dropping packets, or a hung service',
          },
        ],
        [
          '`Could not resolve host`',
          {
            es: 'el nombre no se pudo traducir a una IP (DNS)',
            en: 'the name could not be turned into an IP (DNS)',
          },
        ],
      ],
    },
    {
      type: 'p',
      text: {
        es: 'El navegador muestra los mismos problemas con otros nombres: `ERR_INTERNET_DISCONNECTED`, `ERR_ADDRESS_UNREACHABLE`, `ERR_CONNECTION_REFUSED`, `ERR_CONNECTION_TIMED_OUT` y `ERR_NAME_NOT_RESOLVED`. Mira quién está en tu red en [el panel del router](http://10.0.9.1/).',
        en: 'The browser shows the same problems under other names: `ERR_INTERNET_DISCONNECTED`, `ERR_ADDRESS_UNREACHABLE`, `ERR_CONNECTION_REFUSED`, `ERR_CONNECTION_TIMED_OUT` and `ERR_NAME_NOT_RESOLVED`. See who is on your network in [the router panel](http://10.0.9.1/).',
      },
    },
    {
      type: 'p',
      text: {
        es: 'Para experimentar, desconéctate y vuelve a probar `ping` e `ip a`:',
        en: 'To experiment, disconnect and try `ping` and `ip a` again:',
      },
    },
    {
      type: 'cmd',
      host: 'pc',
      cmd: 'nmcli device disconnect wlan0',
      out: "Device 'wlan0' successfully disconnected.",
      note: {
        es: 'Para volver, repite el `nmcli device wifi connect…` del [[first-steps]].',
        en: 'To get back, repeat the `nmcli device wifi connect…` from [[first-steps]].',
      },
    },
    {
      type: 'note',
      tone: 'simplified',
      text: {
        es: 'Una red real tiene más piezas (ARP, MTU, IPv6, varios DNS…). Aquí el router nunca falla y la única forma de perder la red es el wifi.',
        en: 'A real network has more parts (ARP, MTU, IPv6, several DNS servers…). Here the router never fails and the only way to lose the network is the wifi.',
      },
    },
  ],
}

const POST_OK = `curl -i -X POST -H 'Content-Type: application/json' -d '{"room":12,"nights":2,"guest":"A. Pérez"}' http://10.0.9.10/api/reservations`
const POST_BAD = `curl -i -X POST -H 'Content-Type: application/json' -d '{"room":"doce","nights":2}' http://10.0.9.10/api/reservations`

export const api: Chapter = {
  id: 'api',
  title: { es: 'Probar la API', en: 'Testing the API' },
  summary: {
    es: 'HTTP, `curl`, los códigos 2xx/4xx/5xx, entradas válidas y malformadas, por qué validar y qué pasa con la carga (`ab`).',
    en: 'HTTP, `curl`, 2xx/4xx/5xx codes, valid and malformed input, why validation matters and what load does (`ab`).',
  },
  blocks: [
    {
      type: 'p',
      text: {
        es: 'srv-01 corre una API de reservas ficticia detrás de nginx. Le hablas por HTTP: tu PC pide (request) y el servidor contesta (response) con un código de estado y un cuerpo.',
        en: 'srv-01 runs a fictional reservations API behind nginx. You talk to it over HTTP: your PC asks (request) and the server replies (response) with a status code and a body.',
      },
    },
    { type: 'h', text: { es: 'HTTP en pocas palabras', en: 'HTTP in a nutshell' } },
    {
      type: 'p',
      text: {
        es: 'Una petición dice un método (`GET` para leer, `POST` para crear), una ruta (`/api/health`) y, a veces, un cuerpo. La respuesta empieza con un código de tres cifras:',
        en: 'A request states a method (`GET` to read, `POST` to create), a path (`/api/health`) and sometimes a body. The response starts with a three-digit code:',
      },
    },
    {
      type: 'table',
      head: [
        { es: 'Códigos', en: 'Codes' },
        { es: 'Qué significan', en: 'What they mean' },
      ],
      rows: [
        ['`200 OK`, `201 Created`', { es: '2xx: salió bien', en: '2xx: it went fine' }],
        [
          '`400 Bad Request`, `404 Not Found`, `405 Method Not Allowed`',
          { es: '4xx: el pedido está mal (culpa del cliente)', en: '4xx: the request is wrong (the client’s fault)' },
        ],
        [
          '`500 Internal Server Error`, `502 Bad Gateway`, `503 Service Unavailable`',
          { es: '5xx: falló el servidor', en: '5xx: the server failed' },
        ],
      ],
    },
    { type: 'h', text: { es: '`curl`: un navegador de texto', en: '`curl`: a text browser' } },
    {
      type: 'cmd',
      host: 'pc',
      cmd: 'curl http://10.0.9.10/api/health',
      out: '{"status":"ok","db":"up","cache":"up","version":"v1.4.2"}',
    },
    {
      type: 'p',
      text: {
        es: 'Con `-i` ves también la línea de estado y las cabeceras (quién contestó, qué tipo de contenido es):',
        en: 'With `-i` you also see the status line and the headers (who answered, what kind of content it is):',
      },
    },
    {
      type: 'cmd',
      host: 'pc',
      cmd: 'curl -i http://10.0.9.10/api/health',
      out: `HTTP/1.1 200 OK
Server: nginx
Content-Type: application/json

{"status":"ok","db":"up","cache":"up","version":"v1.4.2"}`,
    },
    {
      type: 'p',
      text: {
        es: 'Lo mismo se ve en el navegador: [http://10.0.9.10/api/health](http://10.0.9.10/api/health). Y la lista de habitaciones:',
        en: 'The browser shows the same: [http://10.0.9.10/api/health](http://10.0.9.10/api/health). And the room list:',
      },
    },
    { type: 'cmd', host: 'pc', cmd: 'curl http://10.0.9.10/api/rooms' },
    { type: 'h', text: { es: 'Crear una reserva (POST)', en: 'Creating a booking (POST)' } },
    {
      type: 'cmd',
      host: 'pc',
      cmd: POST_OK,
      out: `HTTP/1.1 201 Created
Server: nginx
Content-Type: application/json

{"id":1042,"room":12,"nights":2,"guest":"A. Pérez"}`,
    },
    {
      type: 'p',
      text: {
        es: '`-X POST` cambia el método, `-H` agrega una cabecera (aquí: «te mando JSON») y `-d` es el cuerpo. En la carpeta `payloads` hay ejemplos listos: míralos con `ls payloads` y úsalos con `-d @payloads/` más el nombre del archivo (Tab lo completa).',
        en: '`-X POST` changes the method, `-H` adds a header (here: “I’m sending JSON”) and `-d` is the body. The `payloads` folder has ready-made examples: list them with `ls payloads` and use them with `-d @payloads/` plus the file name (Tab completes it).',
      },
    },
    { type: 'cmd', host: 'pc', cmd: 'ls payloads', out: 'malformed.json  sqli.json  valid.json  wrong-types.json' },
    {
      type: 'cmd',
      host: 'pc',
      cmd: "curl -i -X POST -H 'Content-Type: application/json' -d @payloads/valid.json http://10.0.9.10/api/reservations",
      note: {
        es: 'El mismo POST, con el cuerpo leído de un archivo. Mira antes qué manda cada uno con `cat payloads/malformed.json`.',
        en: 'The same POST, with the body read from a file. Check what each one sends first with `cat payloads/malformed.json`.',
      },
    },
    { type: 'h', text: { es: 'Entradas malformadas: por qué validar', en: 'Malformed input: why validate' } },
    {
      type: 'p',
      text: {
        es: 'Una API no puede confiar en lo que le llega. Prueba con un tipo equivocado: `room` como texto en lugar de número.',
        en: 'An API can’t trust what it receives. Try a wrong type: `room` as text instead of a number.',
      },
    },
    {
      type: 'cmd',
      host: 'pc',
      cmd: POST_BAD,
      out: `HTTP/1.1 500 Internal Server Error
Server: nginx
Content-Type: application/json

{"error":"internal server error"}`,
    },
    {
      type: 'note',
      tone: 'warn',
      text: {
        es: 'Con la versión v1.4.2 esto tumba la API: el error no se maneja y el proceso termina (un crash). Después, `/api/health` responde `502 Bad Gateway`: nginx sigue vivo, pero no tiene a quién pasarle la petición. Tumbarla tiene consecuencias en el juego.',
        en: 'With version v1.4.2 this brings the API down: the error isn’t handled and the process ends (a crash). After that, `/api/health` answers `502 Bad Gateway`: nginx is still alive, but has nobody to pass the request to. Bringing it down has consequences in the game.',
      },
    },
    {
      type: 'p',
      text: {
        es: 'La versión v1.4.3 valida la entrada: responde `400 Bad Request` con un mensaje y sigue funcionando. Esa es la lección: un dato raro debe ser un error del cliente (4xx), nunca una caída del servidor. Para desplegarla, mira el [[deploy]].',
        en: 'Version v1.4.3 validates input: it answers `400 Bad Request` with a message and keeps running. That is the lesson: odd data should be a client error (4xx), never a server crash. To deploy it, see [[deploy]].',
      },
    },
    {
      type: 'out',
      label: { es: 'Con v1.4.3:', en: 'With v1.4.3:' },
      text: `HTTP/1.1 400 Bad Request
Content-Type: application/json

{"error":"room must be an integer"}`,
    },
    { type: 'h', text: { es: 'Carga: `ab`', en: 'Load: `ab`' } },
    {
      type: 'p',
      text: {
        es: 'ApacheBench (`ab`) manda muchas peticiones seguidas: `-n` cuántas en total y `-c` cuántas a la vez. Sirve para ver cuánto aguanta un servicio.',
        en: 'ApacheBench (`ab`) fires many requests in a row: `-n` how many in total and `-c` how many at once. It shows how much a service can take.',
      },
    },
    {
      type: 'cmd',
      host: 'pc',
      cmd: 'ab -n 200 -c 10 http://10.0.9.10/api/health',
      out: `Completed 100 requests
Completed 200 requests
Finished 200 requests

Concurrency Level:      10
Time taken for tests:   1.086 seconds
Complete requests:      200
Failed requests:        0
Requests per second:    184.16 [#/sec] (mean)
Time per request:       54.300 [ms] (mean)`,
    },
    {
      type: 'p',
      text: {
        es: 'Con mucha carga (por ejemplo `-n 5000 -c 200`) la API se satura y se cuelga: el proceso sigue vivo, pero deja de contestar. Eso es un hang ([[services]]), y es lo que el watchdog del [[self-healing]] sabe detectar. Para no esperar para siempre, ponle un límite a `curl`:',
        en: 'Under heavy load (for example `-n 5000 -c 200`) the API saturates and hangs: the process stays alive but stops answering. That is a hang ([[services]]), and it is what the watchdog in [[self-healing]] can detect. To avoid waiting forever, give `curl` a limit:',
      },
    },
    {
      type: 'cmd',
      host: 'pc',
      cmd: 'curl --max-time 5 http://10.0.9.10/api/health',
      out: 'curl: (28) Operation timed out after 5001 milliseconds with 0 bytes received',
    },
    {
      type: 'note',
      tone: 'simplified',
      text: {
        es: 'La API, sus datos y sus fallos son ficticios y deterministas: los mismos pasos dan el mismo resultado. Lo que escribes en `-d` lo lee la simulación buscando patrones; nunca se ejecuta.',
        en: 'The API, its data and its failures are fictional and deterministic: the same steps give the same result. What you type in `-d` is read by the simulation looking for patterns; it never runs.',
      },
    },
  ],
}

export const access: Chapter = {
  id: 'access',
  title: { es: 'Entrar al servidor', en: 'Getting into the server' },
  summary: {
    es: 'Consola local o `ssh`, llaves o contraseña, y `sudo`.',
    en: 'Local console or `ssh`, keys or password, and `sudo`.',
  },
  blocks: [
    {
      type: 'p',
      text: {
        es: 'srv-01 no tiene escritorio: es solo texto. Hay dos formas de llegar a su consola:',
        en: 'srv-01 has no desktop: it is text only. There are two ways to reach its console:',
      },
    },
    {
      type: 'table',
      head: [
        { es: 'Forma', en: 'Way' },
        { es: 'Cuándo sirve', en: 'When it helps' },
      ],
      rows: [
        [
          { es: 'Consola local (el portátil del rack, `tty1`)', en: 'Local console (the rack laptop, `tty1`)' },
          {
            es: 'Estás físicamente ahí. Funciona aunque la red falle: es lo primero que se usa cuando algo se rompe de verdad.',
            en: 'You are physically there. It works even if the network fails: it is the first thing you use when something really breaks.',
          },
        ],
        [
          { es: '`ssh` desde el PC', en: '`ssh` from the PC' },
          {
            es: 'Entras por la red, desde tu escritorio. Necesita el wifi del PC, srv-01 instalado y su servicio `sshd` funcionando.',
            en: 'You come in over the network, from your desk. It needs the PC’s wifi, srv-01 installed and its `sshd` service running.',
          },
        ],
      ],
    },
    { type: 'h', text: { es: '`ssh`', en: '`ssh`' } },
    {
      type: 'cmd',
      host: 'pc',
      cmd: 'ssh ops@10.0.9.10',
      out: `Welcome to OpsServer 1.0 (simulated)
Last login from 10.0.9.2`,
    },
    {
      type: 'p',
      text: {
        es: 'El prompt cambia a `ops@srv-01:~$`: ahora lo que escribes corre en srv-01, no en tu PC. Mira siempre el prompt antes de ejecutar algo delicado. Para volver a tu PC:',
        en: 'The prompt changes to `ops@srv-01:~$`: what you type now runs on srv-01, not on your PC. Always check the prompt before running something delicate. To go back to your PC:',
      },
    },
    {
      type: 'cmd',
      host: 'srv',
      cmd: 'exit',
      out: `logout
Connection to 10.0.9.10 closed.`,
    },
    {
      type: 'p',
      text: {
        es: 'Si `ssh` falla: `Network is unreachable` es tu wifi; `No route to host`, que srv-01 no está (sin sistema o apagado); `Connection refused`, que la máquina está pero `sshd` no.',
        en: 'If `ssh` fails: `Network is unreachable` is your wifi; `No route to host` means srv-01 isn’t there (no system or off); `Connection refused` means the machine is there but `sshd` isn’t.',
      },
    },
    { type: 'h', text: { es: 'Llaves o contraseña', en: 'Keys or password' } },
    {
      type: 'p',
      text: {
        es: 'Con contraseña demuestras quién eres con algo que sabes: si alguien la adivina o la roba, entra. Con llaves SSH, tu PC guarda una llave privada que nunca sale de él y el servidor tiene la pública: el servidor comprueba una firma sin que viaje ningún secreto. Por eso los servidores reales suelen desactivar las contraseñas.',
        en: 'With a password you prove who you are with something you know: if someone guesses or steals it, they get in. With SSH keys, your PC keeps a private key that never leaves it and the server has the public one: the server checks a signature without any secret travelling. That is why real servers often turn passwords off.',
      },
    },
    {
      type: 'note',
      tone: 'simplified',
      text: {
        es: 'Si al instalar srv-01 activaste las llaves SSH, entras sin escribir nada: la llave ya está en su lugar. Si no, un servidor real te pediría la contraseña; este laboratorio se lo salta para no inventarte una.',
        en: 'If you enabled SSH keys when installing srv-01, you get in without typing anything: the key is already in place. If not, a real server would ask for the password; this lab skips it so it doesn’t have to invent one for you.',
      },
    },
    { type: 'h', text: { es: '`sudo`', en: '`sudo`' } },
    {
      type: 'p',
      text: {
        es: 'En srv-01, las tareas de administración (reiniciar servicios, desplegar, restaurar) llevan `sudo` delante: «hazlo como administrador». En este laboratorio `ops` puede usar `sudo` sin contraseña, y lo dice el mensaje de bienvenida.',
        en: 'On srv-01, admin tasks (restarting services, deploying, restoring) take `sudo` in front: “do it as the administrator”. In this lab `ops` can use `sudo` without a password, as the welcome message says.',
      },
    },
    { type: 'cmd', host: 'srv', cmd: 'sudo systemctl restart nginx' },
    {
      type: 'note',
      tone: 'tip',
      text: {
        es: 'En srv-01 no hay navegador ni esta guía: `help` lista sus comandos y `man <comando>` explica cada uno.',
        en: 'srv-01 has no browser and no copy of this guide: `help` lists its commands and `man <command>` explains each one.',
      },
    },
  ],
}
