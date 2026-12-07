// Contrato de la ronda 5 (§5): forma del contenido de la Guía de OpsOS. Solo tipos: el contenido
// (content.ts) se carga con un import() dinámico al abrir la guía, y la vista (GuideView.tsx) lo pinta.
// Marcas dentro de los textos traducidos (las entiende inline.tsx):
// - `código` → <code> (comandos, rutas, salidas; no se traduce).
// - [texto](dirección) → un enlace del navegador. "#capítulo" es un atajo a ese capítulo de la guía.
import type { L10n } from '../../../core/types'
import type { ChapterId } from '../urls'

/** En qué máquina se escribe un comando: el PC (ops-pc) o el servidor (srv-01, local o por ssh). */
export type Host = 'pc' | 'srv'

/** Una celda: texto traducido, o texto de sistema (código, igual en ambos idiomas). */
export type Cell = L10n | string

export type Block =
  | { readonly type: 'p'; readonly text: L10n }
  /** Subtítulo de sección (h4). */
  | { readonly type: 'h'; readonly text: L10n }
  | { readonly type: 'list'; readonly items: readonly L10n[] }
  | { readonly type: 'steps'; readonly items: readonly L10n[] }
  /**
   * Un comando para copiar. `cmd` es EXACTAMENTE lo que se copia (con el espacio final si falta un
   * argumento); `arg` es lo que el jugador completa (se muestra, no se copia); `out` es lo que debería
   * ver (texto de sistema, en inglés).
   */
  | {
      readonly type: 'cmd'
      readonly host: Host
      readonly cmd: string
      readonly arg?: L10n
      readonly out?: string
      readonly note?: L10n
    }
  /** Una salida sin comando (lo que aparece en un log, en un estado). */
  | { readonly type: 'out'; readonly text: string; readonly label?: L10n }
  /** El contenido de un archivo, para copiar (p. ej. un drop-in de systemd). */
  | { readonly type: 'file'; readonly path: string; readonly text: string }
  | { readonly type: 'note'; readonly tone: 'simplified' | 'tip' | 'warn'; readonly text: L10n }
  | { readonly type: 'table'; readonly head: readonly L10n[]; readonly rows: ReadonlyArray<readonly Cell[]> }
  | { readonly type: 'terms'; readonly items: ReadonlyArray<{ readonly term: string; readonly def: L10n }> }

export interface Chapter {
  readonly id: ChapterId
  readonly title: L10n
  /** Una línea para el índice. */
  readonly summary: L10n
  readonly blocks: readonly Block[]
}

export interface Guide {
  /** Portada del índice. */
  readonly intro: L10n
  /** Por qué funciona sin red. */
  readonly offline: L10n
  /** Lo que la guía (y el juego) simplifica, dicho de frente. */
  readonly honest: L10n
  readonly chapters: readonly Chapter[]
}
