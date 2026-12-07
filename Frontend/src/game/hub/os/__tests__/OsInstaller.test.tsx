// Blueprint 09 §15.2 (componentes) aplicado al instalador del SO del hub: recorrido completo con el
// teclado (Enter avanza, el foco va al título de cada paso), validación del usuario con el error
// enlazado, "Saltar", el nombre que recibe onInstalled, movimiento reducido sin temporizadores,
// "Volver a la sala", Escape sin diálogos, la etiqueta "Simulado" (§1.4) y el idioma del SO (solo su voz).
// Ronda 5 (contrato §1): el paso de red muestra wlan0 sin conexión y solo deja "Conectar más tarde".
import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Locale } from '../../../core/types'
import { OsInstaller } from '../OsInstaller'

const media =
  (reduce: boolean) =>
  (query: string): MediaQueryList => ({
    matches: reduce && query.includes('prefers-reduced-motion: reduce'),
    media: query,
    onchange: null,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    addListener: () => undefined,
    removeListener: () => undefined,
    dispatchEvent: () => false,
  })

const TITLES = {
  boot: 'Arranque del sistema',
  welcome: 'Te damos la bienvenida a OpsOS 1.0',
  disk: 'Elige dónde instalar',
  network: 'Conexión de red',
  user: 'Crea tu usuario',
  install: 'Instalando OpsOS 1.0',
  done: 'OpsOS 1.0 está listo',
} as const

const heading = (name: string) => screen.getByRole('heading', { level: 2, name })
const button = (name: string | RegExp) => screen.getByRole('button', { name })

const setup = (locale: Locale = 'es', options: { fakeTimers?: boolean } = {}) => {
  // shouldAdvanceTime: el asyncWrapper de Testing Library espera un setTimeout(0) que con los relojes
  // falsos de Vitest solo corre si el reloj avanza solo.
  if (options.fakeTimers) vi.useFakeTimers({ shouldAdvanceTime: true })
  const onInstalled = vi.fn<(user: string) => void>()
  const onCancel = vi.fn<() => void>()
  render(<OsInstaller locale={locale} onInstalled={onInstalled} onCancel={onCancel} />)
  const user = options.fakeTimers ? userEvent.setup({ advanceTimers: vi.advanceTimersByTime }) : userEvent.setup()
  return { onInstalled, onCancel, user }
}

