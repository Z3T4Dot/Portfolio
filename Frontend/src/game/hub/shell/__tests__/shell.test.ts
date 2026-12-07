// Contrato de la ronda 5 §4.1–4.3: el motor de la consola. Parseo (comillas, tuberías, sudo), las
// herramientas de texto, la consola de srv-01 (systemctl, journalctl, ufw, ops-*, diagnósticos) y la del
// PC (ssh, scp, curl), con sus caminos felices y sus errores realistas. Puro, sin DOM.
import { describe, expect, it } from 'vitest'
import { installedSim, initSim, reduceSim } from '../../server/sim/engine'
import type { World } from '../../server/sim/draft'
import type { ServerSim } from '../../server/sim/types'
import { parseLine, tokenize } from '../parse'
import { applyTextTool } from '../text'
import { createWifi } from '../../net/wifi'
import { runShell, type Line, type ShellContext, type ShellEffect } from '../engine'

const WORLD: World = { hostname: 'srv-01', online: true, firewall: true, sshKeys: true }
const srvSim = (): ServerSim => installedSim(initSim(0), 'srv-01')

const srvCtx = (sim: ServerSim = srvSim(), over: Partial<ShellContext> = {}): ShellContext => ({
  machine: 'srv-01',
  sim,
  world: WORLD,
  user: 'ops',
  hostname: 'srv-01',
  cwd: '/home/ops',
  online: true,
  ...over,
})
const pcCtx = (sim: ServerSim = srvSim(), online = true, over: Partial<ShellContext> = {}): ShellContext => ({
  machine: 'ops-pc',
  sim,
  world: { ...WORLD, online },
  user: 'ana',
  hostname: 'ops-pc',
  cwd: '/home/ana',
  online,
  console: 'pc',
  ...over,
})

const texts = (lines: readonly Line[]): string[] =>
  lines.map((line) => (line.kind === 'out' ? line.text : line.kind === 'help' ? line.usage : `[hint]`))
const body = (lines: readonly Line[]): string => texts(lines).join('\n')
/** Los efectos sin el registro de sudo en auth.log (que acompaña a todo comando con sudo). */
const fx = (result: { effects: readonly ShellEffect[] }): readonly ShellEffect[] =>
  result.effects.filter((effect) => !(effect.type === 'sim' && effect.action.type === 'sudo'))

describe('parse: comillas, tuberías y sudo', () => {
  it('respeta comillas simples y dobles y el escape', () => {
    const quoted = tokenize(`grep -i "no such" file`)
    expect(quoted.ok && quoted.tokens.map((t) => t.value)).toEqual(['grep', '-i', 'no such', 'file'])
    const single = tokenize(`echo 'a|b c'`)
    expect(single.ok && single.tokens.map((t) => t.value)).toEqual(['echo', 'a|b c'])
  })

  it('una comilla sin cerrar es un error', () => {
    expect(tokenize(`grep "abc`).ok).toBe(false)
  })

  it('parte por tuberías y quita el sudo inicial', () => {
    const parsed = parseLine('sudo systemctl status api | grep Active | wc -l')
    expect(parsed.ok).toBe(true)
    if (!parsed.ok) return
    expect(parsed.pipeline.stages).toHaveLength(3)
    expect(parsed.pipeline.stages[0]).toMatchObject({ sudo: true, name: 'systemctl', args: ['status', 'api'] })
    expect(parsed.pipeline.stages[2]).toMatchObject({ name: 'wc', args: ['-l'] })
  })
})

