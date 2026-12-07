// Blueprint 09 §9: el store de la misión en curso (localStorage propio), con guardas manuales.
import { describe, expect, it } from 'vitest'
import { createSafeStorage, type StorageLike } from '../../../../lib/storage'
import { createMemoryMissionStore, createMissionStore, parseRun, MISSION_STORAGE_VERSION } from '../store'

const memoryBacked = () => {
  const map = new Map<string, string>()
  const storage: StorageLike = {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v)
    },
    removeItem: (k) => {
      map.delete(k)
    },
  }
  return { map, storage: createSafeStorage(() => storage) }
}

describe('missionStore', () => {
  it('open → begin → answer → complete recorre las fases', () => {
    const store = createMemoryMissionStore()
    expect(store.getSnapshot()).toBeNull()
    store.open('firewall', 42)
    expect(store.getSnapshot()).toMatchObject({ id: 'firewall', phase: 'briefing', seed: 42 })
    store.begin(1000)
    expect(store.getSnapshot()).toMatchObject({ phase: 'playing', startedAt: 1000 })
    store.answer('edge', ['x'])
    expect(store.getSnapshot()?.answers.edge).toEqual(['x'])
    store.complete({ points: 100, breakdown: [], outcome: 'success' })
    expect(store.getSnapshot()).toMatchObject({ phase: 'debrief', result: { points: 100, outcome: 'success' } })
  })

  it('abandon vuelve a null', () => {
    const store = createMemoryMissionStore()
    store.open('detection', 1)
    store.abandon()
    expect(store.getSnapshot()).toBeNull()
  })

  it('getServerSnapshot es null (SSR) y notifica a los suscriptores', () => {
    const store = createMemoryMissionStore()
    expect(store.getServerSnapshot()).toBeNull()
    const seen: number[] = []
    const off = store.subscribe(() => seen.push(1))
    store.open('recovery', 2)
    off()
    store.open('firewall', 3)
    expect(seen.length).toBe(1)
  })

  it('persiste y carga lo guardado', () => {
    const { storage } = memoryBacked()
    const a = createMissionStore(storage)
    a.load()
    a.open('firewall', 7)
    a.begin(500)
    const b = createMissionStore(storage)
    b.load()
    expect(b.getSnapshot()).toMatchObject({ id: 'firewall', phase: 'playing', seed: 7, startedAt: 500 })
  })
})

describe('parseRun', () => {
  it('rechaza JSON inválido o de otra versión', () => {
    expect(parseRun('no-json{')).toBeNull()
    expect(parseRun(JSON.stringify({ v: 99, run: null }))).toBeNull()
  })

  it('acepta un run válido y normaliza answers', () => {
    const run = parseRun(
      JSON.stringify({
        v: MISSION_STORAGE_VERSION,
        run: { id: 'firewall', phase: 'playing', seed: 1, startedAt: 0, answers: { edge: ['a'] }, hintsUsed: [] },
      }),
    )
    expect(run).toMatchObject({ id: 'firewall', phase: 'playing' })
    expect(run?.answers.edge).toEqual(['a'])
  })

  it('rechaza un id de misión desconocido', () => {
    const run = parseRun(
      JSON.stringify({
        v: MISSION_STORAGE_VERSION,
        run: { id: 'nope', phase: 'playing', seed: 1, startedAt: 0, answers: {}, hintsUsed: [] },
      }),
    )
    expect(run).toBeNull()
  })

  it('silencia un storage que lanza (modo privado)', () => {
    const storage = createSafeStorage(() => {
      throw new Error('blocked')
    })
    const store = createMissionStore(storage)
    expect(() => {
      store.load()
      store.open('firewall', 1)
    }).not.toThrow()
    expect(store.getSnapshot()).toMatchObject({ id: 'firewall' })
  })
})
