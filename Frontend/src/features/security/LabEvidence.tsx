// Blueprint 08 §7.4 (un solo componente de evidencia con cuatro variantes, figura, diagrama, código y
// tabla, y la misma anatomía: contenido, pie, chips de clasificación y fuente siempre visible) y §7.5
// (las capturas se presentan como documentos, no como paneles). Figuras: marco --surface-2, ancho y alto
// explícitos, carga diferida y `srcset`; clic o Enter abre un <dialog> a tamaño completo (Esc lo cierra y
// el foco vuelve al disparador). Código: <pre><code>, etiqueta del tipo y "Copiar". Tablas: HTML real con
// <caption>; en móvil se desplazan dentro de su contenedor (11 §5: si se desplaza, se enfoca).
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { Diagram } from '../../components/diagram/Diagram'
import { useLocale } from '../../i18n'
import type { EvidenceView, LabCopyView, TableView } from './data'
import { Inline, plain } from './Inline'
import { StatusMark } from './StatusMark'
import styles from './LabEvidence.module.css'

interface EvidenceProps {
  item: EvidenceView
  copy: LabCopyView
}

export function LabEvidence({ item, copy }: EvidenceProps) {
  return (
    <figure className={styles.evidence} data-kind={item.kind}>
      <div className={styles.content}>
        <Content item={item} copy={copy} />
      </div>
      <figcaption className={styles.foot}>
        <p className={styles.caption}>
          <Inline text={item.caption} />
        </p>
        <Classification item={item} copy={copy} />
        <p className={styles.source}>
          <span className={styles.term}>{copy.item.source}:</span> <Inline text={item.source} />
        </p>
        {item.kind === 'figure' && item.redactions.length > 0 ? (
          <p className={styles.source}>
            <span className={styles.term}>{copy.item.redacted}:</span> {item.redactions.join('; ')}.
          </p>
        ) : null}
      </figcaption>
    </figure>
  )
}

function Content({ item, copy }: EvidenceProps) {
  const { t } = useLocale()
  switch (item.kind) {
    case 'figure':
      return <EvidenceFigure item={item} copy={copy} />
    case 'diagram':
      return (
        <Diagram
          graph={item.graph}
          strings={{
            textAlternative: t('diagram.textAlternative'),
            components: t('diagram.components'),
            connections: t('diagram.connections'),
            boundaries: t('diagram.boundaries'),
            controls: t('diagram.controls'),
            hint: t('diagram.hint'),
            note: item.note,
            tourPause: t('diagram.tourPause'),
            tourPlay: t('diagram.tourPlay'),
            edge: (from, to) => t('diagram.edge', { from, to }),
          }}
        />
      )
    case 'code':
      return <CodeBlock label={item.label} code={item.code} verbatim={item.verbatim} copy={copy} />
    case 'table':
      return <EvidenceTable table={item.table} copy={copy} />
  }
}

/** Chips de texto con los ejes de 00 que aplican; la existencia siempre está (08 §7.4). */
function Classification({ item, copy }: EvidenceProps) {
  const { t } = useLocale()
  const labelId = useId()
  const { existence, data, confidentiality } = item.classification
  const chips = [
    t(`existence.${existence}`),
    ...(data ? [t(`metricSource.${data}`)] : []),
    t(`confidentiality.${confidentiality}`),
  ]
  return (
    <div className={styles.classification}>
      <span className={styles.term} id={labelId}>
        {copy.item.classification}:
      </span>
      <ul className={styles.chips} aria-labelledby={labelId}>
        {chips.map((chip) => (
          <li key={chip} className={styles.chip}>
            {chip}
          </li>
        ))}
      </ul>
    </div>
  )
}

// ---------------------------------------------------------------------------------------------
// Figura con su <dialog>

type FigureView = Extract<EvidenceView, { kind: 'figure' }>

/** Cierra el diálogo. Con `close()` nativo avisa el evento `close`; sin él (jsdom), se avisa aquí. */
function closeDialog(dialog: HTMLDialogElement, onClosed: () => void) {
  if (typeof dialog.close === 'function') dialog.close()
  else {
    dialog.removeAttribute('open')
    onClosed()
  }
}

function EvidenceFigure({ item, copy }: { item: FigureView; copy: LabCopyView }) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const closeRef = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const titleId = useId()

  const show = () => {
    const dialog = dialogRef.current
    if (!dialog) return
    setOpen(true)
    // jsdom y navegadores antiguos no tienen showModal: el atributo basta para mostrarlo.
    if (typeof dialog.showModal === 'function') dialog.showModal()
    else dialog.setAttribute('open', '')
    closeRef.current?.focus()
  }

  const closed = () => {
    setOpen(false)
    triggerRef.current?.focus()
  }

  const close = () => {
    if (dialogRef.current) closeDialog(dialogRef.current, closed)
  }

  // Esc cierra un <dialog> modal sin ayuda; esta escucha cubre el caso sin showModal (jsdom). Nativa,
  // porque el <dialog> no es un control: lo son sus botones.
  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return undefined
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      closeDialog(dialog, () => {
        setOpen(false)
        triggerRef.current?.focus()
      })
    }
    dialog.addEventListener('keydown', onKeyDown)
    return () => {
      dialog.removeEventListener('keydown', onKeyDown)
    }
  }, [])

  return (
    <>
      <button ref={triggerRef} type="button" className={styles.zoom} aria-haspopup="dialog" onClick={show}>
        <img
          className={styles.image}
          src={item.src}
          srcSet={item.srcSet}
          sizes="(min-width: 1280px) 860px, (min-width: 1024px) 66vw, 100vw"
          width={item.width}
          height={item.height}
          alt={item.alt}
          loading="lazy"
          decoding="async"
        />
        <span className={styles.zoomLabel}>{copy.item.enlarge}</span>
      </button>
      <dialog ref={dialogRef} className={styles.dialog} aria-labelledby={titleId} onClose={closed}>
        <div className={styles.dialogBar}>
          <p id={titleId} className={styles.dialogTitle}>
            <Inline text={item.caption} />
          </p>
          <button ref={closeRef} type="button" className={styles.close} onClick={close}>
            {copy.item.close}
          </button>
        </div>
        {/* La imagen grande solo se pide al abrir. */}
        {open ? (
          <img className={styles.full} src={item.src} width={item.width} height={item.height} alt={item.alt} />
        ) : null}
      </dialog>
    </>
  )
}