describe('herramientas de texto', () => {
  const lines = ['b 2', 'a 10', 'a 10', 'c 3']
  it('grep, head/tail, wc, sort, uniq -c, cut, awk', () => {
    expect(applyTextTool('grep', lines, ['a'])?.lines).toEqual(['a 10', 'a 10'])
    expect(applyTextTool('grep', lines, ['-v', 'a'])?.lines).toEqual(['b 2', 'c 3'])
    expect(applyTextTool('grep', lines, ['-c', 'a'])?.lines).toEqual(['2'])
    expect(applyTextTool('head', lines, ['-n', '2'])?.lines).toEqual(['b 2', 'a 10'])
    expect(applyTextTool('tail', lines, ['-n', '1'])?.lines).toEqual(['c 3'])
    expect(applyTextTool('wc', lines, ['-l'])?.lines).toEqual(['4'])
    expect(applyTextTool('sort', lines, [])?.lines[0]).toBe('a 10')
    expect(applyTextTool('uniq', ['a 10', 'a 10', 'b'], ['-c'])?.lines).toEqual(['      2 a 10', '      1 b'])
    expect(applyTextTool('cut', ['a:b:c'], ['-d', ':', '-f', '2'])?.lines).toEqual(['b'])
    expect(applyTextTool('awk', lines, ['{print $1}'])?.lines).toEqual(['b', 'a', 'a', 'c'])
    expect(applyTextTool('nope', lines, [])).toBeNull()
  })
})

describe('srv-01: systemctl', () => {
  it('status muestra la unidad, su estado y el drop-in; is-active responde active', () => {
    const result = runShell(srvCtx(), 'systemctl status nginx')
    expect(body(result.lines)).toContain('nginx.service - A high performance web server')
    expect(body(result.lines)).toMatch(/Active: active \(running\)/)
    expect(body(runShell(srvCtx(), 'systemctl is-active api').lines)).toBe('active')
  })

  it('start/stop/restart exigen sudo y, con sudo, lanzan un trabajo', () => {
    const noSudo = runShell(srvCtx(), 'systemctl restart api')
    expect(body(noSudo.lines)).toMatch(/Interactive authentication required/)
    const withSudo = runShell(srvCtx(), 'sudo systemctl restart api')
    expect(fx(withSudo)[0]).toMatchObject({
      type: 'job',
      action: { spec: { kind: 'unit', verb: 'restart', unit: 'api' } },
    })
  })

  it('edit abre nano sobre el drop-in; una unidad desconocida no existe', () => {
    const edit = runShell(srvCtx(), 'sudo systemctl edit reservas-api')
    expect(fx(edit)[0]).toMatchObject({
      type: 'nano',
      unit: 'api',
      path: '/etc/systemd/system/reservas-api.service.d/override.conf',
    })
    expect(body(runShell(srvCtx(), 'systemctl status nope').lines)).toMatch(/could not be found/)
  })

  it('list-units lista las cuatro; enable despacha', () => {
    expect(body(runShell(srvCtx(), 'systemctl list-units --type=service').lines)).toMatch(/4 loaded units listed/)
    expect(fx(runShell(srvCtx(), 'sudo systemctl enable nginx'))[0]).toMatchObject({
      type: 'sim',
      action: { op: 'enable', unit: 'web' },
    })
  })
})

describe('srv-01: journalctl (una sola fuente)', () => {
  it('-u filtra por unidad; -p err solo errores; -f sigue', () => {
    let sim = srvSim()
    sim = reduceSim(
      sim,
      {
        type: 'http',
        from: 'srv-01',
        request: {
          method: 'POST',
          url: 'http://127.0.0.1/api/reservations',
          headers: [['Content-Type', 'application/json']],
          body: '{"room":12,"nights":2,}',
          maxTime: null,
        },
      },
      WORLD,
    ).sim
    const api = runShell(srvCtx(sim), 'journalctl -u reservas-api -n 50')
    expect(body(api.lines)).toMatch(/reservas-api/)
    expect(body(api.lines)).toMatch(/Failed with result 'exit-code'/)
    const errs = runShell(srvCtx(sim), 'journalctl -p err -n 50')
    expect(body(errs.lines)).not.toMatch(/ INFO | Started /)
    const follow = runShell(srvCtx(sim), 'journalctl -u reservas-api -f')
    expect(follow.effects).toEqual([{ type: 'follow', source: 'journal', unit: 'reservas-api' }])
  })

  it('journalctl por tubería a grep y wc', () => {
    const result = runShell(srvCtx(), 'journalctl -b | grep Started | wc -l')
    expect(Number(texts(result.lines)[0])).toBeGreaterThan(0)
  })
})

