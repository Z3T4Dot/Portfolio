// Blueprint 09 §4.3 (SVG para lo que es dibujo): glifos en pixel art de los controles de ventana, en
// una rejilla de 16×16 con píxeles de 2. Decorativos: el nombre lo lleva el aria-label del botón.
const PATHS = {
  minimize: 'M3 11h10v2H3z',
  maximize: 'M3 3h10v3H3zM3 6h2v7H3zM11 6h2v7h-2zM5 11h6v2H5z',
  restore: 'M6 2h8v2H6zM12 4h2v6h-2zM2 6h8v2H2zM2 8h2v6H2zM8 8h2v6H8zM4 12h4v2H4zM6 4h2v2H6z',
  close: 'M3 3h2v2H3zM5 5h2v2H5zM7 7h2v2H7zM9 9h2v2H9zM11 11h2v2h-2zM11 3h2v2h-2zM9 5h2v2H9zM5 9h2v2H5zM3 11h2v2H3z',
  grip: 'M11 3h2v2h-2zM7 7h2v2H7zM11 7h2v2h-2zM3 11h2v2H3zM7 11h2v2H7zM11 11h2v2h-2z',
} as const

export type GlyphName = keyof typeof PATHS

export function Glyph({ name }: { name: GlyphName }) {
  return (
    <svg viewBox="0 0 16 16" width="16" height="16" shapeRendering="crispEdges" aria-hidden="true" focusable="false">
      <path d={PATHS[name]} fill="currentColor" />
    </svg>
  )
}
