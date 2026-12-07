// Blueprint 04 §Estructura de carpetas (una carpeta por feature) y 02 §Engineering Judgment. API pública
// de la feature para los componentes de las rutas. Los loaders importan ./data directamente: así el
// índice completo de contenido (con los `draft` y su prosa) nunca entra en el grafo del cliente.
export { EssayPage } from './EssayPage'
export { JudgmentPage } from './JudgmentPage'
export type { EssayData, JudgmentData } from './data'
