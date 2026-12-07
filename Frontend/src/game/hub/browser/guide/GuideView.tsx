// Contrato de la ronda 5 (§5): la Guía de OpsOS dentro del navegador del PC. El texto llega con un
// import() dinámico la primera vez que se abre (loadGuide): no pesa en el bloque del escritorio; las
// siguientes veces ya está en memoria y se pinta al instante.
// - Índice (index.html) y capítulos, con "Capítulo N de M", anterior y siguiente.
// - Cada comando tiene "Copiar" (API del portapapeles). Si el portapapeles no está o lo niegan, el
//   comando queda seleccionado y se dice cómo copiarlo a mano. El resultado se anuncia (role="status").
// - El prompt (usuario@máquina) se ve pero no se copia ni se lee: lo que se copia es solo el comando.
import { useEffect, useRef, useState } from 'react'
import { tr, type L10n, type Locale } from '../../../core/types'
import { fill, guideCopy } from '../copy'
import { PageHeading, SimLink } from '../nav'
import { chapterUrl, GUIDE_INDEX, type GuidePage } from '../urls'
import { Inline } from './inline'
import type { Block, Cell, Chapter, Guide } from './types'
import styles from './Guide.module.css'

let cached: Guide | null = null
let pending: Promise<Guide> | null = null

/** Carga el contenido de la guía una sola vez (import dinámico: va en su propio bloque). */
export function loadGuide(): Promise<Guide> {
  pending ??= import('./content').then((module) => {
    cached = module.GUIDE
    return module.GUIDE
  })
  pending.catch(() => {
    // Un fallo de red no deja la promesa rota para siempre: el próximo intento vuelve a pedirla.
    pending = null
  })
  return pending
}

export interface GuideViewProps {
  page: GuidePage
  locale: Locale
  /** Usuario del PC (para el prompt de los comandos del PC). */
  user: string
  /** Nombre de srv-01 (el elegido al instalarlo). */
  server: string
}

export function GuideView({ page, locale, user, server }: GuideViewProps) {
  const [guide, setGuide] = useState<Guide | null>(cached)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    if (guide) return undefined
    let alive = true
    loadGuide().then(
      (loaded) => {
        if (alive) setGuide(loaded)
      },
      () => {
        if (alive) setFailed(true)
      },
    )
    return () => {
      alive = false
    }
  }, [guide])

  if (!guide) {
    return (
      <p className={styles.loading} role="status">
        {tr(failed ? guideCopy.failed : guideCopy.loading, locale)}
      </p>
    )
  }
  if (page === 'index') return <GuideIndex guide={guide} locale={locale} />
  const index = guide.chapters.findIndex((chapter) => chapter.id === page)
  const chapter = guide.chapters[index]
  if (!chapter) return <GuideIndex guide={guide} locale={locale} />
  const prompts = { pc: `${user}@ops-pc:~$`, srv: `ops@${server}:~$` }
  return (
    <ChapterView
      chapter={chapter}
      n={index + 1}
      prev={guide.chapters[index - 1] ?? null}
      next={guide.chapters[index + 1] ?? null}
      total={guide.chapters.length}
      locale={locale}
      prompts={prompts}
    />
  )
}

function GuideIndex({ guide, locale }: { guide: Guide; locale: Locale }) {
  const t = (text: L10n) => tr(text, locale)
  return (
    <article className={styles.guide}>
      <PageHeading>{t(guideCopy.title)}</PageHeading>
      <p className={styles.lede}>
        <Inline text={t(guide.intro)} locale={locale} />
      </p>
      <p className={styles.offline}>{t(guide.offline)}</p>
      <h4 className={styles.h4}>{t(guideCopy.contents)}</h4>
      <ol className={styles.toc}>
        {guide.chapters.map((chapter) => (
          <li key={chapter.id} className={styles.tocItem}>
            <SimLink href={chapterUrl(chapter.id)}>{t(chapter.title)}</SimLink>
            <span className={styles.tocSummary}>
              <Inline text={t(chapter.summary)} locale={locale} />
            </span>
          </li>
        ))}
      </ol>
      <Note tone="simplified" text={guide.honest} locale={locale} />
    </article>
  )
}

