// Contrato de la ronda 5 (§5): las páginas del navegador del PC. Las que sirven los equipos (el panel del
// router, la página de estado de nginx en srv-01, las respuestas HTTP) son texto de sistema: en inglés
// en ambos idiomas (G11), marcado con lang. Lo que explica (el recuadro "Qué significa"), los sitios de
// la internet simulada y la página de inicio siguen el idioma del sitio.
import { tr, type L10n, type Locale } from '../../core/types'
import { WAN_IP } from '../apps/network'
import type { RouterStatus, ServerStatusPage, SiteHost } from './backend'
import { BOOKMARKS, browserCopy, errorCopy, fill, homeCopy, httpFallback, httpMeaning, pageCopy } from './copy'
import { Inline } from './guide/inline'
import { cx } from '../apps/cx'
import { Explain, PageHeading, SimLink } from './nav'
import { ERROR_CODES, type NetError, type Page } from './resolve'
import { GUIDE_INDEX } from './urls'
import styles from './BrowserApp.module.css'

/** lang de lo que es sistema (inglés) dentro de una página en español. */
const systemLang = (locale: Locale): string | undefined => (locale === 'en' ? undefined : 'en')

const linkText = (link: RouterStatus['clients'][number]['link']): string =>
  link === 'wifi' ? 'wifi (2.4 GHz)' : 'ethernet · port 1'
const leaseText = (lease: RouterStatus['clients'][number]['lease']): string =>
  lease === 'dhcp' ? 'DHCP · 24h' : 'static'

export function HomePage({ locale, online }: { locale: Locale; online: boolean }) {
  const t = (text: L10n) => tr(text, locale)
  return (
    <div className={styles.page}>
      <PageHeading>{t(homeCopy.title)}</PageHeading>
      <p className={styles.lede}>{t(homeCopy.lede)}</p>
      {online ? null : <p className={styles.warnBox}>{t(homeCopy.offline)}</p>}
      <h4 className={styles.h4}>{t(homeCopy.bookmarks)}</h4>
      <ul className={styles.bookmarks}>
        {BOOKMARKS.map((bookmark) => (
          <li key={bookmark.url} className={styles.bookmark}>
            <SimLink href={bookmark.url}>{t(bookmark.title)}</SimLink>
            <span className={styles.bookmarkUrl} translate="no">
              {bookmark.url}
            </span>
            <span className={styles.bookmarkNote}>{t(bookmark.note)}</span>
          </li>
        ))}
      </ul>
      <p className={styles.dim}>{t(homeCopy.noSearch)}</p>
    </div>
  )
}

