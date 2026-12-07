// Contrato de la ronda 5 (§2, §3 y §5, capítulos 6–10): servicios, despliegues, respaldos, que se
// levante solo y el glosario. Mismas reglas que part1.ts: ES y EN lado a lado, comandos del catálogo
// del contrato que se copian tal cual, salidas de sistema en inglés y "más o menos".
import type { Chapter } from './types'

export const services: Chapter = {
  id: 'services',
  title: { es: 'Servicios', en: 'Services' },
  summary: {
    es: '`systemctl`, `journalctl`, leer un estado `failed`, crash o hang, y analizar logs con pipes.',
    en: '`systemctl`, `journalctl`, reading a `failed` state, crash or hang, and log analysis with pipes.',
  },
  blocks: [
    {
      type: 'p',
      text: {
        es: 'Un servicio es un programa que queda funcionando en segundo plano, esperando trabajo. En srv-01 hay cuatro, y systemd es quien los arranca, los vigila y los detiene. Cada uno es una «unidad» con nombre propio:',
        en: 'A service is a program that keeps running in the background, waiting for work. srv-01 has four, and systemd is what starts them, watches them and stops them. Each one is a “unit” with its own name:',
      },
    },
    {
      type: 'table',
      head: [
        { es: 'Unidad', en: 'Unit' },
        { es: 'Puerto', en: 'Port' },
        { es: 'Qué hace', en: 'What it does' },
      ],
      rows: [
        [
          '`nginx.service`',
          '80',
          {
            es: 'recibe las peticiones de fuera y se las pasa a la API',
            en: 'takes requests from outside and passes them to the API',
          },
        ],
        ['`reservas-api.service`', '8080', { es: 'la API de reservas', en: 'the reservations API' }],
        ['`postgresql.service`', '5432', { es: 'la base de datos', en: 'the database' }],
        [
          '`redis-server.service`',
          '6379',
          { es: 'la caché (respuestas guardadas a mano)', en: 'the cache (answers kept handy)' },
        ],
      ],
    },
    {
      type: 'p',
      text: {
        es: 'Arrancan en orden: base de datos → caché → API → nginx. Sin base de datos la API contesta `503`; sin caché funciona, pero más lenta. En los comandos sirven también los nombres cortos: `systemctl restart api`.',
        en: 'They start in order: database → cache → API → nginx. Without the database the API answers `503`; without the cache it works, only slower. Commands also accept the short names: `systemctl restart api`.',
      },
    },
    { type: 'h', text: { es: 'Ver el estado', en: 'Checking the state' } },
    {
      type: 'cmd',
      host: 'srv',
      cmd: 'systemctl status reservas-api',
      out: `● reservas-api.service - Reservas API (simulated)
     Loaded: loaded (/etc/systemd/system/reservas-api.service; enabled)
     Active: active (running)
   Main PID: 1342 (reservas-api)`,
    },
    {
      type: 'p',
      text: {
        es: 'Lee la línea `Active`: `active (running)` está corriendo; `inactive (dead)` se detuvo a propósito; `failed` se cayó. Un crash se ve así:',
        en: 'Read the `Active` line: `active (running)` is running; `inactive (dead)` was stopped on purpose; `failed` crashed. A crash looks like this:',
      },
    },
    {
      type: 'out',
      text: `× reservas-api.service - Reservas API (simulated)
     Loaded: loaded (/etc/systemd/system/reservas-api.service; enabled)
     Active: failed (Result: exit-code)
    Process: 1342 ExecStart=/srv/reservas-api/current/bin/reservas-api (code=exited, status=1/FAILURE)`,
    },
    { type: 'cmd', host: 'srv', cmd: 'systemctl list-units --type=service' },
    { type: 'h', text: { es: 'El diario: `journalctl`', en: 'The journal: `journalctl`' } },
    {
      type: 'p',
      text: {
        es: 'El journal es el diario de systemd: lo que cada servicio escribió y lo que systemd hizo con él. `-u` elige la unidad, `-n 20` muestra las últimas 20 líneas, `-p err` solo los errores y `-f` lo sigue en vivo (sales con Ctrl+C).',
        en: 'The journal is systemd’s diary: what each service wrote and what systemd did with it. `-u` picks the unit, `-n 20` shows the last 20 lines, `-p err` only errors and `-f` follows it live (leave with Ctrl+C).',
      },
    },
    {
      type: 'cmd',
      host: 'srv',
      cmd: 'journalctl -u reservas-api -n 20',
      out: `reservas-api[1342]: POST /api/reservations 201 12ms
reservas-api[1342]: unhandled exception: "room" must be an integer
systemd[1]: reservas-api.service: Main process exited, code=exited, status=1/FAILURE
systemd[1]: reservas-api.service: Failed with result 'exit-code'.`,
    },
    { type: 'cmd', host: 'srv', cmd: 'journalctl -u reservas-api -p err' },
    { type: 'h', text: { es: 'Reiniciar', en: 'Restarting' } },
    {
      type: 'cmd',
      host: 'srv',
      cmd: 'sudo systemctl restart reservas-api',
      note: {
        es: 'Si sale bien no dice nada: en Unix, el silencio es éxito. Compruébalo con `systemctl status` o `curl http://localhost/api/health`.',
        en: 'If it works it says nothing: in Unix, silence means success. Check with `systemctl status` or `curl http://localhost/api/health`.',
      },
    },
    { type: 'h', text: { es: 'Crash o hang', en: 'Crash or hang' } },
    {
      type: 'table',
      head: [
        { es: 'Falla', en: 'Failure' },
        { es: 'Qué pasa', en: 'What happens' },
        { es: 'Cómo se ve', en: 'How it looks' },
      ],
      rows: [
        [
          'crash',
          {
            es: 'el proceso termina (un error sin manejar, falta de memoria, un despliegue roto)',
            en: 'the process ends (an unhandled error, out of memory, a broken deploy)',
          },
          {
            es: '`systemctl status` dice `failed`; `curl` recibe `502` (nginx vivo, API caída)',
            en: '`systemctl status` says `failed`; `curl` gets `502` (nginx alive, API down)',
          },
        ],
        [
          'hang',
          {
            es: 'el proceso sigue vivo pero no contesta (hilos agotados por la carga, un bloqueo)',
            en: 'the process is alive but doesn’t answer (threads used up by load, a deadlock)',
          },
          {
            es: '`systemctl status` dice `active (running)`: parece sano; `curl` espera hasta el timeout',
            en: '`systemctl status` says `active (running)`: it looks healthy; `curl` waits until it times out',
          },
        ],
      ],
    },
    {
      type: 'p',
      text: {
        es: 'Un hang engaña: todo «parece» bien. Solo lo descubre algo que pregunte de verdad: un health check (`curl --max-time 5 …/api/health`) o el watchdog de systemd ([[self-healing]]).',
        en: 'A hang is deceptive: everything “looks” fine. Only something that really asks will catch it: a health check (`curl --max-time 5 …/api/health`) or systemd’s watchdog ([[self-healing]]).',
      },
    },
    { type: 'h', text: { es: 'Leer los logs con pipes', en: 'Reading logs with pipes' } },
    {
      type: 'cmd',
      host: 'srv',
      cmd: 'cat /var/log/nginx/access.log | tail -n 3',
      out: `10.0.9.2 - - [19/Oct/2026:23:58:12 +0000] "GET /api/health HTTP/1.1" 200 57 "-" "curl/7.81.0"
10.0.9.2 - - [19/Oct/2026:23:58:40 +0000] "POST /api/reservations HTTP/1.1" 500 33 "-" "curl/7.81.0"
10.0.9.2 - - [19/Oct/2026:23:58:41 +0000] "GET /api/health HTTP/1.1" 502 166 "-" "OpsOS-Browser/1.0 (simulated)"`,
    },
    {
      type: 'p',
      text: {
        es: 'Cada línea es una petición: quién (`10.0.9.2`, tu PC), cuándo, qué pidió, con qué código terminó y con qué programa (curl, o el Navegador del PC: sus visitas también quedan aquí). Ahora, preguntas:',
        en: 'Each line is a request: who (`10.0.9.2`, your PC), when, what it asked for, the code it ended with and which program sent it (curl, or the PC’s Browser: its visits land here too). Now, questions:',
      },
    },
    {
      type: 'cmd',
      host: 'srv',
      cmd: "cat /var/log/nginx/access.log | grep -c ' 502 '",
      note: { es: 'Cuántas peticiones terminaron en 502.', en: 'How many requests ended in 502.' },
    },
    {
      type: 'cmd',
      host: 'srv',
      cmd: "cat /var/log/nginx/access.log | awk '{print $9}' | sort | uniq -c",
      out: `    412 200
      3 400
     18 502`,
      note: {
        es: 'La columna 9 del log de nginx es el código de estado: esto cuenta cuántos hubo de cada uno.',
        en: 'Column 9 of the nginx log is the status code: this counts how many of each there were.',
      },
    },
    {
      type: 'cmd',
      host: 'srv',
      cmd: 'ss -tlnp',
      out: `State   Local Address:Port  Process
LISTEN  0.0.0.0:80          users:(("nginx",pid=812))
LISTEN  0.0.0.0:22          users:(("sshd",pid=640))
LISTEN  127.0.0.1:8080      users:(("reservas-api",pid=1342))
LISTEN  127.0.0.1:5432      users:(("postgres",pid=701))
LISTEN  127.0.0.1:6379      users:(("redis-server",pid=733))`,
      note: {
        es: 'Qué puertos escuchan y qué programa hay detrás. `0.0.0.0` acepta conexiones de fuera; `127.0.0.1`, solo de la propia máquina. Si nginx no está en el 80, el navegador del PC verá `ERR_CONNECTION_REFUSED`.',
        en: 'Which ports are listening and which program is behind each. `0.0.0.0` accepts connections from outside; `127.0.0.1`, only from the machine itself. If nginx isn’t on 80, the PC’s browser will show `ERR_CONNECTION_REFUSED`.',
      },
    },
    {
      type: 'note',
      tone: 'simplified',
      text: {
        es: 'Los servicios, sus procesos y sus logs son simulados y más pocos que en un servidor real; los números de PID y las horas pueden variar.',
        en: 'The services, their processes and their logs are simulated and fewer than on a real server; PIDs and times may vary.',
      },
    },
  ],
}