/** Del arranque al paso del usuario, con clics. */
async function toUserStep(user: ReturnType<typeof userEvent.setup>) {
  await user.click(button('Instalar'))
  await user.click(button('Siguiente'))
  await user.click(button('Siguiente'))
  await user.click(button('Siguiente'))
  expect(heading(TITLES.user)).toHaveFocus()
}

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('OsInstaller', () => {
  it('se recorre entero con el teclado: Enter avanza y el foco va al título de cada paso', async () => {
    const { onInstalled, user } = setup('es', { fakeTimers: true })

    // 1. Arranque: el título tiene el foco; la primera tecla salta la escritura, Enter instala.
    expect(heading(TITLES.boot)).toHaveFocus()
    expect(screen.queryByText('Pulsa Enter para instalar')).not.toBeInTheDocument()
    await user.keyboard('{Enter}')
    // Texto de sistema en inglés dentro de una página en español (G11), marcado con lang.
    expect(screen.getByText('OpsBIOS v1.0 · simulated hardware').closest('[lang]')).toHaveAttribute('lang', 'en')
    expect(screen.getByText('Boot from install media…')).toBeInTheDocument()
    expect(screen.getByText('Pulsa Enter para instalar')).toBeInTheDocument()
    expect(heading(TITLES.boot)).toHaveFocus()
    await user.keyboard('{Enter}')

    // 2. Idioma: el del sitio viene elegido; Enter sobre un radio también avanza.
    expect(heading(TITLES.welcome)).toHaveFocus()
    const spanish = screen.getByRole('radio', { name: 'Español' })
    expect(spanish).toBeChecked()
    expect(screen.getByRole('combobox', { name: 'Distribución del teclado' })).toHaveValue('latam')
    await user.tab()
    expect(spanish).toHaveFocus()
    await user.keyboard('{Enter}')

    // 3. Disco: todo el disco y cifrado por defecto.
    expect(heading(TITLES.disk)).toHaveFocus()
    expect(screen.getByRole('radio', { name: 'Usar todo el disco' })).toBeChecked()
    expect(screen.getByRole('switch', { name: 'Cifrar el disco' })).toBeChecked()
    expect(screen.getByRole('switch', { name: 'Cifrar el disco' })).toHaveAccessibleDescription(
      'Si alguien se lleva el disco, sin tu clave no puede leer nada.',
    )
    const legend = screen.getByRole('list', { name: 'Disco 0 · 128 GB (simulado)' })
    expect(
      within(legend)
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual(['Sistema · 32 GB · cifrado', 'Datos · 96 GB · cifrado'])
    await user.keyboard('{Enter}')

    // 4. Red: el PC instala sin red. Detecta wlan0 sin conexión ni IP; la única opción es conectar más
    // tarde (la de cable está desactivada y dice por qué). Ni clave, ni IP, ni servidor.
    expect(heading(TITLES.network)).toHaveFocus()
    expect(screen.getByText('wlan0')).toBeInTheDocument()
    expect(screen.getByText(/^Sin conexión/, { selector: 'dd' })).toHaveTextContent('Sin conexión (DOWN · NO-CARRIER)')
    expect(screen.getByText('Ninguna: la da el router cuando te conectas')).toBeInTheDocument()
    expect(screen.getByText('casa-lab, vecino-5G')).toBeInTheDocument()
    const later = screen.getByRole('radio', { name: 'Conectar más tarde' })
    expect(later).toBeChecked()
    expect(later).toBeEnabled()
    expect(later).toHaveAccessibleDescription(/podrás conectarte al wifi desde el escritorio/)
    const wired = screen.getByRole('radio', { name: 'Red con cable' })
    expect(wired).toBeDisabled()
    expect(wired).toHaveAccessibleDescription('No disponible: este PC no tiene puerto de red con cable.')
    const step = screen.getByRole('form', { name: TITLES.network })
    expect(within(step).queryByLabelText(/clave|contraseña/i)).not.toBeInTheDocument()
    expect(step.textContent).not.toMatch(/\d+\.\d+\.\d+\.\d+|servidor|srv-01/)
    await user.keyboard('{Enter}')

    // 5. Usuario: Enter en el campo instala.
    expect(heading(TITLES.user)).toHaveFocus()
    await user.tab()
    const input = screen.getByRole('textbox', { name: 'Nombre del operador' })
    expect(input).toHaveFocus()
    expect(input).toHaveValue('operator')
    await user.keyboard('{Enter}')

    // 6. Instalación en tiempo real: avanza, termina y se anuncia.
    expect(heading(TITLES.install)).toHaveFocus()
    const bar = screen.getByRole('progressbar', { name: 'Progreso de la instalación' })
    const status = screen.getByRole('status')
    expect(Number(bar.getAttribute('aria-valuenow'))).toBeLessThan(10)
    expect(status).toHaveTextContent('')
    act(() => {
      vi.advanceTimersByTime(3000)
    })
    const midway = Number(bar.getAttribute('aria-valuenow'))
    expect(midway).toBeGreaterThan(0)
    expect(midway).toBeLessThan(100)
    expect(screen.getByText('Copiando archivos del sistema')).toBeInTheDocument()
    act(() => {
      vi.advanceTimersByTime(5000)
    })
    expect(bar).toHaveAttribute('aria-valuenow', '100')
    expect(status).toHaveTextContent('Instalación completa. Pulsa «Continuar».')
    expect(screen.getByText('Creando el usuario operator')).toBeInTheDocument()
    expect(screen.getByText('Configurando wlan0: sin conexión por ahora')).toBeInTheDocument()
    const log = screen.getByRole('list', { name: 'Registro de la instalación' })
    expect(log.textContent).not.toMatch(/\d+\.\d+\.\d+\.\d+|servidor/)
    expect(button('Continuar')).toBeInTheDocument()
    await user.keyboard('{Enter}')

    // 7. Listo: Enter reinicia. El resumen dice que la red queda sin conexión.
    expect(heading(TITLES.done)).toHaveFocus()
    expect(
      screen.getByText('Todo listo, operator. Al entrar, conéctate al wifi desde el escritorio.'),
    ).toBeInTheDocument()
    expect(screen.getByText('wlan0, sin conexión (conéctate al wifi desde el escritorio)')).toBeInTheDocument()
    expect(onInstalled).not.toHaveBeenCalled()
    await user.keyboard('{Enter}')
    expect(onInstalled).toHaveBeenCalledTimes(1)
    expect(onInstalled).toHaveBeenCalledWith('operator')
  })

  it('valida el usuario: error visible, enlazado con aria-describedby, y el foco vuelve al campo', async () => {
    const { user } = setup()
    await toUserStep(user)
    const input = screen.getByRole('textbox', { name: 'Nombre del operador' })
    expect(input).not.toHaveAttribute('aria-invalid')
    expect(input).toHaveAccessibleDescription(/^De 3 a 16 caracteres/)

    await user.clear(input)
    await user.type(input, 'ab{Enter}')
    expect(heading(TITLES.user)).toBeInTheDocument()
    expect(input).toHaveFocus()
    expect(input).toHaveAttribute('aria-invalid', 'true')
    expect(input).toHaveAccessibleDescription(/^Muy corto: usa al menos 3 caracteres\./)

    // Después del primer intento, el error sigue lo que se escribe.
    await user.type(input, 'c é')
    expect(input).toHaveAccessibleDescription(/^Hay caracteres que no se admiten: «espacio», «é»\./)
    await user.clear(input)
    expect(input).toHaveAccessibleDescription(/^Escribe un nombre\./)
    await user.type(input, 'a'.repeat(17))
    expect(input).toHaveAccessibleDescription(/^Muy largo: usa como mucho 16 caracteres\./)
    await user.clear(input)
    await user.type(input, 'nova_7')
    expect(input).not.toHaveAttribute('aria-invalid')
    expect(screen.queryByText(/Muy largo/)).not.toBeInTheDocument()
    expect(screen.getByText('nova_7@ops-pc:~$')).toBeInTheDocument()
  })

  it('"Saltar" termina la instalación ya; el mismo botón pasa a "Continuar" y conserva el foco', async () => {
    const { user } = setup()
    await toUserStep(user)
    await user.click(button('Instalar'))
    const bar = screen.getByRole('progressbar', { name: 'Progreso de la instalación' })
    expect(Number(bar.getAttribute('aria-valuenow'))).toBeLessThan(100)

    const skip = button('Saltar')
    await user.click(skip)
    expect(bar).toHaveAttribute('aria-valuenow', '100')
    expect(screen.getByRole('status')).toHaveTextContent('Instalación completa')
    expect(skip).toHaveAccessibleName('Continuar')
    expect(skip).toHaveFocus()
    expect(screen.getByText('Limpiando archivos temporales')).toBeInTheDocument()

    await user.click(skip)
    expect(heading(TITLES.done)).toHaveFocus()
  })

  it('informa el avance a la sala: null antes de instalar, 0–1 durante, 1 al terminar y null al cerrarse', async () => {
    const onProgress = vi.fn<(progress: number | null) => void>()
    const user = userEvent.setup()
    const { unmount } = render(
      <OsInstaller locale="es" onInstalled={vi.fn()} onCancel={vi.fn()} onProgress={onProgress} />,
    )
    expect(onProgress).toHaveBeenLastCalledWith(null)
    await toUserStep(user)
    await user.click(button('Instalar'))
    const during = onProgress.mock.calls.at(-1)?.[0]
    expect(typeof during).toBe('number')
    expect(during).toBeLessThan(1)
    await user.click(button('Saltar'))
    expect(onProgress).toHaveBeenLastCalledWith(1)
    unmount()
    expect(onProgress).toHaveBeenLastCalledWith(null)
  })

  it('onInstalled recibe el nombre elegido (sin los espacios de los extremos)', async () => {
    const { onInstalled, user } = setup()
    await toUserStep(user)
    const input = screen.getByRole('textbox', { name: 'Nombre del operador' })
    await user.clear(input)
    await user.type(input, '  nova_7 {Enter}')
    await user.click(button('Saltar'))
    await user.click(button('Continuar'))
    expect(
      screen.getByText('Todo listo, nova_7. Al entrar, conéctate al wifi desde el escritorio.'),
    ).toBeInTheDocument()
    await user.click(button('Reiniciar'))
    expect(onInstalled).toHaveBeenCalledWith('nova_7')
  })

  it('con movimiento reducido no hay escritura ni espera: todo termina sin avanzar temporizadores', async () => {
    vi.stubGlobal('matchMedia', media(true))
    const { user } = setup('es', { fakeTimers: true })
    expect(screen.getByText('Boot from install media…')).toBeInTheDocument()
    expect(screen.getByText('Pulsa Enter para instalar')).toBeInTheDocument()

    await toUserStep(user)
    await user.click(button('Instalar'))
    expect(heading(TITLES.install)).toHaveFocus()
    expect(screen.getByRole('progressbar', { name: 'Progreso de la instalación' })).toHaveAttribute(
      'aria-valuenow',
      '100',
    )
    // Ningún intervalo vivo: ni escritura del arranque ni progreso de la instalación.
    expect(vi.getTimerCount()).toBe(0)
    expect(screen.getByRole('status')).toHaveTextContent('Instalación completa')
    expect(screen.getByText('Limpiando archivos temporales')).toBeInTheDocument()
    await user.click(button('Continuar'))
    expect(heading(TITLES.done)).toHaveFocus()
  })

  it('"Volver a la sala" llama a onCancel; Escape no abre diálogos ni sale', async () => {
    const { onCancel, user } = setup()
    await user.click(button('Instalar'))
    await user.keyboard('{Escape}')
    expect(onCancel).not.toHaveBeenCalled()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(heading(TITLES.welcome)).toBeInTheDocument()

    await user.click(button('Volver a la sala'))
    expect(onCancel).toHaveBeenCalledTimes(1)
  })

  it('"Atrás" vuelve al paso anterior con el foco en su título y conserva lo elegido', async () => {
    const { user } = setup()
    await user.click(button('Instalar'))
    await user.click(screen.getByRole('radio', { name: 'English' }))
    await user.click(button('Siguiente'))
    expect(heading(TITLES.disk)).toHaveFocus()
    await user.click(button('Atrás'))
    expect(heading(TITLES.welcome)).toHaveFocus()
    expect(screen.getByRole('radio', { name: 'English' })).toBeChecked()
  })

  it('el idioma de OpsOS solo cambia su voz (con lang); la interfaz sigue en el idioma de la página', async () => {
    const { user } = setup()
    await user.click(button('Instalar'))
    await user.click(screen.getByRole('radio', { name: 'English' }))
    expect(screen.getByText("Hi. I'm OpsOS and I'll get this PC ready.")).toHaveAttribute('lang', 'en')
    await user.click(button('Siguiente'))

    // Sin cifrado y con 32 GB libres: la leyenda y el plan cambian.
    await user.click(screen.getByRole('switch', { name: 'Cifrar el disco' }))
    await user.click(screen.getByRole('radio', { name: 'Dejar 32 GB libres' }))
    const legend = screen.getByRole('list', { name: 'Disco 0 · 128 GB (simulado)' })
    expect(
      within(legend)
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual(['Sistema · 32 GB', 'Datos · 64 GB', 'Libre · 32 GB'])
    await user.click(button('Siguiente'))
    await user.click(button('Siguiente'))
    await user.click(button('Instalar'))
    await user.click(button('Saltar'))

    expect(heading(TITLES.install)).toBeInTheDocument()
    const log = screen.getByRole('list', { name: 'Registro de la instalación' })
    expect(within(log).getByText('Copying system files')).toHaveAttribute('lang', 'en')
    expect(within(log).queryByText('Encrypting the disk')).not.toBeInTheDocument()

    await user.click(button('Continuar'))
    expect(screen.getByText('All set, operator. Once in, join the wifi from the desktop.')).toHaveAttribute(
      'lang',
      'en',
    )
    expect(screen.getByText('128 GB, sin cifrar')).toBeInTheDocument()
  })

  it('muestra la etiqueta "Simulado", el paso actual y el idioma de la página en inglés', async () => {
    vi.stubGlobal('matchMedia', media(true))
    const { user } = setup('en')
    expect(screen.getByRole('region', { name: 'OpsOS 1.0 installer' })).toBeInTheDocument()
    expect(screen.getByText(/^Simulated/)).toHaveTextContent('Simulated: nothing is installed on your computer')
    expect(screen.getByText('Step 1 of 7')).toBeInTheDocument()
    expect(screen.getByText('Boot', { selector: '[aria-current="step"] *' })).toBeInTheDocument()
    expect(screen.getByText('OpsBIOS v1.0 · simulated hardware').closest('[lang]')).toBeNull()

    await user.click(button('Install'))
    expect(heading('Welcome to OpsOS 1.0')).toHaveFocus()
    expect(screen.getByRole('radio', { name: 'English' })).toBeChecked()
    expect(screen.getByRole('combobox', { name: 'Keyboard layout' })).toHaveValue('us')
    expect(button('Back to the room')).toBeInTheDocument()
    expect(screen.getByText('Step 2 of 7')).toBeInTheDocument()
  })
})
