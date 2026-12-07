// Instantáneas del servidor propio (srv-01) para las pruebas de las apps: sano por defecto.
import type { ServerSnapshot, ServerStatus } from '../../state/types'

const SERVICES = ['web', 'api', 'db', 'cache'] as const

export function serverSnapshot(overrides: Partial<ServerSnapshot> = {}): ServerSnapshot {
  return {
    status: 'ok',
    health: 100,
    load: 12,
    services: SERVICES.map((id) => ({ id, up: true })),
    version: 'v1.4.2',
    events: [],
    crashes: 0,
    ...overrides,
  }
}

/** Un servidor en `status`, con los servicios y la salud que corresponden. */
export function serverIn(status: ServerStatus, overrides: Partial<ServerSnapshot> = {}): ServerSnapshot {
  switch (status) {
    case 'ok':
      return serverSnapshot(overrides)
    case 'degraded':
      return serverSnapshot({
        status,
        health: 55,
        load: 88,
        services: SERVICES.map((id) => ({ id, up: id !== 'api' })),
        ...overrides,
      })
    case 'down':
      return serverSnapshot({
        status,
        health: 0,
        load: 0,
        services: SERVICES.map((id) => ({ id, up: false })),
        crashes: 1,
        ...overrides,
      })
  }
}
