// Dirección del hub de Cyber Ops (2026-10-19) y 09 §4.3: el cuarto 3D, el dormitorio y estudio de alguien
// que sabe de sistemas. Un cuarto de verdad (piso, techo, pared del fondo y paredes laterales) con los
// objetos como ortoedros de CSS (Cuboid), en la geometría de solids.ts:
// - el escritorio con tres monitores (los de los lados girados hacia adentro), teclado, mouse, taza,
//   lámpara y un soporte con audífonos de estudio; la torre negra tipo pecera (sin RGB); el PJ (cabeza con
//   pelo y audífonos, torso con capucha, brazos y piernas) en su silla;
// - la estación de sonido bajo la ventana, una planta en el rincón y el póster de la red de la casa;
// - en la pared izquierda, el tablero de misiones (cada nota con su estado en color) con la nota amarilla
//   del wifi, y más adelante la cama y la mesa de noche;
// - a la derecha, el rack de 42U (patch panel, switch, dos servidores, srv-01 y el UPS; luces solo donde
//   un equipo de verdad las tiene) con la baliza de alarma encima, el portátil de consola (la consola local
//   de srv-01) en su carrito, un póster, la biblioteca con libros técnicos y el router, y el perchero.
//
// Todo es decorativo (aria-hidden): los botones de los objetos viven aparte (HubScene) y el estado se dice
// en texto allí. Las pantallas muestran el estado real (Screens). Los atributos data-* de la raíz
// (lámpara, sonido, red, instalaciones y estado del servidor, alarma, pose del PJ) los usa Room.module.css.
import { memo } from 'react'
import { MISSION_IDS, tr, type Locale, type MissionId } from '../../core/types'
import type { ServerSetup, ServerSnapshot } from '../state/types'
import { pointsLabel, WINDOW, WINDOW_LAYERS, type WindowPart } from './art'
import { boardCopy, decorCopy, fill } from './copy'
import { Cuboid, Group } from './Cuboid'
import type { Ink, Px } from './pixels'
import styles from './Room.module.css'
import { LaptopScreen, PcScreen } from './Screens'
import type { SolidId } from './solids'
import { alarmOn, missionStatus, pcPhase, type Missions, type PcState, type Wifi } from './status'

const INK: Readonly<Record<Ink, string | undefined>> = {
  night: styles.inkNight,
  wall: styles.inkWall,
  deep: styles.inkDeep,
  prussian: styles.inkPrussian,
  cobalt: styles.inkCobalt,
  sky: styles.inkSky,
  mist: styles.inkMist,
  white: styles.inkWhite,
  lamp: styles.inkLamp,
  lampSoft: styles.inkLampSoft,
  ok: styles.inkOk,
  threat: styles.inkThreat,
  skin: undefined,
  skinShade: undefined,
  hair: undefined,
}

const PART: Readonly<Record<WindowPart, string | undefined>> = {
  base: undefined,
  starA: styles.starA,
  starB: styles.starB,
  starC: styles.starC,
  beacon: styles.beacon,
}

function Rects({ px }: { px: readonly Px[] }) {
  return px.map((p, i) => <rect key={i} x={p.x} y={p.y} width={p.w} height={p.h} className={INK[p.ink]} />)
}

/** La vista por la ventana, en pixel art sobre la pared (lo único plano del cuarto). */
const WindowView = memo(function WindowView() {
  return (
    <svg
      className={styles.windowView}
      viewBox={`${String(WINDOW.x)} ${String(WINDOW.y)} ${String(WINDOW.w)} ${String(WINDOW.h)}`}
      preserveAspectRatio="none"
      shapeRendering="crispEdges"
      focusable="false"
    >
      {WINDOW_LAYERS.map((layer, i) =>
        layer.part === 'base' ? (
          <Rects key={i} px={layer.px} />
        ) : (
          <g key={i} className={PART[layer.part]}>
            <Rects px={layer.px} />
          </g>
        ),
      )}
    </svg>
  )
})

