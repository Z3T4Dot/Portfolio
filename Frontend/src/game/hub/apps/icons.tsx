// Blueprint 09 §4.3 (SVG para lo que es dibujo) y dirección del hub de 2026-10-19: iconos en pixel art
// para las barras de título y de tareas del escritorio, las insignias de misión y los nodos del mapa.
// Son decorativos (aria-hidden): el nombre accesible lo lleva siempre un texto al lado.
import { artPaths, GRID, type ArtId } from './pixels'
import styles from './icons.module.css'

export interface IconProps {
  /** Lado en píxeles CSS; múltiplos de 16 mantienen los píxeles enteros. */
  size?: number
  className?: string
}

export function PixelIcon({ art, size = GRID, className }: IconProps & { art: ArtId }) {
  return (
    <svg
      className={className ? `${styles.icon} ${className}` : styles.icon}
      viewBox={`0 0 ${GRID} ${GRID}`}
      width={size}
      height={size}
      shapeRendering="crispEdges"
      aria-hidden="true"
      focusable="false"
    >
      {artPaths(art).map(({ tone, d }) => (
        <path key={tone} className={styles[tone]} d={d} />
      ))}
    </svg>
  )
}

export const TerminalIcon = (props: IconProps) => <PixelIcon art="terminal" {...props} />
export const MissionsIcon = (props: IconProps) => <PixelIcon art="missions" {...props} />
export const NetworkIcon = (props: IconProps) => <PixelIcon art="network" {...props} />
export const LogsIcon = (props: IconProps) => <PixelIcon art="logs" {...props} />
export const AboutIcon = (props: IconProps) => <PixelIcon art="about" {...props} />

/** Icono de cada ventana, con las mismas claves que hubCopy.windows. */
export const appIcons = {
  terminal: TerminalIcon,
  missions: MissionsIcon,
  network: NetworkIcon,
  dns: NetworkIcon,
  logs: LogsIcon,
  about: AboutIcon,
} as const
