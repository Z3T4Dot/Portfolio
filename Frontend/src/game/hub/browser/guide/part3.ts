// Ampliación de la ronda 5 (pedido del dueño, vía el integrador): DNS de la zona lab.test y defender
// srv-01 de los ataques que llegan solos (fuerza bruta por SSH, inundación HTTP, escaneo de puertos)
// con ufw. Mismas reglas que part1.ts: ES y EN lado a lado, comandos que se copian tal cual, salidas de
// sistema en inglés y "más o menos". Las IPs de los atacantes son de documentación (RFC 5737).
import type { Chapter } from './types'

export const dns: Chapter = {
  id: 'dns',
  title: { es: 'Nombres: DNS', en: 'Names: DNS' },
  summary: {
    es: 'Qué es el DNS, registros A, TTL, `nslookup` y `dig`, y por qué aparece `ERR_NAME_NOT_RESOLVED`.',
    en: 'What DNS is, A records, TTL, `nslookup` and `dig`, and why `ERR_NAME_NOT_RESOLVED` shows up.',
  },
  blocks: [
    {
      type: 'p',
      text: {
        es: 'Las personas recuerdan nombres; la red solo entiende direcciones IP. El DNS es la agenda que traduce uno en otro: preguntas por `srv-01.lab.test` y te contesta `10.0.9.10`. En casa, la agenda la lleva el router casa-lab.',
        en: 'People remember names; the network only understands IP addresses. DNS is the phone book that turns one into the other: you ask for `srv-01.lab.test` and it answers `10.0.9.10`. At home, the router casa-lab keeps the book.',
      },
    },
    { type: 'h', text: { es: 'La zona `lab.test`', en: 'The `lab.test` zone' } },
    {
      type: 'p',
      text: {
        es: 'Una zona es un grupo de nombres que administra el mismo servidor DNS. La de tu laboratorio es `lab.test` y trae dos registros A (un registro A dice «este nombre tiene esta IPv4»):',
        en: 'A zone is a group of names run by the same DNS server. Your lab’s is `lab.test` and it comes with two A records (an A record says “this name has this IPv4 address”):',
      },
    },
    {
      type: 'table',
      head: [
        { es: 'Nombre', en: 'Name' },
        { es: 'Tipo', en: 'Type' },
        { es: 'Dirección', en: 'Address' },
        { es: 'TTL', en: 'TTL' },
      ],
      rows: [
        ['`router.lab.test`', 'A', '`10.0.9.1`', '300'],
        ['`srv-01.lab.test`', 'A', '`10.0.9.10`', '300'],
      ],
    },
    {
      type: 'p',
      text: {
        es: 'Con la app DNS del escritorio puedes agregar los tuyos (siempre dentro de `lab.test` y con IPs privadas), por ejemplo `api.lab.test` → `10.0.9.10`. Un nombre corto como `srv-01` se completa solo con `.lab.test`.',
        en: 'With the desktop’s DNS app you can add your own (always inside `lab.test` and with private IPs), for example `api.lab.test` → `10.0.9.10`. A short name like `srv-01` gets `.lab.test` added automatically.',
      },
    },
    { type: 'h', text: { es: 'Preguntarle al DNS', en: 'Asking DNS' } },
    {
      type: 'cmd',
      host: 'pc',
      cmd: 'nslookup srv-01.lab.test',
      out: `Server:         10.0.9.1
Address:        10.0.9.1#53

Name:   srv-01.lab.test
Address: 10.0.9.10`,
      note: {
        es: '`Server` es quién contestó (el router, puerto 53, el del DNS). Debajo, la respuesta.',
        en: '`Server` is who answered (the router, port 53, the DNS port). Below it, the answer.',
      },
    },
    {
      type: 'cmd',
      host: 'pc',
      cmd: 'dig srv-01.lab.test',
      out: `;; ->>HEADER<<- opcode: QUERY, status: NOERROR

;; ANSWER SECTION:
srv-01.lab.test.        300     IN      A       10.0.9.10

;; SERVER: 10.0.9.1#53(10.0.9.1)`,
      note: {
        es: '`dig` dice más: el estado (`NOERROR`), el TTL (`300`), la clase (`IN`), el tipo (`A`) y la dirección.',
        en: '`dig` says more: the status (`NOERROR`), the TTL (`300`), the class (`IN`), the type (`A`) and the address.',
      },
    },
    {
      type: 'cmd',
      host: 'pc',
      cmd: 'host srv-01.lab.test',
      out: 'srv-01.lab.test has address 10.0.9.10',
      note: {
        es: '`host` es la versión corta. `dig +short srv-01.lab.test` deja solo la IP.',
        en: '`host` is the short version. `dig +short srv-01.lab.test` prints only the IP.',
      },
    },
    {
      type: 'p',
      text: {
        es: 'Un nombre que no existe da `NXDOMAIN` («ese dominio no existe»):',
        en: 'A name that doesn’t exist gives `NXDOMAIN` (“no such domain”):',
      },
    },
    {
      type: 'cmd',
      host: 'pc',
      cmd: 'nslookup tienda.lab.test',
      out: `;; Got NXDOMAIN reply from 10.0.9.1
** server can't find tienda.lab.test: NXDOMAIN`,
    },
    { type: 'h', text: { es: 'El TTL: cuánto se recuerda', en: 'TTL: how long it is remembered' } },
    {
      type: 'p',
      text: {
        es: 'TTL (time to live) son los segundos que otros pueden guardar la respuesta sin volver a preguntar. Un TTL de 300 significa «puedes recordarlo 5 minutos». Por eso, en la vida real, cambiar un registro no se nota en todas partes al instante: quien guardó la respuesta vieja la sigue usando hasta que vence su TTL.',
        en: 'TTL (time to live) is how many seconds others may keep the answer without asking again. A TTL of 300 means “you may remember this for 5 minutes”. That is why, in real life, changing a record doesn’t show up everywhere at once: whoever kept the old answer keeps using it until its TTL runs out.',
      },
    },
    { type: 'h', text: { es: 'Por qué aparece `ERR_NAME_NOT_RESOLVED`', en: 'Why `ERR_NAME_NOT_RESOLVED` shows up' } },
    {
      type: 'list',
      items: [
        {
          es: 'El nombre no existe en ninguna zona (un error al escribirlo, o un registro que nunca agregaste).',
          en: 'The name exists in no zone (a typo, or a record you never added).',
        },
        {
          es: 'No hay a quién preguntar: sin wifi, el PC no llega al router, que es su DNS. Sin red, el navegador ni lo intenta y muestra `ERR_INTERNET_DISCONNECTED`.',
          en: 'There is nobody to ask: without wifi the PC can’t reach the router, which is its DNS. With no network, the browser doesn’t even try and shows `ERR_INTERNET_DISCONNECTED`.',
        },
        {
          es: 'Es un dominio que esta internet simulada no conoce: solo existen unos pocos `.example`, como [docs.ops.example](https://docs.ops.example/).',
          en: 'It is a domain this simulated internet doesn’t know: only a few `.example` ones exist, like [docs.ops.example](https://docs.ops.example/).',
        },
      ],
    },
    {
      type: 'p',
      text: {
        es: 'Pruébalo en el navegador: [http://srv-01.lab.test/](http://srv-01.lab.test/) abre lo mismo que `10.0.9.10`, porque el nombre apunta ahí. Si agregas `api.lab.test` en la app DNS, [http://api.lab.test/api/health](http://api.lab.test/api/health) también funcionará.',
        en: 'Try it in the browser: [http://srv-01.lab.test/](http://srv-01.lab.test/) opens the same as `10.0.9.10`, because the name points there. If you add `api.lab.test` in the DNS app, [http://api.lab.test/api/health](http://api.lab.test/api/health) will work too.',
      },
    },
    {
      type: 'note',
      tone: 'tip',
      text: {
        es: 'Un nombre que resuelve no garantiza que haya alguien detrás: si el registro apunta a una IP donde no hay ningún equipo, el navegador mostrará `ERR_ADDRESS_UNREACHABLE`.',
        en: 'A name that resolves doesn’t mean someone is behind it: if the record points at an IP with no machine, the browser shows `ERR_ADDRESS_UNREACHABLE`.',
      },
    },
    {
      type: 'note',
      tone: 'simplified',
      text: {
        es: 'Aquí solo hay registros A y un único servidor DNS (el router), y los cambios se ven al instante. Un DNS real tiene más tipos (AAAA, CNAME, MX…), servidores en cadena y cachés que respetan el TTL.',
        en: 'Here there are only A records and a single DNS server (the router), and changes show up at once. Real DNS has more types (AAAA, CNAME, MX…), chains of servers and caches that honour the TTL.',
      },
    },
  ],
}

