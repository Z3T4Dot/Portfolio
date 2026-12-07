// Blueprint 02 §Navegación (desde el 2026-10-19, "Seguridad" lleva a Cyber Ops y el footer enlaza el
// Security Lab) y 03 §Accesibilidad (landmarks, skip link, aria-current).
import { cleanup, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { SiteShell } from '../SiteShell'
import { renderAtPath } from './render'

const shell = (
  <SiteShell>
    <h1>Contenido</h1>
  </SiteShell>
)

describe('SiteShell', () => {
  it('landmarks y skip link hacia <main>', () => {
    renderAtPath('/es/', shell)
    expect(screen.getByRole('banner')).toBeInTheDocument()
    expect(screen.getByRole('main')).toHaveAttribute('id', 'main')
    expect(screen.getByRole('contentinfo')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Saltar al contenido' })).toHaveAttribute('href', '#main')
  })

  it('header: nombre → Home y Trabajo · Seguridad (→ Cyber Ops) · Criterio · Sobre mí · Contacto', () => {
    renderAtPath('/en/', shell)
    const banner = screen.getByRole('banner')
    expect(within(banner).getByRole('link', { name: 'Cesar Acosta' })).toHaveAttribute('href', '/en/')
    // Solo el nav de escritorio es accesible: el del menú móvil está cerrado (hidden).
    const nav = within(banner).getByRole('navigation', { name: 'Main' })
    expect(
      within(nav)
        .getAllByRole('link')
        .map((link) => link.getAttribute('href')),
    ).toEqual(['/en/work/', '/en/cyber-ops/', '/en/judgment/', '/en/about/', '/en/contact/'])
    // El enlace nombra el área, no el producto.
    expect(within(nav).getByRole('link', { name: 'Security' })).toHaveAttribute('href', '/en/cyber-ops/')
  })

  it('footer: Contacto, Security Lab (Wazuh) y Cómo está hecho este sitio (Cyber Ops ya está en el header)', () => {
    renderAtPath('/es/', shell)
    const footer = screen.getByRole('navigation', { name: 'Enlaces del sitio' })
    expect(
      within(footer)
        .getAllByRole('link')
        .map((link) => link.textContent),
    ).toEqual(['Contacto', 'Security Lab (Wazuh)', 'Cómo está hecho este sitio'])
    expect(within(footer).getByRole('link', { name: 'Security Lab (Wazuh)' })).toHaveAttribute(
      'href',
      '/es/security/wazuh-soc-lab/',
    )
  })

  it('aria-current: "page" en la página exacta y "true" dentro de su sección', () => {
    renderAtPath('/es/work/caso/', shell)
    const nav = screen.getByRole('navigation', { name: 'Principal' })
    expect(within(nav).getByRole('link', { name: 'Trabajo' })).toHaveAttribute('aria-current', 'true')
    expect(within(nav).getByRole('link', { name: 'Seguridad' })).not.toHaveAttribute('aria-current')
  })

  it('aria-current de Seguridad: "page" en el hub del juego y "true" en /security/', () => {
    const security = (path: string) => {
      renderAtPath(path, shell)
      const nav = screen.getByRole('navigation', { name: 'Principal' })
      const state = within(nav).getByRole('link', { name: 'Seguridad' }).getAttribute('aria-current')
      cleanup()
      return state
    }
    expect(security('/es/cyber-ops/')).toBe('page')
    expect(security('/es/security/')).toBe('true')
    expect(security('/es/security/wazuh-soc-lab/')).toBe('true')
    expect(security('/es/about/')).toBeNull()
  })

  it('se recorre con el teclado: el primer Tab enfoca el skip link y luego el nombre', async () => {
    const user = userEvent.setup()
    renderAtPath('/es/', shell)
    await user.tab()
    expect(screen.getByRole('link', { name: 'Saltar al contenido' })).toHaveFocus()
    await user.tab()
    expect(screen.getByRole('link', { name: 'Cesar Acosta' })).toHaveFocus()
  })

  it('en la 404 estática no hay selector de tema', () => {
    renderAtPath(
      '/es/no-existe/',
      <SiteShell staticPage>
        <h1>404</h1>
      </SiteShell>,
    )
    expect(screen.queryByRole('button', { name: /tema/ })).not.toBeInTheDocument()
  })
})
