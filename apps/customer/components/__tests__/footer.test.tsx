import React from 'react'
import { render, screen } from '@testing-library/react'
import { Footer } from '../footer'

describe('Footer', () => {
  it('renders brand name', () => {
    render(<Footer />)
    expect(screen.getByText('Total Vastu')).toBeInTheDocument()
  })

  it('renders all section headings', () => {
    render(<Footer />)
    expect(screen.getByText('Services')).toBeInTheDocument()
    expect(screen.getByText('Company')).toBeInTheDocument()
    expect(screen.getByText('Support')).toBeInTheDocument()
  })

  it('renders service links', () => {
    render(<Footer />)
    expect(screen.getByText('Residential Vastu')).toBeInTheDocument()
    expect(screen.getByText('Commercial Vastu')).toBeInTheDocument()
    expect(screen.getByText('Floor Plan Analysis')).toBeInTheDocument()
  })

  it('renders current year in copyright', () => {
    render(<Footer />)
    const currentYear = new Date().getFullYear()
    expect(screen.getByText(new RegExp(`© ${currentYear}`))).toBeInTheDocument()
  })

  it('renders brand tagline', () => {
    render(<Footer />)
    expect(
      screen.getByText(/Transforming spaces with ancient wisdom/i)
    ).toBeInTheDocument()
  })
})
