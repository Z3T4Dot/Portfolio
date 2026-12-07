/** Une clases de CSS Modules e ignora las ausentes o apagadas. */
export const cx = (...names: ReadonlyArray<string | false | null | undefined>): string =>
  names.filter(Boolean).join(' ')
