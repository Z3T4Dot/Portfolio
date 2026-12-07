// Blueprint 08 §7.1 con el orden del 2026-10-19 (02 §Navegación: Cyber Ops primero, con su botón
// principal; el lab como entrada de lista con REAL y PÚBLICO), 05 verificación 10 (sin la vista previa no
// se enlaza ningún draft; con ella, va marcado "BORRADOR") y 00 (lo PLANEADO, aparte).
import { screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { renderAtPath } from '../../site/__tests__/render'
import { securityHubData } from '../data'
import { SecurityHubPage } from '../SecurityHubPage'

afterEach(() => {
  vi.unstubAllEnvs()
})

describe('SecurityHubPage', () => {
  it('un h1 y Cyber Ops primero, con su etiqueta de datos simulados y el botón al hub del juego', () => {
    renderAtPath('/es/security/', <SecurityHubPage data={securityHubData('es', { includeDrafts: false })} />)
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Seguridad')
    const sections = screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent)
    expect(sections[0]).toBe('Cyber Ops')
    const cyberOps = screen.getByRole('region', { name: 'Cyber Ops' })
    expect(within(cyberOps).getByText('Datos simulados')).toBeInTheDocument()
    expect(within(cyberOps).getByRole('link', { name: 'Jugar Cyber Ops' })).toHaveAttribute('href', '/es/cyber-ops/')
  })

  it('el lab es una entrada de lista con REAL, PÚBLICO y su alcance, que enlaza a su página', () => {
    renderAtPath('/es/security/', <SecurityHubPage data={securityHubData('es', { includeDrafts: false })} />)
    const lab = screen.getByRole('region', { name: 'Laboratorio' })
    const [entry] = within(lab).getAllByRole('listitem')
    if (!entry) throw new Error('falta la entrada del lab')
    expect(within(entry).getByRole('link', { name: 'Wazuh SOC Lab' })).toHaveAttribute(
      'href',
      '/es/security/wazuh-soc-lab/',
    )
    expect(within(entry).getByText('Real')).toBeInTheDocument()
    expect(within(entry).getByText('Público')).toBeInTheDocument()
    expect(within(entry).getByText('Un endpoint, agosto de 2026')).toBeInTheDocument()
    expect(lab).not.toHaveTextContent('Planeado')
  })

  it('sin la vista previa no enlaza ningún caso draft: Quantum no aparece y la sección no se muestra vacía', () => {
    renderAtPath('/es/security/', <SecurityHubPage data={securityHubData('es', { includeDrafts: false })} />)
    expect(screen.queryByRole('region', { name: 'Seguridad en los casos' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Quantum/ })).not.toBeInTheDocument()
    expect(document.body).not.toHaveTextContent('BORRADOR')
  })

  it('con la vista previa, el caso draft enlaza a su sección de seguridad y va marcado', () => {
    renderAtPath('/es/security/', <SecurityHubPage data={securityHubData('es', { includeDrafts: true })} />)
    const cases = screen.getByRole('region', { name: 'Seguridad en los casos' })
    expect(within(cases).getByRole('link', { name: 'Quantum: seguridad' })).toHaveAttribute(
      'href',
      '/es/work/quantum/#security',
    )
    expect(cases).toHaveTextContent('BORRADOR')
  })

  it('los ensayos de seguridad publicados que respalda el lab, con su tesis', () => {
    const data = securityHubData('es', { includeDrafts: false })
    renderAtPath('/es/security/', <SecurityHubPage data={data} />)
    const essays = screen.getByRole('region', { name: 'Ensayos de seguridad' })
    for (const essay of data.essays) {
      expect(within(essays).getByRole('link', { name: essay.title })).toHaveAttribute('href', essay.href)
      expect(within(essays).getByText(essay.thesis)).toBeInTheDocument()
    }
    expect(data.essays.length).toBeGreaterThan(0)
  })

  it('"Lo que viene" es un bloque aparte, PLANEADO, con el Threat Modeling Lab', () => {
    renderAtPath('/en/security/', <SecurityHubPage data={securityHubData('en', { includeDrafts: false })} />)
    const next = screen.getByRole('region', { name: 'What comes next' })
    expect(within(next).getByText('Planned')).toBeInTheDocument()
    expect(next).toHaveTextContent(
      'Threat Modeling Lab: the threat model of this very site, with its trust boundaries.',
    )
    expect(screen.getByRole('region', { name: 'Lab' })).not.toHaveTextContent('Threat Modeling')
  })
})
