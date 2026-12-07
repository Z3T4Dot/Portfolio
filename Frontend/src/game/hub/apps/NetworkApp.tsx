// Contrato de la ronda 5 (§1 y §4.4) y Blueprint 09 §4.3 (SVG para el dibujo; los nodos interactivos son
// botones HTML, no <g> clicables): el mapa de la red de casa, tal como está. Lee el hub con useHub().
// - Topología real: internet ⇄ router casa-lab ⇄ wifi ⇄ ops-pc; router ⇄ switch ⇄ cable ⇄ srv-01 y sus
//   servicios. Sin wifi, el enlace wifi se ve caído por trazo, cruz y texto (no solo color, 1.4.1), el PC
//   no tiene dirección y nada se anima hacia o desde él; el lado del cable queda como estaba, pero el PC
//   no puede saber cómo está srv-01: lo dice ("sin datos").
// - Solo se anima el tráfico que de verdad pasó (trafficOf, el adaptador de network.ts). Lo que ya había
//   al abrir la ventana no se anima: se cuenta en la línea "Último tráfico".
// - `paused` (hoy, "reducir movimiento" según quien integra) y la preferencia del sistema apagan la
//   animación: el tráfico queda en texto.
// - Texto alternativo del dibujo: la tabla de enlaces (visible) y los botones de cada equipo.
import { useCallback, useEffect, useId, useMemo, useState } from 'react'
import { useMediaQuery } from '../../../hooks/useMediaQuery'
import { tr, type L10n, type Locale } from '../../core/types'
import { useHub } from '../state/HubProvider'
import { isServerReady, setupOf } from '../state/store'
import type { HubSnapshot, ServerSnapshot, ServerStatus } from '../state/types'
import shared from './apps.module.css'
import { appsCopy, fill, formatPercent } from './copy'
import { cx } from './cx'
import { PixelIcon } from './icons'
import iconStyles from './icons.module.css'
import {
  crossPath,
  LINKS,
  LAN,
  MAP_ART,
  MAP_VIEWBOX,
  NODES,
  routeOf,
  ROUTES,
  SERVICES,
  trafficOf,
  WAN_IP,
  WIFI_MIDDLE,
  type MapArtId,
  type NetLink,
  type NetNode,
  type NodeId,
  type Route,
  type Traffic,
} from './network'
import { pixelPaths, type ArtId } from './pixels'
import styles from './NetworkApp.module.css'

export interface NetworkAppProps {
  locale: Locale
  /** Lo decide quien integra: hoy, "reducir movimiento". Sin animación: el tráfico queda en texto. */
  paused: boolean
  /**
   * Obsoleto (ronda 5): el mapa lee el hub con useHub(). Se acepta para que quien lo monta hoy siga
   * compilando; el integrador puede dejar de pasarlo.
   */
  server?: ServerSnapshot
}

const copy = appsCopy.network
const REDUCE = '(prefers-reduced-motion: reduce)'
/** Lo que dura un paquete de ida y vuelta (NetworkApp.module.css: 1,2 s + 1,2 s) y un margen. */
const PULSE_MS = 3000
/** A lo sumo tantas animaciones a la vez (G2: pocos elementos móviles). */
const MAX_PULSES = 3

/** Lo que el PC sabe de srv-01: su estado, o por qué no lo sabe. */
type SrvView =
  | { kind: 'status'; status: ServerStatus }
  | { kind: 'no-data' }
  | { kind: 'no-os' }
  | { kind: 'installing'; percent: number }

function srvView(snapshot: HubSnapshot): SrvView {
  if (snapshot.wifi?.connected !== true) return { kind: 'no-data' }
  const setup = setupOf(snapshot)
  if (setup.phase === 'installing') return { kind: 'installing', percent: Math.round(setup.progress * 100) }
  if (!isServerReady(snapshot)) return { kind: 'no-os' }
  return { kind: 'status', status: snapshot.server.status }
}

const STATUS_ICON: Readonly<Record<ServerStatus, ArtId>> = {
  ok: 'stateOk',
  degraded: 'stateDegraded',
  down: 'stateDown',
}

const STATUS_CLASS: Readonly<Record<ServerStatus, string | undefined>> = {
  ok: styles.statusOk,
  degraded: styles.statusDegraded,
  down: styles.statusDown,
}

const MEDIUM: Readonly<Record<NetLink['medium'], L10n>> = {
  wan: copy.mediumWan,
  wifi: copy.mediumWifi,
  internal: copy.mediumInternal,
  cable: copy.mediumCable,
}

