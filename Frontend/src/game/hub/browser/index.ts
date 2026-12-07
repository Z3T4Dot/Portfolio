// Contrato de la ronda 5 (§5): el navegador del PC. Punto de entrada para el integrador:
// - BrowserApp: el cuerpo de la ventana "Navegador" (título: browserCopy.title). Lee el hub con useHub().
// - guideUrl / GUIDE_INDEX / HOME_URL: para abrirlo ya en una página (prop initialUrl), por ejemplo desde
//   el Monitor o el `help` de la terminal ("abre la Guía de OpsOS").
// - El adaptador con la simulación está en backend.ts (lookup, reach, httpGet, routerStatus,
//   serverStatus) y el del mapa de red, en apps/network.ts (trafficOf): se re-apuntan ahí.
export { BrowserApp, type BrowserAppProps } from './BrowserApp'
export { browserCopy } from './copy'
export { loadGuide } from './guide/GuideView'
export { CHAPTERS, chapterUrl, GUIDE_INDEX, guideUrl, HOME_URL, type ChapterId, type GuidePage } from './urls'
