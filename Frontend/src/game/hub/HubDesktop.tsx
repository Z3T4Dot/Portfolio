// Dirección del hub de 2026-10-19 y contrato de la ronda 5 §4.2/§5: el escritorio del PC (OpsOS) con sus
// ventanas — terminal, Monitor (servidor, solo lectura), navegador, misiones, wifi, DNS, red, logs y
// datos simulados —, conectado al estado del hub. Recién instalado el sistema, el PC no tiene red: la
// ventana Wifi se abre al frente y pide la clave, que está escrita en el tablero de la sala (no aquí).
// Chunk aparte de la sala: solo se pide al entrar al PC (04 §Presupuestos, JS por ruta). El navegador es
// otro chunk más, que se pide al abrir su ventana; la ventana Misión (motores de las misiones), otro.
// Las misiones se juegan aquí: «Jugar» en la lista o `start <misión>` en la terminal abren su ventana.
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useMediaQuery } from '../../hooks/useMediaQuery'
import { tr, type Locale, type MissionId } from '../core/types'
import { Desktop, type DesktopHandle, type DesktopStrings, type WindowDef } from '../platform/windows'
import { AboutApp } from './apps/AboutApp'
import { DNSApp } from './apps/DNSApp'
import { appIcons, PixelIcon } from './apps/icons'
import iconStyles from './apps/icons.module.css'
import { LogsApp } from './apps/LogsApp'
import { MissionsApp } from './apps/MissionsApp'
import { NetworkApp } from './apps/NetworkApp'
import { pixelPaths, type PixelArt } from './apps/pixels'
import { PointsBadge } from './apps/PointsBadge'
import { useKeyClicks } from './audio/useKeyClicks'
import { browserCopy } from './browser/copy'
import { guideUrl } from './browser/urls'
import { hubCopy } from './content'
import { isPlayable } from './missions'
import { missionSeed } from './missions/sim-adapter'
import { missionStore } from './missions/store'
import styles from './HubPage.module.css'
import type { HubLinks } from './HubPage'
import type { SceneHotspot } from './scene/HubScene'
import { ServerApp } from './server/ServerApp'
import { WifiApp, wifiCopy } from './net'
import { useHub, useHubStore } from './state/HubProvider'
import { Terminal, type AppId, type Effect } from './terminal/Terminal'

// El navegador es pesado (la guía entera): chunk aparte, se pide al abrir su ventana.
const BrowserApp = lazy(() => import('./browser/BrowserApp').then((module) => ({ default: module.BrowserApp })))
// La ventana Misión: los motores de las misiones quedan fuera del chunk de la sala y del escritorio.
const MissionApp = lazy(() => import('./missions/index').then((module) => ({ default: module.MissionApp })))

type WindowId = AppId | 'mission'

/** Qué ventanas abre cada objeto de la sala en el escritorio; la última queda al frente. */
const OPEN_FOR: Record<SceneHotspot, readonly WindowId[]> = {
  monitor: ['missions', 'terminal'],
  rack: ['terminal', 'server'],
}

const STORAGE_KEY = 'cyber-ops.desktop'
/** El turno empieza a las 23:47 (09 §1.2: la Misión 01 es de noche); cada tick es un minuto simulado. */
const SHIFT_START = 23 * 60 + 47

const fill = (text: string, title: string) => text.replace('{title}', title)

