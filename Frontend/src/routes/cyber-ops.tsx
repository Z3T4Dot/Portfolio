// Blueprint 02 §Sitemap V1: /:lang/cyber-ops/ (hub del juego, id cyberOps.hub de 09 §3.1). Desde
// 2026-10-19 las misiones se juegan dentro del juego: no hay páginas de misión. 09 §4.1: el
// juego solo entra por import dinámico desde su ruta, así su código no viaja en el resto del sitio. El
// prerender espera al chunk (como la prosa de los casos), así que la sala y la lista de misiones están
// en el HTML; el escritorio de ventanas existe solo en el cliente.
// Navegando dentro del sitio, el clientLoader espera al chunk antes de cambiar de ruta: el juego se pinta
// en el mismo render, así su título existe cuando la View Transition toma la foto de la página nueva y
// viaja desde el título de la anterior (elemento compartido, styles/base.css).
import { Suspense, lazy, useMemo, useState } from 'react'
import type { Route } from './+types/cyber-ops'
import type { HubPage as HubPageComponent } from '../game/hub/HubPage'
import { href, useLocale } from '../i18n'
import { pageMeta } from '../seo/meta'

let loaded: typeof HubPageComponent | undefined
const loadHub = () =>
  import('../game/hub/HubPage').then((module) => {
    loaded = module.HubPage
    return module.HubPage
  })

const LazyHubPage = lazy(() => loadHub().then((component) => ({ default: component })))

export async function clientLoader() {
  await loadHub()
  return null
}

export function meta({ params }: Route.MetaArgs) {
  return pageMeta('cyberOpsHub', params.lang)
}

export default function CyberOps() {
  const { locale } = useLocale()
  // Se decide al montar y no cambia: con el chunk ya cargado, directo; si no (prerender e hidratación),
  // lazy.
  const [HubPage] = useState(() => loaded ?? LazyHubPage)
  const links = useMemo(
    () => ({
      securityLab: href('securityLab', locale),
      cases: href('work', locale),
      about: href('about', locale),
    }),
    [locale],
  )
  return (
    <Suspense fallback={null}>
      <HubPage locale={locale} links={links} />
    </Suspense>
  )
}