export const deploy: Chapter = {
  id: 'deploy',
  title: { es: 'Desplegar', en: 'Deploying' },
  summary: {
    es: 'Copiar con `scp`, instalar con `ops-deploy`, el health check y la vuelta atrás (rollback).',
    en: 'Copying with `scp`, installing with `ops-deploy`, the health check and rolling back.',
  },
  blocks: [
    {
      type: 'p',
      text: {
        es: 'Desplegar es poner una versión nueva de la API en el servidor. Son dos pasos: copiar el paquete desde tu PC y luego instalarlo en srv-01.',
        en: 'Deploying means putting a new version of the API on the server. It takes two steps: copy the package from your PC, then install it on srv-01.',
      },
    },
    { type: 'h', text: { es: '1. Copiar con `scp` (en tu PC)', en: '1. Copy with `scp` (on your PC)' } },
    {
      type: 'table',
      head: [
        { es: 'Paquete', en: 'Package' },
        { es: 'Qué trae', en: 'What it brings' },
      ],
      rows: [
        [
          '`reservas-api-v1.4.3.tar.gz`',
          {
            es: 'valida la entrada (arregla el crash del [[api]])',
            en: 'validates input (fixes the crash from [[api]])',
          },
        ],
        [
          '`reservas-api-v1.4.4-hotfix.tar.gz`',
          {
            es: 'un parche rápido, sin todas las pruebas: arriesgado',
            en: 'a quick patch without all the tests: risky',
          },
        ],
        [
          '`reservas-api-v1.5.0.tar.gz`',
          { es: 'trae una migración de base de datos rota', en: 'ships a broken database migration' },
        ],
      ],
    },
    {
      type: 'cmd',
      host: 'pc',
      cmd: 'scp builds/reservas-api-v1.4.3.tar.gz ops@10.0.9.10:/srv/releases/',
      out: 'reservas-api-v1.4.3.tar.gz          100%  4.2MB   2.1MB/s   00:02',
      note: {
        es: '`scp` copia por la misma conexión segura que `ssh`: origen primero, destino después (`usuario@máquina:carpeta`).',
        en: '`scp` copies over the same secure connection as `ssh`: source first, destination second (`user@machine:folder`).',
      },
    },
    {
      type: 'h',
      text: { es: '2. Instalar con `ops-deploy` (en srv-01)', en: '2. Install with `ops-deploy` (on srv-01)' },
    },
    { type: 'cmd', host: 'pc', cmd: 'ssh ops@10.0.9.10' },
    {
      type: 'cmd',
      host: 'srv',
      cmd: 'sudo ops-deploy /srv/releases/reservas-api-v1.4.3.tar.gz',
      out: `[1/8] sha256 OK  /srv/releases/reservas-api-v1.4.3.tar.gz (3f9a6c2e8d1b47a0…)
[2/8] unpacked to /srv/reservas/releases/v1.4.3 (312 files)
[3/8] pre-deploy backup: /var/backups/postgres/reservas-pre-v1.4.3-….dump
[4/8] migrations: none pending
[5/8] current -> /srv/reservas/releases/v1.4.3
[6/8] stopped reservas-api.service
[7/8] started reservas-api.service
[8/8] health check: GET http://127.0.0.1:8080/api/health -> 200 OK
ops-deploy: v1.4.3 is live (previous: v1.4.2).`,
    },
    {
      type: 'p',
      text: {
        es: 'Tarda unos 15 segundos, y cada paso tiene su razón: el sha256 comprueba que el archivo llegó entero y es el esperado; el respaldo previo guarda la base por si la migración sale mal; la migración adapta la base de datos a la versión nueva; el enlace `current` permite volver atrás cambiando solo un puntero; el health check le pregunta a la API si de verdad quedó sana.',
        en: 'It takes about 15 seconds, and each step has a reason: the sha256 checks the file arrived whole and is the expected one; the pre-deploy backup keeps the database in case the migration goes wrong; the migration adapts the database to the new version; the `current` link lets you go back by changing a single pointer; the health check asks the API whether it really came up healthy.',
      },
    },
    { type: 'h', text: { es: 'Rollback: volver atrás', en: 'Rollback: going back' } },
    {
      type: 'p',
      text: {
        es: 'Si el health check falla, `ops-deploy` vuelve solo a la versión anterior: mueve `current` otra vez y reinicia la API. Prueba con v1.5.0 y lee lo que pasa:',
        en: 'If the health check fails, `ops-deploy` goes back to the previous version by itself: it moves `current` back and restarts the API. Try v1.5.0 and read what happens:',
      },
    },
    {
      type: 'out',
      text: `[4/8] migrations: applied 0042_rename_guest_column (reservations.guest -> guest_name)
…
[8/8] health check: GET http://127.0.0.1:8080/api/health -> 500 Internal Server Error
ops-deploy: health check FAILED: rolling back automatically.
ops-deploy: rolling back: current -> /srv/reservas/releases/v1.4.2`,
    },
    {
      type: 'p',
      text: {
        es: 'Ojo con lo que el rollback NO deshace: la migración. El código volvió a v1.4.2, pero la base quedó con el esquema nuevo, que v1.4.2 no entiende; por eso la API puede seguir enferma (`500` con «schema mismatch»). Para volver del todo hay que restaurar la base: el respaldo que hizo el paso 3 está en `/var/backups/postgres/` ([[backups]]).',
        en: 'Watch what the rollback does NOT undo: the migration. The code went back to v1.4.2, but the database kept the new schema, which v1.4.2 doesn’t understand; that is why the API may stay sick (`500` with “schema mismatch”). To go all the way back you restore the database: step 3’s backup is in `/var/backups/postgres/` ([[backups]]).',
      },
    },
    {
      type: 'note',
      tone: 'warn',
      text: {
        es: 'Un despliegue que «terminó» no es lo mismo que uno que funciona. El health check es lo que los distingue: compruébalo tú también.',
        en: 'A deploy that “finished” is not the same as one that works. The health check is what tells them apart: check it yourself too.',
      },
    },
    { type: 'cmd', host: 'srv', cmd: 'curl http://localhost/api/health' },
    {
      type: 'note',
      tone: 'simplified',
      text: {
        es: 'Un despliegue real tiene más pasos (pruebas, aprobaciones, despliegue gradual a una parte de los usuarios). Aquí son ocho pasos de unos 15 segundos.',
        en: 'A real deploy has more steps (tests, approvals, gradual rollout to part of the users). Here it is eight steps of about 15 seconds.',
      },
    },
  ],
}

