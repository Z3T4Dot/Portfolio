// Dirección del hub de 2026-10-19 (sonido de la página, encendido por defecto; reemplaza a 09 G12):
// el proveedor. Encendido por defecto; la preferencia se guarda; nada de audio antes de un gesto;
// el gesto desbloquea; useHubSounds reacciona al servidor sin repetir lo guardado; useKeyClicks; los
// susurros (say, useSpeechOnce) llegan al motor aunque se pidan antes de que exista, y con StrictMode.
import { act, fireEvent, render, screen } from '@testing-library/react'
import { StrictMode, useRef } from 'react'
import { renderToString } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import type { Locale } from '../../../core/types'
import { SPEECH, type SpeechLine } from '../../speech'
import { HubProvider } from '../../state/HubProvider'
import { createMemoryHubStore, HUB_STORAGE_KEY, initReadyHub, reduceHub, serializeHub } from '../../state/store'
import type { HubAction } from '../../state/types'
import { SOUND_STORAGE_KEY, SoundProvider, useSound } from '../SoundProvider'
import { createAudioEngine, type AudioEngine } from '../synth'
import { useHubSounds } from '../useHubSounds'
import { useKeyClicks } from '../useKeyClicks'
import { useSpeechOnce } from '../useSpeechOnce'
import { asAudioContext, asSpeech, FakeAudioContext, FakeSpeech, fakeUtterance, FakeVoice } from './fake-audio'

function fakeEngine() {
  let unlocked = false
  return {
    unlock: vi.fn(() => {
      unlocked = true
      return Promise.resolve()
    }),
    isUnlocked: vi.fn(() => unlocked),
    setEnabled: vi.fn(),
    play: vi.fn(),
    setAmbient: vi.fn(),
    say: vi.fn<(line: SpeechLine, locale: Locale) => Promise<void>>(() => Promise.resolve()),
    dispose: vi.fn(),
  } satisfies AudioEngine
}

function Whisper({ id, line, locale = 'es' }: { id: string; line: SpeechLine | null; locale?: Locale }) {
  useSpeechOnce(id, line, locale)
  return null
}

function Station() {
  const { enabled, toggle } = useSound()
  return (
    <button type="button" aria-pressed={enabled} onClick={toggle}>
      {`sound ${enabled ? 'on' : 'off'}`}
    </button>
  )
}

function HubSounds() {
  useHubSounds()
  return null
}

function TerminalInput() {
  const ref = useRef<HTMLInputElement>(null)
  useKeyClicks(ref)
  return <input ref={ref} aria-label="terminal" />
}

const STRESS: HubAction = { type: 'server', action: { type: 'stress', level: 3 } }

/** Deja correr las microtareas pendientes (la línea base de useHubSounds, las promesas del motor). */
const settle = () =>
  act(async () => {
    await Promise.resolve()
  })