const KIND: Readonly<Record<Traffic['kind'], L10n>> = {
  icmp: copy.kindIcmp,
  http: copy.kindHttp,
  ssh: copy.kindSsh,
  scp: copy.kindScp,
  ab: copy.kindAb,
  logs: copy.kindLogs,
}

/** La clase de @keyframes de cada recorrido (NetworkApp.module.css). */
const ROUTE_CLASS: Readonly<Record<Route, string | undefined>> = {
  'pc-srv-01': styles.routePcSrv,
  'srv-01-pc': styles.routeSrvPc,
  'pc-router': styles.routePcRouter,
  'router-pc': styles.routeRouterPc,
  'pc-internet': styles.routePcInternet,
  'internet-pc': styles.routeInternetPc,
  'srv-01-router': styles.routeSrvRouter,
  'router-srv-01': styles.routeRouterSrv,
  'srv-01-internet': styles.routeSrvInternet,
  'internet-srv-01': styles.routeInternetSrv,
}

const NODE_BY_ID = Object.fromEntries(NODES.map((node) => [node.id, node])) as Readonly<Record<NodeId, NetNode>>
const nodeOf = (id: NodeId): NetNode => NODE_BY_ID[id]

/** Nombre visible de un nodo: el host (código) o la etiqueta traducida. */
function NodeName({ node, locale }: { node: NetNode; locale: Locale }) {
  return node.host ? <span translate="no">{node.host}</span> : <span>{node.label ? tr(node.label, locale) : ''}</span>
}

/** Dibujo propio del mapa (pixel art de 16 × 16, decorativo). */
function MapArt({ art, size = 32 }: { art: MapArtId; size?: number }) {
  const paths = useMemo(() => pixelPaths(MAP_ART[art]), [art])
  return (
    <svg
      className={iconStyles.icon}
      viewBox="0 0 16 16"
      width={size}
      height={size}
      shapeRendering="crispEdges"
      aria-hidden="true"
      focusable="false"
    >
      {paths.map(({ tone, d }) => (
        <path key={tone} className={iconStyles[tone]} d={d} />
      ))}
    </svg>
  )
}

/** Estado de srv-01 en texto, con icono y patrón además del color. */
function SrvStatus({ view, locale }: { view: SrvView; locale: Locale }) {
  if (view.kind === 'status') {
    return (
      <span className={cx(styles.status, STATUS_CLASS[view.status])}>
        <PixelIcon art={STATUS_ICON[view.status]} size={16} />
        {tr(appsCopy.status[view.status], locale)}
      </span>
    )
  }
  const text =
    view.kind === 'no-data'
      ? tr(copy.stateNoData, locale)
      : view.kind === 'no-os'
        ? tr(copy.stateNoOs, locale)
        : fill(tr(copy.stateInstalling, locale), { percent: formatPercent(view.percent, locale) })
  return <span className={cx(styles.status, styles.statusUnknown)}>{text}</span>
}

/**
 * Animaciones del tráfico nuevo. Se compara con la lista anterior durante el render (el patrón de React
 * para derivar de props anteriores): lo que ya estaba al montar nunca se anima. Cada lote se borra solo
 * al terminar su animación, o a los PULSE_MS si el navegador no avisa.
 */
function usePulses(traffic: readonly Traffic[], animate: boolean) {
  const [previous, setPrevious] = useState(traffic)
  const [pulses, setPulses] = useState<readonly Traffic[]>([])
  if (previous !== traffic) {
    setPrevious(traffic)
    if (animate) {
      const known = new Set(previous.map((item) => item.key))
      const fresh = traffic.filter((item) => !known.has(item.key) && routeOf(item) !== null)
      if (fresh.length > 0) setPulses((current) => [...current, ...fresh].slice(-MAX_PULSES))
    }
  }
  useEffect(() => {
    if (pulses.length === 0) return undefined
    const timer = setTimeout(() => {
      setPulses([])
    }, PULSE_MS)
    return () => {
      clearTimeout(timer)
    }
  }, [pulses])
  const done = useCallback((key: string) => {
    setPulses((current) => current.filter((item) => item.key !== key))
  }, [])
  return { pulses: animate ? pulses : [], done }
}

/**
 * Un paquete que recorre los enlaces de un equipo a otro (el diario anota cada sentido por separado: un
 * ping son dos, ida y vuelta). Una prueba de carga (ab) es una ráfaga de tres.
 */
