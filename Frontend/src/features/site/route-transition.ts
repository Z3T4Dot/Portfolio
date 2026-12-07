// Dirección de 2026-10-19 (César): el cambio de ruta usa crossfade, elemento compartido, magnificación y
// desenfoque (View Transitions; las animaciones están en styles/base.css). Este módulo solo prepara el
// documento antes de que React Router capture la página actual:
// - Magnificación: `data-vt` en <html> dice si la ruta nueva es más honda ('in': Home → página → caso),
//   menos ('out') o del mismo nivel ('same'), y `--vt-x`/`--vt-y` el punto desde donde se acerca (donde
//   se hizo clic, o el centro del enlace si se activó con el teclado).
// - Elemento compartido: el h1 viaja al h1 de la página nueva (page-title). Si quedó fuera de pantalla,
//   viaja en su lugar el título de la sección del enlace (Home: "Cyber Ops" → el título del juego).
// Se carga aparte, después de hidratar (SiteShell): no pesa en el JS inicial de Home. Hasta entonces, y
// sin soporte de View Transitions, el cambio de ruta es el mismo crossfade sin zoom o ninguno.

const depth = (path: string) => path.split('/').filter(Boolean).length

const visible = (el: Element) => {
  const box = el.getBoundingClientRect()
  return box.bottom > 0 && box.top < innerHeight
}

let last = location.pathname
let installed = false

function direction(to: string) {
  const from = depth(last)
  const next = depth(to)
  document.documentElement.dataset.vt = next > from ? 'in' : next < from ? 'out' : 'same'
  last = to
}

function onClick(event: MouseEvent) {
  if (
    event.defaultPrevented ||
    event.button !== 0 ||
    event.metaKey ||
    event.ctrlKey ||
    event.shiftKey ||
    event.altKey
  ) {
    return
  }
  const link = event.target instanceof Element ? event.target.closest('a[href]') : null
  if (
    !(link instanceof HTMLAnchorElement) ||
    link.origin !== location.origin ||
    link.target ||
    link.hasAttribute('download')
  ) {
    return
  }
  if (link.pathname === location.pathname) return

  for (const el of document.querySelectorAll('[data-vt-off], [data-vt-src]')) {
    el.removeAttribute('data-vt-off')
    el.removeAttribute('data-vt-src')
  }
  direction(link.pathname)

  const root = document.documentElement.style
  const box = link.getBoundingClientRect()
  // detail 0: activado con Enter, sin coordenadas de puntero.
  root.setProperty('--vt-x', `${Math.round(event.detail ? event.clientX : box.left + box.width / 2)}px`)
  root.setProperty('--vt-y', `${Math.round(event.detail ? event.clientY : box.top + box.height / 2)}px`)

  const title = document.querySelector('main h1')
  if (!title || visible(title)) return
  title.setAttribute('data-vt-off', '')
  const head = link.closest('section')?.querySelector('h2, h3')
  if (head && visible(head) && getComputedStyle(head).viewTransitionName === 'none') {
    head.setAttribute('data-vt-src', '')
  }
}

/** Atrás y adelante del navegador: sin clic, solo la dirección (el zoom sale del centro). */
function onPop() {
  document.documentElement.style.removeProperty('--vt-x')
  document.documentElement.style.removeProperty('--vt-y')
  direction(location.pathname)
}

export function install() {
  if (installed) return
  installed = true
  last = location.pathname
  document.addEventListener('click', onClick, true)
  addEventListener('popstate', onPop)
}