describe('SoundProvider', () => {
  it('encendido por defecto, sin tocar el audio antes de un gesto', () => {
    const engine = fakeEngine()
    render(
      <SoundProvider createEngine={() => engine}>
        <Station />
      </SoundProvider>,
    )
    expect(screen.getByRole('button')).toHaveTextContent('sound on')
    expect(engine.setEnabled).toHaveBeenLastCalledWith(true)
    expect(engine.unlock).not.toHaveBeenCalled()
  })

  it('en el prerender dice "encendido" sin leer el storage ni crear el motor', () => {
    localStorage.setItem(SOUND_STORAGE_KEY, 'off')
    const createEngine = vi.fn(fakeEngine)
    const html = renderToString(
      <SoundProvider createEngine={createEngine}>
        <Station />
      </SoundProvider>,
    )
    expect(html).toContain('sound on')
    expect(createEngine).not.toHaveBeenCalled()
  })

  it('el primer gesto desbloquea; después deja de escuchar', async () => {
    const engine = fakeEngine()
    render(
      <SoundProvider createEngine={() => engine}>
        <Station />
      </SoundProvider>,
    )
    fireEvent.pointerDown(document.body)
    await settle()
    expect(engine.unlock).toHaveBeenCalledTimes(1)
    fireEvent.keyDown(document.body, { key: 'a' })
    fireEvent.pointerDown(document.body)
    await settle()
    expect(engine.unlock).toHaveBeenCalledTimes(1)
  })

  it('apagar guarda "off" y el clic suena antes de apagar; prender desbloquea y guarda "on"', () => {
    const engine = fakeEngine()
    render(
      <SoundProvider createEngine={() => engine}>
        <Station />
      </SoundProvider>,
    )
    fireEvent.click(screen.getByRole('button'))
    expect(screen.getByRole('button')).toHaveTextContent('sound off')
    expect(localStorage.getItem(SOUND_STORAGE_KEY)).toBe('off')
    expect(engine.play).toHaveBeenCalledWith('toggle')
    expect(engine.setEnabled).toHaveBeenLastCalledWith(false)
    const clickOff = engine.play.mock.invocationCallOrder.at(-1) ?? 0
    const disable = engine.setEnabled.mock.invocationCallOrder.at(-1) ?? 0
    expect(clickOff).toBeLessThan(disable)

    fireEvent.click(screen.getByRole('button'))
    expect(screen.getByRole('button')).toHaveTextContent('sound on')
    expect(localStorage.getItem(SOUND_STORAGE_KEY)).toBe('on')
    expect(engine.unlock).toHaveBeenCalledTimes(1)
    expect(engine.setEnabled).toHaveBeenLastCalledWith(true)
    expect(engine.play).toHaveBeenLastCalledWith('toggle')
  })

  it('en el cliente lee "off" guardado; apagado, el gesto no desbloquea', async () => {
    localStorage.setItem(SOUND_STORAGE_KEY, 'off')
    const engine = fakeEngine()
    render(
      <SoundProvider createEngine={() => engine}>
        <Station />
      </SoundProvider>,
    )
    expect(screen.getByRole('button')).toHaveTextContent('sound off')
    expect(engine.setEnabled).toHaveBeenLastCalledWith(false)
    fireEvent.pointerDown(document.body)
    await settle()
    expect(engine.unlock).not.toHaveBeenCalled()
  })

  it('con el motor real: el AudioContext se crea recién con el gesto y se cierra al desmontar', async () => {
    const fake = new FakeAudioContext()
    const createContext = vi.fn(() => asAudioContext(fake))
    const { unmount } = render(
      <SoundProvider createEngine={() => createAudioEngine({ createContext, visibility: null })}>
        <Station />
      </SoundProvider>,
    )
    expect(createContext).not.toHaveBeenCalled()
    fireEvent.pointerDown(document.body)
    await settle()
    expect(createContext).toHaveBeenCalledTimes(1)
    expect(fake.state).toBe('running')
    expect(fake.looping).toHaveLength(1)

    fireEvent.keyDown(document.body, { key: 'a' })
    await settle()
    expect(createContext).toHaveBeenCalledTimes(1)

    unmount()
    expect(fake.state).toBe('closed')
  })
})

describe('useHubSounds', () => {
  it('el servidor se cae: error y alarma; se repara: logro y sala', async () => {
    const engine = fakeEngine()
    const store = createMemoryHubStore(initReadyHub())
    render(
      <HubProvider store={store} ticking={false}>
        <SoundProvider createEngine={() => engine}>
          <HubSounds />
        </SoundProvider>
      </HubProvider>,
    )
    await settle()
    expect(engine.setAmbient).toHaveBeenLastCalledWith('room')
    expect(engine.play).not.toHaveBeenCalled()

    act(() => {
      store.dispatch(STRESS)
    })
    expect(engine.play).not.toHaveBeenCalled()

    act(() => {
      store.dispatch(STRESS)
    })
    expect(store.getSnapshot().server.status).toBe('down')
    expect(engine.play).toHaveBeenCalledTimes(1)
    expect(engine.play).toHaveBeenLastCalledWith('error')
    expect(engine.setAmbient).toHaveBeenLastCalledWith('alarm')

    act(() => {
      store.dispatch({ type: 'server', action: { type: 'restore' } })
    })
    expect(engine.play).toHaveBeenCalledTimes(2)
    expect(engine.play).toHaveBeenLastCalledWith('success')
    expect(engine.setAmbient).toHaveBeenLastCalledWith('room')

    act(() => {
      store.dispatch({ type: 'server', action: { type: 'send', payload: 'malformed' } })
    })
    expect(engine.play).toHaveBeenLastCalledWith('error')

    act(() => {
      store.dispatch({ type: 'mission/completed', mission: 'detection', points: 120 })
    })
    expect(engine.play).toHaveBeenLastCalledWith('success')
  })

  it('no repite lo guardado al montar: servidor caído = alarma de fondo, sin error', async () => {
    const down = reduceHub(reduceHub(initReadyHub(), STRESS), STRESS)
    expect(down.server.status).toBe('down')
    localStorage.setItem(HUB_STORAGE_KEY, serializeHub({ ...down, os: { installed: true, user: 'ana' } }))
    const engine = fakeEngine()
    render(
      <HubProvider ticking={false}>
        <SoundProvider createEngine={() => engine}>
          <HubSounds />
        </SoundProvider>
      </HubProvider>,
    )
    await settle()
    expect(engine.play).not.toHaveBeenCalled()
    expect(engine.setAmbient).toHaveBeenLastCalledWith('alarm')
  })
})