/**
 * El cuarto: paredes, piso y techo (no cambian). La pared de la boca, con la puerta, queda detrás de la
 * vista inicial: solo se ve al girar del todo, y así nunca se asoma el vacío de afuera.
 */
const Shell = memo(function Shell() {
  return (
    <>
      <div className={styles.backWall}>
        <WindowView />
        <i className={styles.halo} />
        <i className={styles.sweep} />
      </div>
      <div className={styles.leftWall} />
      <div className={styles.rightWall} />
      <div className={styles.frontWall} />
      <div className={styles.floor}>
        <i className={styles.rug} />
        <i className={styles.bedRug} />
        <i className={styles.floorCable} />
      </div>
      <div className={styles.ceiling} />
    </>
  )
})

/**
 * El PJ, sentado de espaldas. El tronco (torso, cabeza y brazos) va en su grupo para respirar y echarse
 * atrás desde la cadera; la pose (teclear o manos a la cabeza) la pone el CSS según data-pose.
 */
const Person = memo(function Person() {
  const arm = (side: 'shoulder-l' | 'shoulder-r') => (
    <Group id={side}>
      <Cuboid id="upper" />
      <Group id="elbow">
        <Cuboid id="fore" />
        <Cuboid id="hand" />
      </Group>
    </Group>
  )
  return (
    <div className={styles.person} data-person="">
      <Cuboid id="thigh-l" />
      <Cuboid id="thigh-r" />
      <Cuboid id="shin-l" />
      <Cuboid id="shin-r" />
      <Cuboid id="shoe-l" />
      <Cuboid id="shoe-r" />
      <Group id="upper">
        <Cuboid id="torso" />
        <Cuboid id="hood" />
        <Cuboid id="neck" />
        <Group id="head">
          <Cuboid id="head" />
          <Cuboid id="band" />
          <Cuboid id="cup-l" />
          <Cuboid id="cup-r" />
        </Group>
        {arm('shoulder-l')}
        {arm('shoulder-r')}
      </Group>
    </div>
  )
})

/** Muebles y equipos que no cambian con el estado (sus luces las pone el CSS según data-*). */
const Furniture = memo(function Furniture() {
  const speaker = (
    <>
      <i className={styles.tweeter} />
      <i className={styles.woofer} />
    </>
  )
  return (
    <>
      <Cuboid id="sill" />
      <Cuboid id="pot" />
      <Cuboid id="plant" />
      <Cuboid id="desk-top" />
      <Cuboid id="desk-leg" />
      <Cuboid id="desk-drawers" />
      <Cuboid id="cable-tray" />
      <Cuboid id="keyboard" />
      <Cuboid id="mouse" />
      <Cuboid id="mug" />
      <Cuboid id="mug-handle" />
      <i className={styles.steam} />
      <Cuboid id="lamp-base" />
      <Cuboid id="lamp-post" />
      <Cuboid id="lamp-arm" />
      <Cuboid id="lamp-shade" />
      <Cuboid id="hp-base" />
      <Cuboid id="hp-post" />
      <Cuboid id="hp-band" />
      <Cuboid id="hp-cup-l" />
      <Cuboid id="hp-cup-r" />
      <Group id="tower">
        <Cuboid id="case" />
        <Cuboid id="tray" />
        <Cuboid id="gpu" />
        <Cuboid id="cooler" />
        <Cuboid id="fans" />
        <Cuboid id="light" />
      </Group>
      <Cuboid id="raceway" />
      <Cuboid id="sound-cab" />
      <Cuboid id="spk-l" face={{ front: speaker }} />
      <Cuboid id="spk-r" face={{ front: speaker }} />
      <Cuboid id="mixer" face={{ top: <i className={styles.led} /> }} />
      <Cuboid id="fplant-pot" />
      <Cuboid id="fplant-leaves" />
      <Cuboid id="seat" />
      <Cuboid id="backrest" />
      <Cuboid id="post" />
      <Cuboid id="base-x" />
      <Cuboid id="base-z" />
      <Cuboid id="cable" />
      <Cuboid id="cart-top" />
      <Cuboid id="cart-leg-l" />
      <Cuboid id="cart-leg-r" />
      <Cuboid id="cart-leg-bl" />
      <Cuboid id="cart-leg-br" />
      <Cuboid id="laptop" />
      <Cuboid id="beacon-base" />
      <Cuboid id="beacon-lens" />
      <Cuboid id="beacon-dome" />
    </>
  )
})

