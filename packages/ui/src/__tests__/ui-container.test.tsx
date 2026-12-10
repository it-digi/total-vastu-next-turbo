import React from 'react'
import { render, screen } from '@testing-library/react'
import { UIContainer } from '../ui-container'

describe('UIContainer', () => {
  it('renders container with children', () => {
    render(<UIContainer>Test Content</UIContainer>)
    expect(screen.getByText('Test Content')).toBeInTheDocument()
  })

  it('applies default max-width class', () => {
    render(<UIContainer data-testid="container">Content</UIContainer>)
    const container = screen.getByTestId('container')
    expect(container).toHaveClass('max-w-screen-xl')
  })

  it('applies custom max-width classes', () => {
    const { rerender } = render(
      <UIContainer maxWidth="sm" data-testid="container">
        Content
      </UIContainer>
    )
    expect(screen.getByTestId('container')).toHaveClass('max-w-screen-sm')

    rerender(
      <UIContainer maxWidth="lg" data-testid="container">
        Content
      </UIContainer>
    )
    expect(screen.getByTestId('container')).toHaveClass('max-w-screen-lg')

    rerender(
      <UIContainer maxWidth="2xl" data-testid="container">
        Content
      </UIContainer>
    )
    expect(screen.getByTestId('container')).toHaveClass('max-w-screen-2xl')
  })

  it('applies responsive padding classes', () => {
    render(<UIContainer data-testid="container">Content</UIContainer>)
    const container = screen.getByTestId('container')
    expect(container).toHaveClass('px-4')
    expect(container).toHaveClass('sm:px-6')
    expect(container).toHaveClass('lg:px-8')
  })

  it('accepts custom className', () => {
    render(
      <UIContainer className="custom-class" data-testid="container">
        Content
      </UIContainer>
    )
    expect(screen.getByTestId('container')).toHaveClass('custom-class')
  })
})
