// Blueprint 04 §Estructura de carpetas (features/architecture: página "cómo está hecho este sitio" y
// ADRs). API pública de la feature para los componentes de las rutas. Los loaders importan ./data
// directamente: así el índice completo de ADRs (con los `draft`) y su prosa nunca entran al cliente.
export { AdrPage } from './AdrPage'
export { ArchitecturePage } from './ArchitecturePage'
export type { AdrData, ArchitectureData } from './data'
