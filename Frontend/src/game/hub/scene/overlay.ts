// Dirección del hub de Cyber Ops (2026-10-19), 09 §12 (teclado completo): lo común de las vistas que se
// abren dentro de la sala (la noche por la ventana, el tablero de misiones). Al abrir, el foco entra a la
// vista (el contenedor, que dice su nombre); Escape la cierra desde cualquier punto de ella. HubScene
// devuelve el foco al objeto que la abrió.
import { useEffect, useRef, type RefObject } from 'react'

export function useDialog(root: RefObject<HTMLElement | null>, onClose: () => void) {
  const close = useRef(onClose)
  useEffect(() => {
    close.current = onClose
  })

  useEffect(() => {
    const el = root.current
    if (!el) return undefined
    el.focus()
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      event.stopPropagation()
      close.current()
    }
    el.addEventListener('keydown', onKey)
    return () => {
      el.removeEventListener('keydown', onKey)
    }
  }, [root])
}
