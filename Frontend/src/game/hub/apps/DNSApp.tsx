// Ampliación de la ronda 5 (DNS del laboratorio) y Blueprint 09 §1.4 / §12: la app DNS del PC. La zona
// lab.test vive en el router casa-lab (10.0.9.1); esta ventana la lee y la cambia por la red, así que sin
// wifi no muestra nada (lo dice). Los registros están en `snapshot.dnsRecords` (acciones `dns/upsert` y
// `dns/remove`); los resuelven nslookup, dig, curl y el Navegador con el mismo resolvedor (apps/dns.ts).
// - Tabla de registros: los fijos del router y los del jugador, con "Eliminar <nombre>" en los suyos.
// - Formulario con errores por campo (aria-invalid + aria-describedby) y el foco en el primero mal.
// - Consulta: la misma respuesta que nslookup (NXDOMAIN si no existe). Resultados en role="status".
import { useId, useRef, useState, type SubmitEvent } from 'react'
import { tr, type L10n, type Locale } from '../../core/types'
import { DNS_BUILTINS } from '../net/dns'
import { useHub } from '../state/HubProvider'
import { worldOf } from '../state/store'
import shared from './apps.module.css'
import { appsCopy, fill } from './copy'
import { cx } from './cx'
import { checkRecord, isBuiltin, lookupName, RECORDS_MAX, ZONE, type FieldError, type RecordInput } from './dns'
import styles from './DNSApp.module.css'

export interface DNSAppProps {
  locale: Locale
}

const copy = appsCopy.dns
const ROUTER = '10.0.9.1'

const ERROR_TEXT: Readonly<Record<FieldError, L10n>> = {
  empty: copy.errEmpty,
  name: copy.errName,
  reserved: copy.errReserved,
  ipv4: copy.errIpv4,
  private: copy.errPrivate,
  ttl: copy.errTtl,
}

type Field = keyof RecordInput
const FIELDS: readonly Field[] = ['host', 'address', 'ttl']

