// Contrato de la ronda 5 (§5) y Blueprint 09 §12 (accesibilidad): el navegador del PC ("Navegador"),
// una ventana del escritorio de OpsOS. Todo es simulado: ninguna dirección sale de esta página.
// - Barra con Atrás, Adelante, Recargar (Detener mientras carga) e Inicio, y la dirección editable.
//   Delante de la dirección, si la conexión es un archivo local, HTTP sin cifrar o HTTPS.
// - Cada carga espera lo que tardaría (resolve.ts): el disco casi nada, la LAN un poco, internet más y
//   un timeout unos segundos, con el aviso a la vista. Mientras tanto se ve la página anterior, como en
//   un navegador real; al llegar, la nueva reemplaza a la otra y entra al historial.
// - Accesibilidad: enlaces y botones de verdad, una región viva cortés anuncia el resultado de cada
//   carga, y al seguir un enlace o escribir una dirección el foco va al título de la página nueva (los
//   botones de la barra conservan el foco). Se usa con el teclado y cabe en 360 px.
// - Lo que dice la simulación pasa por un único adaptador (backend.ts, vía resolve.ts).
import { useCallback, useEffect, useId, useMemo, useRef, useState, type SubmitEvent } from 'react'
import { tr, type L10n, type Locale } from '../../core/types'
import { PC_IP } from '../apps/network'
import { useHub, useHubStore } from '../state/HubProvider'
import { setupOf } from '../state/store'
import { browserCopy, errorCopy, fill, guideCopy, homeCopy } from './copy'
import { GuideView } from './guide/GuideView'
import { NavProvider, type BrowserNav } from './nav'
import { httpAction } from './backend'
import { ErrorPage, HomePage, HttpPage, RouterPage, ServerPage, SitePage } from './pages'
import { ERROR_CODES, load, WAIT_MS, type Load, type Page, type Wait } from './resolve'
import { addressOf, HOME_URL, normalizeAddress } from './urls'
import styles from './BrowserApp.module.css'

export interface BrowserAppProps {
  locale: Locale
  /** Dirección con la que abre (por defecto about:home). Sirve para abrirlo ya en la guía. */
  initialUrl?: string
  /** Cuánto espera cada carga (ms). Por defecto, WAIT_MS; los tests pasan 0 para no esperar. */
  delay?: (wait: Wait) => number
}

interface Shown {
  /** Lo que se ve en la barra: la dirección normalizada (o lo escrito, si no era una dirección). */
  readonly url: string
  readonly load: Load
  /** Contador de cargas: cada página nueva se monta de cero (y su título puede tomar el foco). */
  readonly seq: number
}

interface Pending {
  readonly url: string
  readonly host: string
  readonly wait: Wait
}

type How = 'push' | 'reload' | { readonly index: number }

const DEFAULT_DELAY = (wait: Wait): number => WAIT_MS[wait]

/** Lo que se dice de la conexión delante de la dirección. */
function schemeLabel(url: string): L10n | null {
  if (url.startsWith('about:')) return browserCopy.schemeAbout
  if (url.startsWith('file:')) return browserCopy.schemeFile
  if (url.startsWith('https:')) return browserCopy.schemeHttps
  if (url.startsWith('http:')) return browserCopy.schemeHttp
  return null
}

/** El título de una página (para la región viva). */
function titleOf(page: Page, locale: Locale): string {
  switch (page.kind) {
    case 'home':
      return tr(homeCopy.title, locale)
    case 'guide':
      return tr(guideCopy.title, locale)
    case 'router':
      return 'casa-lab · Router status'
    case 'server':
      return `${page.data.hostname} · OpsServer 1.0`
    case 'site':
      return page.site ?? page.host
    case 'http':
      return `${String(page.status)} ${page.reason}`
    case 'error':
      return `${tr(errorCopy[page.error].title, locale)} (${ERROR_CODES[page.error]})`
  }
}