/** Dormitorio: cama, mesa de noche con lámpara y libro, y el perchero con la chaqueta colgada. */
const Bedroom = memo(function Bedroom() {
  return (
    <>
      <Cuboid id="bed-head" />
      <Cuboid id="bed-frame" />
      <Cuboid id="mattress" />
      <Cuboid id="pillow" />
      <Cuboid id="blanket" />
      <Cuboid id="nightstand" />
      <Cuboid id="night-lamp" />
      <Cuboid id="book" />
      <Cuboid id="hook" />
      <Cuboid id="peg" />
      <Cuboid id="sleeve-a" />
      <Cuboid id="sleeve-b" />
      <Cuboid id="jacket" />
      <Cuboid id="jacket-hood" />
    </>
  )
})

/** Libros de la biblioteca: los primeros llevan un rótulo genérico en el lomo. */
const BOOKS: readonly SolidId[] = [
  'book-1',
  'book-3',
  'book-5',
  'book-6',
  'book-8',
  'book-2',
  'book-4',
  'book-7',
  'book-9',
  'book-10',
]

/** Biblioteca con libros técnicos, el router (sus LEDs según la red) y una planta; pósters. */
const Shelf = memo(function Shelf({ locale }: { locale: Locale }) {
  return (
    <>
      <Cuboid id="shelf-back" />
      <Cuboid id="shelf-side-a" />
      <Cuboid id="shelf-side-b" />
      <Cuboid id="shelf-0" />
      <Cuboid id="shelf-1" />
      <Cuboid id="shelf-2" />
      <Cuboid id="shelf-3" />
      <Cuboid id="shelf-4" />
      {BOOKS.map((id, i) => {
        const label = decorCopy.books[i]
        return (
          <Cuboid
            key={id}
            id={id}
            face={label ? { left: <span className={styles.spine}>{tr(label, locale)}</span> } : undefined}
          />
        )
      })}
      <Cuboid
        id="router"
        face={{
          left: (
            <>
              <i className={styles.routerLed} data-led="power" />
              <i className={styles.routerLed} data-led="internet" />
              <i className={styles.routerLed} data-led="wifi" />
            </>
          ),
        }}
      />
      <Cuboid id="antenna-a" />
      <Cuboid id="antenna-b" />
      <Cuboid id="splant-pot" />
      <Cuboid id="splant-leaves" />
      <Cuboid id="poster-calm" face={{ left: <span className={styles.calm}>{tr(decorCopy.calm, locale)}</span> }} />
      <Cuboid
        id="poster-net"
        face={{
          front: (
            <>
              <span className={styles.netTitle}>{tr(decorCopy.network, locale)}</span>
              <i className={styles.netDiagram} />
            </>
          ),
        }}
      />
    </>
  )
})

/**
 * Frente del rack de 42U: rieles con las U marcadas, patch panel de 24 puertos (sin luces), lazos de cable,
 * switch con un LED de enlace junto a cada puerto, paneles ciegos, dos servidores de 1U con su LED de
 * encendido y el UPS de 2U abajo con su pantalla y su LED. srv-01 va aparte (sobresale).
 */
