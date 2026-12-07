// Dirección del hub de 2026-10-19: el PJ habla en voz baja, como susurrando, cuando le falta algo. Lo
// dice una sola vez al llegar a la sala (lo primero que falte) y otra al entrar al PC si no tiene
// sistema. La escena lo muestra como globo; el audio lo susurra (si el sonido está activado). Texto en
// primera persona, ES y EN lado a lado (G10).
import type { L10n } from '../core/types'
import type { Missing } from './state/types'

export type SpeechLine = Missing

export const SPEECH: Readonly<Record<SpeechLine, L10n>> = {
  'pc-os': {
    es: 'No tengo sistema operativo… debo instalarlo.',
    en: "I don't have an operating system… I need to install one.",
  },
  wifi: {
    es: 'Tengo sistema, pero no tengo red… la clave del wifi está en el tablero.',
    en: 'I have a system, but no network… the wifi password is on the board.',
  },
  'server-os': {
    es: 'El servidor del rack todavía no tiene sistema… se instala desde el portátil.',
    en: "The rack server has no system yet… it's installed from the laptop.",
  },
  'server-down': {
    es: 'Se cayó el servidor… tengo que repararlo.',
    en: 'The server went down… I have to fix it.',
  },
}