describe('useKeyClicks', () => {
  it('cada tecla suena; la auto-repetición y los modificadores solos, no', () => {
    const engine = fakeEngine()
    render(
      <SoundProvider createEngine={() => engine}>
        <TerminalInput />
      </SoundProvider>,
    )
    const input = screen.getByRole('textbox', { name: 'terminal' })
    fireEvent.keyDown(input, { key: 'a' })
    fireEvent.keyDown(input, { key: 'a', repeat: true })
    fireEvent.keyDown(input, { key: 'Shift' })
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(engine.play.mock.calls).toEqual([['key'], ['key']])
  })

  it('sin SoundProvider no hace nada (y useSound es silencio)', () => {
    render(
      <>
        <TerminalInput />
        <Station />
      </>,
    )
    expect(screen.getByRole('button')).toHaveTextContent('sound off')
    expect(() => {
      fireEvent.keyDown(screen.getByRole('textbox', { name: 'terminal' }), { key: 'a' })
      fireEvent.click(screen.getByRole('button'))
    }).not.toThrow()
  })
})

describe('susurros', () => {
  it('useSpeechOnce: lo pedido antes de que exista el motor llega; una vez por id', async () => {
    const engine = fakeEngine()
    const { rerender } = render(
      <SoundProvider createEngine={() => engine}>
        <Whisper id="arrive" line="pc-os" />
        <Whisper id="pc" line={null} />
      </SoundProvider>,
    )
    await settle()
    expect(engine.say.mock.calls).toEqual([['pc-os', 'es']])

    rerender(
      <SoundProvider createEngine={() => engine}>
        <Whisper id="arrive" line="wifi" />
        <Whisper id="pc" line="pc-os" locale="en" />
      </SoundProvider>,
    )
    await settle()
    expect(engine.say.mock.calls).toEqual([
      ['pc-os', 'es'],
      ['pc-os', 'en'],
    ])
  })

  it('con StrictMode (desarrollo) la línea no se pierde: la dice el motor que queda vivo', async () => {
    const engines: Array<ReturnType<typeof fakeEngine>> = []
    render(
      <StrictMode>
        <SoundProvider
          createEngine={() => {
            const engine = fakeEngine()
            engines.push(engine)
            return engine
          }}
        >
          <Whisper id="arrive" line="pc-os" />
        </SoundProvider>
      </StrictMode>,
    )
    await settle()
    expect(engines.length).toBeGreaterThanOrEqual(2)
    const alive = engines.at(-1)
    expect(alive?.dispose).not.toHaveBeenCalled()
    expect(alive?.say).toHaveBeenCalledWith('pc-os', 'es')
  })

  it('con el motor real y sin clips: la línea espera al primer gesto y la dice la voz del sistema', async () => {
    const fake = new FakeAudioContext()
    const speech = new FakeSpeech([new FakeVoice('es-ES')])
    const createEngine = () =>
      createAudioEngine({
        createContext: () => asAudioContext(fake),
        speech: asSpeech(speech),
        createUtterance: fakeUtterance,
        loadClip: null,
        visibility: null,
      })
    render(
      <SoundProvider createEngine={createEngine}>
        <Whisper id="arrive" line="pc-os" />
      </SoundProvider>,
    )
    await settle()
    expect(speech.spoken).toHaveLength(0)

    fireEvent.pointerDown(document.body)
    await settle()
    expect(speech.spoken.at(-1)?.text).toBe(SPEECH['pc-os'].es)
    expect(speech.spoken.at(-1)?.volume).toBe(0.45)
  })

  it('con el motor real y su clip: el gesto desbloquea y suena el clip de la línea, no la voz del sistema', async () => {
    const fake = new FakeAudioContext()
    const speech = new FakeSpeech([new FakeVoice('es-ES')])
    const loadClip = vi.fn((url: string) => Promise.resolve(new ArrayBuffer(url.length * 100)))
    const createEngine = () =>
      createAudioEngine({
        createContext: () => asAudioContext(fake),
        speech: asSpeech(speech),
        createUtterance: fakeUtterance,
        loadClip,
        visibility: null,
      })
    render(
      <SoundProvider createEngine={createEngine}>
        <Whisper id="arrive" line="pc-os" />
      </SoundProvider>,
    )
    await settle()
    expect(fake.clips).toHaveLength(0)

    fireEvent.pointerDown(document.body)
    await act(async () => {
      for (let i = 0; i < 20; i++) await Promise.resolve()
    })
    expect(loadClip).toHaveBeenCalledTimes(1)
    expect(loadClip.mock.calls[0]?.[0]).toMatch(/^\/voice\/pc-os\.es\.[0-9a-f]{10}\.mp3$/)
    expect(fake.clips).toHaveLength(1)
    expect(speech.spoken).toHaveLength(0)
  })
})
