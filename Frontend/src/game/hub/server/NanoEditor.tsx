// Contrato de la ronda 5 §4.3: el editor nano que abre `sudo systemctl edit <unit>`. Un <textarea> real
// (accesible) sobre un marco con la cabecera de GNU nano y la barra de atajos; ^O escribe (pide el nombre
// y Enter), ^X sale (pregunta si guardar). Botones visibles para táctil. El contenido se LEE por la
// simulación (Restart=, WatchdogSec=…), nunca se ejecuta. Todo simulado.
import { useId, useRef, useState, type KeyboardEvent } from 'react'
import { tr, type L10n, type Locale } from '../../core/types'
import styles from './NanoEditor.module.css'

export interface NanoEditorProps {
  locale: Locale
  /** Ruta del archivo (override.conf), para la cabecera y el "File Name to Write". */
  path: string
  /** Contenido inicial (el drop-in guardado o la plantilla de systemd). */
  initial: string
  /** Guardar (^O + Enter): el texto se entrega para que la simulación lo lea. */
  onWrite: (text: string) => void
  /** Salir (^X): sale del editor (la consola vuelve al prompt). */
  onExit: () => void
  focusOnMount?: boolean
}

const t = (text: L10n, locale: Locale) => tr(text, locale)

const COPY = {
  write: { es: 'Escribir (^O)', en: 'Write Out (^O)' },
  exit: { es: 'Salir (^X)', en: 'Exit (^X)' },
  fileName: { es: 'Nombre del archivo a escribir', en: 'File Name to Write' },
  saveQuestion: { es: '¿Guardar el buffer modificado?', en: 'Save modified buffer?' },
  yes: { es: 'Sí (Y)', en: 'Yes (Y)' },
  no: { es: 'No (N)', en: 'No (N)' },
  cancel: { es: 'Cancelar (^C)', en: 'Cancel (^C)' },
  wrote: { es: 'Escrito', en: 'Wrote' },
  label: { es: 'Contenido del archivo (drop-in de systemd)', en: 'File contents (systemd drop-in)' },
  simulated: {
    es: 'Simulado: nada se ejecuta; la simulación lee las claves.',
    en: 'Simulated: nothing runs; the simulation reads the keys.',
  },
} satisfies Record<string, L10n>

type Prompt = { kind: 'write'; value: string } | { kind: 'exit' } | null

export function NanoEditor({ locale, path, initial, onWrite, onExit, focusOnMount = true }: NanoEditorProps) {
  const [text, setText] = useState(initial)
  const [dirty, setDirty] = useState(false)
  const [prompt, setPrompt] = useState<Prompt>(null)
  const [status, setStatus] = useState<string>('')
  const areaRef = useRef<HTMLTextAreaElement>(null)
  const id = useId()
  const nameRef = useRef<HTMLInputElement>(null)

  const lineCount = text.split('\n').length

  const save = (value: string) => {
    onWrite(value)
    setDirty(false)
    setPrompt(null)
    setStatus(`[ ${t(COPY.wrote, locale)} ${String(value.split('\n').length)} lines ]`)
    areaRef.current?.focus()
  }

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.ctrlKey && !event.altKey && !event.metaKey) {
      const key = event.key.toLowerCase()
      if (key === 'o') {
        event.preventDefault()
        setPrompt({ kind: 'write', value: path })
        requestAnimationFrame(() => nameRef.current?.focus())
      } else if (key === 'x') {
        event.preventDefault()
        if (dirty) setPrompt({ kind: 'exit' })
        else onExit()
      }
    }
  }

  const onPromptKey = (event: KeyboardEvent<HTMLInputElement>) => {
    if (prompt?.kind === 'exit') {
      const key = event.key.toLowerCase()
      if (key === 'y') {
        event.preventDefault()
        save(text)
        onExit()
      } else if (key === 'n') {
        event.preventDefault()
        onExit()
      } else if (key === 'escape' || (event.ctrlKey && key === 'c')) {
        event.preventDefault()
        setPrompt(null)
        areaRef.current?.focus()
      }
    } else if (prompt?.kind === 'write') {
      if (event.key === 'Enter') {
        event.preventDefault()
        save(text)
      } else if (event.key === 'Escape' || (event.ctrlKey && event.key.toLowerCase() === 'c')) {
        event.preventDefault()
        setPrompt(null)
        areaRef.current?.focus()
      }
    }
  }

  return (
    <div className={styles.nano} aria-label={`GNU nano · ${path}`}>
      <div className={styles.header}>
        <span className={styles.title} translate="no">
          GNU nano 7.2
        </span>
        <span className={styles.file} translate="no">
          {path}
        </span>
        <span className={styles.flag}>{dirty ? 'Modified' : ''}</span>
      </div>

      <label htmlFor={`${id}-area`} className="visually-hidden">
        {t(COPY.label, locale)}
      </label>
      <textarea
        ref={areaRef}
        id={`${id}-area`}
        className={styles.area}
        value={text}
        spellCheck={false}
        autoComplete="off"
        autoCapitalize="none"
        autoCorrect="off"
        translate="no"
        // eslint-disable-next-line jsx-a11y-x/no-autofocus
        autoFocus={focusOnMount}
        onChange={(event) => {
          setText(event.target.value)
          setDirty(true)
          setStatus('')
        }}
        onKeyDown={onKeyDown}
        aria-describedby={`${id}-keys`}
      />

      <p className={styles.sim}>{t(COPY.simulated, locale)}</p>

      {prompt?.kind === 'write' ? (
        <div className={styles.prompt}>
          <label htmlFor={`${id}-name`} className={styles.promptLabel}>
            {t(COPY.fileName, locale)}:
          </label>
          <input
            ref={nameRef}
            id={`${id}-name`}
            className={styles.promptInput}
            value={prompt.value}
            translate="no"
            spellCheck={false}
            onChange={(event) => {
              setPrompt({ kind: 'write', value: event.target.value })
            }}
            onKeyDown={onPromptKey}
          />
        </div>
      ) : null}

      {prompt?.kind === 'exit' ? (
        <div className={styles.prompt} role="group" aria-label={t(COPY.saveQuestion, locale)}>
          <span className={styles.promptLabel} tabIndex={-1} ref={(el) => el?.focus()}>
            {t(COPY.saveQuestion, locale)}
          </span>
          <input className="visually-hidden" aria-hidden="true" readOnly value="" onKeyDown={onPromptKey} />
          <button
            type="button"
            className={styles.key}
            onClick={() => {
              save(text)
              onExit()
            }}
          >
            {t(COPY.yes, locale)}
          </button>
          <button type="button" className={styles.key} onClick={onExit}>
            {t(COPY.no, locale)}
          </button>
          <button
            type="button"
            className={styles.key}
            onClick={() => {
              setPrompt(null)
              areaRef.current?.focus()
            }}
          >
            {t(COPY.cancel, locale)}
          </button>
        </div>
      ) : null}

      <p className={styles.status} role="status">
        {status}
      </p>

      {/* Barra de atajos y botones para táctil. */}
      <div id={`${id}-keys`} className={styles.bar}>
        <button
          type="button"
          className={styles.key}
          onClick={() => {
            setPrompt({ kind: 'write', value: path })
            requestAnimationFrame(() => nameRef.current?.focus())
          }}
        >
          {t(COPY.write, locale)}
        </button>
        <button
          type="button"
          className={styles.key}
          onClick={() => {
            if (dirty) setPrompt({ kind: 'exit' })
            else onExit()
          }}
        >
          {t(COPY.exit, locale)}
        </button>
        <span className={styles.lines}>{String(lineCount)} lines</span>
      </div>
    </div>
  )
}
