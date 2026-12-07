// Setup del proyecto `dom` de Vitest: matchers de jest-dom (toBeInTheDocument, toHaveAttribute…)
// y limpieza del DOM entre tests (sin `globals`, Testing Library no la registra sola).
import '@testing-library/jest-dom/vitest'
import { cleanup, configure } from '@testing-library/react'
import { afterEach } from 'vitest'
// Cyber Ops (ronda 5): el motor pesado de srv-01 se inyecta en el store (no se importa estático, para no
// cargarlo en el chunk principal de la ruta). En producción lo registra el HubProvider; aquí lo
// registramos de una vez para que las vistas del hub procesen las acciones `sim` en los tests.
import { reduceSim } from '../src/game/hub/server/sim/engine'
import { setSimReducer } from '../src/game/hub/state/store'

setSimReducer(reduceSim)

// findBy*/waitFor esperan 1 s por defecto; bajo carga (suite en paralelo) un render diferido puede tardar
// más sin estar roto. Solo alarga la espera máxima: un test que pasa no tarda más.
configure({ asyncUtilTimeout: 4000 })

// jsdom no implementa matchMedia. Por defecto el "sistema" está en tema claro y nunca cambia; un test
// que necesite otro valor lo reemplaza con vi.stubGlobal.
window.matchMedia = (query: string): MediaQueryList => ({
  matches: false,
  media: query,
  onchange: null,
  addEventListener: () => undefined,
  removeEventListener: () => undefined,
  addListener: () => undefined,
  removeListener: () => undefined,
  dispatchEvent: () => false,
})

afterEach(() => {
  cleanup()
  document.documentElement.removeAttribute('data-theme')
  localStorage.clear()
})
