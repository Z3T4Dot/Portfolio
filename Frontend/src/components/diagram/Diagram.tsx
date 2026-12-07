// Blueprint 03 §Diagramas y §Componentes visuales (Diagram: grafo tipado → SVG accesible; Figure):
// nodos de esquinas vivas (M1 Cianotipo) y borde --line-ui, aristas de 1px --line-ui con punta de flecha, fronteras
// discontinuas con etiqueta. Cada nodo es un botón: al pasar el puntero, enfocarlo o pulsarlo se
// resaltan el nodo y sus aristas, y el panel muestra qué hace y sus controles; Escape lo cierra (WCAG
// 1.4.13). En móvil se dibuja la variante vertical (layout.ts). La alternativa textual sale de los
// mismos datos y es desplegable. 04: components/ no conoce la app; los textos llegan por props.
//
// El SVG no lleva role="img": sus hijos serían presentacionales y los botones de los nodos quedarían
// fuera del árbol de accesibilidad. Es un grupo con nombre y descripción, y el dibujo es aria-hidden.
//
// Recorrido: sin que nadie lo toque, el diagrama resalta un nodo tras otro en el orden del flujo, con el
// mismo estado que el puntero. Corre solo con el lienzo a la vista, la pestaña visible y sin "reducir
// movimiento"; el botón lo pausa (WCAG 2.2.2). El usuario manda: si toma un nodo, el recorrido espera y
// sigue desde el siguiente cuando el puntero y el foco salen del lienzo. No mueve el foco ni anuncia nada.
import { useEffect, useId, useMemo, useRef, useState, useSyncExternalStore, type KeyboardEvent } from 'react'
import styles from './Diagram.module.css'
import { gridLayout, TYPE, verticalLayout, type DiagramLayout, type Point } from './layout'

const TOUR_STEP = 1800
const TOUR_RESUME = 2500
/** Fracción del lienzo que debe verse para que el recorrido avance. */
const VISIBLE = 0.4

const REDUCE = '(prefers-reduced-motion: reduce)'
const onMotion = (change: () => void) => {
  const query = window.matchMedia(REDUCE)
  query.addEventListener('change', change)
  return () => {
    query.removeEventListener('change', change)
  }
}
const onPage = (change: () => void) => {
  document.addEventListener('visibilitychange', change)
  return () => {
    document.removeEventListener('visibilitychange', change)
  }
}
const reducedMotion = () => window.matchMedia(REDUCE).matches
const pageVisible = () => document.visibilityState === 'visible'
// Prerender: página "oculta" (no hay recorrido que hidratar) y movimiento permitido (el botón dice Pausar).
const onServer = () => false

export type DiagramNodeKind =
  | 'client'
  | 'edge'
  | 'service'
  | 'datastore'
  | 'queue'
  | 'external'
  | 'observability'
  | 'config'
  | 'step'
  | 'event'
  | 'outcome'

export interface DiagramNode {
  id: string
  label: string
  kind: DiagramNodeKind
  /** Nombre del tipo en el idioma de la página ("Servicio"). */
  kindLabel: string
  description: string
  controls?: readonly string[] | undefined
}

export interface DiagramGraph {
  id: string
  title: string
  description: string
  nodes: readonly DiagramNode[]
  edges: ReadonlyArray<{ from: string; to: string; label?: string | undefined }>
  boundaries?: ReadonlyArray<{ id: string; label: string; nodes: readonly string[] }> | undefined
  grid: ReadonlyArray<ReadonlyArray<string | null>>
  vertical?: readonly string[] | undefined
}

export interface DiagramStrings {
  /** Resumen del desplegable con la alternativa textual. */
  textAlternative: string
  components: string
  connections: string
  boundaries: string
  controls: string
  /** Texto del panel cuando ningún nodo está activo. */
  hint: string
  /** "De {from} a {to}". */
  edge: (from: string, to: string) => string
  /** Nota de procedencia y clasificación bajo el título ("Redibujado a nivel lógico…"). */
  note: string
  /** Nombre del botón del recorrido según la acción que hará: pausarlo o reanudarlo. */
  tourPause: string
  tourPlay: string
}

