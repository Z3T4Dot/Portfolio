// Owner (2026-10-19, vía el integrador): "defenderlo de un ataque que en cualquier momento deba llegar
// (puede ser por delay y al azar)", como la vida real de quien construye software y defiende su
// infraestructura. Ataques desde internet (IPs de documentación, RFC 5737), con el RNG con semilla del
// hub: llegan cuando srv-01 ya está en pie, el primero a los 2,5–5 min y después cada 4–8 min.
// - port-scan: prueba puertos; ufw los registra como [UFW BLOCK]. Reconocimiento: no rompe nada.
// - ssh-bruteforce: prueba usuarios y contraseñas en el 22. Con login por contraseña (perfil sin
//   llaves) y sin defensa, entra: servidor COMPROMETIDO (hace falta el técnico y un restore).
// - http-flood: una botnet (198.51.100.0/24) satura nginx y la API: carga al techo, cuelgue y disco
//   lleno de logs.
// - exploit: un cuerpo malformado contra POST /api/reservations: v1.4.2 se cae (como con el curl del
//   jugador); v1.4.3+ responde 400.
// La defensa es la del mundo real, desde la consola: `ufw deny from <ip|red>`, `ufw limit 22/tcp`,
// login solo con llaves, desplegar v1.4.3, Restart=/WatchdogSec= para lo que igual se caiga.
import { SERVER_IP } from './catalog'
import { access, emit, log, rand, traffic, type Draft } from './draft'
import { exchange } from './http'
import { hang, isServing } from './units'
import type { Attack, AttackKind } from './types'
import { ufwVerdict } from './ufw'
import { ATTACK_DURATION, ATTACK_GAP_MS, BRUTEFORCE_SUCCESS, threatDeadline } from './threats'

export {
  ATTACK_TICK_MS,
  ATTACK_DURATION,
  ATTACK_GAP_MS,
  BRUTEFORCE_SUCCESS,
  FIRST_ATTACK_MS,
  initialThreats,
  threatDeadline,
} from './threats'

const BOTNET = '198.51.100.0/24'
const BOTNET_HOSTS = Array.from({ length: 32 }, (_, i) => `198.51.100.${String(140 + i)}`)

const between = (d: Draft, [lo, hi]: readonly [number, number]) => Math.round(lo + rand(d) * (hi - lo))

const KINDS: ReadonlyArray<readonly [AttackKind, number]> = [
  ['port-scan', 0.25],
  ['ssh-bruteforce', 0.6],
  ['http-flood', 0.85],
  ['exploit', 1],
]

function pickKind(d: Draft): AttackKind {
  const roll = rand(d)
  return KINDS.find(([, upTo]) => roll < upTo)?.[0] ?? 'port-scan'
}

const sourceOf = (d: Draft, kind: AttackKind): string => {
  switch (kind) {
    case 'port-scan':
      return `203.0.113.${String(60 + Math.floor(rand(d) * 20))}`
    case 'ssh-bruteforce':
      return `203.0.113.${String(100 + Math.floor(rand(d) * 50))}`
    case 'http-flood':
      return BOTNET
    case 'exploit':
      return `203.0.113.${String(200 + Math.floor(rand(d) * 40))}`
  }
}

const ufwBlock = (src: string, port: number, limit = false) =>
  `[UFW ${limit ? 'LIMIT ' : ''}BLOCK] IN=eth0 OUT= MAC=52:54:00:4c:9a:1e:00:1b:21:3a:7f:02:08:00 SRC=${src} DST=${SERVER_IP} LEN=60 TOS=0x00 PREC=0x00 TTL=49 ID=${String(20_000 + ((port * 7) % 9000))} DF PROTO=TCP SPT=${String(40_000 + port * 3)} DPT=${String(port)} WINDOW=64240 RES=0x00 SYN URGP=0`

/** Cumple lo que toque (empezar un ataque o su paso siguiente) a la hora del borrador. */
export function fireThreats(d: Draft): void {
  const due = threatDeadline(d)
  if (due === null || d.now < due) return
  const active = d.threats.active
  if (!active) {
    const kind = pickKind(d)
    const attack: Attack = {
      kind,
      source: sourceOf(d, kind),
      started: d.now,
      ends: d.now + ATTACK_DURATION[kind],
      hits: 0,
      blocked: 0,
      effect: null,
      steps: 0,
    }
    d.threats = { ...d.threats, active: attack }
    d.dirty = true
    return
  }
  const next = step(d, active)
  if (d.now >= next.ends) {
    if (next.hits === 0 && next.blocked > 0) emit(d, 'attack-blocked')
    d.threats = { next: d.now + between(d, ATTACK_GAP_MS), active: null, count: d.threats.count + 1, last: next }
  } else {
    d.threats = { ...d.threats, active: next }
  }
  d.dirty = true
}