// ---------------------------------------------------------------------------------------------
// Código

function CodeBlock({
  label,
  code,
  verbatim,
  copy,
}: {
  label: string
  code: string
  verbatim: boolean
  copy: LabCopyView
}) {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle')
  const codeRef = useRef<HTMLElement>(null)

  useEffect(() => {
    if (state === 'idle') return undefined
    const timer = window.setTimeout(() => {
      setState('idle')
    }, 2400)
    return () => {
      window.clearTimeout(timer)
    }
  }, [state])

  const onCopy = async () => {
    try {
      const clipboard = (navigator as Partial<Navigator>).clipboard
      if (!clipboard) throw new Error('clipboard')
      await clipboard.writeText(code)
      setState('copied')
    } catch {
      // Plan B: el texto queda seleccionado para copiarlo con el teclado.
      const node = codeRef.current
      const selection = window.getSelection()
      if (node && selection) {
        const range = document.createRange()
        range.selectNodeContents(node)
        selection.removeAllRanges()
        selection.addRange(range)
      }
      setState('failed')
    }
  }

  return (
    <div className={styles.code}>
      <div className={styles.codeBar}>
        <span className={styles.codeLabel}>
          {label}
          <span className={styles.codeMode}>{verbatim ? copy.item.verbatim : copy.item.abridged}</span>
        </span>
        <span className={styles.copyState} role="status">
          {state === 'copied' ? copy.item.copied : state === 'failed' ? copy.item.copyFailed : ''}
        </span>
        <button
          type="button"
          className={styles.copy}
          onClick={() => {
            void onCopy()
          }}
        >
          {copy.item.copy}
          <span className="visually-hidden">: {label}</span>
        </button>
      </div>
      <pre className={styles.pre} translate="no">
        <code ref={codeRef}>{code}</code>
      </pre>
    </div>
  )
}

// ---------------------------------------------------------------------------------------------
// Tabla

function EvidenceTable({ table, copy }: { table: TableView; copy: LabCopyView }) {
  const captionId = useId()
  const wrapRef = useRef<HTMLDivElement>(null)

  // Solo si la tabla se desplaza, el contenedor entra en el orden de tabulación para moverla con el
  // teclado (axe: scrollable-region-focusable). Se decide midiendo, así que el atributo lo pone este
  // efecto y no el JSX; en el HTML estático no se sabe y queda fuera.
  useEffect(() => {
    const wrap = wrapRef.current
    if (!wrap) return undefined
    const measure = () => {
      if (wrap.scrollWidth > wrap.clientWidth + 1) wrap.setAttribute('tabindex', '0')
      else wrap.removeAttribute('tabindex')
    }
    measure()
    if (typeof ResizeObserver === 'undefined') return undefined
    const observer = new ResizeObserver(measure)
    observer.observe(wrap)
    return () => {
      observer.disconnect()
    }
  }, [])

  const statusAt = table.statusColumn
  return (
    <div ref={wrapRef} className={styles.tableWrap} role="region" aria-labelledby={captionId}>
      <table className={styles.table} data-wide={table.columns.length > 3 || undefined}>
        <caption id={captionId} className={styles.tableCaption}>
          <Inline text={table.title} />
        </caption>
        <thead>
          <tr>
            {table.columns.map((column) => (
              <th key={column} scope="col">
                <Inline text={column} />
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {table.rows.map((row) => {
            const cells: Array<{ key: string; node: ReactNode }> = row.cells.map((cell, i) => ({
              key: `${String(i)}-${cell}`,
              node:
                row.anchor && i === row.cells.length - 1 ? (
                  <a href={`#${row.anchor}`}>
                    <Inline text={cell} />
                  </a>
                ) : (
                  <Inline text={cell} />
                ),
            }))
            if (statusAt !== null && row.status) {
              cells.splice(statusAt, 0, {
                key: 'status',
                node: <StatusMark status={row.status}>{copy.status[row.status]}</StatusMark>,
              })
            }
            const [head, ...rest] = cells
            return (
              <tr key={plain(row.cells.join('|'))}>
                {head ? <th scope="row">{head.node}</th> : null}
                {rest.map((cell) => (
                  <td key={cell.key}>{cell.node}</td>
                ))}
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