describe('srv-01: ufw (defensa)', () => {
  it('status, allow, deny from y delete; sin sudo, solo status', () => {
    expect(body(runShell(srvCtx(), 'ufw status').lines)).toMatch(/Status: active/)
    expect(body(runShell(srvCtx(), 'ufw allow 8080/tcp').lines)).toMatch(/need to be root/)
    const allow = runShell(srvCtx(), 'sudo ufw allow 8080/tcp')
    expect(fx(allow)[0]).toMatchObject({
      type: 'sim',
      action: { op: 'add', rule: { action: 'allow', port: 8080 } },
    })
    const deny = runShell(srvCtx(), 'sudo ufw deny from 203.0.113.0/24')
    expect(fx(deny)[0]).toMatchObject({
      type: 'sim',
      action: { op: 'add', rule: { action: 'deny', from: '203.0.113.0/24' } },
    })
    const del = runShell(srvCtx(), 'sudo ufw delete 1')
    expect(fx(del)[0]).toMatchObject({ type: 'sim', action: { op: 'delete', index: 1 } })
  })
})

describe('srv-01: ops-deploy / ops-restore / ops-ticket / reboot', () => {
  it('ops-deploy exige sudo, el tarball presente, y lanza el trabajo', () => {
    expect(body(runShell(srvCtx(), 'ops-deploy v1.4.3').lines)).toMatch(/must be run with sudo/)
    const notThere = runShell(srvCtx(), 'sudo ops-deploy v1.4.3')
    expect(body(notThere.lines)).toMatch(/is not in \/srv\/releases/)
    const withTarball = srvSim()
    const sim = { ...withTarball, releases: [...withTarball.releases, '/srv/releases/reservas-api-v1.4.3.tar.gz'] }
    const deploy = runShell(srvCtx(sim), 'sudo ops-deploy v1.4.3')
    expect(fx(deploy)[0]).toMatchObject({ type: 'job', action: { spec: { kind: 'deploy', version: 'v1.4.3' } } })
  })

  it('ops-restore con un dump existente lanza el trabajo (cancelable)', () => {
    const restore = runShell(srvCtx(), 'sudo ops-restore reservas-2026-10-19_0300.dump')
    expect(fx(restore)[0]).toMatchObject({ type: 'job', cancellable: true, action: { spec: { kind: 'restore' } } })
  })

  it('ops-ticket: sin daño no abre nada; reboot -f lanza el trabajo forzado', () => {
    expect(body(runShell(srvCtx(), 'ops-ticket open').lines)).toMatch(/nothing to repair/)
    const reboot = runShell(srvCtx(), 'sudo reboot -f')
    expect(fx(reboot)[0]).toMatchObject({
      type: 'job',
      action: { spec: { kind: 'reboot', forced: true, poweroff: false } },
    })
  })
})

describe('srv-01: diagnósticos y archivos', () => {
  it('ss, df, free, ps, ip, cat de una unidad', () => {
    expect(body(runShell(srvCtx(), 'ss -tlnp').lines)).toMatch(/0\.0\.0\.0:80/)
    expect(body(runShell(srvCtx(), 'df -h').lines)).toMatch(/\/dev\/md0/)
    expect(body(runShell(srvCtx(), 'free -h').lines)).toMatch(/^Mem:/m)
    expect(body(runShell(srvCtx(), 'ps aux').lines)).toMatch(/reservas-api/)
    expect(body(runShell(srvCtx(), 'ip a').lines)).toMatch(/10\.0\.9\.10\/24/)
    expect(body(runShell(srvCtx(), 'cat /etc/systemd/system/reservas-api.service').lines)).toMatch(/\[Service\]/)
    expect(body(runShell(srvCtx(), 'ls /srv/releases').lines)).toMatch(/reservas-api-v1\.4\.2\.tar\.gz/)
  })

  it('un comando desconocido avisa y sugiere help', () => {
    const result = runShell(srvCtx(), 'frobnicate')
    expect(body(result.lines)).toMatch(/command not found/)
  })
})