/**
 * Montaje de misiones: un ataque que empieza ahora (el que estuviera en curso termina). Con srv-01 sin
 * sistema o apagado no pasa nada (no hay a quién atacar). `source` debe ser una IP o red de
 * documentación; si falta, la del calendario.
 */
export function stageThreat(d: Draft, kind: AttackKind, source: string | undefined): void {
  if (d.host !== 'up') return
  const attack: Attack = {
    kind,
    source: source !== undefined && isDocSource(source) ? source : sourceOf(d, kind),
    started: d.now,
    ends: d.now + ATTACK_DURATION[kind],
    hits: 0,
    blocked: 0,
    effect: null,
    steps: 0,
    staged: true,
  }
  const previous = d.threats.active
  d.threats = {
    ...d.threats,
    active: attack,
    ...(previous ? { last: previous, count: d.threats.count + 1 } : {}),
  }
  d.dirty = true
}

/** Solo rangos de documentación (RFC 5737), con o sin máscara. */
const isDocSource = (source: string): boolean =>
  /^(192\.0\.2|198\.51\.100|203\.0\.113)\.\d{1,3}(\/(2[4-9]|3[0-2]))?$/.test(source)

/** Un paso de 2 s del ataque en curso: lo que llega, lo que bloquea ufw y sus efectos. */
function step(d: Draft, attack: Attack): Attack {
  const n = attack.steps + 1
  let { hits, blocked, effect } = attack
  const src = attack.source
  switch (attack.kind) {
    case 'port-scan': {
      const ports = [
        [22, 80],
        [443, 3306],
        [5432, 6379],
        [8080, 3389],
      ][(n - 1) % 4] ?? [22]
      for (const port of ports) {
        if (ufwVerdict(d.ufw, src, port) === 'deny') {
          blocked += 1
          log(d, { id: 'kernel', p: 4, m: ufwBlock(src, port) })
        } else if (port === 22) {
          hits += 1
          log(d, { id: 'sshd', pid: 2000 + n, m: `Connection closed by ${src} port ${String(48_000 + n)} [preauth]` })
        } else if (port === 80 && isServing(d.units.web)) {
          hits += 1
          access(d, {
            ip: src,
            method: 'GET',
            path: '/',
            status: 200,
            bytes: 291,
            ua: 'netscan/0.9',
            count: 1,
          })
        } else {
          hits += 1
        }
      }
      break
    }
    case 'ssh-bruteforce': {
      const verdict = ufwVerdict(d.ufw, src, 22)
      // `limit`: más de 6 conexiones en 30 s desde el mismo origen se cortan (el primer paso pasa).
      const limited = verdict === 'limit' && n > 1
      if (verdict === 'deny' || limited) {
        blocked += 4
        log(d, { id: 'kernel', p: 4, m: ufwBlock(src, 22, limited) })
        break
      }
      const users = ['root', 'admin', 'deploy', 'ops', 'test', 'postgres']
      // Montado por una misión con el perfil de llaves: el atacante encuentra la cuenta secundaria `backup`,
      // que un script viejo dejó con contraseña (Match User backup · PasswordAuthentication yes).
      const weak = attack.staged === true && d.world.sshKeys
      for (let i = 0; i < 4; i += 1) {
        const user = weak
          ? (['admin', 'backup', 'test', 'backup'][i] ?? 'backup')
          : (users[(n * 4 + i) % users.length] ?? 'root')
        const port = String(51_000 + n * 4 + i)
        const pid = 3000 + n * 4 + i
        hits += 1
        if (weak && user === 'backup') {
          log(d, { id: 'sshd', pid, p: 5, m: `Failed password for backup from ${src} port ${port} ssh2` })
        } else if (d.world.sshKeys && !weak) {
          log(d, {
            id: 'sshd',
            pid,
            m: `Connection closed by authenticating user ${user} ${src} port ${port} [preauth]`,
          })
        } else if (user === 'ops') {
          log(d, { id: 'sshd', pid, p: 5, m: `Failed password for ops from ${src} port ${port} ssh2` })
        } else {
          log(
            d,
            { id: 'sshd', pid, m: `Invalid user ${user} from ${src} port ${port}` },
            { id: 'sshd', pid, p: 5, m: `Failed password for invalid user ${user} from ${src} port ${port} ssh2` },
          )
        }
      }
      d.load = Math.min(100, d.load + 2)
      if ((weak || !d.world.sshKeys) && hits >= BRUTEFORCE_SUCCESS && effect === null) {
        effect = 'compromise'
        if (attack.staged === true) intrusion(d, src, weak ? 'backup' : 'ops')
        else compromise(d, src)
      }
      break
    }
    case 'http-flood': {
      const denied = BOTNET_HOSTS.filter((ip) => ufwVerdict(d.ufw, ip, 80) !== 'allow').length
      const share = (BOTNET_HOSTS.length - denied) / BOTNET_HOSTS.length
      const total = 640
      const through = Math.round(total * share)
      blocked += total - through
      if (denied > 0)
        log(d, { id: 'kernel', p: 4, m: ufwBlock(BOTNET_HOSTS[n % BOTNET_HOSTS.length] ?? '198.51.100.140', 80) })
      if (through > 0 && isServing(d.units.web)) {
        hits += through
        exchange(
          d,
          'srv-01',
          { method: 'GET', url: 'http://127.0.0.1/api/rooms?q=%25%25%25', headers: [], body: null, maxTime: null },
          {
            ua: 'httpflood/1.2',
            count: through,
            clientIp: BOTNET_HOSTS[n % BOTNET_HOSTS.length] ?? '198.51.100.140',
          },
        )
        d.load = Math.min(100, d.load + 30 * share)
        // Los logs del flood también llenan el disco.
        d.disk = Math.min(100, d.disk + 0.6 * share)
        if (d.load >= 90 && n >= 3 && isServing(d.units.api) && effect === null) {
          effect = 'hang'
          hang(d, 'api', [
            `WARN db connection pool exhausted (64/64 in use), ${String(through)} requests queued`,
            'WARN event loop blocked for 5012ms',
          ])
        }
      }
      break
    }
    case 'exploit': {
      if (ufwVerdict(d.ufw, src, 80) === 'deny') {
        blocked += 1
        log(d, { id: 'kernel', p: 4, m: ufwBlock(src, 80) })
        break
      }
      if (!isServing(d.units.web)) break
      hits += 1
      const wasUp = isServing(d.units.api)
      exchange(
        d,
        'srv-01',
        {
          method: 'POST',
          url: 'http://127.0.0.1/api/reservations',
          headers: [['Content-Type', 'application/json']],
          body: `{"room":"12'; DROP TABLE reservations;--","nights":-1}`,
          maxTime: null,
        },
        { ua: 'scripted-client/1.0', clientIp: src },
      )
      if (wasUp && !isServing(d.units.api) && effect === null) effect = 'crash'
      break
    }
  }
  // El mapa de red lo ve: paquetes de internet a srv-01 (descartados si ufw no los dejó pasar) y, si
  // pasaron, la respuesta de vuelta.
  const kind = attack.kind === 'ssh-bruteforce' || (attack.kind === 'port-scan' && n % 4 === 1) ? 'ssh' : 'http'
  const dropped = hits === attack.hits && blocked > attack.blocked
  traffic(d, 'internet', 'srv-01', kind, { attack: attack.kind, blocked: dropped })
  if (!dropped && hits > attack.hits) traffic(d, 'srv-01', 'internet', kind, { attack: attack.kind, blocked: false })
  if (effect !== null && attack.effect === null) emit(d, 'attack-detected')
  return { ...attack, hits, blocked, effect, steps: n }
}