interface DiagramProps {
  graph: DiagramGraph
  strings: DiagramStrings
}

const path = (points: readonly Point[]) =>
  points.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${String(x)} ${String(y)}`).join(' ')

export function Diagram({ graph, strings }: DiagramProps) {
  // useId puede traer caracteres que no sirven en url(#…): se dejan solo letras, números y guiones.
  const uid = `${graph.id}-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`
  // Nodo elegido por el usuario. Mientras lo tiene, o el puntero o el foco están en el lienzo, el
  // recorrido espera y lo que mostraba queda quieto.
  const [user, setUser] = useState<string | null>(null)
  // Paso del recorrido; null hasta el primer paso, que se da en un efecto (el prerender no lo trae).
  const [tour, setTour] = useState<number | null>(null)
  // null: lo decide "reducir movimiento"; después, lo que eligió el usuario en este diagrama.
  const [paused, setPaused] = useState<boolean | null>(null)
  // Sin IntersectionObserver el lienzo cuenta como visible.
  const [inView, setInView] = useState(true)
  const [pointer, setPointer] = useState(false)
  const [focused, setFocused] = useState(false)
  const reduce = useSyncExternalStore(onMotion, reducedMotion, onServer)
  const page = useSyncExternalStore(onPage, pageVisible, onServer)
  const canvasRef = useRef<HTMLDivElement>(null)
  const wide = useMemo(() => gridLayout(graph), [graph])
  const narrow = useMemo(() => verticalLayout(graph), [graph])
  const byId = useMemo(() => new Map(graph.nodes.map((node) => [node.id, node])), [graph])
  const order = useMemo(
    () => (graph.vertical ?? graph.nodes.map((node) => node.id)).filter((id) => byId.has(id)),
    [graph, byId],
  )
  const labelOf = (id: string) => byId.get(id)?.label ?? id

  const engaged = pointer || focused
  const stopped = paused ?? reduce
  const running = inView && page && !engaged && user === null && !stopped
  const shown = user ?? (tour === null ? null : (order[tour] ?? null))

  // El lienzo: cuánto se ve y si el puntero o el foco están dentro. Escuchas nativas: el contenedor no es
  // un control (los controles son los nodos).
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return undefined
    const stays = (event: Event) => {
      const next = 'relatedTarget' in event ? event.relatedTarget : null
      return next instanceof Node && canvas.contains(next)
    }
    const listeners: Record<string, (event: Event) => void> = {
      pointerover: () => {
        setPointer(true)
      },
      pointerout: (event) => {
        setPointer(stays(event))
      },
      focusin: () => {
        setFocused(true)
      },
      focusout: (event) => {
        setFocused(stays(event))
      },
    }
    for (const [type, listener] of Object.entries(listeners)) canvas.addEventListener(type, listener)
    const observer =
      typeof IntersectionObserver === 'undefined'
        ? null
        : new IntersectionObserver(
            ([entry]) => {
              if (entry) setInView(entry.intersectionRatio >= VISIBLE)
            },
            { threshold: VISIBLE },
          )
    observer?.observe(canvas)
    return () => {
      for (const [type, listener] of Object.entries(listeners)) canvas.removeEventListener(type, listener)
      observer?.disconnect()
    }
  }, [])

  // El primer paso llega en cuanto puede correr; los demás, cada TOUR_STEP.
  useEffect(() => {
    if (!running) return undefined
    const timer = window.setTimeout(
      () => {
        setTour((step) => (step === null ? 0 : (step + 1) % order.length))
      },
      tour === null ? 0 : TOUR_STEP,
    )
    return () => {
      window.clearTimeout(timer)
    }
  }, [running, tour, order.length])

  // Puntero y foco fuera del lienzo: tras TOUR_RESUME se suelta el nodo del usuario y el recorrido sigue
  // desde el siguiente. En pausa el nodo queda, como antes del recorrido.
  useEffect(() => {
    if (engaged || user === null || stopped) return undefined
    const timer = window.setTimeout(() => {
      setUser(null)
      setTour((order.indexOf(user) + 1) % order.length)
    }, TOUR_RESUME)
    return () => {
      window.clearTimeout(timer)
    }
  }, [engaged, user, stopped, order])

  const toggleTour = () => {
    if (stopped && user !== null) {
      setUser(null)
      setTour((order.indexOf(user) + 1) % order.length)
    }
    setPaused(!stopped)
  }

  const ids = {
    title: `${uid}-title`,
    description: `${uid}-description`,
    panel: `${uid}-panel`,
    node: (id: string) => `${uid}-node-${id}`,
  }

  const canvas = (variant: 'wide' | 'narrow', layout: DiagramLayout) => (
    <svg
      className={variant === 'wide' ? styles.wide : styles.narrow}
      data-variant={variant}
      viewBox={`0 0 ${String(layout.width)} ${String(layout.height)}`}
      role="group"
      aria-labelledby={ids.title}
      aria-describedby={ids.description}
    >
      <defs>
        {(['arrow', 'arrow-active'] as const).map((marker) => (
          <marker
            key={marker}
            id={`${uid}-${variant}-${marker}`}
            viewBox="0 0 10 10"
            refX="10"
            refY="5"
            markerWidth="9"
            markerHeight="9"
            markerUnits="userSpaceOnUse"
            orient="auto-start-reverse"
          >
            <path className={marker === 'arrow' ? styles.arrow : styles.arrowActive} d="M0 0 L10 5 L0 10 z" />
          </marker>
        ))}
      </defs>
      <g aria-hidden="true">
        {layout.boundaries.map((boundary) => (
          <g key={boundary.id}>
            <rect
              className={styles.boundary}
              x={boundary.rect.x}
              y={boundary.rect.y}
              width={boundary.rect.w}
              height={boundary.rect.h}
            />
            <text className={styles.boundaryLabel} x={boundary.label.x} y={boundary.label.y}>
              {boundary.label.text}
            </text>
          </g>
        ))}
        {layout.edges.map((edge) => {
          const on = shown !== null && (edge.from === shown || edge.to === shown)
          return (
            <path
              key={edge.index}
              className={styles.edge}
              data-active={on || undefined}
              d={path(edge.points)}
              markerEnd={`url(#${uid}-${variant}-${on ? 'arrow-active' : 'arrow'})`}
            />
          )
        })}
        {layout.edges.flatMap((edge) =>
          edge.label
            ? [
                <g key={`label-${String(edge.index)}`}>
                  <rect
                    className={styles.labelBox}
                    x={edge.label.box.x}
                    y={edge.label.box.y}
                    width={edge.label.box.w}
                    height={edge.label.box.h}
                  />
                  <text className={styles.edgeLabel} x={edge.label.x} y={edge.label.y} textAnchor={edge.label.anchor}>
                    {edge.label.text}
                  </text>
                </g>,
              ]
            : [],
        )}
      </g>
      {layout.nodes.map((placed) => {
        const node = byId.get(placed.id)
        if (!node) return null
        const { x, y, w, h } = placed.rect
        const cx = x + w / 2
        const firstLine = y + h / 2 - ((placed.lines.length - 1) * TYPE.lineHeight) / 2 + TYPE.node * 0.36
        const activate = () => {
          setUser(node.id)
        }
        const onKeyDown = (event: KeyboardEvent<SVGGElement>) => {
          if (event.key === 'Escape') {
            setUser(null)
            setTour(null)
          } else if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault()
            activate()
          }
        }
        return (
          <g
            key={node.id}
            role="button"
            tabIndex={0}
            aria-label={node.label}
            aria-describedby={ids.node(node.id)}
            aria-controls={ids.panel}
            className={styles.node}
            data-kind={node.kind}
            data-active={shown === node.id || undefined}
            onFocus={activate}
            onMouseEnter={activate}
            onClick={activate}
            onKeyDown={onKeyDown}
          >
            <rect className={styles.ring} x={x - 5} y={y - 5} width={w + 10} height={h + 10} />
            <rect className={styles.box} x={x} y={y} width={w} height={h} />
            <text className={styles.nodeLabel} x={cx} y={firstLine} textAnchor="middle" aria-hidden="true">
              {placed.lines.map((line, i) => (
                <tspan key={`${String(i)}-${line}`} x={cx} dy={i === 0 ? 0 : TYPE.lineHeight}>
                  {line}
                </tspan>
              ))}
            </text>
          </g>
        )
      })}
    </svg>
  )

  return (
    <figure className={styles.figure}>
      <figcaption className={styles.caption}>
        <span id={ids.title} className={styles.title}>
          {graph.title}
        </span>{' '}
        <span id={ids.description}>{graph.description}</span> <span className={styles.note}>{strings.note}</span>
      </figcaption>
      {/* El nombre dice la acción que hará (patrón de carrusel de la APG), así que no lleva aria-pressed. */}
      <button
        type="button"
        className={styles.tour}
        aria-label={stopped ? strings.tourPlay : strings.tourPause}
        onClick={toggleTour}
      >
        <svg className={styles.glyph} viewBox="0 0 16 16" aria-hidden="true" focusable="false">
          <path d={stopped ? 'M4 2.5v11L13.5 8z' : 'M3.5 3h3v10h-3zM9.5 3h3v10h-3z'} />
        </svg>
      </button>
      <div ref={canvasRef} className={styles.canvas}>
        {canvas('wide', wide)}
        {canvas('narrow', narrow)}
      </div>
      {/* Sin aria-live: el recorrido no anuncia cada paso. Todos los detalles ocupan la misma celda y solo
          se ve el del nodo mostrado: el panel mide lo que el más alto y el recorrido no empuja la página. */}
      <div id={ids.panel} className={styles.panel}>
        <p className={styles.hint} data-shown={shown === null || undefined} aria-hidden={shown !== null || undefined}>
          {strings.hint}
        </p>
        {graph.nodes.map((node) => (
          <div
            key={node.id}
            className={styles.detail}
            data-shown={shown === node.id || undefined}
            aria-hidden={shown !== node.id || undefined}
          >
            <p className={styles.panelTitle}>
              {node.label} <span className={styles.kind}>{node.kindLabel}</span>
            </p>
            <p>{node.description}</p>
            {node.controls?.length ? (
              <>
                <p className={styles.panelSub}>{strings.controls}</p>
                <ul className={styles.list}>
                  {node.controls.map((control) => (
                    <li key={control}>{control}</li>
                  ))}
                </ul>
              </>
            ) : null}
          </div>
        ))}
      </div>
      <details className={styles.alt}>
        <summary className={styles.summary}>{strings.textAlternative}</summary>
        <p className={styles.panelSub}>{strings.components}</p>
        <ul className={styles.list}>
          {graph.nodes.map((node) => (
            <li key={node.id}>
              <strong>{node.label}</strong> ({node.kindLabel}).{' '}
              <span id={ids.node(node.id)}>
                {node.description}
                {node.controls?.length ? ` ${strings.controls}: ${node.controls.join('; ')}.` : ''}
              </span>
            </li>
          ))}
        </ul>
        <p className={styles.panelSub}>{strings.connections}</p>
        <ul className={styles.list}>
          {graph.edges.map((edge) => (
            <li key={`${edge.from}-${edge.to}`}>
              {strings.edge(labelOf(edge.from), labelOf(edge.to))}
              {edge.label ? `: ${edge.label}` : ''}
            </li>
          ))}
        </ul>
        {graph.boundaries?.length ? (
          <>
            <p className={styles.panelSub}>{strings.boundaries}</p>
            <ul className={styles.list}>
              {graph.boundaries.map((boundary) => (
                <li key={boundary.id}>
                  {boundary.label}: {boundary.nodes.map(labelOf).join(', ')}
                </li>
              ))}
            </ul>
          </>
        ) : null}
      </details>
    </figure>
  )
}
