// Blueprint 02 §Sitemap V1: /:lang/security/wazuh-soc-lab/ (Wazuh SOC Lab por capítulos, 08 §7.2–§7.7).
// 04 §Flujo de datos: el loader corre en el build y el cliente recibe solo lo que devuelve, ya resuelto
// en su idioma; el contenido del lab no entra en el JS de la página (ADR-0013).
import { data } from 'react-router'
import type { Route } from './+types/security-lab'
import { LabPage } from '../features/security'
import { labPageData } from '../features/security/data'
import { isLocale } from '../i18n'
import { pageMeta } from '../seo/meta'

export function loader({ params }: Route.LoaderArgs) {
  if (!isLocale(params.lang)) throw data(null, { status: 404 })
  return labPageData(params.lang)
}

export function meta({ params }: Route.MetaArgs) {
  return pageMeta('securityLab', params.lang)
}

export default function SecurityLab({ loaderData }: Route.ComponentProps) {
  return <LabPage data={loaderData} />
}
