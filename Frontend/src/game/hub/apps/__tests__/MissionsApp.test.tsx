// Blueprint 09 §3.3 (reescrito 2026-10-19): la lista de misiones. «Jugar» inicia la misión DENTRO del
// juego (onStart), no abre una página. Las jugables (firewall, detection, recovery) llevan botón; las
// demás dicen «Próximamente»; con el servidor caído no hay botones.
import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { MISSIONS } from '../../missions'
import { MissionsApp, type MissionsAppProps } from '../MissionsApp'

const props = (overrides: Partial<MissionsAppProps> = {}): MissionsAppProps => ({
  locale: 'es',
  records: {},
  points: 0,
  locked: false,
  onStart: vi.fn(),
  ...overrides,
})

const items = () => within(screen.getByRole('list')).getAllByRole('listitem')

describe('MissionsApp', () => {
  it('lista las nueve misiones con número, nombre, resumen y recompensa', () => {
    render(<MissionsApp {...props()} />)
    expect(items()).toHaveLength(9)
    expect(items()[0]).toHaveTextContent('Filtra peticiones HTTP antes de que lleguen al servidor.')
    MISSIONS.forEach((mission, index) => {
      expect(items()[index]).toHaveTextContent(`+${mission.reward} pts`)
    })
  })

  it('las tres jugables llevan botón «Jugar»; las demás dicen «Próximamente» sin botón', () => {
    render(<MissionsApp {...props()} />)
    const buttons = screen.getAllByRole('button', { name: /^Jugar/ })
    expect(buttons).toHaveLength(3)
    expect(buttons[0]).toHaveAccessibleName(/Firewall/)
    expect(screen.getAllByText('Sin jugar')).toHaveLength(3)
    expect(screen.getAllByText('Próximamente')).toHaveLength(6)
    // Ya no hay enlaces de misión.
    expect(screen.queryAllByRole('link')).toHaveLength(0)
  })

  it('«Jugar» llama onStart con el id de la misión, sin navegar', () => {
    const onStart = vi.fn()
    render(<MissionsApp {...props({ onStart })} />)
    const play = within(items()[1] ?? document.body).getByRole('button', { name: /^Jugar/ })
    fireEvent.click(play)
    expect(onStart).toHaveBeenCalledWith('detection')
  })

  it('una misión completada dice «Completada» con los puntos y sigue pudiéndose jugar', () => {
    render(<MissionsApp {...props({ records: { firewall: { completed: true, points: 80 } }, points: 80 })} />)
    expect(items()[0]).toHaveTextContent('Completada · 80 pts')
    expect(within(items()[0] ?? document.body).getByRole('button', { name: /^Jugar/ })).toBeInTheDocument()
    expect(screen.getByText('Puntos: 80')).toBeInTheDocument()
  })

  it('una misión empezada dice «En progreso»', () => {
    render(<MissionsApp {...props({ records: { firewall: { completed: false, points: 0, started: true } } })} />)
    expect(items()[0]).toHaveTextContent('En progreso')
  })

  it('con el servidor caído, un aviso en texto reemplaza los botones', () => {
    render(<MissionsApp {...props({ locked: true, points: 150 })} />)
    expect(screen.getByText('Tu servidor está caído: repáralo para jugar.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Jugar/ })).not.toBeInTheDocument()
    expect(screen.getAllByText('Sin jugar')).toHaveLength(3)
  })

  it('sin wifi, el aviso dice por qué y lista lo que falta', () => {
    render(<MissionsApp {...props({ locked: true, lockReason: 'no-wifi', missing: ['wifi', 'server-os'] })} />)
    expect(screen.getByText(/Tu PC no tiene red: conéctalo al wifi/)).toBeInTheDocument()
    expect(screen.getByText('Te falta:')).toBeInTheDocument()
  })

  it('en inglés', () => {
    render(
      <MissionsApp
        {...props({ locale: 'en', records: { detection: { completed: true, points: 150 } }, points: 1250 })}
      />,
    )
    expect(screen.getAllByRole('button', { name: /^Play/ })).toHaveLength(3)
    expect(screen.getByText('Completed · 150 pts')).toBeInTheDocument()
    expect(screen.getByText('Points: 1,250')).toBeInTheDocument()
  })
})
