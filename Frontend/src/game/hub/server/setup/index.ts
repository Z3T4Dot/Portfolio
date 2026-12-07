// Dirección del hub de 2026-10-19: instalación de srv-01 desde el portátil del rack. Punto de entrada
// para el integrador: al activar el rack, si srv-01 no está listo, se muestra ServerInstaller (que lee
// y despacha al estado del hub); la instalación corre en segundo plano en el HubProvider, y setupView
// da a cualquier pantalla (la sala incluida) los mismos datos: fase, avance, paso en curso y registro.
export { ServerInstaller, type ServerInstallerProps } from './ServerInstaller'
export {
  checkHostname,
  DEFAULT_PROFILE,
  HOSTNAME_DEFAULT,
  SETUP_TOTAL_MS,
  setupPlan,
  setupView,
  type SetupStep,
  type SetupView,
} from './plan'
