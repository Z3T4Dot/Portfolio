// Blueprint 02 §Sitemap V1 (/:lang/architecture/decisions/:id/; el id es el número de cuatro cifras), 10
// §Formato, 04 §Flujo de datos (loader por lang y slug, 404 si no existe), 12 (título del ADR,
// descripción propia, og:type article) y 05 verificación 10 (un draft solo existe en la vista previa de
// desarrollo).
//
// Se registra en routes.ts solo si hay ADRs publicados o vista previa de borradores, así que no usa los
// tipos de typegen (`./+types/adr` no existe mientras la ruta no está en la tabla).
import { data, useLoaderData, type LoaderFunctionArgs, type MetaFunction } from 'react-router'
import { SHOW_DRAFTS } from '../env'
import { AdrPage } from '../features/architecture'
import { adrData } from '../features/architecture/data'
import { isLocale } from '../i18n'
import { buildMeta } from '../seo/meta'

// Con ssr:false corre solo en el build (o en el servidor de desarrollo). El cliente recibe únicamente
// el ADR de la página, ya en su idioma, nunca el índice completo.
export function loader({ params }: LoaderFunctionArgs) {
  const lang = params.lang
  const entry = isLocale(lang) ? adrData(lang, params.slug, { includeDrafts: SHOW_DRAFTS }) : null
  if (!entry) throw data(null, { status: 404 })
  return entry
}

export const meta: MetaFunction<typeof loader> = ({ loaderData }) => {
  if (!loaderData) return []
  return buildMeta({
    target: { routeId: 'adr', slug: loaderData.slug },
    locale: loaderData.locale,
    title: `ADR-${loaderData.number}: ${loaderData.title}`,
    description: loaderData.description,
    ogType: 'article',
  })
}

export default function Adr() {
  return <AdrPage data={useLoaderData<typeof loader>()} />
}
