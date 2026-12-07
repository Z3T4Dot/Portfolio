// Blueprint 02 §Sitemap V1 y §Architecture (este sitio): /:lang/architecture/. 04 §Flujo de datos: el
// loader corre en el build y el cliente recibe solo lo que devuelve; los ADRs `draft` nunca viajan en el
// JS ni en el `.data` de producción (05, verificación 10).
import { data } from 'react-router'
import type { Route } from './+types/architecture'
import { SHOW_DRAFTS } from '../env'
import { ArchitecturePage } from '../features/architecture'
import { architectureData } from '../features/architecture/data'
import { isLocale } from '../i18n'
import { pageMeta } from '../seo/meta'

export function loader({ params }: Route.LoaderArgs) {
  if (!isLocale(params.lang)) throw data(null, { status: 404 })
  return architectureData(params.lang, { includeDrafts: SHOW_DRAFTS })
}

export function meta({ params }: Route.MetaArgs) {
  return pageMeta('architecture', params.lang)
}

export default function Architecture({ loaderData }: Route.ComponentProps) {
  return <ArchitecturePage data={loaderData} />
}
