// Blueprint 09, dirección del hub de 2026-10-19: contrato del escritorio de ventanas. El escritorio no
// sabe de idioma (G10): recibe los textos ya resueltos; las ventanas traen su propio cuerpo.
import type { ReactNode, Ref } from 'react'

export interface WindowDef {
  id: string
  /** Ya en el idioma de la página. */
  title: string
  /** Ícono pequeño (svg 16×16, aria-hidden). */
  icon: ReactNode
  /** Px sobre un escritorio de referencia de 1280×720; se escala y recorta al tamaño real. */
  initial: { x: number; y: number; w: number; h: number }
  /** Mínimo en px CSS reales (por defecto 240×160). */
  min?: { w: number; h: number }
  /** Cuerpo de la ventana. Si contiene un elemento con `data-autofocus`, abrirla lo enfoca. */
  render(): ReactNode
}

export interface DesktopStrings {
  minimize: string
  maximize: string
  restore: string
  close: string
  /** "Abrir {title}" (íconos del escritorio). */
  open: (title: string) => string
  /** Nombre accesible del asa de mover (la barra de título). */
  move: (title: string) => string
  resize: (title: string) => string
  /** Etiqueta del landmark de la barra de tareas. */
  taskbar: string
  /** Línea visible con el esquema de teclado. */
  hint: string
  resetLayout: string
}

export interface DesktopHandle {
  open(id: string): void
  close(id: string): void
  focus(id: string): void
}

export interface DesktopProps {
  windows: readonly WindowDef[]
  /** Se abren en este orden: la última queda arriba y activa. */
  initiallyOpen: readonly string[]
  strings: DesktopStrings
  /** Clave de localStorage para recordar la disposición. */
  storageKey: string
  /** P. ej. el botón "Volver a la sala" (lo pone el integrador). */
  taskbarStart?: ReactNode
  /** P. ej. el reloj simulado. */
  taskbarEnd?: ReactNode
  /** Nivel del título de cada ventana (por defecto h2). */
  headingLevel?: 2 | 3 | 4
  /** React 19: ref como prop. */
  ref?: Ref<DesktopHandle> | undefined
}
