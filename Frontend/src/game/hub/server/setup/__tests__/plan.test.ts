// Dirección del hub de 2026-10-19 y Blueprint 09 §2 G1 (motor puro: el tiempo entra como ms), §1.4
// regla 4 (solo RFC 1918/5737 y dominios .test) y §15.1 (sin DOM): el plan de la instalación de srv-01.
// Diez pasos que suman el total, textos que dicen lo que de verdad se instala con cada perfil, el
// nombre de host validado y el avance determinista paso a paso hasta setup-done.
import { describe, expect, it } from 'vitest'
import type { ServerProfile, ServerSetup } from '../../../state/types'
import { ADDRESS_TEXT, BOOT_LINES, OPTIONS, RECOMMENDED, RISKY, setupCopy } from '../copy'
import {
  advanceSetup,
  checkHostname,
  DEFAULT_PROFILE,
  HOSTNAME_MAX,
  isPlanStep,
  SETUP_TOTAL_MS,
  setupElapsed,
  setupPlan,
  setupView,
  stepIndexAt,
  toProfile,
} from '../plan'

const RISKY_PROFILE: ServerProfile = { hostname: 'web-01', role: 'web', raid: 'none', sshKeys: false, firewall: false }

const installing = (progress: number, profile: ServerProfile = DEFAULT_PROFILE): ServerSetup => {
  const plan = setupPlan(profile)
  return {
    phase: 'installing',
    progress,
    step: plan[stepIndexAt(plan, setupElapsed(progress))]?.text ?? null,
    profile,
  }
}

describe('instalación de srv-01: plan', () => {
  it('diez pasos en orden que suman el total (~40 s)', () => {
    const plan = setupPlan(DEFAULT_PROFILE)
    expect(plan.map((step) => step.id)).toEqual([
      'hardware',
      'partition',
      'base',
      'network',
      'hostname',
      'ssh',
      'firewall',
      'services',
      'backups',
      'selftest',
    ])
    expect(plan.reduce((sum, step) => sum + step.ms, 0)).toBe(SETUP_TOTAL_MS)
    expect(SETUP_TOTAL_MS).toBe(40_000)
    for (const profile of [DEFAULT_PROFILE, RISKY_PROFILE]) {
      const texts = setupPlan(profile).map((step) => step.text)
      expect(new Set(texts).size).toBe(texts.length)
    }
  })

  it('cada paso dice lo que de verdad se instala con ESE perfil (no algo genérico)', () => {
    const safe = setupPlan(DEFAULT_PROFILE).map((step) => step.text)
    expect(safe).toEqual([
      'detecting hardware: 2 disks (sda, sdb), 16 GiB RAM, nic0',
      'partitioning RAID 1: mirroring sda + sdb',
      'installing base system',
      'configuring network 10.0.9.10/24 via 10.0.9.1',
      'setting hostname srv-01.lab.test',
      'hardening ssh: keys only, password login off',
      'enabling firewall: deny by default, allow 22, 80, 443',
      'installing services: web, api, db, cache (role all-in-one)',
      'creating backups schedule: nightly at 03:00, keep 7',
      'running self-test: disks, network, services',
    ])
    const risky = setupPlan(RISKY_PROFILE).map((step) => step.text)
    expect(risky[1]).toBe('partitioning sda: single disk, no RAID')
    expect(risky[4]).toBe('setting hostname web-01.lab.test')
    expect(risky[5]).toBe('configuring ssh: password login on')
    expect(risky[6]).toBe('skipping firewall: every port left open')
    expect(risky[7]).toBe('installing services: web, api, db, cache (role web)')

    expect(isPlanStep(DEFAULT_PROFILE, safe[1] ?? '')).toBe(true)
    expect(isPlanStep(RISKY_PROFILE, safe[1] ?? '')).toBe(false)
  })

  it('direcciones solo de la red del laboratorio (RFC 1918) y dominios .test (§1.4, regla 4)', () => {
    const texts = [
      ...setupPlan(DEFAULT_PROFILE).map((step) => step.text),
      ...setupPlan(RISKY_PROFILE).map((step) => step.text),
      ...BOOT_LINES,
      ADDRESS_TEXT,
    ]
    const ips = texts.flatMap((text) => text.match(/\b\d{1,3}(?:\.\d{1,3}){3}\b/g) ?? [])
    expect(ips.length).toBeGreaterThan(0)
    for (const ip of ips) expect(ip).toMatch(/^10\.0\.9\.\d{1,3}$/)
    // Nombres con punto que no son números (IPs, versiones): solo dominios .test.
    const domains = texts
      .flatMap((text) => text.match(/\b[a-z0-9-]+(?:\.[a-z0-9-]+)+\b/gi) ?? [])
      .filter((name) => !/^[\d.]+$/.test(name))
    expect(domains).toContain('srv-01.lab.test')
    for (const domain of domains) expect(domain).toMatch(/\.test$/)
  })

  it('stepIndexAt: el paso que corre en cada instante, con los bordes del lado del siguiente', () => {
    const plan = setupPlan(DEFAULT_PROFILE)
    expect(stepIndexAt(plan, 0)).toBe(0)
    expect(stepIndexAt(plan, 2399)).toBe(0)
    expect(stepIndexAt(plan, 2400)).toBe(1)
    expect(stepIndexAt(plan, SETUP_TOTAL_MS - 1)).toBe(9)
    expect(stepIndexAt(plan, SETUP_TOTAL_MS * 3)).toBe(9)
  })
})