const RackFront = memo(function RackFront() {
  return (
    <>
      <i className={styles.loops} />
      <i className={styles.switchLeds} data-led="link" />
      <i className={styles.serverLeds} data-led="power" />
      <span className={styles.ups}>
        <span className={styles.upsLcd}>100%</span>
        <i className={styles.upsLed} data-led="ups" />
      </span>
    </>
  )
})

/** El frente de srv-01: bahías de disco con su LED de actividad, botón de encendido y LED de salud. */
const ServerFront = memo(function ServerFront() {
  return (
    <>
      <i className={styles.bays} />
      <i className={styles.driveLeds} data-led="drive" />
      <i className={styles.powerLed} data-led="srv-power" />
      <i className={styles.healthLed} data-led="health" />
    </>
  )
})

export interface RoomProps {
  locale: Locale
  lampOn: boolean
  sound: boolean
  pc: PcState
  server: ServerSnapshot
  setup: ServerSetup
  missions: Missions
  wifi: Wifi | undefined
  points: number
}

export function Room({ locale, lampOn, sound, pc, server, setup, missions, wifi, points }: RoomProps) {
  const alarm = alarmOn(setup, server)
  const net = wifi?.connected ?? false
  const completed = new Set<MissionId>(MISSION_IDS.filter((id) => missions[id]?.completed))
  const screens = { locale, pc, server, setup, completed, net }
  const monitor = (group: 'mon-l' | 'mon-c' | 'mon-r', which: 'left' | 'center' | 'right') => (
    <Group id={group}>
      <Cuboid id="mon-body" face={{ front: <PcScreen which={which} {...screens} /> }} />
      <Cuboid id="mon-neck" />
      <Cuboid id="mon-base" />
    </Group>
  )

  return (
    <div
      className={styles.room}
      aria-hidden="true"
      data-lamp={lampOn ? 'on' : 'off'}
      data-sound={sound ? 'on' : 'off'}
      data-net={net ? 'up' : 'down'}
      data-pc={pcPhase(pc)}
      data-setup={setup.phase}
      data-server={server.status}
      data-alarm={alarm || undefined}
      data-pose={alarm ? 'panic' : 'typing'}
    >
      <Shell />
      <Furniture />
      <Bedroom />
      <Shelf locale={locale} />

      <Cuboid
        id="board"
        face={{
          right: (
            <>
              <ol className={styles.notes}>
                {MISSION_IDS.map((id, i) => (
                  <li
                    key={id}
                    className={styles.note}
                    data-note={String(i + 1).padStart(2, '0')}
                    data-status={missionStatus(id, missions[id])}
                    data-done={missions[id]?.completed ? true : undefined}
                  >
                    {String(i + 1).padStart(2, '0')}
                  </li>
                ))}
              </ol>
              <span className={styles.wifiNote} data-wifi-note="">
                {fill(tr(boardCopy.wifiNote, locale), { ssid: wifi?.ssid ?? '—', password: wifi?.password ?? '—' })}
              </span>
            </>
          ),
        }}
      />
      <Cuboid
        id="clock"
        face={{
          front: (
            <span className={styles.clock}>
              23<span className={styles.colon}>:</span>47
            </span>
          ),
        }}
      />
      <Cuboid
        id="points"
        face={{
          front: (
            <span className={styles.points} data-points={pointsLabel(points)}>
              PTS {pointsLabel(points)}
            </span>
          ),
        }}
      />

      {monitor('mon-l', 'left')}
      {monitor('mon-c', 'center')}
      {monitor('mon-r', 'right')}

      <Person />

      <Cuboid id="rack" face={{ front: <RackFront /> }} />
      <Cuboid id="server" face={{ front: <ServerFront /> }} />
      <Group id="lid">
        <Cuboid id="lid" face={{ front: <LaptopScreen locale={locale} setup={setup} server={server} /> }} />
      </Group>
      {alarm ? (
        <div className={styles.smoke} data-smoke="">
          <i />
          <i />
          <i />
        </div>
      ) : null}
    </div>
  )
}
