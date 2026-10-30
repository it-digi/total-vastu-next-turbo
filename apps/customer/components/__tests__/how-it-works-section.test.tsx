import React from 'react'
import { render, screen } from '@testing-library/react'
import { HowItWorksSection } from '../how-it-works-section'

describe('HowItWorksSection', () => {
  it('renders section heading', () => {
    render(<HowItWorksSection />)
    expect(screen.getByText('How It Works')).toBeInTheDocument()
  })

  it('renders all 4 steps', () => {
    render(<HowItWorksSection />)
    expect(screen.getByText('Choose Service')).toBeInTheDocument()
    expect(screen.getByText('Provide Details')).toBeInTheDocument()
    expect(screen.getByText('Expert Analysis')).toBeInTheDocument()
    expect(screen.getByText('Get Your Report')).toBeInTheDocument()
  })

  it('renders step numbers', () => {
    render(<HowItWorksSection />)
    expect(screen.getByText('1')).toBeInTheDocument()
    expect(screen.getByText('2')).toBeInTheDocument()
    expect(screen.getByText('3')).toBeInTheDocument()
    expect(screen.getByText('4')).toBeInTheDocument()
  })

  it('renders step descriptions', () => {
    render(<HowItWorksSection />)
    expect(
      screen.getByText(/Select the type of Vastu consultation you need/i)
    ).toBeInTheDocument()
    expect(
      screen.getByText(/Share your property details and upload floor plans/i)
    ).toBeInTheDocument()
  })
})