const SSHD_LOG = `Oct 19 23:59:02 srv-01 sshd[3013]: Invalid user admin from 203.0.113.66 port 51013
Oct 19 23:59:02 srv-01 sshd[3013]: Failed password for invalid user admin from 203.0.113.66 port 51013 ssh2
Oct 19 23:59:03 srv-01 sshd[3014]: Failed password for ops from 203.0.113.66 port 51014 ssh2`

const UFW_LOG = `Oct 19 23:59:10 srv-01 kernel: [UFW BLOCK] IN=eth0 OUT= … SRC=203.0.113.66 DST=10.0.9.10 … PROTO=TCP … DPT=3306 …
Oct 19 23:59:12 srv-01 kernel: [UFW BLOCK] IN=eth0 OUT= … SRC=203.0.113.66 DST=10.0.9.10 … PROTO=TCP … DPT=5432 …`

export const defense: Chapter = {
  id: 'defense',
  title: { es: 'Defender el servidor', en: 'Defending the server' },
  summary: {
    es: 'Los ataques que llegan solos, cómo se ven en los logs, el firewall (`ufw`) y por qué nunca te dejas fuera de `ssh`.',
    en: 'The attacks that show up on their own, how they look in the logs, the firewall (`ufw`) and why you never lock yourself out of `ssh`.',
  },
  blocks: [
    {
      type: 'p',
      text: {
        es: 'srv-01 publica nginx (y `ssh`) hacia internet a través del router. Por esa misma puerta llegan, en cualquier momento, visitas que nadie invitó. Las que verás:',
        en: 'srv-01 exposes nginx (and `ssh`) to the internet through the router. Through that same door, at any time, come visitors nobody invited. The ones you will see:',
      },
    },
    {
      type: 'table',
      head: [
        { es: 'Ataque', en: 'Attack' },
        { es: 'Qué intenta', en: 'What it tries' },
        { es: 'Dónde se ve', en: 'Where it shows' },
      ],
      rows: [
        [
          { es: 'Fuerza bruta por SSH', en: 'SSH brute force' },
          {
            es: 'adivinar una contraseña probando miles',
            en: 'guess a password by trying thousands',
          },
          '`journalctl -u sshd`',
        ],
        [
          { es: 'Inundación HTTP (flood)', en: 'HTTP flood' },
          {
            es: 'saturar la API con peticiones hasta que deje de contestar',
            en: 'swamp the API with requests until it stops answering',
          },
          '`/var/log/nginx/access.log`',
        ],
        [
          { es: 'Escaneo de puertos', en: 'Port scan' },
          {
            es: 'tocar muchos puertos para ver cuáles están abiertos',
            en: 'knock on many ports to see which ones are open',
          },
          '`/var/log/syslog` (`[UFW BLOCK]`)',
        ],
        [
          { es: 'Exploit', en: 'Exploit' },
          {
            es: 'mandar a propósito un POST malformado: con v1.4.2 tumba la API ([[api]])',
            en: 'send a malformed POST on purpose: with v1.4.2 it brings the API down ([[api]])',
          },
          '`journalctl -u reservas-api`',
        ],
      ],
    },
    {
      type: 'note',
      tone: 'warn',
      text: {
        es: 'Si srv-01 acepta contraseñas por `ssh` y nadie frena la fuerza bruta, tarde o temprano acierta: srv-01 queda comprometido, y eso no lo arregla ningún comando ([[backups]]). Las llaves SSH y el firewall lo evitan.',
        en: 'If srv-01 accepts passwords over `ssh` and nobody slows the brute force down, sooner or later it gets in: srv-01 is compromised, and no command fixes that ([[backups]]). SSH keys and the firewall prevent it.',
      },
    },
    { type: 'h', text: { es: 'Quién intenta entrar: `sshd`', en: 'Who is trying to get in: `sshd`' } },
    {
      type: 'p',
      text: {
        es: 'Los intentos de entrada los anota `sshd` en el journal (y en `/var/log/syslog`). En muchos sistemas también van a `/var/log/auth.log`; aquí, búscalos así:',
        en: 'Login attempts are written by `sshd` to the journal (and to `/var/log/syslog`). Many systems also copy them to `/var/log/auth.log`; here, look for them like this:',
      },
    },
    {
      type: 'cmd',
      host: 'srv',
      cmd: 'journalctl -u sshd -n 20',
      out: SSHD_LOG,
      note: {
        es: 'Muchos fallos seguidos, desde la misma IP y con usuarios que no existen (`admin`): eso no es alguien que olvidó su clave. Si srv-01 solo acepta llaves, en vez de `Failed password` verás `Connection closed by authenticating user … [preauth]`: lo intentan, pero no hay contraseña que probar.',
        en: 'Lots of failures in a row, from the same IP and with users that don’t exist (`admin`): that is not someone who forgot their password. If srv-01 only accepts keys, instead of `Failed password` you will see `Connection closed by authenticating user … [preauth]`: they try, but there is no password to guess.',
      },
    },
    { type: 'cmd', host: 'srv', cmd: "cat /var/log/syslog | grep -c 'Failed password'" },
    {
      type: 'cmd',
      host: 'srv',
      cmd: "cat /var/log/syslog | grep 'UFW BLOCK' | tail -n 2",
      out: UFW_LOG,
      note: {
        es: 'Lo que el firewall descartó: `SRC` es quién, `DPT` a qué puerto. Muchos puertos distintos desde la misma IP en pocos segundos: un escaneo.',
        en: 'What the firewall dropped: `SRC` is who, `DPT` which port. Many different ports from the same IP within seconds: a scan.',
      },
    },
    { type: 'h', text: { es: 'Leer `access.log`', en: 'Reading `access.log`' } },
    {
      type: 'cmd',
      host: 'srv',
      cmd: "cat /var/log/nginx/access.log | awk '{print $1}' | sort | uniq -c",
      out: `     41 10.0.9.2
   2873 198.51.100.77`,
      note: {
        es: 'La columna 1 es la IP de quien pidió. Tu PC (`10.0.9.2`) hizo 41 peticiones; una IP de fuera, casi 3000 en pocos minutos: una inundación.',
        en: 'Column 1 is the IP of whoever asked. Your PC (`10.0.9.2`) made 41 requests; an outside IP, almost 3000 in a few minutes: a flood.',
      },
    },
    { type: 'h', text: { es: 'El firewall: `ufw`', en: 'The firewall: `ufw`' } },
    {
      type: 'p',
      text: {
        es: 'Un firewall decide qué conexiones entran. La idea básica: negar todo por defecto y abrir solo lo que hace falta. En srv-01 se maneja con `ufw` («uncomplicated firewall»), siempre con `sudo`.',
        en: 'A firewall decides which connections get in. The basic idea: deny everything by default and open only what is needed. On srv-01 you run it with `ufw` (“uncomplicated firewall”), always with `sudo`.',
      },
    },
    {
      type: 'cmd',
      host: 'srv',
      cmd: 'sudo ufw status',
      out: `Status: active

To                         Action      From
--                         ------      ----
22/tcp                     ALLOW       Anywhere
80/tcp                     ALLOW       Anywhere
443/tcp                    ALLOW       Anywhere`,
      note: {
        es: 'Si al instalar srv-01 activaste el firewall, ya está en marcha así. Si dice `Status: inactive`, no filtra nada.',
        en: 'If you enabled the firewall when installing srv-01, it is already running like this. If it says `Status: inactive`, it filters nothing.',
      },
    },
    {
      type: 'steps',
      items: [
        {
          es: 'Primero, lo que no puedes perder: `ssh`, el puerto 22. Con `limit` se admite, pero una IP que intenta conectarse 6 veces en 30 segundos queda bloqueada un rato (frena la fuerza bruta).',
          en: 'First, what you can’t afford to lose: `ssh`, port 22. With `limit` it is allowed, but an IP that tries to connect 6 times in 30 seconds gets blocked for a while (it slows brute force down).',
        },
        { es: 'Después, la web: el puerto 80.', en: 'Then the web: port 80.' },
        {
          es: 'Bloquea a quien ataca, con la IP que viste en los logs.',
          en: 'Block the attacker, with the IP you saw in the logs.',
        },
        {
          es: 'Y recién entonces, si estaba apagado, enciéndelo.',
          en: 'Only then, if it was off, switch it on.',
        },
      ],
    },
    { type: 'cmd', host: 'srv', cmd: 'sudo ufw limit 22/tcp', out: 'Rule added' },
    {
      type: 'cmd',
      host: 'srv',
      cmd: 'sudo ufw allow 80/tcp',
      out: 'Rule added',
      note: {
        es: 'Si la regla ya estaba (el firewall del instalador abre el 80), `ufw` dice `Skipping adding existing rule`: no pasa nada.',
        en: 'If the rule was already there (the installer’s firewall opens 80), `ufw` says `Skipping adding existing rule`: no harm done.',
      },
    },
    {
      type: 'cmd',
      host: 'srv',
      cmd: 'sudo ufw deny from ',
      arg: { es: '<ip>', en: '<ip>' },
      out: 'Rule added',
    },
    { type: 'cmd', host: 'srv', cmd: 'sudo ufw enable', out: 'Firewall is active and enabled on system startup' },
    { type: 'h', text: { es: 'Nunca te dejes fuera', en: 'Never lock yourself out' } },
    {
      type: 'p',
      text: {
        es: 'Si enciendes el firewall sin permitir `ssh`, cortas tu propia conexión: la sesión del PC se cae y ya no puedes volver a entrar por la red. Un `ufw` real avisa antes de seguir si estás conectado por ssh; este no avisa, así que fíjate tú. En un servidor real lejos de ti, quedarte fuera significa viajar hasta él. Aquí te salva la consola local (el portátil del rack), que no pasa por la red.',
        en: 'If you turn the firewall on without allowing `ssh`, you cut your own connection: the PC’s session drops and you can’t get back in over the network. A real `ufw` warns you first if you are connected over ssh; this one doesn’t, so watch out yourself. On a real server far away, locking yourself out means travelling to it. Here the local console (the rack laptop) saves you, because it doesn’t go through the network.',
      },
    },
    {
      type: 'note',
      tone: 'warn',
      text: {
        es: 'Antes de bloquear una IP, mírala dos veces: `10.0.9.2` es tu PC. Bloquearla es dejarte fuera a ti mismo.',
        en: 'Before blocking an IP, look twice: `10.0.9.2` is your PC. Blocking it means locking yourself out.',
      },
    },
    {
      type: 'note',
      tone: 'tip',
      text: {
        es: 'Las llaves SSH ([[access]]) dejan la fuerza bruta sin sentido: no hay contraseña que adivinar. El firewall y las llaves se complementan.',
        en: 'SSH keys ([[access]]) make brute force pointless: there is no password to guess. The firewall and keys work together.',
      },
    },
    {
      type: 'note',
      tone: 'simplified',
      text: {
        es: 'Los ataques son simulados y llegan desde IPs de documentación. `ufw` solo entiende aquí las reglas de esta página; uno real tiene muchas más opciones.',
        en: 'The attacks are simulated and come from documentation IPs. Here `ufw` only understands the rules on this page; a real one has many more options.',
      },
    },
  ],
}