export function RouterPage({ data, locale }: { data: RouterStatus; locale: Locale }) {
  return (
    <div className={styles.page}>
      <div className={styles.device} lang={systemLang(locale)} translate="no">
        <PageHeading lang={systemLang(locale)}>casa-lab · Router status</PageHeading>
        <p className={styles.dim}>Read-only panel · generated {data.at}</p>
        <h4 className={styles.h4}>Internet (WAN)</h4>
        <dl className={styles.facts}>
          <dt>Status</dt>
          <dd>Connected</dd>
          <dt>Public IP</dt>
          <dd>{data.wanIp}</dd>
          <dt>Gateway</dt>
          <dd>{data.wanGateway}</dd>
          <dt>DNS</dt>
          <dd>{data.dns}</dd>
        </dl>
        <h4 className={styles.h4}>Wireless</h4>
        <dl className={styles.facts}>
          <dt>SSID</dt>
          <dd>{data.ssid}</dd>
          <dt>Security</dt>
          <dd>WPA2-PSK</dd>
          <dt>Channel</dt>
          <dd>6</dd>
        </dl>
        <h4 className={styles.h4}>LAN</h4>
        <dl className={styles.facts}>
          <dt>Address</dt>
          <dd>{data.lan}</dd>
          <dt>DHCP server</dt>
          <dd>enabled · local zone lab.test</dd>
        </dl>
        <div className={cx(styles.tableWrap, styles.clientTable)}>
          <table className={styles.table}>
            <caption className={styles.caption}>Clients</caption>
            <thead>
              <tr>
                <th scope="col">Host</th>
                <th scope="col">IP</th>
                <th scope="col">MAC</th>
                <th scope="col">Link</th>
                <th scope="col">Lease</th>
              </tr>
            </thead>
            <tbody>
              {data.clients.map((client) => (
                <tr key={client.host}>
                  <th scope="row">{client.host}</th>
                  <td>{client.ip}</td>
                  <td>{client.mac}</td>
                  <td>{linkText(client.link)}</td>
                  <td>{leaseText(client.lease)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {/* En una ventana angosta, la misma información en fichas (solo se muestra una de las dos). */}
        <div className={styles.clientCards}>
          <p className={styles.caption}>Clients</p>
          <ul className={styles.cards}>
            {data.clients.map((client) => (
              <li key={client.host} className={styles.card}>
                <dl className={styles.facts}>
                  <dt>Host</dt>
                  <dd>{client.host}</dd>
                  <dt>IP</dt>
                  <dd>{client.ip}</dd>
                  <dt>MAC</dt>
                  <dd>{client.mac}</dd>
                  <dt>Link</dt>
                  <dd>{linkText(client.link)}</dd>
                  <dt>Lease</dt>
                  <dd>{leaseText(client.lease)}</dd>
                </dl>
              </li>
            ))}
          </ul>
        </div>
      </div>
      <Explain locale={locale}>
        <p className={styles.explainText}>{tr(pageCopy.routerExplain, locale)}</p>
        <p className={styles.explainText}>{tr(browserCopy.frozen, locale)}</p>
      </Explain>
    </div>
  )
}

export function ServerPage({ data, locale }: { data: ServerStatusPage; locale: Locale }) {
  return (
    <div className={styles.page}>
      <div className={styles.device} lang={systemLang(locale)} translate="no">
        <PageHeading lang={systemLang(locale)}>{data.hostname} · OpsServer 1.0</PageHeading>
        <p className={styles.dim}>Served by nginx · generated by ops-status at {data.at} (simulated)</p>
        <dl className={styles.facts}>
          <dt>Host</dt>
          <dd>
            {data.hostname} ({data.ip})
          </dd>
          <dt>API version</dt>
          <dd>{data.version}</dd>
          <dt>Health check</dt>
          <dd>
            <SimLink href={`http://${data.ip}/api/health`}>/api/health</SimLink>
          </dd>
        </dl>
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <caption className={styles.caption}>Units</caption>
            <thead>
              <tr>
                <th scope="col">Unit</th>
                <th scope="col">Port</th>
                <th scope="col">State</th>
              </tr>
            </thead>
            <tbody>
              {data.units.map((unit) => (
                <tr key={unit.unit} className={unit.active ? undefined : styles.rowBad}>
                  <th scope="row">{unit.unit}</th>
                  <td>{unit.port}</td>
                  <td>{unit.state}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <Explain locale={locale}>
        <p className={styles.explainText}>{tr(pageCopy.serverExplain, locale)}</p>
        <p className={styles.explainText}>{tr(browserCopy.frozen, locale)}</p>
      </Explain>
    </div>
  )
}

export function SitePage({ site, host, locale }: { site: SiteHost | null; host: string; locale: Locale }) {
  const t = (text: L10n) => tr(text, locale)
  switch (site) {
    case null:
      // Otra dirección de la internet simulada (un rango de documentación): contesta, pero no hay nada.
      return (
        <div className={styles.page}>
          <PageHeading>
            <span translate="no">{host}</span>
          </PageHeading>
          <p className={styles.lede}>{t(pageCopy.siteLede)}</p>
          <p>
            <SimLink href={GUIDE_INDEX}>{t(pageCopy.docsLink)}</SimLink>
          </p>
        </div>
      )
    case 'docs.ops.example':
      return (
        <div className={styles.page}>
          <PageHeading>{t(pageCopy.docsTitle)}</PageHeading>
          <p className={styles.lede}>
            {t(pageCopy.docsLede)} <SimLink href={GUIDE_INDEX}>{t(pageCopy.docsLink)}</SimLink>.
          </p>
          <h4 className={styles.h4}>{t(pageCopy.docsNews)}</h4>
          <p>{t(pageCopy.docsNewsItems)}</p>
        </div>
      )
    case 'ops.example':
      return (
        <div className={styles.page}>
          <PageHeading>{t(pageCopy.opsTitle)}</PageHeading>
          <p className={styles.lede}>{t(pageCopy.opsLede)}</p>
          <p>
            <SimLink href="https://docs.ops.example/">docs.ops.example</SimLink>
          </p>
        </div>
      )
    case 'ip.example':
      return (
        <div className={styles.page}>
          <PageHeading>{t(pageCopy.ipTitle)}</PageHeading>
          <p className={styles.lede}>
            {t(pageCopy.ipYours)}{' '}
            <strong className={styles.bigIp} translate="no">
              {WAN_IP}
            </strong>
          </p>
          <Explain locale={locale}>
            <p className={styles.explainText}>{fill(t(pageCopy.ipExplain), { wan: WAN_IP })}</p>
          </Explain>
        </div>
      )
  }
}

/** JSON con sangría, como lo muestra el visor de un navegador. */
function pretty(body: string): string {
  try {
    return JSON.stringify(JSON.parse(body), null, 2)
  } catch {
    return body
  }
}

export function HttpPage({ page, locale }: { page: Extract<Page, { kind: 'http' }>; locale: Locale }) {
  const meaning = httpMeaning[page.status] ?? httpFallback
  const line = `HTTP/1.1 ${String(page.status)} ${page.reason}`
  return (
    <div className={styles.page}>
      {page.json ? (
        <div lang={systemLang(locale)} translate="no">
          <PageHeading lang={systemLang(locale)}>{line}</PageHeading>
          <p className={styles.dim}>
            Server: {page.server} · Content-Type: application/json · {tr(pageCopy.json, locale)}
          </p>
          <pre className={styles.json}>
            <code>{pretty(page.body)}</code>
          </pre>
        </div>
      ) : (
        <div className={styles.serverError} lang={systemLang(locale)} translate="no">
          <PageHeading lang={systemLang(locale)}>
            {String(page.status)} {page.reason}
          </PageHeading>
          <hr className={styles.rule} />
          <p>{page.server}</p>
        </div>
      )}
      <Explain locale={locale}>
        <p className={styles.explainText}>{tr(meaning, locale)}</p>
      </Explain>
    </div>
  )
}

export function ErrorPage({ error, host, locale }: { error: NetError; host: string; locale: Locale }) {
  const t = (text: L10n) => tr(text, locale)
  const copy = errorCopy[error]
  return (
    <div className={styles.page}>
      <div className={styles.error}>
        <svg
          className={styles.errorIcon}
          viewBox="0 0 16 16"
          shapeRendering="crispEdges"
          aria-hidden="true"
          focusable="false"
        >
          <path d="M3 1h7l3 3v11H3zM4 2v12h8V5H9V2z" />
          <path d="M6 7h1v1H6zM9 7h1v1H9zM6 11h4v1H6zM5 12h1v1H5zM10 12h1v1h-1z" />
        </svg>
        <PageHeading>{t(copy.title)}</PageHeading>
        <p className={styles.errorDetail}>{fill(t(copy.detail), { host })}</p>
        <p className={styles.errorCode} translate="no">
          {ERROR_CODES[error]}
        </p>
      </div>
      <Explain locale={locale}>
        <p className={styles.explainText}>{t(copy.means)}</p>
        <p className={styles.explainText}>
          <Inline text={t(copy.next)} locale={locale} />
        </p>
      </Explain>
    </div>
  )
}
