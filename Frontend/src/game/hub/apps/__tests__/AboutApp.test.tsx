// Blueprint 09 §3.3: el texto de "¿Qué significa?" literal y las salidas a lo real.
import { screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { AboutApp } from '../AboutApp'
import { renderInRouter } from './router'

const realLinks = [
  { label: 'Security Lab', href: '/es/security/' },
  { label: 'Casos de estudio', href: '/es/work/' },
]

describe('AboutApp', () => {
  it('explica qué es simulado con el texto de §3.3 y enlaza a lo real', () => {
    renderInRouter(<AboutApp locale="es" realLinks={realLinks} />)

    expect(
      screen.getByText(
        'Todo lo que ves en Cyber Ops es simulado: peticiones, logs, métricas y sistemas. No hay conexión con Wazuh, con un SIEM ni con ningún servicio real. Los conceptos sí son reales, y cada misión termina con un enlace a trabajo que sí construí.',
      ),
    ).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Lo real' })).toBeInTheDocument()
    // De dónde sale cada misión jugable: las tres, con su origen.
    const origins = screen.getByRole('region', { name: 'De dónde sale cada misión' })
    expect(within(origins).getByText(/desde que empecé en tecnología/)).toBeInTheDocument()
    expect(within(origins).getByText('01 · Firewall')).toBeInTheDocument()
    expect(within(origins).getByText(/OWASP Top 10, verificando que cada hallazgo quedara cerrado/)).toBeInTheDocument()
    expect(within(origins).getByText('02 · Detección')).toBeInTheDocument()
    expect(within(origins).getByText(/en el laboratorio no simulé fuerza bruta/)).toBeInTheDocument()
    expect(within(origins).getByText('03 · Recuperación')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Security Lab' })).toHaveAttribute('href', '/es/security/')
    expect(screen.getByRole('link', { name: 'Casos de estudio' })).toHaveAttribute('href', '/es/work/')
  })

  it('en inglés, y sin la sección de enlaces si no hay ninguno', () => {
    renderInRouter(<AboutApp locale="en" realLinks={[]} />)

    expect(
      screen.getByText(
        'Everything in Cyber Ops is simulated: requests, logs, metrics and systems. Nothing here is connected to Wazuh, a SIEM or any real service. The concepts are real, and each mission ends with a link to work I actually built.',
      ),
    ).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'The real work' })).not.toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Where each mission comes from' })).toBeInTheDocument()
    expect(screen.queryByRole('link')).not.toBeInTheDocument()
  })
})
