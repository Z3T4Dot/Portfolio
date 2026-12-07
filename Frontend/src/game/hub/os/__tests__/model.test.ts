// Blueprint 09 §15.1 (lógica pura, sin DOM) aplicado al instalador del SO: pasos, usuario, disco, red del
// PC (ronda 5: solo wifi y sin conexión al instalar; la única opción es conectar más tarde) y el plan de
// instalación (6–8 s en tiempo real, sin ninguna tarea que hable con otro equipo).
import { describe, expect, it } from 'vitest'
import {
  BLOCK_GB,
  checkUser,
  defaultKeyboard,
  DISK_GB,
  diskBlocks,
  diskLayout,
  installPlan,
  NET_CHOICES,
  netChoiceAvailable,
  PC_NET,
  planMs,
  progressAt,
  STEPS,
  USER_DEFAULT,
} from '../model'

describe('instalador del SO: modelo', () => {
  it('siete pasos en orden', () => {
    expect(STEPS).toEqual(['boot', 'welcome', 'disk', 'network', 'user', 'install', 'done'])
  })

  it('la distribución del teclado sigue al idioma de la página', () => {
    expect(defaultKeyboard('es')).toBe('latam')
    expect(defaultKeyboard('en')).toBe('us')
  })

  it('checkUser: 3 a 16 caracteres de a–z, A–Z, 0–9, - y _; sin espacios en los extremos', () => {
    expect(checkUser(USER_DEFAULT)).toEqual({ ok: true, user: 'operator' })
    expect(checkUser('  Nova-7_x ')).toEqual({ ok: true, user: 'Nova-7_x' })
    expect(checkUser('abc')).toEqual({ ok: true, user: 'abc' })
    expect(checkUser('a'.repeat(16))).toEqual({ ok: true, user: 'a'.repeat(16) })
    expect(checkUser('')).toEqual({ ok: false, error: { kind: 'empty' } })
    expect(checkUser('   ')).toEqual({ ok: false, error: { kind: 'empty' } })
    expect(checkUser('ab')).toEqual({ ok: false, error: { kind: 'short' } })
    expect(checkUser('a'.repeat(17))).toEqual({ ok: false, error: { kind: 'long' } })
    expect(checkUser('césar')).toEqual({ ok: false, error: { kind: 'chars', chars: ['é'] } })
    expect(checkUser('op er.a tor')).toEqual({ ok: false, error: { kind: 'chars', chars: [' ', '.'] } })
    // Los caracteres no admitidos se informan antes que el largo.
    expect(checkUser('ñ')).toEqual({ ok: false, error: { kind: 'chars', chars: ['ñ'] } })
  })

  it('el disco suma 128 GB en ambos modos, en bloques de 4 GB', () => {
    for (const mode of ['all', 'keep'] as const) {
      const layout = diskLayout(mode)
      expect(layout.reduce((sum, part) => sum + part.gb, 0)).toBe(DISK_GB)
      expect(diskBlocks(layout)).toHaveLength(DISK_GB / BLOCK_GB)
    }
    expect(diskLayout('all').map((part) => part.id)).toEqual(['system', 'data'])
    expect(diskLayout('keep').map((part) => part.id)).toEqual(['system', 'data', 'free'])
    expect(diskBlocks(diskLayout('keep')).filter((part) => part === 'free')).toHaveLength(8)
  })

  it('la red del PC: solo wlan0 (wifi) y, al instalar, la única opción posible es conectar más tarde', () => {
    expect(PC_NET).toEqual({ hostname: 'ops-pc', iface: 'wlan0' })
    expect(NET_CHOICES).toEqual(['later', 'wired'])
    expect(NET_CHOICES.filter(netChoiceAvailable)).toEqual(['later'])
  })

  it('la instalación dura entre 6 y 8 s; cifrar agrega una tarea; ninguna se conecta a otro equipo', () => {
    for (const encrypt of [true, false]) {
      const ms = planMs(installPlan(encrypt))
      expect(ms).toBeGreaterThanOrEqual(6000)
      expect(ms).toBeLessThanOrEqual(8000)
    }
    expect(installPlan(true).map((task) => task.id)).toEqual([
      'copy',
      'encrypt',
      'user',
      'network',
      'tools',
      'bootloader',
      'cleanup',
    ])
    expect(installPlan(false).map((task) => task.id)).not.toContain('encrypt')
    expect(installPlan(true).map((task) => task.id)).not.toContain('connect')
  })

  it('progressAt: porcentaje entero, tarea en curso y fin; fuera de rango se acota', () => {
    const plan = installPlan(false)
    const total = planMs(plan)
    expect(progressAt(plan, 0)).toEqual({ percent: 0, current: 0, done: false })
    expect(progressAt(plan, -50)).toEqual({ percent: 0, current: 0, done: false })
    const first = plan[0]?.ms ?? 0
    expect(progressAt(plan, first - 1).current).toBe(0)
    expect(progressAt(plan, first).current).toBe(1)
    expect(progressAt(plan, total / 2).percent).toBe(50)
    expect(progressAt(plan, total)).toEqual({ percent: 100, current: plan.length, done: true })
    expect(progressAt(plan, Number.POSITIVE_INFINITY)).toEqual({ percent: 100, current: plan.length, done: true })
    expect(progressAt([], 0)).toEqual({ percent: 100, current: 0, done: true })
  })
})
