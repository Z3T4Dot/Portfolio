// Contrato de la ronda 5 §4.1: la ayuda de cada consola (help) y las páginas de manual (man <cmd>). Las
// descripciones de help se traducen (L10n); las páginas de man son salida del sistema, en inglés (G11).
import type { L10n } from '../../core/types'

export interface HelpGroup {
  readonly title: L10n
  readonly items: ReadonlyArray<readonly [usage: string, desc: L10n]>
}

const G = (es: string, en: string): L10n => ({ es, en })

/** Ayuda de srv-01 (consola del rack / ssh). */
export const SRV_HELP: readonly HelpGroup[] = [
  {
    title: G('Servicios (systemd)', 'Services (systemd)'),
    items: [
      [
        'systemctl status <unit>',
        G(
          'Estado de una unidad (active/failed, drop-in, journal).',
          'A unit’s state (active/failed, drop-in, journal).',
        ),
      ],
      [
        'systemctl start|stop|restart <unit>',
        G('Arranca, para o reinicia (necesita sudo).', 'Start, stop or restart (needs sudo).'),
      ],
      ['systemctl enable|disable <unit>', G('Arranca (o no) en el próximo boot.', 'Start (or not) on next boot.')],
      [
        'sudo systemctl edit <unit>',
        G('Edita el drop-in (Restart=, WatchdogSec=) en nano.', 'Edit the drop-in (Restart=, WatchdogSec=) in nano.'),
      ],
      ['systemctl list-units --type=service', G('Lista las unidades.', 'List the units.')],
      [
        'journalctl -u <unit> [-n N] [-f] [-p err]',
        G('El journal de una unidad (una sola fuente de logs).', 'A unit’s journal (the one log source).'),
      ],
    ],
  },
  {
    title: G('Red y defensa', 'Network and defense'),
    items: [
      [
        'ping [-c N] <host>',
        G('¿Responde? No prueba que la app funcione.', 'Is it answering? Doesn’t prove the app works.'),
      ],
      [
        'curl [-i|-I|-v] [-X M] [-d @file] <url>',
        G('Prueba la API (desde localhost funciona sin wifi).', 'Test the API (from localhost it works without wifi).'),
      ],
      ['ab -n <N> -c <C> <url>', G('Prueba de carga. Mucha carga la cuelga.', 'Load test. Heavy load hangs it.')],
      [
        'nslookup|dig|host <name>',
        G('Resuelve un nombre (tu DNS, zona lab.test).', 'Resolve a name (your DNS, lab.test zone).'),
      ],
      [
        'ufw status|allow|deny from|limit|delete',
        G('El firewall: defiéndete de los ataques.', 'The firewall: defend against attacks.'),
      ],
      ['ss -tlnp · ip a', G('Puertos a la escucha · direcciones.', 'Listening ports · addresses.')],
    ],
  },
  {
    title: G('Operación', 'Operation'),
    items: [
      [
        'sudo ops-deploy <version>',
        G(
          'Despliega un release (verifica, migra, health check, rollback).',
          'Deploy a release (verify, migrate, health check, rollback).',
        ),
      ],
      [
        'sudo ops-restore <dump>',
        G(
          'Restaura un respaldo (tarda; no se interrumpe a mitad).',
          'Restore a backup (takes time; no interrupting midway).',
        ),
      ],
      [
        'ops-ticket open|status',
        G('Llama al técnico si el daño es irreparable.', 'Call the technician if the damage is irreparable.'),
      ],
      [
        'sudo reboot [-f] · sudo poweroff',
        G(
          'Reinicia o apaga (con -f puede dañar lo que escribe).',
          'Reboot or power off (with -f it can corrupt a write).',
        ),
      ],
      ['df -h · free -h · ps aux · top · uptime', G('Disco, memoria y procesos.', 'Disk, memory and processes.')],
      [
        'sudo journalctl --vacuum-size=100M · sudo rm <dump>',
        G('Libera disco (journals viejos, respaldos).', 'Free disk space (old journals, backups).'),
      ],
      [
        'ls · cat · grep · head · tail · wc · …',
        G('Lee logs y archivos (con tuberías |).', 'Read logs and files (with pipes |).'),
      ],
    ],
  },
]