export function DNSApp({ locale }: DNSAppProps) {
  const { snapshot, dispatch } = useHub()
  const id = useId()
  const t = (text: L10n) => tr(text, locale)
  const online = worldOf(snapshot).online
  const records = snapshot.dnsRecords ?? []

  const [input, setInput] = useState<RecordInput>({ host: '', address: '10.0.9.10', ttl: '300' })
  const [errors, setErrors] = useState<Partial<Record<Field, FieldError | null>>>({})
  const [message, setMessage] = useState('')
  const [query, setQuery] = useState('srv-01.lab.test')
  const [answer, setAnswer] = useState('')
  const refs = {
    host: useRef<HTMLInputElement>(null),
    address: useRef<HTMLInputElement>(null),
    ttl: useRef<HTMLInputElement>(null),
  }

  const change = (field: Field, value: string) => {
    setInput((current) => ({ ...current, [field]: value }))
    if (errors[field]) setErrors((current) => ({ ...current, [field]: null }))
  }

  const save = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault()
    const check = checkRecord(input)
    if (!check.ok) {
      setErrors(check.errors)
      setMessage('')
      const first = FIELDS.find((field) => check.errors[field] !== undefined)
      if (first) refs[first].current?.focus()
      return
    }
    const { record } = check
    const exists = records.some((item) => item.host === record.host)
    if (!exists && records.length >= RECORDS_MAX) {
      setErrors({})
      setMessage(t(copy.errFull))
      return
    }
    dispatch({ type: 'dns/upsert', record })
    setErrors({})
    setInput((current) => ({ ...current, host: '' }))
    setMessage(fill(t(exists ? copy.updated : copy.saved), { ...record }))
  }

  const ask = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (query.trim() === '') return
    const result = lookupName(snapshot, query)
    setAnswer(
      result.found
        ? fill(t(result.ttl === null ? copy.found : copy.foundTtl), {
            name: result.name,
            address: result.address,
            ttl: result.ttl ?? '',
          })
        : fill(t(copy.notFound), { name: result.name }),
    )
  }

  const fieldIds = (field: Field) => ({
    input: `${id}-${field}`,
    hint: `${id}-${field}-hint`,
    error: `${id}-${field}-error`,
  })

  return (
    <div className={cx(shared.app, styles.app)}>
      <p className={styles.caption}>
        {t(copy.caption)} <span className={shared.tag}>{t(appsCopy.simulated)}</span>
      </p>
      <dl className={styles.facts}>
        <dt>{t(copy.server)}</dt>
        <dd translate="no">casa-lab ({ROUTER}:53)</dd>
        <dt>{t(copy.zone)}</dt>
        <dd translate="no">{ZONE}</dd>
      </dl>

      {online ? (
        <>
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <caption className={styles.tableCaption}>{t(copy.records)}</caption>
              <thead>
                <tr>
                  <th scope="col">{t(copy.name)}</th>
                  <th scope="col">{t(copy.type)}</th>
                  <th scope="col">{t(copy.address)}</th>
                  <th scope="col">{t(copy.ttl)}</th>
                  <th scope="col">{t(copy.origin)}</th>
                  <th scope="col">
                    <span className="visually-hidden">{t(copy.actions)}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {[...DNS_BUILTINS, ...records].map((record) => {
                  const fixed = isBuiltin(record.host)
                  return (
                    <tr key={record.host}>
                      <th scope="row" translate="no">
                        {record.host}
                      </th>
                      <td translate="no">A</td>
                      <td translate="no">{record.address}</td>
                      <td>{fill(t(copy.seconds), { n: record.ttl })}</td>
                      <td>{t(fixed ? copy.builtin : copy.custom)}</td>
                      <td>
                        {fixed ? null : (
                          <button
                            type="button"
                            className={cx(shared.button, styles.small)}
                            aria-label={fill(t(copy.removeName), { host: record.host })}
                            onClick={() => {
                              dispatch({ type: 'dns/remove', host: record.host })
                              setMessage(fill(t(copy.removed), { host: record.host }))
                            }}
                          >
                            {t(copy.remove)}
                          </button>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          <form className={styles.form} onSubmit={save} noValidate aria-labelledby={`${id}-add`}>
            <h3 id={`${id}-add`} className={styles.heading}>
              {t(copy.add)}
            </h3>
            {FIELDS.map((field) => {
              const ids = fieldIds(field)
              const error = errors[field]
              const label = field === 'host' ? copy.nameLabel : field === 'address' ? copy.addressLabel : copy.ttlLabel
              const hint = field === 'host' ? copy.nameHint : field === 'address' ? copy.addressHint : copy.ttlHint
              return (
                <div key={field} className={styles.field}>
                  <label htmlFor={ids.input} className={styles.label}>
                    {t(label)}
                  </label>
                  <input
                    ref={refs[field]}
                    id={ids.input}
                    className={styles.input}
                    type="text"
                    inputMode={field === 'host' ? 'url' : 'decimal'}
                    value={input[field]}
                    onChange={(event) => {
                      change(field, event.currentTarget.value)
                    }}
                    aria-invalid={error ? true : undefined}
                    aria-describedby={error ? `${ids.error} ${ids.hint}` : ids.hint}
                    autoComplete="off"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    translate="no"
                  />
                  {error ? (
                    <p id={ids.error} className={styles.error}>
                      {t(ERROR_TEXT[error])}
                    </p>
                  ) : null}
                  <p id={ids.hint} className={shared.note}>
                    {t(hint)}
                  </p>
                </div>
              )
            })}
            <div className={styles.actions}>
              <button type="submit" className={cx(shared.button, shared.primary)}>
                {t(copy.save)}
              </button>
            </div>
          </form>
          <p role="status" className={styles.message}>
            {message}
          </p>

          <form className={styles.form} onSubmit={ask} aria-labelledby={`${id}-lookup`}>
            <h3 id={`${id}-lookup`} className={styles.heading}>
              {t(copy.lookup)}
            </h3>
            <div className={styles.field}>
              <label htmlFor={`${id}-query`} className="visually-hidden">
                {t(copy.lookup)}
              </label>
              <div className={styles.inline}>
                <input
                  id={`${id}-query`}
                  className={styles.input}
                  type="text"
                  inputMode="url"
                  value={query}
                  onChange={(event) => {
                    setQuery(event.currentTarget.value)
                  }}
                  aria-describedby={`${id}-query-hint`}
                  autoComplete="off"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  translate="no"
                />
                <button type="submit" className={shared.button}>
                  {t(copy.ask)}
                </button>
              </div>
              <p id={`${id}-query-hint`} className={shared.note}>
                {t(copy.lookupHint)}
              </p>
            </div>
            <p role="status" className={styles.answer} translate="no">
              {answer}
            </p>
          </form>
          <p className={shared.note}>{t(copy.simplified)}</p>
        </>
      ) : (
        <p className={styles.offline}>
          <span className={styles.offlineMark} aria-hidden="true">
            ✕
          </span>{' '}
          {t(copy.offline)}
        </p>
      )}
    </div>
  )
}
