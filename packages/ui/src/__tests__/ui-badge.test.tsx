import React from 'react'
import { render, screen } from '@testing-library/react'
import { UIBadge } from '../ui-badge'

describe('UIBadge', () => {
  it('renders badge with text', () => {
    render(<UIBadge>Badge Text</UIBadge>)
    expect(screen.getByText('Badge Text')).toBeInTheDocument()
  })

  it('applies default variant styles', () => {
    render(<UIBadge data-testid="badge">Default</UIBadge>)
    const badge = screen.getByTestId('badge')
    expect(badge).toHaveClass('bg-primary')
    expect(badge).toHaveClass('text-primary-foreground')
  })

  it('applies variant styles correctly', () => {
    const { rerender } = render(
      <UIBadge variant="secondary" data-testid="badge">
        Secondary
      </UIBadge>
    )
    expect(screen.getByTestId('badge')).toHaveClass('bg-secondary')

    rerender(
      <UIBadge variant="destructive" data-testid="badge">
        Destructive
      </UIBadge>
    )
    expect(screen.getByTestId('badge')).toHaveClass('bg-destructive')

    rerender(
      <UIBadge variant="outline" data-testid="badge">
        Outline
      </UIBadge>
    )
    expect(screen.getByTestId('badge')).toHaveClass('text-foreground')

    rerender(
      <UIBadge variant="success" data-testid="badge">
        Success
      </UIBadge>
    )
    expect(screen.getByTestId('badge')).toHaveClass('bg-green-100')
  })

  it('applies base styling classes', () => {
    render(<UIBadge data-testid="badge">Badge</UIBadge>)
    const badge = screen.getByTestId('badge')
    expect(badge).toHaveClass('inline-flex')
    expect(badge).toHaveClass('rounded-full')
    expect(badge).toHaveClass('text-xs')
    expect(badge).toHaveClass('font-semibold')
  })

  it('accepts custom className', () => {
    render(
      <UIBadge className="custom-badge" data-testid="badge">
        Custom
      </UIBadge>
    )
    expect(screen.getByTestId('badge')).toHaveClass('custom-badge')
  })
})