/** Ayuda del PC (OpsOS). */
export const PC_HELP: readonly HelpGroup[] = [
  {
    title: G('El escritorio', 'The desktop'),
    items: [
      ['help', G('Esta lista.', 'This list.')],
      [
        'open <app>',
        G(
          'Abre una ventana: browser, monitor, logs, network, dns, wifi, missions.',
          'Open a window: browser, monitor, logs, network, dns, wifi, missions.',
        ),
      ],
      ['missions · start <id>', G('Las misiones (en construcción).', 'The missions (work in progress).')],
      ['history · clear', G('Lo que escribiste · limpia la pantalla.', "What you've typed · clear the screen.")],
      ['exit', G('Vuelve a la sala.', 'Back to the room.')],
    ],
  },
  {
    title: G('La red', 'The network'),
    items: [
      ['nmcli device wifi list', G('Las redes al alcance.', 'The networks in range.')],
      [
        'nmcli device wifi connect casa-lab password <clave>',
        G(
          'Conecta el wifi (la clave está en el tablero). Atajo: connect <clave>.',
          'Connect the wifi (the password is on the board). Shortcut: connect <password>.',
        ),
      ],
      [
        'nmcli connection show · nmcli device disconnect wlan0',
        G('La conexión activa · desconecta el wifi.', 'The active connection · disconnect the wifi.'),
      ],
      [
        'ip a · ip route · wifi',
        G('¿Tiene red el PC? Dirección, rutas y estado.', 'Does the PC have network? Address, routes and state.'),
      ],
      [
        'ping [-c N] <host> · nslookup <name>',
        G('¿Responde? ¿Qué IP tiene un nombre?', 'Is it answering? What IP a name has?'),
      ],
    ],
  },
  {
    title: G('El servidor, desde el PC', 'The server, from the PC'),
    items: [
      ['curl [-i] <url>', G('Prueba la API de srv-01.', 'Test srv-01’s API.')],
      ['ssh ops@10.0.9.10', G('Entra a la consola de srv-01.', 'Enter srv-01’s console.')],
      [
        'scp ~/builds/<tarball> ops@10.0.9.10:/srv/releases/',
        G('Sube un release al servidor.', 'Upload a release to the server.'),
      ],
      ['ab -n <N> -c <C> <url>', G('Prueba de carga contra la API.', 'Load test against the API.')],
      [
        'ops-ticket open|status',
        G(
          'Llama al técnico si el daño es irreparable (necesita red).',
          'Call the technician if the damage is irreparable (needs network).',
        ),
      ],
    ],
  },
]

const page = (text: string): string[] => text.split('\n')

