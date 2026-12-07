// Blueprint 02 §Sitemap V1 (/:lang/judgment/:slug/) y §Engineering Judgment, 04 §Flujo de datos (loader
// por lang y slug; 404 si no existe), 12 (título `{ensayo} | Cesar Acosta`, la tesis como descripción,
// og:type article) y 05 verificación 10 (un draft solo existe en la vista previa de desarrollo).
//
// Se registra en routes.ts solo si hay ensayos publicados o vista previa de borradores, así que no usa
// los tipos de typegen (`./+types/essay` no existe mientras la ruta no está en la tabla).
import { data, useLoaderData, type LoaderFunctionArgs, type MetaFunction } from 'react-router'
import { SHOW_DRAFTS } from '../env'
import { EssayPage } from '../features/judgment'
import { essayData } from '../features/judgment/data'
import { isLocale } from '../i18n'
import { buildMeta } from '../seo/meta'

// Con ssr:false corre solo en el build (o en el servidor de desarrollo). El cliente recibe únicamente
// el ensayo pedido en su idioma (el `.data` de la página), nunca el índice ni la prosa de los demás.
export function loader({ params }: LoaderFunctionArgs) {
  const lang = params.lang
  const entry = isLocale(lang) ? essayData(lang, params.slug, { includeDrafts: SHOW_DRAFTS }) : null
  if (!entry) throw data(null, { status: 404 })
  return entry
}

export const meta: MetaFunction<typeof loader> = ({ loaderData }) => {
  if (!loaderData) return []
  return buildMeta({
    target: { routeId: 'essay', slug: loaderData.slug },
    locale: loaderData.locale,
    title: loaderData.title,
    description: loaderData.description,
    ogType: 'article',
  })
}

export default function Essay() {
  return <EssayPage data={useLoaderData<typeof loader>()} />
}
