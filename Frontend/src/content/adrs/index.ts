// Blueprint 10 (ADRs de este sitio; desde F8, src/content/adrs/ es la única fuente) y 05 verificación 10
// (los índices publicados no contienen drafts). Solo datos neutrales: lo importan routes.ts, la
// configuración del build y el postbuild. La prosa está en prose.ts y solo la leen los loaders.
import { publishedOnly } from '../publication'
import type { AdrMeta } from '../schema'
import { meta as adr0001 } from './0001/meta'
import { meta as adr0002 } from './0002/meta'
import { meta as adr0003 } from './0003/meta'
import { meta as adr0004 } from './0004/meta'
import { meta as adr0005 } from './0005/meta'
import { meta as adr0006 } from './0006/meta'
import { meta as adr0007 } from './0007/meta'
import { meta as adr0008 } from './0008/meta'
import { meta as adr0009 } from './0009/meta'
import { meta as adr0010 } from './0010/meta'
import { meta as adr0011 } from './0011/meta'
import { meta as adr0012 } from './0012/meta'
import { meta as adr0013 } from './0013/meta'

/** Todos los ADRs en orden de número, también los `draft`. Solo para la verificación y los loaders. */
export const allAdrs: readonly AdrMeta[] = [
  adr0001,
  adr0002,
  adr0003,
  adr0004,
  adr0005,
  adr0006,
  adr0007,
  adr0008,
  adr0009,
  adr0010,
  adr0011,
  adr0012,
  adr0013,
]

/** Índice publicado: lo único de donde salen rutas, sitemap y enlaces. */
export const adrs = publishedOnly(allAdrs)
