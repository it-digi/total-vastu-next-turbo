import React from 'react'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { UIInput } from '../ui-input'

describe('UIInput', () => {
  it('renders input field', () => {
    render(<UIInput placeholder="Enter text" />)
    expect(screen.getByPlaceholderText(/enter text/i)).toBeInTheDocument()
  })

  it('handles user input', async () => {
    const user = userEvent.setup()
    render(<UIInput placeholder="Enter text" />)
    
    const input = screen.getByPlaceholderText(/enter text/i)
    await user.type(input, 'Hello World')
    
    expect(input).toHaveValue('Hello World')
  })

  it('handles onChange event', async () => {
    const handleChange = jest.fn()
    const user = userEvent.setup()
    
    render(<UIInput onChange={handleChange} placeholder="Enter text" />)
    await user.type(screen.getByPlaceholderText(/enter text/i), 'A')
    
    expect(handleChange).toHaveBeenCalled()
  })

  it('respects disabled state', () => {
    render(<UIInput disabled placeholder="Disabled" />)
    expect(screen.getByPlaceholderText(/disabled/i)).toBeDisabled()
  })

  it('respects type prop', () => {
    const { rerender } = render(<UIInput type="text" data-testid="input" />)
    expect(screen.getByTestId('input')).toHaveAttribute('type', 'text')

    rerender(<UIInput type="password" data-testid="input" />)
    expect(screen.getByTestId('input')).toHaveAttribute('type', 'password')

    rerender(<UIInput type="email" data-testid="input" />)
    expect(screen.getByTestId('input')).toHaveAttribute('type', 'email')
  })

  it('applies custom className', () => {
    render(<UIInput className="custom-input" data-testid="input" />)
    expect(screen.getByTestId('input')).toHaveClass('custom-input')
  })
})