function Pulse({ traffic, route, onDone }: { traffic: Traffic; route: Route; onDone: (key: string) => void }) {
  const start = ROUTES[route]
  const burst = traffic.kind === 'ab'
  return (
    <g>
      {(burst ? [0, 1, 2] : [0]).map((n) => (
        <rect
          key={n}
          className={cx(
            styles.packet,
            traffic.kind === 'logs' ? styles.logsPacket : styles.request,
            ROUTE_CLASS[route],
            n > 0 && styles[`lag${String(n)}`],
          )}
          x={start.x - 3}
          y={start.y - 3}
          width={6}
          height={6}
          onAnimationEnd={
            n === (burst ? 2 : 0)
              ? () => {
                  onDone(traffic.key)
                }
              : undefined
          }
        />
      ))}
    </g>
  )
}

export function NetworkApp({ locale, paused }: NetworkAppProps) {
  const { snapshot } = useHub()
  const reduce = useMediaQuery(REDUCE)
  const id = useId()
  const panelId = `${id}-panel`
  const flowId = `${id}-flow`
  const [selected, setSelected] = useState<NodeId | null>(null)
  const t = (text: L10n) => tr(text, locale)

  const online = snapshot.wifi?.connected === true
  const srv = srvView(snapshot)
  const traffic = useMemo(() => trafficOf(snapshot), [snapshot])
  const still = paused || reduce
  const { pulses, done } = usePulses(traffic, !still)
  // La última conversación de verdad (el reenvío de logs, que pasa solo, va en su propia línea).
  const newest = [...traffic].reverse()
  const last = newest.find((item) => item.kind !== 'logs')
  const lastLogs = newest.find((item) => item.kind === 'logs')
  const node = selected ? nodeOf(selected) : null

  const linkUp = (link: NetLink) => link.id !== 'wifi' || online
  const srvArt: ArtId | null =
    srv.kind === 'status' ? ({ ok: 'srvOk', degraded: 'srvDegraded', down: 'srvDown' } as const)[srv.status] : null

  /** El nombre de un equipo en una línea de tráfico (host, o "internet"). */
  const name = (id: NodeId): string => nodeOf(id).host ?? tr(nodeOf(id).label ?? copy.map, locale)
  /** El texto de un tráfico: qué y de dónde a dónde. */
  const describe = (item: Traffic): string => `${t(KIND[item.kind])} · ${name(item.from)} → ${name(item.to)}`
  /** Hace cuánto, en tiempo simulado (segundos o minutos). */
  const ago = (item: Traffic): string => {
    const seconds = Math.max(0, Math.round((snapshot.sim.now - item.at) / 1000))
    return seconds < 60
      ? fill(t(copy.agoSeconds), { n: seconds })
      : fill(t(copy.agoMinutes), { n: Math.floor(seconds / 60) })
  }

  return (
    <div className={cx(shared.app, styles.app)}>
      <p className={styles.caption}>
        {t(copy.caption)} <span className={shared.tag}>{t(appsCopy.simulated)}</span>
      </p>
      {online ? null : (
        <p className={styles.offlineNote}>
          <span className={styles.offlineMark} aria-hidden="true">
            ✕
          </span>{' '}
          {t(copy.offline)}
        </p>
      )}

      <div className={cx(styles.map, !online && styles.isolated)}>
        <svg
          className={styles.wires}
          viewBox={MAP_VIEWBOX}
          shapeRendering="crispEdges"
          aria-hidden="true"
          focusable="false"
        >
          {LINKS.map((link) => (
            <path
              key={link.id}
              className={cx(styles.wire, styles[link.medium], !linkUp(link) && styles.down)}
              d={link.d}
              data-link={link.id}
              data-state={linkUp(link) ? 'up' : 'down'}
            />
          ))}
          {online ? null : <path className={styles.fault} d={crossPath(WIFI_MIDDLE.x, WIFI_MIDDLE.y)} />}
          {pulses.map((item) => {
            const route = routeOf(item)
            return route ? <Pulse key={item.key} traffic={item} route={route} onDone={done} /> : null
          })}
        </svg>

        {/* Etiquetas de los enlaces sobre el dibujo: la tabla de abajo las repite para el lector. */}
        <div className={styles.marks} aria-hidden="true">
          <span className={cx(styles.mark, styles.markWan)}>{t(copy.markWan)}</span>
          <span className={cx(styles.mark, styles.markWifi, !online && styles.markDown)}>
            {online ? t(copy.markWifi) : t(copy.markWifiDown)}
          </span>
          <span className={cx(styles.mark, styles.markCable)}>{t(copy.markCable)}</span>
        </div>

        <div className={styles.nodes} role="group" aria-label={t(copy.map)} aria-describedby={flowId}>
          {NODES.map((item) => (
            <button
              key={item.id}
              type="button"
              className={cx(
                styles.node,
                styles[`node-${item.id}`],
                item.id === 'pc' && !online && styles.nodeDown,
                item.id === 'srv-01' && srv.kind === 'status' && STATUS_CLASS[srv.status],
                item.id === 'srv-01' && srv.kind !== 'status' && styles.nodeUnknown,
              )}
              aria-pressed={item.id === selected}
              aria-controls={panelId}
              onClick={() => {
                setSelected((current) => (current === item.id ? null : item.id))
              }}
            >
              <span className={styles.nodeIcon}>
                {item.id === 'pc' ? (
                  online ? (
                    <PixelIcon art="pc" size={32} />
                  ) : (
                    <MapArt art="pcOffline" />
                  )
                ) : item.id === 'srv-01' ? (
                  srvArt ? (
                    <PixelIcon art={srvArt} size={32} />
                  ) : (
                    <MapArt art="srvUnknown" />
                  )
                ) : (
                  <MapArt art={item.id} />
                )}
              </span>
              <span className={styles.nodeLabel}>
                <NodeName node={item} locale={locale} />
              </span>
              {item.id === 'router' ? (
                <span className={styles.nodeSub} translate="no">
                  {item.ip}
                </span>
              ) : null}
              {item.id === 'pc' ? (
                online ? (
                  <span className={styles.nodeSub} translate="no">
                    {item.ip}
                  </span>
                ) : (
                  <span className={cx(styles.status, styles.statusDown)}>{t(copy.stateOffline)}</span>
                )
              ) : null}
              {item.id === 'srv-01' ? (
                <>
                  <span className={styles.nodeSub} translate="no">
                    {item.ip}
                  </span>
                  <SrvStatus view={srv} locale={locale} />
                </>
              ) : null}
            </button>
          ))}
        </div>

        <div className={styles.services}>
          {/* Junto a srv-01 basta "Servicios"; para el lector, la lista dice de quién son. */}
          <p className={styles.servicesTitle} aria-hidden="true">
            {t(copy.services)}
          </p>
          {srv.kind === 'status' ? (
            <ul className={styles.serviceList} aria-label={`srv-01 · ${t(copy.services)}`}>
              {SERVICES.map((service) => {
                const up = snapshot.server.services.find((item) => item.id === service.id)?.up === true
                return (
                  <li key={service.id} className={cx(styles.service, !up && styles.serviceDown)}>
                    <PixelIcon art={up ? 'stateOk' : 'stateDown'} size={16} />
                    <span translate="no">{service.short}</span> {t(up ? copy.serviceUp : copy.serviceDown)}
                  </li>
                )
              })}
            </ul>
          ) : (
            <p className={styles.servicesNone}>
              {srv.kind === 'no-data'
                ? t(copy.stateNoData)
                : srv.kind === 'no-os'
                  ? t(copy.stateNoOs)
                  : fill(t(copy.stateInstalling), { percent: formatPercent(srv.percent, locale) })}
            </p>
          )}
        </div>

        <p id={flowId} className="visually-hidden">
          {t(copy.flow)}
        </p>
      </div>

      <p className={styles.traffic}>
        <span className={styles.trafficLabel}>{t(copy.lastTraffic)}</span>{' '}
        {last ? (
          <>
            <span>{describe(last)}</span> · <span>{ago(last)}</span>
          </>
        ) : (
          <span>{t(copy.noTraffic)}</span>
        )}
      </p>
      {lastLogs ? (
        <p className={cx(styles.traffic, styles.logsLine)}>
          <span className={styles.trafficLabel}>{t(copy.lastLogs)}</span> {name(lastLogs.from)} → {name(lastLogs.to)} ·{' '}
          <span>{ago(lastLogs)}</span>
        </p>
      ) : null}
      {/* Solo el tráfico nuevo se anuncia (no el paso de los minutos). */}
      <p className="visually-hidden" aria-live="polite" aria-atomic="true">
        {last ? describe(last) : ''}
      </p>
      {still ? <p className={cx(shared.note, styles.still)}>{t(copy.still)}</p> : null}

      <table className={styles.table}>
        <caption className={styles.tableCaption}>{t(copy.links)}</caption>
        <thead>
          <tr>
            <th scope="col">{t(copy.linkHead)}</th>
            <th scope="col">{t(copy.mediumHead)}</th>
            <th scope="col">{t(copy.linkStateHead)}</th>
          </tr>
        </thead>
        <tbody>
          {LINKS.map((link) => (
            <tr key={link.id} className={cx(!linkUp(link) && styles.rowDown)}>
              <th scope="row">
                <NodeName node={nodeOf(link.from)} locale={locale} /> ⇄{' '}
                <NodeName node={nodeOf(link.to)} locale={locale} />
              </th>
              <td>{t(MEDIUM[link.medium])}</td>
              <td>{linkUp(link) ? t(copy.linkUp) : t(copy.linkDown)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div id={panelId} className={styles.panel}>
        <div aria-live="polite" aria-atomic="true">
          {node ? (
            <NodeDetails node={node} snapshot={snapshot} srv={srv} locale={locale} />
          ) : (
            <p className={shared.note}>{t(copy.hint)}</p>
          )}
        </div>
      </div>
    </div>
  )
}

/** Rol, dirección, interfaz y estado del equipo elegido; de srv-01, además, su versión y servicios. */
function NodeDetails({
  node,
  snapshot,
  srv,
  locale,
}: {
  node: NetNode
  snapshot: HubSnapshot
  srv: SrvView
  locale: Locale
}) {
  const t = (text: L10n) => tr(text, locale)
  const online = snapshot.wifi?.connected === true
  const ip = (() => {
    if (node.id === 'pc') return online ? `${node.ip ?? ''}/24` : t(copy.stateNoAddress)
    if (node.id === 'srv-01') return `${node.ip ?? ''}/24`
    if (node.id === 'router') return `${node.ip ?? ''} (LAN ${LAN})`
    return null
  })()
  const state = (() => {
    switch (node.id) {
      case 'pc':
        return online ? `${t(copy.stateOnline)} (casa-lab)` : t(copy.stateOffline)
      case 'internet':
        return online ? t(copy.stateUp) : t(copy.stateUnreachable)
      case 'srv-01':
        return null
      case 'router':
      case 'switch':
        return t(copy.stateUp)
    }
  })()
  return (
    <>
      <h3 className={styles.panelTitle}>
        <NodeName node={node} locale={locale} /> <span className={shared.tag}>{t(appsCopy.simulated)}</span>
      </h3>
      <dl className={styles.details}>
        <dt>{t(copy.role)}</dt>
        <dd>{t(node.role)}</dd>
        {ip === null ? null : (
          <>
            <dt>{t(copy.ip)}</dt>
            <dd className={styles.code} translate="no">
              {ip}
            </dd>
          </>
        )}
        {node.id === 'router' ? (
          <>
            <dt>{t(copy.wanIp)}</dt>
            <dd className={styles.code} translate="no">
              {WAN_IP}
            </dd>
          </>
        ) : null}
        {node.iface ? (
          <>
            <dt>{t(copy.iface)}</dt>
            <dd className={styles.code} translate="no">
              {node.iface}
            </dd>
          </>
        ) : null}
        <dt>{t(copy.status)}</dt>
        <dd>{state ?? <SrvStatus view={srv} locale={locale} />}</dd>
        {node.id === 'srv-01' && srv.kind === 'status' ? (
          <>
            <dt>{t(copy.version)}</dt>
            <dd className={styles.code} translate="no">
              {snapshot.server.version}
            </dd>
            <dt>{t(copy.services)}</dt>
            <dd>
              <ul className={styles.unitList}>
                {SERVICES.map((service) => {
                  const up = snapshot.server.services.find((item) => item.id === service.id)?.up === true
                  return (
                    <li key={service.id} className={cx(styles.service, !up && styles.serviceDown)}>
                      <PixelIcon art={up ? 'stateOk' : 'stateDown'} size={16} />
                      <span className={styles.code} translate="no">
                        {service.unit}
                      </span>{' '}
                      ({fill(t(copy.port), { port: service.port })}) {t(up ? copy.serviceUp : copy.serviceDown)}
                    </li>
                  )
                })}
              </ul>
            </dd>
          </>
        ) : null}
      </dl>
      {node.id === 'srv-01' && srv.kind === 'no-data' ? <p className={shared.note}>{t(copy.stateNoDataWhy)}</p> : null}
      {node.id === 'srv-01' && srv.kind === 'no-os' ? <p className={shared.note}>{t(copy.stateNoOsWhy)}</p> : null}
    </>
  )
}
