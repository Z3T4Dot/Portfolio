// Blueprint 03 §Tipografía (Fragment Mono solo para lo que de verdad es código) y 05 §Prosa ("código en
// línea con backticks"): la prosa de los ADRs y de la página es texto plano con el código entre comillas
// invertidas. Aquí se convierte en <code>, sin HTML crudo.
import { Fragment } from 'react'

/** Partes de un texto: los tramos impares estaban entre comillas invertidas. */
export function inlineParts(text: string): Array<{ code: boolean; text: string }> {
  return text
    .split('`')
    .map((part, i) => ({ code: i % 2 === 1, text: part }))
    .filter((part) => part.text !== '')
}

export function Inline({ text }: { text: string }) {
  return (
    <>
      {inlineParts(text).map((part, i) =>
        part.code ? <code key={i}>{part.text}</code> : <Fragment key={i}>{part.text}</Fragment>,
      )}
    </>
  )
}