interface ChapterViewProps {
  chapter: Chapter
  n: number
  total: number
  prev: Chapter | null
  next: Chapter | null
  locale: Locale
  prompts: Readonly<Record<'pc' | 'srv', string>>
}

function ChapterView({ chapter, n, total, prev, next, locale, prompts }: ChapterViewProps) {
  const t = (text: L10n) => tr(text, locale)
  return (
    <article className={styles.guide}>
      <p className={styles.crumbs}>
        <SimLink href={GUIDE_INDEX}>{t(guideCopy.title)}</SimLink>
        <span aria-hidden="true"> › </span>
        <span>{fill(t(guideCopy.chapterOf), { n, total })}</span>
      </p>
      <PageHeading>{t(chapter.title)}</PageHeading>
      <p className={styles.lede}>
        <Inline text={t(chapter.summary)} locale={locale} />
      </p>
      {chapter.blocks.map((block, i) => (
        <BlockView key={i} block={block} locale={locale} prompts={prompts} />
      ))}
      <nav className={styles.pager} aria-label={t(guideCopy.pager)}>
        {prev ? (
          <SimLink href={chapterUrl(prev.id)}>{fill(t(guideCopy.prev), { title: t(prev.title) })}</SimLink>
        ) : null}
        <SimLink href={GUIDE_INDEX}>{t(guideCopy.index)}</SimLink>
        {next ? (
          <SimLink href={chapterUrl(next.id)}>{fill(t(guideCopy.next), { title: t(next.title) })}</SimLink>
        ) : null}
      </nav>
    </article>
  )
}

function CellView({ cell, locale }: { cell: Cell; locale: Locale }) {
  return <Inline text={typeof cell === 'string' ? cell : tr(cell, locale)} locale={locale} />
}

