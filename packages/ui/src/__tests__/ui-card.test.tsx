import React from 'react'
import { render, screen } from '@testing-library/react'
import {
  UICard,
  UICardHeader,
  UICardTitle,
  UICardDescription,
  UICardContent,
  UICardFooter,
} from '../ui-card'

describe('UICard components', () => {
  it('renders card with all sub-components', () => {
    render(
      <UICard data-testid="card">
        <UICardHeader>
          <UICardTitle>Card Title</UICardTitle>
          <UICardDescription>Card Description</UICardDescription>
        </UICardHeader>
        <UICardContent>Card Content</UICardContent>
        <UICardFooter>Card Footer</UICardFooter>
      </UICard>
    )

    expect(screen.getByTestId('card')).toBeInTheDocument()
    expect(screen.getByText('Card Title')).toBeInTheDocument()
    expect(screen.getByText('Card Description')).toBeInTheDocument()
    expect(screen.getByText('Card Content')).toBeInTheDocument()
    expect(screen.getByText('Card Footer')).toBeInTheDocument()
  })

  it('applies correct styling classes', () => {
    render(<UICard data-testid="card">Content</UICard>)
    const card = screen.getByTestId('card')
    
    expect(card).toHaveClass('rounded-lg')
    expect(card).toHaveClass('border')
    expect(card).toHaveClass('bg-card')
  })

  it('accepts custom className', () => {
    render(
      <UICard className="custom-card" data-testid="card">
        Content
      </UICard>
    )
    
    expect(screen.getByTestId('card')).toHaveClass('custom-card')
  })

  it('renders nested content correctly', () => {
    render(
      <UICard>
        <UICardHeader>
          <UICardTitle>
            <span data-testid="nested">Nested Content</span>
          </UICardTitle>
        </UICardHeader>
      </UICard>
    )

    expect(screen.getByTestId('nested')).toBeInTheDocument()
  })
})