export const backups: Chapter = {
  id: 'backups',
  title: { es: 'Respaldos', en: 'Backups' },
  summary: {
    es: 'Restaurar con `ops-restore`, por qué tarda, por qué no se interrumpe y qué hacer cuando el daño no tiene arreglo por comando.',
    en: 'Restoring with `ops-restore`, why it takes time, why you don’t interrupt it and what to do when no command can fix the damage.',
  },
  blocks: [
    {
      type: 'p',
      text: {
        es: 'Un respaldo (backup) es una copia de la base de datos guardada aparte. Si una migración rota o un error estropea los datos, se restaura el respaldo. En srv-01 están aquí:',
        en: 'A backup is a copy of the database kept somewhere else. If a broken migration or a bug damages the data, you restore the backup. On srv-01 they live here:',
      },
    },
    {
      type: 'cmd',
      host: 'srv',
      cmd: 'ls /var/backups/postgres/',
      out: 'reservas-2026-10-18_0300.dump  reservas-2026-10-19_0300.dump',
    },
    {
      type: 'p',
      text: {
        es: 'Son respaldos nocturnos, de las 03:00. Lo que pasó después se pierde al restaurar: el de hoy no tiene las reservas de esta noche. Por eso la antigüedad del respaldo es, en la práctica, cuántos datos estás dispuesto a perder.',
        en: 'They are nightly backups, taken at 03:00. Whatever happened afterwards is lost when you restore: today’s doesn’t have tonight’s bookings. That is why a backup’s age is, in practice, how much data you are willing to lose.',
      },
    },
    {
      type: 'p',
      text: {
        es: 'Para restaurar, escribe el comando y completa el nombre del archivo con Tab:',
        en: 'To restore, type the command and complete the file name with Tab:',
      },
    },
    {
      type: 'cmd',
      host: 'srv',
      cmd: 'sudo ops-restore /var/backups/postgres/',
      arg: { es: '<archivo>.dump', en: '<file>.dump' },
      out: `stopped reservas-api.service (no writes during the restore)
pg_restore: schema "public" recreated · past this point the restore cannot be interrupted
pg_restore: restoring data for table "public.reservations" 63%`,
    },
    { type: 'h', text: { es: 'Por qué tarda', en: 'Why it takes time' } },
    {
      type: 'p',
      text: {
        es: 'Hay que leer todo el archivo, reescribir cada tabla, reconstruir los índices (los «índices de un libro» que hacen rápidas las búsquedas) y verificar las sumas de control. Cuantos más datos, más tarda; y si la API todavía atiende pedidos, primero hay que dejar que terminen. En una base real puede tardar horas; aquí, decenas de segundos con el avance a la vista.',
        en: 'It has to read the whole file, rewrite every table, rebuild the indexes (the “book index” that makes lookups fast) and verify checksums. The more data, the longer it takes; and if the API is still serving requests, those have to finish first. On a real database it can take hours; here, tens of seconds with the progress on screen.',
      },
    },
    {
      type: 'out',
      text: `pg_restore: restored 1279 rows into public.reservations
pg_restore: created 7 indexes, 4 constraints
verify: checksums OK
started reservas-api.service
health check: GET http://127.0.0.1:8080/api/health -> 200 OK
ops-restore: done in 37s · reservations made after the dump and lost: 5`,
    },
    { type: 'h', text: { es: 'Por qué no se interrumpe', en: 'Why you don’t interrupt it' } },
    {
      type: 'p',
      text: {
        es: 'A mitad de camino la base de datos está a medio escribir. Si se corta ahí, no queda ni la versión vieja ni la nueva. Por eso, pasado cierto punto, Ctrl+C no la detiene y lo dice.',
        en: 'Halfway through, the database is half written. If it stops there, neither the old version nor the new one is left. That is why, past a certain point, Ctrl+C won’t stop it, and it says so.',
      },
    },
    {
      type: 'p',
      text: {
        es: 'La API se detiene mientras tanto: es una caída planificada. Avisar antes y elegir el momento también es parte del trabajo.',
        en: 'The API stops in the meantime: it is planned downtime. Warning people and picking the moment are part of the job too.',
      },
    },
    {
      type: 'note',
      tone: 'tip',
      text: {
        es: 'Un respaldo que nunca probaste restaurar es solo una esperanza.',
        en: 'A backup you never tried restoring is just a hope.',
      },
    },
    { type: 'h', text: { es: 'Daños que ningún comando arregla', en: 'Damage no command can fix' } },
    {
      type: 'p',
      text: {
        es: 'Algunas cosas no se arreglan desde la consola:',
        en: 'Some things can’t be fixed from the console:',
      },
    },
    {
      type: 'list',
      items: [
        {
          es: 'Forzar un reinicio o un apagado (`reboot -f`, cortar la luz) mientras una restauración o una migración escribe en la base de datos. Un `sudo reboot` normal se niega a hacerlo justo por eso: systemd protege la escritura.',
          en: 'Forcing a reboot or a power-off (`reboot -f`, pulling the plug) while a restore or a migration is writing to the database. A normal `sudo reboot` refuses for exactly that reason: systemd protects the write.',
        },
        {
          es: 'Quedarse sin disco en mitad de una migración: la base queda a medio cambiar.',
          en: 'Running out of disk in the middle of a migration: the database is left half changed.',
        },
        {
          es: 'Un intruso que entró por fuerza bruta ([[defense]]): ya no puedes confiar en nada de lo que hay en srv-01.',
          en: 'An intruder who got in by brute force ([[defense]]): nothing on srv-01 can be trusted any more.',
        },
      ],
    },
    {
      type: 'p',
      text: {
        es: 'Ahí ni `systemctl` ni un respaldo lo resuelven: insistir con `systemctl start postgresql` sobre una base corrupta solo empeora el daño. Hay que pedir un técnico:',
        en: 'Then neither `systemctl` nor a backup solves it: insisting with `systemctl start postgresql` on a corrupted database only makes the damage worse. You need a technician:',
      },
    },
    {
      type: 'steps',
      items: [
        {
          es: 'Abre un ticket. Se puede desde srv-01 o desde el PC (con wifi).',
          en: 'Open a ticket. You can do it from srv-01 or from the PC (with wifi).',
        },
        {
          es: 'Espera: el técnico llega, revisa y repara; `ops-ticket status` dice cuánto falta. Si hubo un intruso, córtale el paso antes con `ufw`: si no, tarda más.',
          en: 'Wait: the technician arrives, checks and repairs; `ops-ticket status` says how long is left. If there was an intruder, cut them off with `ufw` first: otherwise it takes longer.',
        },
        {
          es: 'El técnico deja la base de datos reparada pero vacía (o srv-01 reinstalado de cero). Ahora sí: restaura el último respaldo con `ops-restore`.',
          en: 'The technician leaves the database repaired but empty (or srv-01 reinstalled from scratch). Now you can: restore the latest backup with `ops-restore`.',
        },
      ],
    },
    { type: 'cmd', host: 'srv', cmd: 'ops-ticket open' },
    { type: 'cmd', host: 'srv', cmd: 'ops-ticket status' },
    { type: 'h', text: { es: 'El disco', en: 'The disk' } },
    {
      type: 'p',
      text: {
        es: 'Los respaldos y, sobre todo, los logs de un ataque llenan el disco. Míralo antes de una migración o de un respaldo, y libera espacio si hace falta (por ejemplo, recortando el journal):',
        en: 'Backups and, above all, the logs of an attack fill the disk. Check it before a migration or a backup, and free some space if needed (for example, by trimming the journal):',
      },
    },
    { type: 'cmd', host: 'srv', cmd: 'df -h' },
    { type: 'cmd', host: 'srv', cmd: 'sudo journalctl --vacuum-size=100M' },
    {
      type: 'note',
      tone: 'warn',
      text: {
        es: 'La lección: lo que tarda (una restauración, una instalación, una migración) se deja terminar, y el disco se mira antes. Un disco lleno no avisa con tiempo: un día las escrituras fallan.',
        en: 'The lesson: what takes time (a restore, an install, a migration) is left to finish, and the disk is checked beforehand. A full disk gives no early warning: one day writes just fail.',
      },
    },
    {
      type: 'note',
      tone: 'simplified',
      text: {
        es: 'La restauración, el daño y la visita del técnico son simulados: ningún dato real se copia ni se rompe. Lo que sí es real es el orden de los pasos y por qué existen.',
        en: 'The restore, the damage and the technician’s visit are simulated: no real data is copied or broken. What is real is the order of the steps and why they exist.',
      },
    },
  ],
}