function BlockView({
  block,
  locale,
  prompts,
}: {
  block: Block
  locale: Locale
  prompts: Readonly<Record<'pc' | 'srv', string>>
}) {
  const t = (text: L10n) => tr(text, locale)
  switch (block.type) {
    case 'p':
      return (
        <p className={styles.p}>
          <Inline text={t(block.text)} locale={locale} />
        </p>
      )
    case 'h':
      return (
        <h4 className={styles.h4}>
          <Inline text={t(block.text)} locale={locale} />
        </h4>
      )
    case 'list':
    case 'steps': {
      const items = block.items.map((item, i) => (
        <li key={i}>
          <Inline text={t(item)} locale={locale} />
        </li>
      ))
      return block.type === 'steps' ? (
        <ol className={styles.list}>{items}</ol>
      ) : (
        <ul className={styles.list}>{items}</ul>
      )
    }
    case 'cmd':
      return <CommandBlock block={block} locale={locale} prompt={prompts[block.host]} />
    case 'out':
      return (
        <div className={styles.outBlock}>
          {block.label ? <p className={styles.outLabel}>{t(block.label)}</p> : null}
          <pre className={styles.out} translate="no" lang="en">
            <code>{block.text}</code>
          </pre>
        </div>
      )
    case 'file':
      return <FileBlock path={block.path} text={block.text} locale={locale} />
    case 'note':
      return <Note tone={block.tone} text={block.text} locale={locale} />
    case 'table':
      return (
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                {block.head.map((cell, i) => (
                  <th key={i} scope="col">
                    {t(cell)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {block.rows.map((row, r) => (
                <tr key={r}>
                  {row.map((cell, c) =>
                    c === 0 ? (
                      <th key={c} scope="row">
                        <CellView cell={cell} locale={locale} />
                      </th>
                    ) : (
                      <td key={c}>
                        <CellView cell={cell} locale={locale} />
                      </td>
                    ),
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )
    case 'terms':
      return (
        <dl className={styles.terms}>
          {[...block.items]
            .sort((a, b) => a.term.localeCompare(b.term, 'en', { sensitivity: 'base' }))
            .map((item) => (
              <div key={item.term} className={styles.term}>
                <dt translate="no">{item.term}</dt>
                <dd>
                  <Inline text={t(item.def)} locale={locale} />
                </dd>
              </div>
            ))}
        </dl>
      )
  }
}

const TONE_LABEL = {
  simplified: guideCopy.simplified,
  tip: guideCopy.tip,
  warn: guideCopy.warn,
} as const

function Note({ tone, text, locale }: { tone: keyof typeof TONE_LABEL; text: L10n; locale: Locale }) {
  return (
    <p className={styles.note} data-tone={tone}>
      <strong className={styles.noteLabel}>{tr(TONE_LABEL[tone], locale)}:</strong>{' '}
      <Inline text={tr(text, locale)} locale={locale} />
    </p>
  )
}

type CopyState = 'idle' | 'copied' | 'failed'

/** Copia `text` con la API del portapapeles; si no se puede, selecciona `target` para copiar a mano. */
function useCopy(text: string) {
  const target = useRef<HTMLElement>(null)
  const [state, setState] = useState<CopyState>('idle')
  useEffect(() => {
    if (state !== 'copied') return undefined
    const timer = setTimeout(() => {
      setState('idle')
    }, 4000)
    return () => {
      clearTimeout(timer)
    }
  }, [state])
  const copy = async () => {
    try {
      const clipboard = (navigator as Partial<Navigator>).clipboard
      if (!clipboard) throw new Error('clipboard')
      await clipboard.writeText(text)
      setState('copied')
    } catch {
      const node = target.current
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
  return { target, state, copy }
}

/** "Copiar" a la vista; el nombre accesible empieza igual y dice qué copia (WCAG 2.5.3). */
function CopyButton({ label, copy, locale }: { label: string; copy: () => Promise<void>; locale: Locale }) {
  const text = tr(guideCopy.copy, locale)
  return (
    <button
      type="button"
      className={styles.copy}
      aria-label={`${text}: ${label}`}
      onClick={() => {
        void copy()
      }}
    >
      {text}
    </button>
  )
}

function CopyStatus({ state, locale }: { state: CopyState; locale: Locale }) {
  return (
    <p role="status" className={styles.copyStatus} data-state={state}>
      {state === 'copied' ? tr(guideCopy.copied, locale) : state === 'failed' ? tr(guideCopy.copyFailed, locale) : ''}
    </p>
  )
}

function CommandBlock({
  block,
  locale,
  prompt,
}: {
  block: Extract<Block, { type: 'cmd' }>
  locale: Locale
  prompt: string
}) {
  const t = (text: L10n) => tr(text, locale)
  const { target, state, copy } = useCopy(block.cmd)
  const arg = block.arg ? t(block.arg) : null
  return (
    <div className={styles.cmd}>
      <div className={styles.cmdBar}>
        <span className={styles.cmdHost}>{t(block.host === 'pc' ? guideCopy.onPc : guideCopy.onSrv)}</span>
        <CopyButton label={`${block.cmd}${arg ?? ''}`} copy={copy} locale={locale} />
      </div>
      <pre className={styles.cmdLine}>
        <code>
          <span className={styles.prompt} aria-hidden="true" translate="no">
            {prompt}{' '}
          </span>
          <span ref={target} translate="no">
            {block.cmd}
          </span>
          {arg ? <span className={styles.arg}>{arg}</span> : null}
        </code>
      </pre>
      <CopyStatus state={state} locale={locale} />
      {arg ? <p className={styles.cmdNote}>{fill(t(guideCopy.replace), { arg })}</p> : null}
      {block.note ? (
        <p className={styles.cmdNote}>
          <Inline text={t(block.note)} locale={locale} />
        </p>
      ) : null}
      {block.out ? (
        <>
          <p className={styles.outLabel}>{t(guideCopy.expected)}</p>
          <pre className={styles.out} translate="no" lang="en">
            <code>{block.out}</code>
          </pre>
        </>
      ) : null}
    </div>
  )
}

function FileBlock({ path, text, locale }: { path: string; text: string; locale: Locale }) {
  const { target, state, copy } = useCopy(text)
  return (
    <div className={styles.cmd}>
      <div className={styles.cmdBar}>
        <span className={styles.cmdHost}>
          {tr(guideCopy.fileLabel, locale)}:{' '}
          <span className={styles.path} translate="no">
            {path}
          </span>
        </span>
        <CopyButton label={path} copy={copy} locale={locale} />
      </div>
      <pre className={styles.cmdLine}>
        <code ref={target} translate="no">
          {text}
        </code>
      </pre>
      <CopyStatus state={state} locale={locale} />
    </div>
  )
}
