// docs/spikes/d4-prerender.md, sorpresas 1 y 2 (consecuencia 2: entry de servidor propio, obligatorio).
import { renderToReadableStream } from 'react-dom/server'
import { ServerRouter, type EntryContext } from 'react-router'

// Con ssr:false este archivo solo se ejecuta en el build (prerender). Dos motivos para no usar el
// entry por defecto de React Router:
// 1. El prerender pide cada página sin user-agent, así que el entry por defecto usa onShellReady:
//    todo lo que está detrás de <Suspense> (la prosa MDX diferida) sale fuera de <main>, en un
//    <div hidden>, y necesita el script inline $RC de React para aparecer. Sin JS no se ve.
//    Esperar a `allReady` deja el HTML completo en su sitio y sin scripts de streaming.
//    `allReady` no basta para un límite grande: React saca del flujo todo <Suspense> cuyo HTML
//    supera `progressiveChunkSize` (unos 12 kB por defecto) aunque ya esté resuelto. Las hojas de
//    la Home lo superan, así que el límite se desactiva: en un build estático no hay streaming que
//    proteger.
// 2. Sin entry propio, `react-router build` agrega `isbot` a package.json y ejecuta `npm install`
//    con NODE_ENV=production, que borra las devDependencies de node_modules.
export default async function handleRequest(
  request: Request,
  responseStatusCode: number,
  responseHeaders: Headers,
  routerContext: EntryContext,
) {
  let status = responseStatusCode
  const body = await renderToReadableStream(<ServerRouter context={routerContext} url={request.url} />, {
    signal: request.signal,
    progressiveChunkSize: Number.POSITIVE_INFINITY,
    onError(error: unknown) {
      status = 500
      console.error(error)
    },
  })
  await body.allReady
  responseHeaders.set('Content-Type', 'text/html')
  return new Response(body, { headers: responseHeaders, status })
}
