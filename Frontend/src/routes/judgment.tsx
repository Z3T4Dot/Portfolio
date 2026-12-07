// Blueprint 02 §Sitemap V1 y §Engineering Judgment: /:lang/judgment/ (índice de ensayos con su tesis).
// 04 §Flujo de datos: el loader corre en el build y el cliente recibe solo lo que devuelve; los ensayos
// `draft` nunca viajan en el JS ni en el `.data` de producción (05, verificación 10).
import { data } from 'react-router'
import type { Route } from './+types/judgment'
import { SHOW_DRAFTS } from '../env'
import { JudgmentPage } from '../features/judgment'
import { judgmentData } from '../features/judgment/data'
import { isLocale } from '../i18n'
import { pageMeta } from '../seo/meta'

export function loader({ params }: Route.LoaderArgs) {
  if (!isLocale(params.lang)) throw data(null, { status: 404 })
  return judgmentData(params.lang, { includeDrafts: SHOW_DRAFTS })
}

export function meta({ params }: Route.MetaArgs) {
  return pageMeta('judgment', params.lang)
}

export default function Judgment({ loaderData }: Route.ComponentProps) {
  return <JudgmentPage data={loaderData} />
}
