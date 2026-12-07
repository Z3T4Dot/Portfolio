// Blueprint 09, apps del escritorio del hub (dirección de 2026-10-19): cuerpos de ventana que integra
// el gestor de ventanas. Cada una se adapta a su contenedor (container queries) desde ~280 px. Los
// datos del juego (puntos, misiones terminadas, servidor propio) llegan por props desde el store.
export { AboutApp, type AboutAppProps, type RealLink } from './AboutApp'
export {
  AboutIcon,
  appIcons,
  LogsIcon,
  MissionsIcon,
  NetworkIcon,
  PixelIcon,
  TerminalIcon,
  type IconProps,
} from './icons'
export { LogsApp, type LogsAppProps } from './LogsApp'
export { MissionsApp, type MissionsAppProps } from './MissionsApp'
export { NetworkApp, type NetworkAppProps } from './NetworkApp'
export { PC_IP, SERVER_HOST, SERVER_IP } from './network'
export { PointsBadge, type PointsBadgeProps } from './PointsBadge'