describe('srv-01: curl desde localhost (sin wifi del PC)', () => {
  it('GET /api/health responde 200 con el JSON', () => {
    const result = runShell(srvCtx(), 'curl -s http://localhost/api/health')
    expect(body(result.lines)).toContain('{"status":"ok","db":"up","cache":"up","version":"v1.4.2"}')
    expect(result.effects[0]).toMatchObject({ type: 'sim', action: { type: 'http' } })
  })

  it('un cuerpo malformado contra v1.4.2 responde 500', () => {
    const result = runShell(
      srvCtx(),
      `curl -s -X POST -H 'Content-Type: application/json' -d '{"room":12,}' http://localhost/api/reservations`,
    )
    expect(body(result.lines)).toContain('{"error":"internal error"}')
  })
})

describe('PC: red, ssh y scp', () => {
  it('sin wifi, ip a dice wlan0 DOWN y ssh falla; con wifi, ssh apila la sesión', () => {
    expect(body(runShell(pcCtx(srvSim(), false), 'ip a').lines)).toMatch(/wlan0: <NO-CARRIER.*state DOWN/)
    expect(body(runShell(pcCtx(srvSim(), false), 'ip a').lines)).not.toMatch(/10\.0\.9\.2/)
    expect(body(runShell(pcCtx(srvSim(), false), 'ssh ops@10.0.9.10').lines)).toMatch(/Network is unreachable/)
    expect(body(runShell(pcCtx(srvSim(), false), 'ssh srv-01').lines)).toMatch(/Temporary failure in name resolution/)
    const ssh = runShell(pcCtx(), 'ssh ops@10.0.9.10')
    expect(ssh.effects).toContainEqual({ type: 'ssh', user: 'ops', address: '10.0.9.10', method: 'publickey' })
    expect(ssh.effects).toContainEqual({ type: 'sim', action: { type: 'ssh', op: 'login', method: 'publickey' } })
    expect(body(ssh.lines)).toMatch(/The authenticity of host '10\.0\.9\.10/)
    expect(body(ssh.lines)).toMatch(/Welcome to OpsServer/)
  })

  it('scp sube un tarball de ~/builds a /srv/releases', () => {
    const scp = runShell(pcCtx(), 'scp ~/builds/reservas-api-v1.4.3.tar.gz ops@10.0.9.10:/srv/releases/')
    expect(scp.effects[0]).toMatchObject({
      type: 'job',
      action: { spec: { kind: 'scp', version: 'v1.4.3', dest: '/srv/releases/reservas-api-v1.4.3.tar.gz' } },
    })
  })

  it('cat de un payload del PC y curl -d @ lo usan', () => {
    expect(body(runShell(pcCtx(), 'cat ~/payloads/valid.json').lines)).toContain(
      '{"room":12,"nights":2,"guest":"A. Pérez"}',
    )
  })

  it('nslookup resuelve srv-01 (dig +short da la IP)', () => {
    expect(body(runShell(pcCtx(), 'dig +short srv-01').lines)).toBe('10.0.9.10')
    expect(body(runShell(pcCtx(srvSim(), false), 'nslookup srv-01').lines)).toMatch(/no servers could be reached/)
  })
})

// --- La terminal del PC sobre el shell (ronda 5): nmcli, los alias, el escritorio y lo de antes ---

const hintsOf = (lines: readonly Line[], locale: 'es' | 'en' = 'es'): string[] =>
  lines.flatMap((line) => (line.kind === 'hint' ? [line.text[locale]] : []))

describe('PC: nmcli y los alias del wifi (la clave nunca se imprime)', () => {
  const wifi = { ...createWifi(7), connected: false }
  const offline = () => pcCtx(srvSim(), false, { wifi })
  const online = () => pcCtx(srvSim(), true, { wifi: { ...wifi, connected: true } })

  it('device wifi list muestra casa-lab y las vecinas; sin red, ninguna en uso', () => {
    const list = texts(runShell(offline(), 'nmcli device wifi list').lines)
    expect(list[0]).toMatch(/^IN-USE\s+BSSID\s+SSID/)
    expect(list.join('\n')).toMatch(/casa-lab/)
    expect(list.join('\n')).toMatch(/vecino-5G/)
    expect(list.some((row) => row.startsWith('*'))).toBe(false)
    expect(texts(runShell(online(), 'nmcli d wifi').lines).some((row) => row.startsWith('*'))).toBe(true)
  })

  it('connect con la clave correcta activa wlan0; con otra, el error de NetworkManager (y el hub lo cuenta)', () => {
    const ok = runShell(offline(), `nmcli device wifi connect casa-lab password ${wifi.password}`)
    expect(body(ok.lines)).toMatch(/Device 'wlan0' successfully activated/)
    expect(ok.effects).toEqual([{ type: 'wifi', op: 'connect', password: wifi.password }])
    expect(body(ok.lines)).not.toContain(wifi.password)
    const bad = runShell(offline(), 'nmcli dev wifi connect casa-lab password nope-nope-0000')
    expect(body(bad.lines)).toMatch(/Secrets were required, but not provided/)
    expect(bad.effects).toEqual([{ type: 'wifi', op: 'connect', password: 'nope-nope-0000' }])
    expect(hintsOf(bad.lines)[0]).toMatch(/tablero/)
    expect(body(runShell(offline(), 'nmcli device wifi connect cafe-invitados password x').lines)).toMatch(
      /No network with SSID 'cafe-invitados' found/,
    )
    // La red del vecino: no hay clave que valga, y no se despacha nada.
    const neighbour = runShell(offline(), 'nmcli device wifi connect vecino-5G password x')
    expect(neighbour.effects).toEqual([])
  })

  it('los alias: wifi da el estado y connect <clave> conecta; connect srv-01 sigue siendo ssh', () => {
    expect(body(runShell(offline(), 'wifi').lines)).toMatch(/wlan0: disconnected · casa-lab in range/)
    expect(body(runShell(online(), 'wifi').lines)).toMatch(/wlan0: connected to casa-lab · 10\.0\.9\.2\/24/)
    const alias = runShell(offline(), `conectar ${wifi.password}`)
    expect(alias.effects).toEqual([{ type: 'wifi', op: 'connect', password: wifi.password }])
    expect(hintsOf(alias.lines)[0]).toMatch(/Conectado a casa-lab/)
    expect(runShell(online(), 'connect srv-01').effects.some((effect) => effect.type === 'ssh')).toBe(true)
  })

  it('connection show y device disconnect wlan0', () => {
    expect(body(runShell(online(), 'nmcli connection show').lines)).toMatch(/casa-lab\s+\S+\s+wifi\s+wlan0/)
    expect(body(runShell(offline(), 'nmcli con show').lines)).not.toMatch(/casa-lab/)
    const off = runShell(online(), 'nmcli device disconnect wlan0')
    expect(texts(off.lines)[0]).toBe("Device 'wlan0' successfully disconnected.")
    expect(off.effects).toEqual([{ type: 'wifi', op: 'disconnect' }])
    expect(body(runShell(offline(), 'nmcli device disconnect wlan0').lines)).toMatch(/This device is not active/)
  })

  it('ip route: sin wifi no hay ninguna ruta; con wifi, la default por el router', () => {
    expect(texts(runShell(offline(), 'ip route').lines)).toEqual([])
    expect(body(runShell(online(), 'ip r').lines)).toMatch(/^default via 10\.0\.9\.1 dev wlan0/)
  })
})

describe('PC: escritorio, misiones y los comandos de antes', () => {
  it('open abre ventanas: monitor es el servidor, navegador el browser y la guía va a su índice', () => {
    expect(runShell(pcCtx(), 'open browser').effects).toEqual([{ type: 'open', app: 'browser' }])
    expect(runShell(pcCtx(), 'abrir navegador').effects).toEqual([{ type: 'open', app: 'browser' }])
    expect(runShell(pcCtx(), 'open monitor').effects).toEqual([{ type: 'open', app: 'server' }])
    expect(runShell(pcCtx(), 'open dns').effects).toEqual([{ type: 'open', app: 'dns' }])
    expect(runShell(pcCtx(), 'open guia').effects).toEqual([
      { type: 'open', app: 'browser', url: 'file:///usr/share/doc/opsos/index.html' },
    ])
    const nope = runShell(pcCtx(), 'open nope')
    expect(body(nope.lines)).toMatch(/no application named 'nope'/)
    expect(nope.effects).toEqual([])
  })

  it('missions lista las nueve; start inicia una disponible y explica lo bloqueado', () => {
    const list = runShell(pcCtx(), 'missions').lines.filter((line) => line.kind === 'help')
    expect(list).toHaveLength(9)
    expect(runShell(pcCtx(), 'start firewall').effects).toEqual([{ type: 'start', mission: 'firewall' }])
    expect(runShell(pcCtx(), 'jugar detección').effects).toEqual([{ type: 'start', mission: 'detection' }])
    const soon = runShell(pcCtx(), 'start 4')
    expect(soon.effects).toEqual([])
    expect(hintsOf(soon.lines)[0]).toMatch(/authorization: próximamente/)
    const locked = runShell(pcCtx(srvSim(), true, { missing: ['server-down'] }), 'start firewall')
    expect(locked.effects).toEqual([])
    expect(hintsOf(locked.lines)[0]).toMatch(/srv-01 está caído/)
  })

  it('los comandos de antes no existen: la pista dice cómo se hace ahora', () => {
    const send = runShell(pcCtx(), 'send flood')
    expect(body(send.lines)).toBe('-bash: send: command not found\n[hint]')
    expect(hintsOf(send.lines)[0]).toMatch(/curl/)
    expect(hintsOf(runShell(pcCtx(), 'firewall on').lines)[0]).toMatch(/ufw/)
    expect(hintsOf(runShell(pcCtx(), 'restaurar').lines)[0]).toMatch(/ops-restore/)
    // Lo que vive en srv-01 dice cómo llegar.
    expect(hintsOf(runShell(pcCtx(), 'systemctl status api').lines)[0]).toMatch(/ssh ops@10\.0\.9\.10/)
  })

  it('ops-ticket desde el PC necesita red; technician es su alias', () => {
    expect(body(runShell(pcCtx(srvSim(), false), 'ops-ticket open').lines)).toMatch(/Network is unreachable/)
    expect(body(runShell(pcCtx(), 'technician').lines)).toMatch(/nothing to repair/)
  })

  it('un comando mal escrito sugiere el más cercano; history numera lo escrito', () => {
    const typo = runShell(pcCtx(), 'nmclu')
    expect(texts(typo.lines)[0]).toBe('-bash: nmclu: command not found')
    expect(hintsOf(typo.lines)[0]).toBe('¿Quisiste decir nmcli? (help lista los comandos)')
    const history = runShell(pcCtx(srvSim(), true, { history: ['wifi', 'ping srv-01', 'history'] }), 'history')
    expect(texts(history.lines)).toEqual(['    1  wifi', '    2  ping srv-01', '    3  history'])
  })

  it('help del PC: nmcli, open y ssh, con la descripción traducida', () => {
    const help = runShell(pcCtx(), 'help').lines
    const usages = help.flatMap((line) => (line.kind === 'help' ? [line.usage] : []))
    expect(usages).toContain('nmcli device wifi connect casa-lab password <clave>')
    expect(usages).toContain('ssh ops@10.0.9.10')
    expect(usages.some((usage) => usage.startsWith('open <app>'))).toBe(true)
  })
})

describe('PC: ssh (llaves, contraseña, ufw, usuario)', () => {
  it('sin llaves en el perfil, pide contraseña (la del instalador); otro usuario es rechazado', () => {
    const password = runShell(pcCtx(srvSim(), true, { world: { ...WORLD, sshKeys: false } }), 'ssh srv-01')
    expect(body(password.lines)).toMatch(/ops@10\.0\.9\.10's password:/)
    expect(password.effects).toContainEqual({ type: 'ssh', user: 'ops', address: '10.0.9.10', method: 'password' })
    const root = runShell(pcCtx(), 'ssh root@10.0.9.10')
    expect(body(root.lines)).toMatch(/root@10\.0\.9\.10: Permission denied \(publickey\)\./)
    expect(root.effects).toEqual([])
  })

  it('ufw sin el 22 lo descarta: timeout; srv-01 sin sistema: no hay ruta; el router no tiene sshd', () => {
    const sim = srvSim()
    const closed = { ...sim, ufw: { ...sim.ufw, rules: sim.ufw.rules.filter((rule) => rule.port !== 22) } }
    expect(body(runShell(pcCtx(closed), 'ssh srv-01').lines)).toMatch(/port 22: Connection timed out/)
    expect(body(runShell(pcCtx(initSim(0)), 'ssh srv-01').lines)).toMatch(/port 22: No route to host/)
    expect(body(runShell(pcCtx(), 'ssh 10.0.9.1').lines)).toMatch(/port 22: Connection refused/)
  })

  it('la segunda vez ya conoce la huella', () => {
    const sim = srvSim()
    const known = { ...sim, pc: { ...sim.pc, knownHost: true } }
    const again = runShell(pcCtx(known), 'ssh ops@10.0.9.10')
    expect(body(again.lines)).not.toMatch(/authenticity/)
    expect(again.effects.some((effect) => effect.type === 'sim' && effect.action.type === 'known-host')).toBe(false)
  })
})

describe('srv-01: lo que la guía usa', () => {
  /** srv-01 con unas líneas de sshd en el journal (como las de un ataque de fuerza bruta). */
  const withAuth = (): ServerSim => {
    const sim = srvSim()
    const failed = (n: number) => ({
      n: sim.seq + n,
      t: sim.now,
      id: 'sshd',
      pid: 4100 + n,
      p: 5 as const,
      u: null,
      m: `Failed password for invalid user admin from 203.0.113.7 port ${String(51_000 + n)} ssh2`,
    })
    return { ...sim, journal: [...sim.journal, failed(1), failed(2), failed(3), failed(4)], seq: sim.seq + 4 }
  }

  it('grep y tail con archivos: auth.log tiene las contraseñas fallidas', () => {
    const sim = withAuth()
    expect(texts(runShell(srvCtx(sim), "grep -c 'Failed password' /var/log/auth.log").lines)).toEqual(['4'])
    const last = texts(runShell(srvCtx(sim), "grep 'Failed password' /var/log/auth.log | tail -n 3").lines)
    expect(last).toHaveLength(3)
    expect(last[2]).toMatch(/srv-01 sshd\[4104\]: Failed password for invalid user admin from 203\.0\.113\.7/)
    expect(body(runShell(srvCtx(sim), 'cat /var/log/auth.log').lines)).not.toMatch(/nginx|reservas-api\[/)
    expect(body(runShell(srvCtx(sim), 'grep x /nope').lines)).toBe('grep: /nope: No such file or directory')
    expect(body(runShell(srvCtx(sim), 'grep error').lines)).toMatch(/needs a file or a pipe/)
  })

  it('access.log: tail -n, grep -c y awk | sort | uniq -c', () => {
    let sim = srvSim()
    for (let i = 0; i < 3; i += 1) {
      sim = reduceSim(
        sim,
        {
          type: 'http',
          from: 'ops-pc',
          request: { method: 'GET', url: 'http://10.0.9.10/api/health', headers: [], body: null, maxTime: null },
        },
        WORLD,
      ).sim
    }
    expect(texts(runShell(srvCtx(sim), 'tail -n 2 /var/log/nginx/access.log').lines)).toHaveLength(2)
    expect(texts(runShell(srvCtx(sim), "grep -c ' 200 ' /var/log/nginx/access.log").lines)).toEqual(['3'])
    const byIp = texts(runShell(srvCtx(sim), "cat /var/log/nginx/access.log | awk '{print $1}' | sort | uniq -c").lines)
    expect(byIp).toContainEqual('      3 10.0.9.2')
    expect(body(runShell(srvCtx(sim), 'wc -l /var/log/nginx/access.log').lines)).toBe('3 /var/log/nginx/access.log')
  })

  it('ls en una tubería escribe una entrada por línea (ls builds | grep 1.4 | wc -l)', () => {
    expect(body(runShell(pcCtx(), 'ls builds | grep 1.4 | wc -l').lines)).toBe('2')
    expect(body(runShell(pcCtx(), 'ls payloads').lines)).toMatch(/valid\.json/)
    expect(body(runShell(pcCtx(), 'ls').lines)).not.toMatch(/\.ssh/)
    expect(body(runShell(pcCtx(), 'cat ~/.ssh/config').lines)).toMatch(/User ops/)
  })

  it('systemctl cat muestra la unidad y su drop-in, cada uno con su ruta', () => {
    const sim = reduceSim(
      srvSim(),
      { type: 'drop-in', unit: 'api', text: '[Service]\nRestart=on-failure\nRestartSec=5s', reload: true },
      WORLD,
    ).sim
    const lines = texts(runShell(srvCtx(sim), 'systemctl cat reservas-api').lines)
    expect(lines[0]).toBe('# /etc/systemd/system/reservas-api.service')
    expect(lines).toContain('# /etc/systemd/system/reservas-api.service.d/override.conf')
    expect(lines).toContain('Restart=on-failure')
    expect(texts(runShell(srvCtx(), 'systemctl cat nginx').lines)[0]).toBe('# /usr/lib/systemd/system/nginx.service')
  })

  it('liberar disco: journalctl --vacuum-size, rm de un respaldo y truncate del access.log (con sudo)', () => {
    expect(body(runShell(srvCtx(), 'journalctl --vacuum-size=100M').lines)).toMatch(/Permission denied/)
    const vacuum = runShell(srvCtx(), 'sudo journalctl --vacuum-size=100M')
    expect(body(vacuum.lines)).toMatch(/Vacuuming done, freed/)
    expect(fx(vacuum)).toEqual([{ type: 'sim', action: { type: 'disk', op: 'vacuum' } }])
    const dump = '/var/backups/postgres/reservas-2026-10-18_0300.dump'
    expect(body(runShell(srvCtx(), `rm ${dump}`).lines)).toMatch(/Permission denied/)
    expect(fx(runShell(srvCtx(), `sudo rm ${dump}`))).toEqual([
      { type: 'sim', action: { type: 'disk', op: 'rm-dump', name: 'reservas-2026-10-18_0300.dump' } },
    ])
    expect(body(runShell(srvCtx(), 'sudo rm /etc/motd').lines)).toMatch(/Operation not permitted/)
    expect(fx(runShell(srvCtx(), 'sudo truncate -s 0 /var/log/nginx/access.log'))).toEqual([
      { type: 'sim', action: { type: 'disk', op: 'truncate-access' } },
    ])
  })

  it('sudo queda en auth.log con la ruta del comando y la terminal', () => {
    const result = runShell(srvCtx(srvSim(), { tty: 'pts/0' }), 'sudo systemctl restart reservas-api')
    expect(result.effects[0]).toEqual({
      type: 'sim',
      action: {
        type: 'sudo',
        user: 'ops',
        tty: 'pts/0',
        cwd: '/home/ops',
        command: '/usr/bin/systemctl restart reservas-api',
      },
    })
  })

  it('tail -f sigue un log vivo (syslog = journal); reboot sin sudo no tiene permiso', () => {
    expect(runShell(srvCtx(), 'tail -f /var/log/syslog').effects).toEqual([{ type: 'follow', source: 'journal' }])
    expect(runShell(srvCtx(), 'tail -f /var/log/nginx/access.log').effects).toEqual([
      { type: 'follow', source: 'access' },
    ])
    expect(body(runShell(srvCtx(), 'reboot').lines)).toMatch(/Access denied/)
  })

  it('los trabajos son de la consola que los lanza (tty1, o el PC dentro de ssh)', () => {
    const local = runShell(srvCtx(), 'sudo systemctl restart api')
    expect(fx(local)[0]).toMatchObject({ action: { spec: { owner: 'tty1' } } })
    const remote = runShell(srvCtx(srvSim(), { console: 'pc', tty: 'pts/0' }), 'sudo systemctl restart api')
    expect(fx(remote)[0]).toMatchObject({ action: { spec: { owner: 'pc' } } })
  })
})