export function BrowserApp({ locale, initialUrl = HOME_URL, delay = DEFAULT_DELAY }: BrowserAppProps) {
  const { snapshot, dispatch } = useHub()
  const store = useHubStore()
  const id = useId()
  const t = (text: L10n) => tr(text, locale)
  const online = snapshot.wifi?.connected === true

  const [shown, setShown] = useState<Shown>(() => {
    const url = normalizeAddress(initialUrl)
    return { url: url ?? initialUrl, load: load(snapshot, url, initialUrl), seq: 0 }
  })
  const [history, setHistory] = useState<{ entries: readonly string[]; index: number }>(() => ({
    entries: [shown.url],
    index: 0,
  }))
  const [pending, setPending] = useState<Pending | null>(null)
  const [slow, setSlow] = useState(false)
  const [draft, setDraft] = useState(shown.url)
  const [announce, setAnnounce] = useState('')

  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const slowTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const wantFocus = useRef(false)
  const contentRef = useRef<HTMLDivElement>(null)
  const seq = useRef(0)

  const clearTimers = () => {
    clearTimeout(timer.current)
    clearTimeout(slowTimer.current)
  }
  useEffect(() => clearTimers, [])

  const go = (raw: string, how: How, focus: boolean) => {
    clearTimers()
    const url = normalizeAddress(raw)
    const display = url ?? raw.trim()
    // La respuesta es la del momento de pedir: se lee el hub ahora, no el del último render.
    const result = load(store?.getSnapshot() ?? snapshot, url, raw)
    // Una petición que llegó a un servidor es tráfico de verdad: se manda a la simulación desde aquí (un
    // clic o Enter, nunca un render) y queda en el access.log de nginx, el journal y el mapa de red.
    if (result.sent && url !== null) dispatch(httpAction(url))
    const commit = () => {
      seq.current += 1
      wantFocus.current = focus
      setShown({ url: display, load: result, seq: seq.current })
      setPending(null)
      setSlow(false)
      setDraft(display)
      setHistory((current) => {
        if (how === 'reload') return current
        if (how === 'push') {
          const entries = [...current.entries.slice(0, current.index + 1), display]
          return { entries, index: entries.length - 1 }
        }
        return { entries: current.entries, index: how.index }
      })
      const page = result.page
      setAnnounce(
        page.kind === 'error'
          ? fill(t(browserCopy.failed), { code: ERROR_CODES[page.error] })
          : fill(t(browserCopy.loaded), { title: titleOf(page, locale) }),
      )
      if (contentRef.current) contentRef.current.scrollTop = 0
    }
    const ms = delay(result.wait)
    if (ms <= 0) {
      commit()
      return
    }
    const host = url ? (addressOf(url)?.host ?? url) : display
    setPending({ url: display, host, wait: result.wait })
    setSlow(false)
    setDraft(display)
    setAnnounce(fill(t(browserCopy.loading), { url: display }))
    timer.current = setTimeout(commit, ms)
    if (result.wait === 'timeout' || result.wait === 'proxy') {
      slowTimer.current = setTimeout(() => {
        setSlow(true)
      }, ms / 2)
    }
  }

  const stop = () => {
    clearTimers()
    setPending(null)
    setSlow(false)
    setDraft(shown.url)
    setAnnounce(t(browserCopy.stopped))
  }

  const nav = useMemo<BrowserNav>(
    () => ({
      navigate: (url) => {
        goRef.current(url, 'push', true)
      },
      takeFocus: () => {
        const want = wantFocus.current
        wantFocus.current = false
        return want
      },
    }),
    [],
  )
  // La función de navegar cambia en cada render (lee el estado del momento); el contexto es estable y
  // llama a la última.
  const goRef = useRef(go)
  useEffect(() => {
    goRef.current = go
  })

  const onSubmit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (draft.trim() === '') return
    go(draft, 'push', true)
  }

  const canBack = history.index > 0
  const canForward = history.index < history.entries.length - 1
  const step = useCallback(
    (delta: number) => {
      const index = history.index + delta
      const url = history.entries[index]
      if (url !== undefined) goRef.current(url, { index }, false)
    },
    [history],
  )

  const scheme = schemeLabel(shown.url)
  const user = snapshot.os.user ?? 'operator'
  const server = setupOf(snapshot).profile?.hostname ?? 'srv-01'
  const addressId = `${id}-address`
  const schemeId = `${id}-scheme`

  return (
    <div className={styles.app}>
      <form className={styles.bar} onSubmit={onSubmit} noValidate>
        <div className={styles.buttons} role="group" aria-label={t(browserCopy.toolbar)}>
          <button
            type="button"
            className={styles.tool}
            disabled={!canBack}
            aria-label={t(browserCopy.back)}
            title={t(browserCopy.back)}
            onClick={() => {
              step(-1)
            }}
          >
            <span aria-hidden="true">←</span>
          </button>
          <button
            type="button"
            className={styles.tool}
            disabled={!canForward}
            aria-label={t(browserCopy.forward)}
            title={t(browserCopy.forward)}
            onClick={() => {
              step(1)
            }}
          >
            <span aria-hidden="true">→</span>
          </button>
          {pending ? (
            <button
              type="button"
              className={styles.tool}
              aria-label={t(browserCopy.stop)}
              title={t(browserCopy.stop)}
              onClick={stop}
            >
              <span aria-hidden="true">✕</span>
            </button>
          ) : (
            <button
              type="button"
              className={styles.tool}
              aria-label={t(browserCopy.reload)}
              title={t(browserCopy.reload)}
              onClick={() => {
                go(shown.url, 'reload', false)
              }}
            >
              <span aria-hidden="true">↻</span>
            </button>
          )}
          <button
            type="button"
            className={styles.tool}
            aria-label={t(browserCopy.home)}
            title={t(browserCopy.home)}
            onClick={() => {
              go(HOME_URL, 'push', false)
            }}
          >
            <span aria-hidden="true">⌂</span>
          </button>
        </div>
        <div className={styles.addressRow}>
          {scheme ? (
            <span
              id={schemeId}
              className={styles.scheme}
              data-scheme={shown.url.split(':')[0]}
              title={shown.url.startsWith('http:') ? t(browserCopy.schemeHttpWhy) : undefined}
            >
              {t(scheme)}
            </span>
          ) : null}
          <input
            id={addressId}
            className={styles.address}
            type="text"
            inputMode="url"
            value={draft}
            aria-label={t(browserCopy.address)}
            aria-describedby={scheme ? schemeId : undefined}
            onChange={(event) => {
              setDraft(event.currentTarget.value)
            }}
            onFocus={(event) => {
              event.currentTarget.select()
            }}
            autoComplete="off"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="go"
            translate="no"
          />
        </div>
      </form>

      {pending ? (
        <div className={styles.loading}>
          <span className={styles.loadingBar} aria-hidden="true" />
          <p className={styles.loadingText}>
            {['timeout', 'dns', 'arp', 'proxy'].includes(pending.wait)
              ? fill(t(browserCopy.waiting), { host: pending.host })
              : fill(t(browserCopy.loading), { url: pending.url })}
          </p>
          {slow ? (
            <p className={styles.loadingText}>
              {t(pending.wait === 'proxy' ? browserCopy.waitingProxy : browserCopy.waitingLong)}
            </p>
          ) : null}
        </div>
      ) : null}

      {/* La página es una región con nombre; se desplaza sola y se alcanza con Tab para leerla con
          las flechas (WCAG 2.1.1). */}
      <div
        ref={contentRef}
        className={styles.content}
        role="region"
        aria-label={t(browserCopy.content)}
        aria-busy={pending ? true : undefined}
        // eslint-disable-next-line jsx-a11y-x/no-noninteractive-tabindex -- región desplazable (ver arriba)
        tabIndex={0}
      >
        <NavProvider value={nav}>
          <PageView
            key={shown.seq}
            page={shown.load.page}
            locale={locale}
            online={online}
            user={user}
            server={server}
          />
        </NavProvider>
      </div>

      <p className={styles.status}>
        <span className={styles.statusNet} data-online={online ? '' : undefined}>
          {online ? fill(t(browserCopy.netOnline), { ip: PC_IP }) : t(browserCopy.netOffline)}
        </span>{' '}
        <span className={styles.tag}>{t(browserCopy.simulated)}</span>
      </p>
      <p className="visually-hidden" role="status" aria-live="polite" aria-atomic="true">
        {announce}
      </p>
    </div>
  )
}

function PageView({
  page,
  locale,
  online,
  user,
  server,
}: {
  page: Page
  locale: Locale
  online: boolean
  user: string
  server: string
}) {
  switch (page.kind) {
    case 'home':
      return <HomePage locale={locale} online={online} />
    case 'guide':
      return <GuideView page={page.page} locale={locale} user={user} server={server} />
    case 'router':
      return <RouterPage data={page.data} locale={locale} />
    case 'server':
      return <ServerPage data={page.data} locale={locale} />
    case 'site':
      return <SitePage site={page.site} host={page.host} locale={locale} />
    case 'http':
      return <HttpPage page={page} locale={locale} />
    case 'error':
      return <ErrorPage error={page.error} host={page.host} locale={locale} />
  }
}
