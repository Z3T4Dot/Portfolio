// Blueprint 02 §Sitemap V1: /:lang/security/ (Security hub, 08 §7.1, con el orden del 2026-10-19). 04 §Flujo
// de datos: el loader corre en el build y el cliente recibe solo lo que devuelve; los casos y ensayos
// `draft` nunca viajan en el JS ni en el `.data` de producción (05, verificación 10).
import { data } from 'react-router'
import type { Route } from './+types/security'
import { SHOW_DRAFTS } from '../env'
import { SecurityHubPage } from '../features/security'
import { securityHubData } from '../features/security/data'
import { isLocale } from '../i18n'
import { pageMeta } from '../seo/meta'

export function loader({ params }: Route.LoaderArgs) {
  if (!isLocale(params.lang)) throw data(null, { status: 404 })
  return securityHubData(params.lang, { includeDrafts: SHOW_DRAFTS })
}

export function meta({ params }: Route.MetaArgs) {
  return pageMeta('securityHub', params.lang)
}

export default function Security({ loaderData }: Route.ComponentProps) {
  return <SecurityHubPage data={loaderData} />
}
