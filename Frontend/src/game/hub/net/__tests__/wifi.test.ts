// Dirección del hub de 2026-10-19 y Blueprint 09 §2 G5 (RNG con semilla), §1.4 regla 4, §15.1 (sin
// DOM): el wifi de la casa. La clave es memorable, solo ASCII y la misma para la misma semilla; la
// comparación es exacta; lo guardado se valida; y ningún texto de la app lleva la clave.
import { describe, expect, it } from 'vitest'
import { wifiCopy } from '../copy'
import { createWifi, NETWORKS, passwordMatches, PASSWORD_PATTERN, PC_IP, randomSeed, toWifi, WIFI_SSID } from '../wifi'

describe('wifi: clave', () => {
  it('dos palabras cortas y cuatro dígitos, solo ASCII, y la misma para la misma semilla', () => {
    const seen = new Set<string>()
    for (let seed = 0; seed < 200; seed++) {
      const { password, ssid, connected, failures } = createWifi(seed)
      expect(password).toMatch(PASSWORD_PATTERN)
      expect(password).toMatch(/^[\x20-\x7e]+$/)
      expect(password.length).toBeLessThanOrEqual(20)
      expect({ ssid, connected, failures }).toEqual({ ssid: WIFI_SSID, connected: false, failures: 0 })
      seen.add(password)
    }
    // Varía con la semilla (no siempre la misma clave).
    expect(seen.size).toBeGreaterThan(150)
    expect(createWifi(4721)).toEqual(createWifi(4721))
  })

  it('randomSeed da un entero de 32 bits (crypto.getRandomValues)', () => {
    const seed = randomSeed()
    expect(Number.isInteger(seed)).toBe(true)
    expect(seed | 0).toBe(seed)
  })

  it('passwordMatches: exacta, sin los espacios de los bordes; sin clave todavía, nada coincide', () => {
    const wifi = createWifi(7)
    expect(passwordMatches(wifi, wifi.password)).toBe(true)
    expect(passwordMatches(wifi, `  ${wifi.password}\t`)).toBe(true)
    expect(passwordMatches(wifi, wifi.password.toUpperCase())).toBe(false)
    expect(passwordMatches(wifi, wifi.password.slice(1))).toBe(false)
    expect(passwordMatches(undefined, wifi.password)).toBe(false)
    expect(passwordMatches({ ...wifi, password: '' }, '')).toBe(false)
  })

  it('toWifi: copia limpia de uno válido, o null', () => {
    const wifi = createWifi(7)
    expect(toWifi({ ...wifi, extra: 1 })).toEqual(wifi)
    for (const bad of [
      null,
      'casa-lab',
      { ...wifi, ssid: '' },
      { ...wifi, ssid: 'x'.repeat(40) },
      { ...wifi, password: 'abc' },
      { ...wifi, password: 'Noche-Rack-4721' },
      { ...wifi, connected: 'yes' },
      { ...wifi, failures: 1.5 },
    ]) {
      expect(toWifi(bad), JSON.stringify(bad)).toBeNull()
    }
  })
})

describe('wifi: redes y textos', () => {
  it('la red de la casa y dos vecinas de ambientación (sin entrada)', () => {
    expect(NETWORKS.map((network) => [network.ssid, network.kind])).toEqual([
      ['casa-lab', 'home'],
      ['vecino-5G', 'locked'],
      ['cafe-invitados', 'out-of-range'],
    ])
    expect(PC_IP).toMatch(/^10\.0\.9\.\d+$/)
  })

  it('cada texto existe en ambos idiomas y ninguno lleva una clave', () => {
    for (const [key, text] of Object.entries(wifiCopy)) {
      expect(text.es.trim(), key).not.toBe('')
      expect(text.en.trim(), key).not.toBe('')
      expect(`${text.es} ${text.en}`, key).not.toMatch(/[a-z]+-[a-z]+-\d{4}/)
    }
  })
})