/**
 * La fuerza bruta acertó: el atacante entra y deja persistencia (una cuenta nueva y un cron). Todo
 * simulado, solo logs: en auth.log quedan el éxito, la sesión y el useradd.
 */
function intrusion(d: Draft, src: string, user: 'ops' | 'backup'): void {
  const uid = user === 'ops' ? 1000 : 1001
  log(
    d,
    { id: 'sshd', pid: 4242, p: 5, m: `Accepted password for ${user} from ${src} port 52299 ssh2` },
    {
      id: 'sshd',
      pid: 4242,
      m: `pam_unix(sshd:session): session opened for user ${user}(uid=${String(uid)}) by (uid=0)`,
    },
    {
      id: 'useradd',
      pid: 4251,
      p: 5,
      m: 'new user: name=sysbackup, UID=1002, GID=1002, home=/home/sysbackup, shell=/bin/bash',
    },
    { id: 'CRON', pid: 4260, m: `(${user}) RELOAD (crontabs/${user})` },
  )
}

/** Además de la intrusión, un minero y el daño que solo arregla el técnico (el ataque del calendario). */
function compromise(d: Draft, src: string): void {
  intrusion(d, src, 'ops')
  log(d, { id: 'kernel', p: 4, m: 'process "kworkerds" (pid 4277) is using 390% CPU' })
  d.damage = {
    kind: 'compromise',
    level: 2,
    cause: `ssh brute force from ${src} succeeded (password login)`,
    at: d.now,
    attempts: 0,
  }
  d.load = Math.max(d.load, 92)
}