const OVERRIDE = `[Service]
Restart=on-failure
RestartSec=5s
WatchdogSec=30s`

export const selfHealing: Chapter = {
  id: 'self-healing',
  title: { es: 'Que se levante solo', en: 'Self-healing' },
  summary: {
    es: '`Restart=`, `RestartSec=`, `WatchdogSec=`, el límite de reinicios, y por qué no reemplaza arreglar la causa.',
    en: '`Restart=`, `RestartSec=`, `WatchdogSec=`, the restart limit, and why it doesn’t replace fixing the cause.',
  },
  blocks: [
    {
      type: 'p',
      text: {
        es: 'Por defecto, si la API se cae, se queda caída, y si se cuelga, se queda colgada. systemd puede reiniciarla sola y hasta detectar que se colgó. Se configura con un drop-in: un archivo pequeño que agrega opciones a la unidad sin tocar el original.',
        en: 'By default, if the API crashes it stays down, and if it hangs it stays hung. systemd can restart it by itself and even detect the hang. You set it up with a drop-in: a small file that adds options to the unit without touching the original.',
      },
    },
    {
      type: 'cmd',
      host: 'srv',
      cmd: 'sudo systemctl edit reservas-api',
      note: {
        es: 'Abre un editor (como nano). Escribe entre las dos líneas de comentario de arriba:',
        en: 'It opens an editor (like nano). Type between the two comment lines at the top:',
      },
    },
    { type: 'file', path: '/etc/systemd/system/reservas-api.service.d/override.conf', text: OVERRIDE },
    {
      type: 'p',
      text: {
        es: 'Guarda con Ctrl+O y Enter; sal con Ctrl+X. `systemctl edit` recarga la configuración solo (como el de verdad).',
        en: 'Save with Ctrl+O and Enter; exit with Ctrl+X. `systemctl edit` reloads the configuration by itself (like the real one).',
      },
    },
    {
      type: 'table',
      head: [
        { es: 'Opción', en: 'Option' },
        { es: 'Qué hace', en: 'What it does' },
      ],
      rows: [
        [
          '`Restart=on-failure`',
          {
            es: 'si el proceso termina con error, systemd lo vuelve a arrancar (`always`: también si terminó bien)',
            en: 'if the process ends with an error, systemd starts it again (`always`: even if it ended fine)',
          },
        ],
        ['`RestartSec=5s`', { es: 'espera 5 s antes de reintentar', en: 'waits 5 s before trying again' }],
        [
          '`WatchdogSec=30s`',
          {
            es: 'la API debe avisar «sigo viva» al menos cada 30 s; si no, systemd la da por colgada, la mata y, con `Restart=`, la arranca de nuevo',
            en: 'the API must say “still alive” at least every 30 s; if it doesn’t, systemd considers it hung, kills it and, with `Restart=`, starts it again',
          },
        ],
      ],
    },
    {
      type: 'cmd',
      host: 'srv',
      cmd: 'systemctl cat reservas-api',
      note: {
        es: "Muestra la unidad y, al final, tu drop-in. Las mayúsculas importan: si escribes `restart=` en minúsculas, el journal dice `Unknown key name 'restart' in section 'Service', ignoring.` y no pasa nada.",
        en: "Shows the unit and, at the end, your drop-in. Case matters: if you type `restart=` in lowercase, the journal says `Unknown key name 'restart' in section 'Service', ignoring.` and nothing happens.",
      },
    },
    {
      type: 'cmd',
      host: 'srv',
      cmd: 'sudo systemctl restart reservas-api',
      note: {
        es: '`Restart=` vale desde ya, pero el watchdog se le pasa al proceso al arrancar (como en systemd real): reinicia la API una vez para que `WatchdogSec=` empiece a vigilar.',
        en: '`Restart=` applies right away, but the watchdog is handed to the process when it starts (as in real systemd): restart the API once so `WatchdogSec=` starts watching.',
      },
    },
    { type: 'h', text: { es: 'Pruébalo', en: 'Try it' } },
    {
      type: 'p',
      text: {
        es: 'Deja el journal abierto y, desde tu PC, repite el POST malformado del [[api]]:',
        en: 'Leave the journal open and, from your PC, repeat the malformed POST from [[api]]:',
      },
    },
    {
      type: 'cmd',
      host: 'srv',
      cmd: 'journalctl -u reservas-api -f',
      out: `reservas-api.service: Main process exited, code=exited, status=1/FAILURE
reservas-api.service: Failed with result 'exit-code'.
reservas-api.service: Scheduled restart job, restart counter is at 1.
Started reservas-api.service - Reservas API (simulated).`,
    },
    {
      type: 'p',
      text: {
        es: 'Con una carga fuerte (`ab -n 5000 -c 200`) la API se cuelga; a los 30 segundos, el watchdog actúa:',
        en: 'Under heavy load (`ab -n 5000 -c 200`) the API hangs; after 30 seconds, the watchdog steps in:',
      },
    },
    {
      type: 'out',
      text: `reservas-api.service: Watchdog timeout (limit 30s)!
reservas-api.service: Killing process 1342 (reservas-api) with signal SIGABRT.
reservas-api.service: Scheduled restart job, restart counter is at 2.`,
    },
    { type: 'h', text: { es: 'El límite de reinicios', en: 'The restart limit' } },
    {
      type: 'p',
      text: {
        es: 'Si un servicio se cae una y otra vez, systemd se rinde. Esta unidad lo fija en 5 arranques en 10 minutos (`StartLimitBurst=5` y `StartLimitIntervalSec=10min`, en su sección `[Unit]`; el valor de fábrica de systemd es 5 en 10 segundos). Lo ves con `systemctl cat reservas-api`.',
        en: 'If a service crashes again and again, systemd gives up. This unit sets it to 5 starts in 10 minutes (`StartLimitBurst=5` and `StartLimitIntervalSec=10min`, in its `[Unit]` section; systemd’s factory default is 5 in 10 seconds). You can see it with `systemctl cat reservas-api`.',
      },
    },
    {
      type: 'out',
      text: `reservas-api.service: Start request repeated too quickly.
reservas-api.service: Failed with result 'start-limit-hit'.`,
    },
    {
      type: 'note',
      tone: 'warn',
      text: {
        es: 'Reiniciar solo es una curita, no una cura. Si la API se cae con cada dato malformado, cada reinicio deja unos segundos sin servicio y el problema sigue ahí. La solución es arreglar la causa: desplegar la versión que valida la entrada (v1.4.3, [[deploy]]).',
        en: 'Auto-restart is a band-aid, not a cure. If the API crashes on every malformed input, each restart leaves a few seconds without service and the problem is still there. The fix is to remove the cause: deploy the version that validates input (v1.4.3, [[deploy]]).',
      },
    },
    {
      type: 'note',
      tone: 'simplified',
      text: {
        es: 'El archivo que escribes lo lee la simulación (solo entiende las opciones de esta página); no hay un systemd de verdad detrás.',
        en: 'The file you write is read by the simulation (it only understands the options on this page); there is no real systemd behind it.',
      },
    },
  ],
}

