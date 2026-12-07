// Dirección del hub de 2026-10-19 ("el rack de servidor tiene una instalación diferente a la del
// computador, y la pantalla debe mostrar el cambio que se está haciendo") y Blueprint 09 §2 G1: el plan
// de la instalación de srv-01. TS puro, sin React, reloj ni azar: el tiempo entra como milisegundos que
// le pasa quien mueve el reloj (HubProvider), y lo que sale son acciones del hub.
// - Diez pasos fijos que suman SETUP_TOTAL_MS (~40 s reales). El texto de cada paso es salida del
//   sistema ficticio, en inglés en ambos idiomas (G11), y depende del perfil elegido: si se instala con
//   RAID 1, la pantalla dice RAID 1; sin firewall, lo dice. Nada genérico.
// - Red del laboratorio (09 §1.4 regla 4: RFC 1918 y dominios .test): srv-01 en 10.0.9.10/24, puerta
//   de enlace 10.0.9.1, dominio lab.test.
import type { HubAction, ServerProfile, ServerSetup } from '../../state/types'
import { SERVER_GATEWAY, SERVER_HOST, SERVER_IP, SERVER_PREFIX } from '../engine'

/** Duración total de la instalación (tiempo real, con la pestaña visible). */
export const SETUP_TOTAL_MS = 40_000

export const HOSTNAME_DEFAULT = SERVER_HOST
/** Corto a propósito: cabe en la pantalla del portátil y en el registro. */
export const HOSTNAME_MAX = 15
export const LAB_DOMAIN = 'lab.test'

export const ROLES: ReadonlyArray<ServerProfile['role']> = ['all-in-one', 'web', 'api']
export const RAIDS: ReadonlyArray<ServerProfile['raid']> = ['raid1', 'none']

/** Lo recomendado: todo en una máquina, RAID 1, solo llaves SSH y firewall que niega por defecto. */
export const DEFAULT_PROFILE: ServerProfile = {
  hostname: HOSTNAME_DEFAULT,
  role: 'all-in-one',
  raid: 'raid1',
  sshKeys: true,
  firewall: true,
}

export type HostnameError = 'empty' | 'long' | 'chars' | 'edge'

export type HostnameCheck =
  { readonly ok: true; readonly hostname: string } | { readonly ok: false; readonly error: HostnameError }

/**
 * Nombre de host (RFC 1123, más estricto): minúsculas, números y guiones, empieza con una letra, no
 * termina en guion, hasta HOSTNAME_MAX. Se recorta y se pasa a minúsculas antes de validar.
 */
export function checkHostname(raw: string): HostnameCheck {
  const hostname = raw.trim().toLowerCase()
  if (hostname === '') return { ok: false, error: 'empty' }
  if (hostname.length > HOSTNAME_MAX) return { ok: false, error: 'long' }
  if (!/^[a-z0-9-]+$/.test(hostname)) return { ok: false, error: 'chars' }
  if (!/^[a-z]/.test(hostname) || hostname.endsWith('-')) return { ok: false, error: 'edge' }
  return { ok: true, hostname }
}

/** Un perfil válido, copiado limpio (sin claves de más y con el nombre normalizado), o null. */
export function toProfile(value: unknown): ServerProfile | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null
  const { hostname, role, raid, sshKeys, firewall } = value as Record<string, unknown>
  if (typeof hostname !== 'string' || typeof sshKeys !== 'boolean' || typeof firewall !== 'boolean') return null
  const name = checkHostname(hostname)
  const roleId = ROLES.find((id) => id === role)
  const raidId = RAIDS.find((id) => id === raid)
  if (!name.ok || !roleId || !raidId) return null
  return { hostname: name.hostname, role: roleId, raid: raidId, sshKeys, firewall }
}

export type SetupStepId =
  'hardware' | 'partition' | 'base' | 'network' | 'hostname' | 'ssh' | 'firewall' | 'services' | 'backups' | 'selftest'

export interface SetupStep {
  readonly id: SetupStepId
  /** Lo que imprime el instalador (sistema, en inglés). Es también el `step` que guarda el hub. */
  readonly text: string
  readonly ms: number
}