describe('instalación de srv-01: nombre de host', () => {
  it('acepta minúsculas, números y guiones; recorta y pasa a minúsculas', () => {
    expect(checkHostname('srv-01')).toEqual({ ok: true, hostname: 'srv-01' })
    expect(checkHostname('  Web-01 ')).toEqual({ ok: true, hostname: 'web-01' })
    expect(checkHostname('a')).toEqual({ ok: true, hostname: 'a' })
    expect(checkHostname('x'.repeat(HOSTNAME_MAX))).toEqual({ ok: true, hostname: 'x'.repeat(HOSTNAME_MAX) })
  })

  it('rechaza con el motivo: vacío, largo, signos, borde', () => {
    expect(checkHostname('   ')).toEqual({ ok: false, error: 'empty' })
    expect(checkHostname('x'.repeat(HOSTNAME_MAX + 1))).toEqual({ ok: false, error: 'long' })
    for (const bad of ['srv 01', 'srv_01', 'servidor-ñ', 'srv.01', 'café']) {
      expect(checkHostname(bad), bad).toEqual({ ok: false, error: 'chars' })
    }
    for (const bad of ['1srv', '-srv', 'srv-']) expect(checkHostname(bad), bad).toEqual({ ok: false, error: 'edge' })
  })

  it('toProfile: copia limpia de un perfil válido, o null', () => {
    expect(toProfile({ ...DEFAULT_PROFILE, extra: 'x' })).toEqual(DEFAULT_PROFILE)
    expect(toProfile({ ...RISKY_PROFILE, hostname: 'WEB-01' })).toEqual(RISKY_PROFILE)
    for (const bad of [
      null,
      'srv-01',
      [],
      { ...DEFAULT_PROFILE, hostname: 'srv 01' },
      { ...DEFAULT_PROFILE, role: 'db' },
      { ...DEFAULT_PROFILE, raid: 'raid5' },
      { ...DEFAULT_PROFILE, sshKeys: 'yes' },
      { ...DEFAULT_PROFILE, firewall: undefined },
    ]) {
      expect(toProfile(bad), JSON.stringify(bad)).toBeNull()
    }
  })
})

describe('instalación de srv-01: avance', () => {
  it('sin instalación en curso no hay nada que avanzar', () => {
    expect(advanceSetup(undefined, 400)).toBeNull()
    expect(advanceSetup({ phase: 'none', progress: 0, step: null, profile: null }, 400)).toBeNull()
    expect(advanceSetup({ phase: 'ready', progress: 1, step: null, profile: DEFAULT_PROFILE }, 400)).toBeNull()
  })

  it('avanza los ms pedidos con el paso de ese instante y termina con setup-done', () => {
    const plan = setupPlan(DEFAULT_PROFILE)
    expect(advanceSetup(installing(0), 400)).toEqual({
      type: 'server/setup-progress',
      progress: 0.01,
      step: plan[0]?.text,
    })
    expect(advanceSetup(installing(0.05), 400)).toEqual({
      type: 'server/setup-progress',
      progress: 0.06,
      step: plan[1]?.text,
    })
    expect(advanceSetup(installing(0.99), 400)).toEqual({ type: 'server/setup-done' })
    expect(advanceSetup(installing(0.5), SETUP_TOTAL_MS)).toEqual({ type: 'server/setup-done' })
  })

  it('cien pasos de 400 ms llegan justo a setup-done (ms enteros: sin errores de coma flotante)', () => {
    let setup = installing(0)
    let steps = 0
    for (;;) {
      const action = advanceSetup(setup, 400)
      steps += 1
      if (action?.type !== 'server/setup-progress') {
        expect(action).toEqual({ type: 'server/setup-done' })
        break
      }
      setup = { ...setup, progress: action.progress, step: action.step }
    }
    expect(steps).toBe(100)
  })

  it('setupView: los datos que muestran todas las pantallas', () => {
    expect(setupView({ phase: 'none', progress: 0, step: null, profile: null })).toEqual({
      phase: 'none',
      hostname: 'srv-01',
      percent: 0,
      current: null,
      number: 0,
      total: 10,
      done: [],
    })

    const plan = setupPlan(RISKY_PROFILE)
    const mid = setupView(installing(0.452, RISKY_PROFILE))
    expect(mid).toMatchObject({ phase: 'installing', hostname: 'web-01', percent: 45, number: 4, total: 10 })
    expect(mid.current).toEqual(plan[3])
    expect(mid.done).toEqual(plan.slice(0, 3))
    // Nunca dice 100 % antes de terminar.
    expect(setupView(installing(1)).percent).toBe(99)

    const ready = setupView({ phase: 'ready', progress: 1, step: null, profile: RISKY_PROFILE })
    expect(ready).toMatchObject({ phase: 'ready', hostname: 'web-01', percent: 100, current: null })
    expect(ready.done).toEqual(plan)
  })
})

describe('instalación de srv-01: textos', () => {
  it('cada opción tiene etiqueta y una línea de por qué en ES y EN; recomendadas y riesgosas no se cruzan', () => {
    for (const [id, option] of Object.entries(OPTIONS)) {
      for (const text of [option.label.es, option.label.en, option.why.es, option.why.en]) {
        expect(text.trim(), id).not.toBe('')
      }
      expect(option.why.es, id).not.toBe(option.why.en)
    }
    for (const id of RECOMMENDED) expect(RISKY.has(id)).toBe(false)
    expect([...RISKY].sort()).toEqual(['none', 'off', 'password'])
  })

  it('todo texto de interfaz existe en ambos idiomas', () => {
    const walk = (value: unknown, path: string): void => {
      if (typeof value !== 'object' || value === null) return
      if ('es' in value && 'en' in value) {
        const { es, en } = value
        expect(typeof es === 'string' && es.trim() !== '', path).toBe(true)
        expect(typeof en === 'string' && en.trim() !== '', path).toBe(true)
        return
      }
      for (const [key, child] of Object.entries(value)) walk(child, `${path}.${key}`)
    }
    walk(setupCopy, 'setupCopy')
  })
})