/** Páginas de manual cortas y honestas (man <cmd>). */
export const MAN: Readonly<Record<string, string[]>> = {
  systemctl: page(
    `SYSTEMCTL(1)                     OpsServer                    SYSTEMCTL(1)\n\nNAME\n       systemctl - control the systemd system and service manager (simulated)\n\nSYNOPSIS\n       systemctl status|start|stop|restart|enable|disable|edit UNIT\n       systemctl list-units --type=service\n\nDESCRIPTION\n       Units here: nginx.service (web), reservas-api.service (api),\n       postgresql.service (db), redis-server.service (cache). Short names work.\n       start/stop/restart/enable/edit need sudo (NOPASSWD for ops in this lab).\n\n       'edit' opens a drop-in override in nano. A crash stays down unless the\n       unit has Restart=on-failure; a hang is caught only by WatchdogSec=.`,
  ),
  journalctl: page(
    `JOURNALCTL(1)                    OpsServer                   JOURNALCTL(1)\n\nNAME\n       journalctl - query the systemd journal (simulated)\n\nSYNOPSIS\n       journalctl -u UNIT [-n N] [-f] [-p err] [-b]\n\nDESCRIPTION\n       The journal is the single source of logs: journalctl, /var/log/syslog,\n       the PC's Logs app and the Monitor all read from it.\n       -u UNIT   only that unit    -n N  last N lines\n       -f        follow (Ctrl+C)   -p P  max priority (err, warning, ...)\n       -b        current boot only`,
  ),
  ufw: page(
    `UFW(8)                           OpsServer                        UFW(8)\n\nNAME\n       ufw - uncomplicated firewall (simulated)\n\nSYNOPSIS\n       ufw status [numbered|verbose]\n       ufw enable | disable\n       ufw allow|deny|limit PORT[/tcp]\n       ufw deny from ADDRESS[/CIDR]\n       ufw delete NUMBER\n\nDESCRIPTION\n       When active, incoming traffic is denied unless a rule allows it. Rules\n       are read in order; the first match wins. 'limit' throttles an address\n       that opens too many connections (useful against ssh brute force).\n       The install profile only sets the initial state.`,
  ),
  'ops-deploy': page(
    `OPS-DEPLOY(1)                    OpsServer                   OPS-DEPLOY(1)\n\nNAME\n       ops-deploy - deploy a reservas-api release (simulated)\n\nSYNOPSIS\n       sudo ops-deploy VERSION\n\nDESCRIPTION\n       Verifies the tarball's sha256, unpacks it, takes a pre-deploy backup,\n       runs migrations, switches the 'current' symlink, restarts the API and\n       runs a health check. If the health check fails it rolls back\n       automatically. A migration that changed the schema may leave the old\n       release unhealthy: restore the pre-deploy backup.`,
  ),
  'ops-restore': page(
    `OPS-RESTORE(1)                   OpsServer                  OPS-RESTORE(1)\n\nNAME\n       ops-restore - restore a database backup (simulated)\n\nSYNOPSIS\n       sudo ops-restore DUMP\n\nDESCRIPTION\n       Stops the API, restores the dump (schema, data, indexes), verifies the\n       checksums and starts the API again. It takes real time (more for a\n       bigger dump). Once it starts recreating the schema it cannot be\n       interrupted: stopping then would leave the database half-restored.`,
  ),
  'ops-ticket': page(
    `OPS-TICKET(1)                    OpsServer                   OPS-TICKET(1)\n\nNAME\n       ops-ticket - request a hardware/OS technician (simulated)\n\nSYNOPSIS\n       ops-ticket open | status\n\nDESCRIPTION\n       Some damage no command can fix: a database cluster corrupted by a forced\n       reboot during a restore or migration, a full disk during a migration,\n       or a compromised server. The technician takes real time (longer for\n       worse damage, and longer if the attacker was not cut off with ufw), then\n       leaves an empty database: restore a backup afterwards.`,
  ),
  curl: page(
    `CURL(1)                          OpsServer                       CURL(1)\n\nNAME\n       curl - transfer a URL (simulated HTTP client)\n\nSYNOPSIS\n       curl [-i|-I|-s|-v] [-X METHOD] [-H 'K: V'] [-d DATA|-d @file]\n            [--max-time N] URL\n\nDESCRIPTION\n       Tests the API. The body you type is read by the simulation (pattern\n       matching only, never executed). Against the vulnerable v1.4.2 a\n       malformed body crashes the API (500); v1.4.3+ answers 400.`,
  ),
  ping: page(
    `PING(8)                          OpsServer                       PING(8)\n\nNAME\n       ping - send ICMP ECHO_REQUEST (simulated)\n\nSYNOPSIS\n       ping [-c COUNT] HOST\n\nDESCRIPTION\n       Real ping runs until Ctrl+C; here it defaults to -c 4. Answering a ping\n       only proves the host is alive, not that the application works.`,
  ),
  ab: page(
    `AB(1)                            OpsServer                         AB(1)\n\nNAME\n       ab - Apache HTTP server benchmarking tool (simulated)\n\nSYNOPSIS\n       ab -n REQUESTS -c CONCURRENCY URL\n\nDESCRIPTION\n       Heavy load (c >= 100 and n >= 2000) exhausts the API's connection pool: it\n       stays 'active (running)' but stops answering (a hang). Only a watchdog\n       catches that.`,
  ),
  reboot: page(
    `REBOOT(8)                        OpsServer                     REBOOT(8)\n\nNAME\n       reboot, poweroff - restart or power off the machine (simulated)\n\nSYNOPSIS\n       sudo reboot [-f]\n       sudo poweroff\n\nDESCRIPTION\n       A clean reboot stops the services in order. With -f (force) it does not:\n       if a restore or migration is writing, the database is left corrupted and\n       needs a technician. poweroff leaves srv-01 off until you power it on.`,
  ),
  nano: page(
    `NANO(1)                          OpsServer                       NANO(1)\n\nNAME\n       nano - a small editor (simulated)\n\nDESCRIPTION\n       Opened by 'sudo systemctl edit UNIT' on the unit's drop-in. ^O writes\n       the file, ^X exits. The content is parsed by the simulation (Restart=,\n       RestartSec=, WatchdogSec=, StartLimit*), never executed. Unknown or\n       invalid keys are ignored with a journal warning.`,
  ),
  ssh: page(
    `SSH(1)                             OpsOS                          SSH(1)\n\nNAME\n       ssh - log into srv-01 (simulated)\n\nSYNOPSIS\n       ssh ops@10.0.9.10\n\nDESCRIPTION\n       Opens srv-01's console inside this terminal. Needs the wifi connected\n       and srv-01 up with sshd, and ufw must let port 22 through. The user\n       is ops (~/.ssh/config says so, so 'ssh srv-01' is enough). 'exit'\n       returns to the PC; a reboot of srv-01 closes the connection.`,
  ),
  nmcli: page(
    `NMCLI(1)                           OpsOS                        NMCLI(1)\n\nNAME\n       nmcli - control NetworkManager (simulated)\n\nSYNOPSIS\n       nmcli device wifi list\n       nmcli device wifi connect SSID password PASSWORD\n       nmcli connection show\n       nmcli device disconnect wlan0\n\nDESCRIPTION\n       The PC has no wired port: without wifi it has no network at all (not\n       even the router). The password of casa-lab is on the room's board; it is\n       never printed here. Shortcuts: 'wifi' (state) and 'connect PASSWORD'.`,
  ),
  scp: page(
    `SCP(1)                             OpsOS                          SCP(1)\n\nNAME\n       scp - copy a file to srv-01 (simulated)\n\nSYNOPSIS\n       scp ~/builds/<tarball> ops@10.0.9.10:/srv/releases/\n\nDESCRIPTION\n       Uploads one of the PC's release tarballs to the server, then deploy it\n       there with 'sudo ops-deploy'.`,
  ),
}
