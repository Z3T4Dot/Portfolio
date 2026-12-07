// Blueprint 03 §Tipografía (Fragment Mono solo para lo que de verdad es código) y content/schema.ts
// (EssayProse: el código en línea va entre comillas invertidas). La prosa es texto plano: sin HTML.
import { Fragment } from 'react'

/** Un ADR por su número ("ADR-0007"): no se parte en el guion al final de una línea. */
const ADR_NUMBER = /(ADR-\d{4})/

/**
 * Un párrafo de prosa con su código en línea (`rule.id`) como <code>. `nowrap` es la clase que impide
 * partir un número de ADR; la pone quien conoce los estilos de la página.
 */
export function InlineText({ text, nowrap }: { text: string; nowrap?: string | undefined }) {
  // El orden de los trozos es fijo: el índice es una clave estable.
  return text.split('`').map((piece, index) => (
    <Fragment key={index}>
      {index % 2 === 1 ? (
        <code>{piece}</code>
      ) : (
        piece.split(ADR_NUMBER).map((part, at) =>
          at % 2 === 1 ? (
            <span key={at} className={nowrap}>
              {part}
            </span>
          ) : (
            part
          ),
        )
      )}
    </Fragment>
  ))
}
