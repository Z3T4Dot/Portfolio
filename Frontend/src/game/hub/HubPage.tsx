// Blueprint 09 §3.3 (hub: introducción, misiones, datos simulados, salidas a lo real) y dirección del hub
// de 2026-10-19: una sala de noche en 3D por la que se camina, con el PJ tecleando frente a tres
// pantallas. El PC y el escritorio llevan al Desktop, que la primera vez empieza instalando el sistema
// operativo; el rack es el servidor propio del jugador, con su propia instalación desde el portátil de
// consola, conectado al PC y que se puede dañar (las misiones se bloquean y cuesta puntos); el tablero
// muestra las nueve misiones por color, lo que falta para jugar y la clave del wifi; la ventana muestra
// la noche y mensajes; la estación de sonido enciende y apaga el sonido de la página (activado por
// defecto). Para jugar hacen falta el sistema del PC, su wifi y el servidor en pie. Cuando falta algo, el
// PJ lo susurra una vez al llegar a la sala (cada frase una sola vez) y otra al entrar al PC sin
// sistema. Sin control de pausa global (decisión de César): lo que se mueve respeta "reducir
// movimiento" del sistema y los logs tienen su propia pausa.
// La introducción, la sala y la lista de misiones salen en el HTML prerenderizado (con el estado
// inicial). Los instaladores y el escritorio son chunks aparte, que se piden al entrar al PC o al rack
// (04 §Presupuestos: JS por ruta).
import { Suspense, lazy, useCallback, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { tr, type Locale, type MissionId } from '../core/types'
import { MissionsApp } from './apps/MissionsApp'
import { SoundProvider, useSound } from './audio/SoundProvider'
import { useHubSounds } from './audio/useHubSounds'
import { useSpeechOnce } from './audio/useSpeechOnce'
import { hubCopy } from './content'
import hub from './hub.module.css'
import styles from './HubPage.module.css'
import { isPlayable } from './missions'
import { MissionToast } from './missions/MissionToast'
import { missionStore } from './missions/store'
import { HubScene, type SceneHotspot } from './scene/HubScene'
import { HubProvider, useHub } from './state/HubProvider'
import { isServerReady, setupOf } from './state/store'
import { SPEECH, type SpeechLine } from './speech'

const HubDesktop = lazy(() => import('./HubDesktop').then((module) => ({ default: module.HubDesktop })))
const OsInstaller = lazy(() => import('./os/OsInstaller').then((module) => ({ default: module.OsInstaller })))
const ServerInstaller = lazy(() =>
  import('./server/setup/ServerInstaller').then((module) => ({ default: module.ServerInstaller })),
)
// La consola local de srv-01 (el portátil del rack, modo texto): chunk aparte, se pide al ir al rack.
const ServerConsole = lazy(() => import('./server/ServerConsole').then((module) => ({ default: module.ServerConsole })))

/** Rutas del portafolio, ya en el idioma de la página: las resuelve el módulo de ruta (09 §4.1). */
export interface HubLinks {
  securityLab: string
  cases: string
  about: string
}

/**
 * Dónde entró el jugador. El rack es su propia máquina: lleva al instalador (mientras srv-01 no tenga
 * sistema) y después a la consola local de srv-01; NUNCA al PC (dirección del owner: el servidor es mera
 * consola). El PC (monitor) lleva al escritorio.
 */
type Entry = { target: 'monitor' } | { target: 'rack' }

/** Lo que el PJ dice en esta visita a la sala: se decide una vez por visita (`visit`). */
interface RoomSpeech {
  visit: number
  line: SpeechLine | null
}

export function HubPage({ locale, links }: { locale: Locale; links: HubLinks }) {
  return (
    <HubProvider>
      <SoundProvider>
        <HubSounds />
        <Hub locale={locale} links={links} />
      </SoundProvider>
    </HubProvider>
  )
}

/** Los sonidos que dispara el estado del hub (caídas, reparaciones, instalaciones, misiones). */
function HubSounds() {
  useHubSounds()
  return null
}

function Hub({ locale, links }: { locale: Locale; links: HubLinks }) {
  const { snapshot, dispatch, consequences } = useHub()
  const { enabled: sound, toggle: toggleSound, play } = useSound()
  const [entry, setEntry] = useState<Entry | null>(null)
  const stage = useRef<HTMLElement>(null)
  const { server, points, missions, os, wifi } = snapshot
  const setup = setupOf(snapshot)
  const ready = isServerReady(snapshot)
  const missing = consequences.missing ?? []
  // El estado guardado llega en un efecto (store.load): antes, el snapshot es el inicial del prerender.
  // La clave del wifi solo existe después de cargar, así que sirve de señal.
  const loaded = wifi !== undefined

  // Visitas a la sala: la llegada es la 0 y cada vuelta suma una. En cada visita el PJ dice lo primero
  // que falte, si no lo dijo antes: nunca repite una frase, pero sí avisa de lo siguiente que falta.
  const [visit, setVisit] = useState(0)
  const [said, setSaid] = useState<ReadonlySet<SpeechLine>>(() => new Set())
  const [room, setRoom] = useState<RoomSpeech | null>(null)
  if (loaded && entry === null && room?.visit !== visit) {
    const first = missing[0] ?? null
    const line = first !== null && !said.has(first) ? first : null
    setRoom({ visit, line })
    if (line !== null) setSaid(new Set(said).add(line))
  }
  const roomLine = entry === null && room?.visit === visit ? room.line : null
  // Al entrar al PC sin sistema, vuelve a decirlo (una vez).
  const pcLine: SpeechLine | null = entry?.target === 'monitor' && !os.installed ? 'pc-os' : null
  useSpeechOnce(`room:${roomLine ?? ''}`, roomLine, locale)
  useSpeechOnce('pc', pcLine, locale)
  const spoken = roomLine ?? pcLine

  const back = useCallback(() => {
    setEntry(null)
    setVisit((n) => n + 1)
    requestAnimationFrame(() => stage.current?.focus())
  }, [])

  const enter = useCallback(
    (hotspot: SceneHotspot) => {
      play(hotspot === 'rack' ? 'ui' : 'boot')
      setEntry({ target: hotspot })
    },
    [play],
  )

  // «Jugar» en la lista: la misión se juega DENTRO del juego. Con todo listo (PC, wifi y srv-01 en pie), la
  // marca empezada, abre su partida y lleva al escritorio con la ventana Misión al frente; bloqueadas, la
  // lista ya dice por qué y aquí no pasa nada. La semilla sale del adaptador de misiones, que se pide
  // aparte para que los motores no viajen en el chunk de la sala.
  const startMission = useCallback(
    (mission: MissionId) => {
      if (consequences.missionsLocked || !isPlayable(mission)) return
      dispatch({ type: 'mission/started', mission })
      void import('./missions/sim-adapter').then(({ missionSeed }) => {
        const run = missionStore.getSnapshot()
        // La misma misión a medias sigue donde estaba; otra (o una terminada) empieza de nuevo.
        if (run?.id !== mission || run.phase === 'debrief') missionStore.open(mission, missionSeed(snapshot, mission))
        setEntry({ target: 'monitor' })
      })
    },
    [consequences.missionsLocked, dispatch, snapshot],
  )

  const openConsole = useCallback(() => {
    setEntry({ target: 'rack' })
  }, [])

  const onOsProgress = useCallback(
    (progress: number | null) => {
      dispatch({ type: 'os/progress', progress })
    },
    [dispatch],
  )

  const status = !ready
    ? tr(hubCopy.serverMissing, locale)
    : server.status === 'down'
      ? tr(hubCopy.serverDown, locale)
      : server.status === 'degraded'
        ? tr(hubCopy.serverDegraded, locale)
        : ''

  /** Mientras llega el chunk: la pantalla del PC "enciende". */
  const loading = <p className={styles.booting}>{tr(hubCopy.booting, locale)}</p>
  const onScreen = (content: ReactNode) => (
    <div className={styles.screen}>
      <Suspense fallback={loading}>{content}</Suspense>
    </div>
  )

  let screen: ReactNode
  if (entry === null) {
    screen = (
      <HubScene
        locale={locale}
        pc={{ installed: os.installed, user: os.user, progress: os.progress ?? null }}
        server={server}
        serverSetup={setup}
        missions={missions}
        missing={missing}
        wifi={wifi}
        points={points}
        sound={sound}
        onToggleSound={toggleSound}
        speech={roomLine === null ? null : { line: roomLine, text: tr(SPEECH[roomLine], locale) }}
        onActivate={enter}
      />
    )
  } else if (entry.target === 'rack') {
    // El rack es srv-01: su instalador mientras no tenga sistema, y después su consola local (texto,
    // §4.3). Nunca el PC. Al terminar la instalación, `ready` pasa a true y esta rama cambia sola al
    // instalador por la consola (el instalador no llega a mostrar su pantalla de "listo").
    screen = onScreen(
      ready ? (
        <ServerConsole locale={locale} onExit={back} />
      ) : (
        <ServerInstaller locale={locale} onExit={back} onOpenPanel={openConsole} />
      ),
    )
  } else if (!os.installed) {
    screen = onScreen(
      <OsInstaller
        locale={locale}
        onInstalled={(user) => {
          dispatch({ type: 'os/installed', user })
        }}
        onCancel={back}
        onProgress={onOsProgress}
      />,
    )
  } else {
    screen = onScreen(
      <HubDesktop locale={locale} links={links} target={entry.target} onBack={back} onOpenConsole={openConsole} />,
    )
  }

  return (
    <div className={hub.hub} data-bleed>
      <header className={styles.intro}>
        <p className={styles.kicker}>{tr(hubCopy.kicker, locale)}</p>
        <h1 className={styles.title}>{tr(hubCopy.title, locale)}</h1>
        <p className={styles.lede}>{tr(hubCopy.lede, locale)}</p>
        <p className={styles.origin}>{tr(hubCopy.origin, locale)}</p>
        <details className={styles.simulated}>
          <summary>{tr(hubCopy.simulatedSummary, locale)}</summary>
          <p>{tr(hubCopy.simulated, locale)}</p>
        </details>
      </header>

      <section
        ref={stage}
        className={styles.stage}
        aria-label={tr(hubCopy.stage, locale)}
        tabIndex={-1}
        data-server={server.status}
      >
        {/* El estado del servidor se anuncia una vez por cambio; la escena y las apps lo dibujan. */}
        <p className="visually-hidden" role="status">
          {status}
        </p>
        {/* El aviso de misión cumplida: también mientras el jugador está en la consola de srv-01. */}
        <MissionToast
          locale={locale}
          onOpenDebrief={() => {
            setEntry({ target: 'monitor' })
          }}
        />
        {/* Lo que susurra el PJ (la escena lo muestra en un globo, oculto a lectores de pantalla). */}
        <p className="visually-hidden" role="status">
          {spoken === null ? '' : tr(SPEECH[spoken], locale)}
        </p>
        {screen}
      </section>

      <section className={styles.missions} aria-labelledby="cx-missions">
        <h2 id="cx-missions" className={styles.h2}>
          {tr(hubCopy.missionsTitle, locale)}
        </h2>
        <MissionsApp
          locale={locale}
          records={missions}
          points={points}
          locked={consequences.missionsLocked}
          lockReason={consequences.reason}
          missing={missing}
          onStart={startMission}
        />
        <p className={styles.real}>
          <span>{tr(hubCopy.realTitle, locale)}:</span>{' '}
          <Link to={links.securityLab} prefetch="intent" viewTransition>
            {tr(hubCopy.securityLab, locale)}
          </Link>
          {' · '}
          <Link to={links.cases} prefetch="intent" viewTransition>
            {tr(hubCopy.cases, locale)}
          </Link>
        </p>
      </section>
    </div>
  )
}
