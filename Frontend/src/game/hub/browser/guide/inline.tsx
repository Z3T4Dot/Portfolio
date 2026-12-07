// Contrato de la ronda 5 (§5): las marcas de los textos de la guía y de las explicaciones del navegador.
// - `código` → <code translate="no"> (comandos, rutas y salidas no se traducen, G11).
// - [texto](dirección) → un enlace del navegador simulado; "#capítulo" es un atajo a ese capítulo.
// - [[capítulo]] → "capítulo N" / "chapter N", con el número que tenga hoy (los capítulos se pueden
//   reordenar sin tocar los textos).
import type { ReactNode } from 'react'
import type { Locale } from '../../../core/types'
import { SimLink } from '../nav'
import { CHAPTERS, chapterUrl, isChapterId } from '../urls'
import styles from './Guide.module.css'

const TOKEN = /`([^`]+)`|\[\[([a-z-]+)\]\]|\[([^\]]+)\]\(([^)\s]+)\)/g

function hrefOf(target: string): string {
  const id = target.slice(1)
  return target.startsWith('#') && isChapterId(id) ? chapterUrl(id) : target
}

export function Inline({ text, locale }: { text: string; locale: Locale }) {
  const parts: ReactNode[] = []
  let last = 0
  for (const match of text.matchAll(TOKEN)) {
    const at = match.index
    if (at > last) parts.push(text.slice(last, at))
    const [whole, code, chapter, label, target] = match
    if (code !== undefined) {
      parts.push(
        <code key={at} className={styles.inlineCode} translate="no">
          {code}
        </code>,
      )
    } else if (chapter !== undefined && isChapterId(chapter)) {
      const n = CHAPTERS.findIndex((item) => item.id === chapter) + 1
      parts.push(
        <SimLink key={at} href={chapterUrl(chapter)}>
          {locale === 'es' ? `capítulo ${String(n)}` : `chapter ${String(n)}`}
        </SimLink>,
      )
    } else if (label !== undefined && target !== undefined) {
      parts.push(
        <SimLink key={at} href={hrefOf(target)}>
          {label}
        </SimLink>,
      )
    } else {
      parts.push(whole)
    }
    last = at + whole.length
  }
  if (last < text.length) parts.push(text.slice(last))
  return <>{parts}</>
}