const clockText = (minutes: number) => {
  const total = (SHIFT_START + minutes) % (24 * 60)
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`
}

/** Un globo de 16×16 para el navegador (pixel art como el resto de los iconos; decorativo). */
const GLOBE: PixelArt = [
  '................',
  '.....aaaaaa.....',
  '...aaeeaaeeaa...',
  '..aee..aa..eea..',
  '..a.e..aa..e.a..',
  '.a..e..aa..e..a.',
  '.aaaaaaaaaaaaaa.',
  '.a..e..aa..e..a.',
  '.a..e..aa..e..a.',
  '.aaaaaaaaaaaaaa.',
  '.a..e..aa..e..a.',
  '..a.e..aa..e.a..',
  '..aee..aa..eea..',
  '...aaeeaaeeaa...',
  '.....aaaaaa.....',
  '................',
]
const GLOBE_PATHS = pixelPaths(GLOBE)

function BrowserIcon() {
  return (
    <svg
      className={iconStyles.icon}
      viewBox="0 0 16 16"
      width={16}
      height={16}
      shapeRendering="crispEdges"
      aria-hidden="true"
      focusable="false"
    >
      {GLOBE_PATHS.map(({ tone, d }) => (
        <path key={tone} className={iconStyles[tone]} d={d} />
      ))}
    </svg>
  )
}

/** Clics de teclado mientras se escribe en la terminal. */
function KeyClicks({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  useKeyClicks(ref)
  return (
    <div ref={ref} className={styles.fill}>
      {children}
    </div>
  )
}

export interface HubDesktopProps {
  locale: Locale
  links: HubLinks
  /** Por dónde entró el jugador: decide qué ventana queda al frente. */
  target: SceneHotspot
  onBack: () => void
  /** Ir al portátil del rack (instalación del servidor). */
  onOpenConsole: () => void
}

export function HubDesktop({ locale, links, target, onBack, onOpenConsole }: HubDesktopProps) {
  const { snapshot, dispatch, consequences } = useHub()
  const store = useHubStore()
  // Lo que se mueve solo se detiene con "reducir movimiento" del sistema.
  const paused = useMediaQuery('(prefers-reduced-motion: reduce)')
  const desktop = useRef<DesktopHandle>(null)
  const w = hubCopy.windows
  const { points, missions } = snapshot
  const locked = consequences.missionsLocked
  // La misión de la ventana Misión: la que está en curso al entrar (si hay) o la que se pida después.
  const [missionId, setMissionId] = useState<MissionId | null>(() => missionStore.getSnapshot()?.id ?? null)
  // Se decide al entrar: con una misión abierta, su ventana queda al frente; sin red, la del wifi.
  // Conectarse no reordena nada.
  const [front] = useState<readonly WindowId[]>(() => [
    ...OPEN_FOR[target],
    ...(missionStore.getSnapshot() ? (['mission'] as const) : []),
    ...(snapshot.wifi?.connected ? [] : (['wifi'] as const)),
  ])
  // La dirección con la que abre el navegador (la terminal o el Monitor pueden pedir una página de la
  // guía). Cada pedido nuevo vuelve a montar la ventana en esa dirección (clave `n`).
  const [browserAt, setBrowserAt] = useState<{ readonly url: string | undefined; readonly n: number }>({
    url: undefined,
    n: 0,
  })

  // «Jugar» en la lista o `start` en la terminal: la misión se juega aquí, en su ventana. Bloqueadas (falta
  // PC, wifi o srv-01 en pie), la lista y la terminal ya dicen por qué. La misma misión a medias sigue donde
  // estaba; otra (o una terminada) empieza de nuevo con la semilla del momento.
  const startMission = useCallback(
    (mission: MissionId) => {
      const now = store?.getSnapshot()
      if (!now || locked || !isPlayable(mission)) return
      setMissionId(mission)
      dispatch({ type: 'mission/started', mission })
      const run = missionStore.getSnapshot()
      if (run?.id !== mission || run.phase === 'debrief') missionStore.open(mission, missionSeed(now, mission))
      desktop.current?.open('mission')
    },
    [dispatch, locked, store],
  )
  const openWifi = useCallback(() => {
    desktop.current?.open('wifi')
  }, [])
  const openBrowser = useCallback((url: string | undefined) => {
    if (url !== undefined) setBrowserAt((at) => ({ url, n: at.n + 1 }))
    desktop.current?.open('browser')
  }, [])
  const openGuide = useCallback(() => {
    openBrowser(guideUrl('services'))
  }, [openBrowser])

  const onEffect = useCallback(
    (effect: Effect) => {
      if (effect.type === 'open') {
        if (effect.app === 'browser') openBrowser(effect.url)
        else desktop.current?.open(effect.app)
      } else if (effect.type === 'start') startMission(effect.mission)
      else onBack()
    },
    [onBack, openBrowser, startMission],
  )

  const windows = useMemo<readonly WindowDef[]>(
    () => [
      {
        id: 'terminal',
        title: tr(w.terminal, locale),
        icon: <appIcons.terminal />,
        initial: { x: 32, y: 32, w: 640, h: 420 },
        render: () => (
          <KeyClicks>
            <Terminal locale={locale} onEffect={onEffect} />
          </KeyClicks>
        ),
      },
      {
        id: 'server',
        title: tr(w.server, locale),
        icon: <PixelIcon art="api" />,
        initial: { x: 704, y: 32, w: 544, h: 560 },
        render: () => (
          <ServerApp locale={locale} onOpenInstaller={onOpenConsole} onOpenWifi={openWifi} onOpenGuide={openGuide} />
        ),
      },
      {
        id: 'browser',
        title: tr(browserCopy.title, locale),
        icon: <BrowserIcon />,
        initial: { x: 120, y: 48, w: 760, h: 560 },
        render: () => (
          <Suspense fallback={<p className={styles.booting}>{tr(hubCopy.booting, locale)}</p>}>
            <BrowserApp
              key={browserAt.n}
              locale={locale}
              {...(browserAt.url !== undefined ? { initialUrl: browserAt.url } : {})}
            />
          </Suspense>
        ),
      },
      {
        id: 'mission',
        title: tr(w.mission, locale),
        icon: <appIcons.missions />,
        initial: { x: 160, y: 40, w: 720, h: 600 },
        render: () => (
          <Suspense fallback={<p className={styles.booting}>{tr(hubCopy.booting, locale)}</p>}>
            <MissionApp
              locale={locale}
              {...(missionId === null ? {} : { missionId })}
              onExit={onBack}
              realLinks={{ securityLab: links.securityLab, cases: links.cases, about: links.about }}
            />
          </Suspense>
        ),
      },
      {
        id: 'missions',
        title: tr(w.missions, locale),
        icon: <appIcons.missions />,
        initial: { x: 704, y: 32, w: 544, h: 560 },
        render: () => (
          <MissionsApp
            locale={locale}
            records={missions}
            points={points}
            locked={locked}
            lockReason={consequences.reason}
            missing={consequences.missing}
            onStart={startMission}
          />
        ),
      },
      {
        id: 'wifi',
        title: tr(wifiCopy.title, locale),
        icon: <appIcons.network />,
        initial: { x: 400, y: 24, w: 480, h: 640 },
        render: () => <WifiApp locale={locale} />,
      },
      {
        id: 'dns',
        title: tr(w.dns, locale),
        icon: <appIcons.dns />,
        initial: { x: 400, y: 80, w: 560, h: 520 },
        render: () => <DNSApp locale={locale} />,
      },
      {
        id: 'network',
        title: tr(w.network, locale),
        icon: <appIcons.network />,
        initial: { x: 680, y: 120, w: 560, h: 460 },
        render: () => <NetworkApp locale={locale} paused={paused} />,
      },
      {
        id: 'logs',
        title: tr(w.logs, locale),
        icon: <appIcons.logs />,
        initial: { x: 32, y: 380, w: 640, h: 300 },
        render: () => <LogsApp locale={locale} />,
      },
      {
        id: 'about',
        title: tr(w.about, locale),
        icon: <appIcons.about />,
        initial: { x: 380, y: 140, w: 520, h: 380 },
        render: () => (
          <AboutApp
            locale={locale}
            realLinks={[
              { label: tr(hubCopy.securityLab, locale), href: links.securityLab },
              { label: tr(hubCopy.cases, locale), href: links.cases },
              { label: tr(hubCopy.about, locale), href: links.about },
            ]}
          />
        ),
      },
    ],
    [
      browserAt,
      missionId,
      onBack,
      consequences.missing,
      consequences.reason,
      locale,
      links,
      locked,
      missions,
      onEffect,
      onOpenConsole,
      openGuide,
      openWifi,
      paused,
      points,
      startMission,
      w,
    ],
  )

  const strings = useMemo<DesktopStrings>(() => {
    const d = hubCopy.desktop
    return {
      minimize: tr(d.minimize, locale),
      maximize: tr(d.maximize, locale),
      restore: tr(d.restore, locale),
      close: tr(d.close, locale),
      open: (title) => fill(tr(d.open, locale), title),
      move: (title) => fill(tr(d.move, locale), title),
      resize: (title) => fill(tr(d.resize, locale), title),
      taskbar: tr(d.taskbar, locale),
      hint: tr(d.hint, locale),
      resetLayout: tr(d.resetLayout, locale),
    }
  }, [locale])

  // La ventana del objeto elegido (o la del wifi, sin red) queda abierta y enfocada aunque la disposición
  // guardada la tuviera cerrada.
  useEffect(() => {
    desktop.current?.open(front.at(-1) ?? 'terminal')
  }, [front])

  return (
    <Desktop
      ref={desktop}
      windows={windows}
      initiallyOpen={front}
      strings={strings}
      storageKey={STORAGE_KEY}
      taskbarStart={
        <button type="button" className={styles.back} onClick={onBack}>
          {tr(hubCopy.backToRoom, locale)}
        </button>
      }
      taskbarEnd={
        <>
          <PointsBadge locale={locale} points={points} />
          <span className={styles.clock}>
            <time>{clockText(snapshot.clock)}</time> · {tr(hubCopy.simulatedTime, locale)}
          </span>
        </>
      }
    />
  )
}
