import React from 'react'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { UIButton } from '../ui-button'

describe('UIButton', () => {
  it('renders button with text', () => {
    render(<UIButton>Click me</UIButton>)
    expect(screen.getByRole('button', { name: /click me/i })).toBeInTheDocument()
  })

  it('handles click events', async () => {
    const handleClick = jest.fn()
    const user = userEvent.setup()
    
    render(<UIButton onClick={handleClick}>Click me</UIButton>)
    await user.click(screen.getByRole('button'))
    
    expect(handleClick).toHaveBeenCalledTimes(1)
  })

  it('applies variant styles correctly', () => {
    const { rerender } = render(<UIButton variant="default">Default</UIButton>)
    expect(screen.getByRole('button')).toHaveClass('bg-primary')

    rerender(<UIButton variant="destructive">Destructive</UIButton>)
    expect(screen.getByRole('button')).toHaveClass('bg-destructive')

    rerender(<UIButton variant="outline">Outline</UIButton>)
    expect(screen.getByRole('button')).toHaveClass('border')
  })

  it('applies size styles correctly', () => {
    const { rerender } = render(<UIButton size="default">Default</UIButton>)
    expect(screen.getByRole('button')).toHaveClass('h-10')

    rerender(<UIButton size="sm">Small</UIButton>)
    expect(screen.getByRole('button')).toHaveClass('h-9')

    rerender(<UIButton size="lg">Large</UIButton>)
    expect(screen.getByRole('button')).toHaveClass('h-11')
  })

  it('is disabled when disabled prop is true', () => {
    render(<UIButton disabled>Disabled</UIButton>)
    expect(screen.getByRole('button')).toBeDisabled()
  })

  it('applies custom className', () => {
    render(<UIButton className="custom-class">Custom</UIButton>)
    expect(screen.getByRole('button')).toHaveClass('custom-class')
  })
})
