// Blueprint 04 §Estructura de carpetas (features/security: hub y Wazuh SOC Lab) y 08 §7. API pública de la
// feature para los componentes de las rutas. Los loaders importan ./data directamente: así el contenido
// del lab y los índices completos (con los `draft`) nunca entran en el grafo del cliente.
export { LabPage } from './LabPage'
export { SecurityHubPage } from './SecurityHubPage'
export type { LabPageData, SecurityHubData } from './data'
