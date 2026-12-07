// Dirección de 2026-10-19: el marcador de puntos de la barra de tareas se ve como "PTS 0350" y se oye
// como "350 puntos".
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { PointsBadge, scoreDigits } from '../PointsBadge'

describe('PointsBadge', () => {
  it('muestra cuatro cifras y da a los lectores de pantalla la cifra en palabras', () => {
    const { container } = render(<PointsBadge locale="es" points={350} />)

    const digits = screen.getByText('PTS 0350')
    expect(digits).toHaveAttribute('aria-hidden', 'true')
    expect(screen.getByText('350 puntos')).toBeInTheDocument()
    expect(container).toHaveTextContent('PTS 0350350 puntos')
  })

  it('singular, inglés y miles', () => {
    const { rerender } = render(<PointsBadge locale="es" points={1} />)
    expect(screen.getByText('1 punto')).toBeInTheDocument()

    rerender(<PointsBadge locale="en" points={1250} />)
    expect(screen.getByText('PTS 1250')).toBeInTheDocument()
    expect(screen.getByText('1,250 points')).toBeInTheDocument()

    rerender(<PointsBadge locale="en" points={0} />)
    expect(screen.getByText('PTS 0000')).toBeInTheDocument()
    expect(screen.getByText('0 points')).toBeInTheDocument()
  })

  it('las cifras nunca son negativas y pasan de cuatro cifras sin cortarse', () => {
    expect(scoreDigits(-20)).toBe('0000')
    expect(scoreDigits(7.9)).toBe('0007')
    expect(scoreDigits(12345)).toBe('12345')
  })
})