export const glossary: Chapter = {
  id: 'glossary',
  title: { es: 'Glosario', en: 'Glossary' },
  summary: {
    es: 'Las palabras de esta guía, en una línea cada una.',
    en: 'The words in this guide, one line each.',
  },
  blocks: [
    {
      type: 'terms',
      items: [
        {
          term: 'API',
          def: {
            es: 'Un programa al que otros programas le piden cosas por HTTP (aquí, la de reservas).',
            en: 'A program other programs ask things of over HTTP (here, the reservations one).',
          },
        },
        {
          term: 'backup / dump',
          def: {
            es: 'Respaldo: una copia de la base de datos guardada aparte para poder restaurarla.',
            en: 'A copy of the database kept elsewhere so you can restore it.',
          },
        },
        {
          term: 'crash',
          def: {
            es: 'Caída: el proceso termina. systemd lo ve como `failed`.',
            en: 'The process ends. systemd sees it as `failed`.',
          },
        },
        {
          term: 'DHCP',
          def: {
            es: 'Cómo el router le presta una IP a quien se conecta (a tu PC, por el wifi).',
            en: 'How the router lends an IP to whoever connects (your PC, over wifi).',
          },
        },
        {
          term: 'DNS',
          def: {
            es: 'El servicio que traduce nombres (srv-01, docs.ops.example) a direcciones IP.',
            en: 'The service that turns names (srv-01, docs.ops.example) into IP addresses.',
          },
        },
        {
          term: 'drop-in',
          def: {
            es: 'Un archivo pequeño que agrega opciones a una unidad de systemd sin tocar la original.',
            en: 'A small file that adds options to a systemd unit without touching the original.',
          },
        },
        {
          term: 'gateway',
          def: {
            es: 'Puerta de enlace: el equipo al que se le entrega lo que va fuera de tu red (el router).',
            en: 'The machine you hand anything bound outside your network to (the router).',
          },
        },
        {
          term: 'hang',
          def: {
            es: 'Cuelgue: el proceso sigue vivo pero no contesta. Parece sano en `systemctl status`.',
            en: 'The process is alive but doesn’t answer. It looks healthy in `systemctl status`.',
          },
        },
        {
          term: 'health check',
          def: {
            es: 'Una pregunta de verdad al servicio («¿estás bien?»), como `GET /api/health`.',
            en: 'A real question to the service (“are you OK?”), like `GET /api/health`.',
          },
        },
        {
          term: 'HTTP',
          def: {
            es: 'El idioma de la web: un pedido (método y ruta) y una respuesta (código y cuerpo).',
            en: 'The language of the web: a request (method and path) and a response (code and body).',
          },
        },
        {
          term: 'ICMP',
          def: {
            es: 'Los mensajes de control de la red; `ping` usa los de eco.',
            en: 'The network’s control messages; `ping` uses the echo ones.',
          },
        },
        {
          term: 'IP',
          def: {
            es: 'La dirección de un equipo en la red (`10.0.9.2`).',
            en: 'A machine’s address on the network (`10.0.9.2`).',
          },
        },
        {
          term: 'JSON',
          def: {
            es: 'Un formato de texto para datos: `{"clave":"valor"}`.',
            en: 'A text format for data: `{"key":"value"}`.',
          },
        },
        {
          term: 'journal',
          def: {
            es: 'El diario de systemd; se lee con `journalctl`.',
            en: 'systemd’s diary; you read it with `journalctl`.',
          },
        },
        {
          term: 'localhost',
          def: {
            es: 'La propia máquina (`127.0.0.1`). Funciona sin red.',
            en: 'The machine itself (`127.0.0.1`). It works without a network.',
          },
        },
        {
          term: 'NAT',
          def: {
            es: 'El router cambia tu IP privada por la suya pública al salir a internet.',
            en: 'The router swaps your private IP for its public one when going out to the internet.',
          },
        },
        {
          term: 'payload',
          def: {
            es: 'El cuerpo de una petición: los datos que mandas (`-d` en `curl`).',
            en: 'A request’s body: the data you send (`-d` in `curl`).',
          },
        },
        {
          term: 'pipe',
          def: {
            es: 'La barra `|`: pasa la salida de un comando al siguiente.',
            en: 'The `|` bar: passes one command’s output to the next.',
          },
        },
        {
          term: 'port',
          def: {
            es: 'Puerto: el número de «puerta» de un servicio en una máquina (nginx, el 80).',
            en: 'A service’s “door” number on a machine (nginx, 80).',
          },
        },
        {
          term: 'prompt',
          def: {
            es: 'Lo que la terminal muestra antes del cursor: usuario, máquina y carpeta.',
            en: 'What the terminal shows before the cursor: user, machine and folder.',
          },
        },
        {
          term: 'rollback',
          def: {
            es: 'Volver a la versión anterior cuando una nueva falla.',
            en: 'Going back to the previous version when a new one fails.',
          },
        },
        {
          term: 'sha256',
          def: {
            es: 'Una huella del archivo: si cambia un solo byte, la huella cambia.',
            en: 'A file fingerprint: change a single byte and the fingerprint changes.',
          },
        },
        {
          term: 'SSH',
          def: {
            es: 'La conexión cifrada para usar la consola de otra máquina (`ssh ops@10.0.9.10`).',
            en: 'The encrypted connection for using another machine’s console (`ssh ops@10.0.9.10`).',
          },
        },
        {
          term: 'sudo',
          def: {
            es: '«Hazlo como administrador», delante de un comando.',
            en: '“Do it as the administrator”, in front of a command.',
          },
        },
        {
          term: 'systemd',
          def: {
            es: 'El que arranca, vigila y detiene los servicios de srv-01.',
            en: 'What starts, watches and stops srv-01’s services.',
          },
        },
        {
          term: 'timeout',
          def: {
            es: 'Se acabó el tiempo de espera sin respuesta.',
            en: 'The waiting time ran out with no answer.',
          },
        },
        {
          term: 'unit',
          def: {
            es: 'Unidad: cada cosa que maneja systemd (`nginx.service`).',
            en: 'Each thing systemd manages (`nginx.service`).',
          },
        },
        {
          term: 'A record',
          def: {
            es: 'Registro A: en el DNS, «este nombre tiene esta IPv4» (`srv-01.lab.test` → `10.0.9.10`).',
            en: 'In DNS, “this name has this IPv4 address” (`srv-01.lab.test` → `10.0.9.10`).',
          },
        },
        {
          term: 'brute force',
          def: {
            es: 'Fuerza bruta: probar contraseñas una tras otra hasta acertar.',
            en: 'Trying passwords one after another until one works.',
          },
        },
        {
          term: 'firewall',
          def: {
            es: 'Cortafuegos: decide qué conexiones entran (en srv-01, `ufw`).',
            en: 'Decides which connections get in (on srv-01, `ufw`).',
          },
        },
        {
          term: 'flood',
          def: {
            es: 'Inundación: tantas peticiones que el servicio deja de contestar a las de verdad.',
            en: 'So many requests that the service stops answering the real ones.',
          },
        },
        {
          term: 'NXDOMAIN',
          def: {
            es: 'La respuesta del DNS cuando el nombre no existe.',
            en: 'DNS’s answer when the name doesn’t exist.',
          },
        },
        {
          term: 'port scan',
          def: {
            es: 'Escaneo de puertos: tocar muchos puertos para ver cuáles están abiertos.',
            en: 'Knocking on many ports to see which ones are open.',
          },
        },
        {
          term: 'TTL',
          def: {
            es: 'Cuántos segundos se puede recordar una respuesta del DNS sin volver a preguntar.',
            en: 'How many seconds a DNS answer may be remembered without asking again.',
          },
        },
        {
          term: 'zone',
          def: {
            es: 'Zona: el grupo de nombres que administra un servidor DNS (aquí, `lab.test`).',
            en: 'The group of names a DNS server runs (here, `lab.test`).',
          },
        },
        {
          term: 'watchdog',
          def: {
            es: 'Un vigilante: si el servicio deja de avisar que está vivo, systemd lo reinicia.',
            en: 'A guard: if the service stops reporting it is alive, systemd restarts it.',
          },
        },
      ],
    },
  ],
}