/** Los pasos de la instalación con ESTE perfil, en orden. Suman SETUP_TOTAL_MS. */
export function setupPlan(profile: ServerProfile): readonly SetupStep[] {
  const step = (id: SetupStepId, ms: number, text: string): SetupStep => ({ id, text, ms })
  return [
    step('hardware', 2400, 'detecting hardware: 2 disks (sda, sdb), 16 GiB RAM, nic0'),
    step(
      'partition',
      4000,
      profile.raid === 'raid1' ? 'partitioning RAID 1: mirroring sda + sdb' : 'partitioning sda: single disk, no RAID',
    ),
    step('base', 9200, 'installing base system'),
    step('network', 3200, `configuring network ${SERVER_IP}/${String(SERVER_PREFIX)} via ${SERVER_GATEWAY}`),
    step('hostname', 1600, `setting hostname ${profile.hostname}.${LAB_DOMAIN}`),
    step(
      'ssh',
      2800,
      profile.sshKeys ? 'hardening ssh: keys only, password login off' : 'configuring ssh: password login on',
    ),
    step(
      'firewall',
      2800,
      profile.firewall
        ? 'enabling firewall: deny by default, allow 22, 80, 443'
        : 'skipping firewall: every port left open',
    ),
    step('services', 8000, `installing services: web, api, db, cache (role ${profile.role})`),
    step('backups', 2800, 'creating backups schedule: nightly at 03:00, keep 7'),
    step('selftest', 3200, 'running self-test: disks, network, services'),
  ]
}

/** ¿`text` es un paso del plan de este perfil? (para validar lo que llega al store). */
export const isPlanStep = (profile: ServerProfile, text: string): boolean =>
  setupPlan(profile).some((step) => step.text === text)

const clamp01 = (value: number): number => Math.min(1, Math.max(0, value))

/** Milisegundos ya instalados según el avance guardado (entero: sin errores de coma flotante). */
export const setupElapsed = (progress: number): number => Math.round(clamp01(progress) * SETUP_TOTAL_MS)

/** Índice del paso que corre a los `elapsed` ms (el último si ya pasó el total). */
export function stepIndexAt(plan: readonly SetupStep[], elapsed: number): number {
  let end = 0
  for (const [i, step] of plan.entries()) {
    end += step.ms
    if (elapsed < end) return i
  }
  return plan.length - 1
}

/**
 * La acción que avanza `ms` la instalación en curso: setup-progress con el avance y el paso de ese
 * momento, o setup-done al completar el total. null si no hay nada instalándose.
 */
export function advanceSetup(setup: ServerSetup | undefined, ms: number): HubAction | null {
  if (setup?.phase !== 'installing' || setup.profile === null) return null
  const elapsed = setupElapsed(setup.progress) + Math.max(0, Math.round(ms))
  if (elapsed >= SETUP_TOTAL_MS) return { type: 'server/setup-done' }
  const plan = setupPlan(setup.profile)
  const step = plan[stepIndexAt(plan, elapsed)]
  return step ? { type: 'server/setup-progress', progress: elapsed / SETUP_TOTAL_MS, step: step.text } : null
}

/** Lo que muestran las pantallas (el portátil, la app Servidor, la sala): siempre los mismos datos. */
export interface SetupView {
  readonly phase: ServerSetup['phase']
  readonly hostname: string
  /** 0–100, entero; 100 solo al terminar. */
  readonly percent: number
  /** El paso en curso (null sin instalación en curso). */
  readonly current: SetupStep | null
  /** Número del paso en curso, desde 1 (0 si no hay uno). */
  readonly number: number
  readonly total: number
  /** Pasos ya terminados, en orden. */
  readonly done: readonly SetupStep[]
}

export function setupView(setup: ServerSetup): SetupView {
  const profile = setup.profile ?? DEFAULT_PROFILE
  const plan = setupPlan(profile)
  const base = { phase: setup.phase, hostname: profile.hostname, total: plan.length }
  switch (setup.phase) {
    case 'none':
      return { ...base, percent: 0, current: null, number: 0, done: [] }
    case 'ready':
      return { ...base, percent: 100, current: null, number: 0, done: plan }
    case 'installing': {
      const named = plan.findIndex((step) => step.text === setup.step)
      const index = named === -1 ? stepIndexAt(plan, setupElapsed(setup.progress)) : named
      return {
        ...base,
        percent: Math.min(99, Math.floor(clamp01(setup.progress) * 100)),
        current: plan[index] ?? null,
        number: index + 1,
        done: plan.slice(0, index),
      }
    }
  }
}
