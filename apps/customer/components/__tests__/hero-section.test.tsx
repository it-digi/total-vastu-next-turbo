import React from 'react'
import { render, screen } from '@testing-library/react'
import { HeroSection } from '../hero-section'

describe('HeroSection', () => {
  it('renders the main heading', () => {
    render(<HeroSection />)
    expect(screen.getByText(/Welcome to/i)).toBeInTheDocument()
    expect(screen.getByText(/Total Vastu/i)).toBeInTheDocument()
  })

  it('renders the subtitle', () => {
    render(<HeroSection />)
    expect(
      screen.getByText(/Get expert Vastu consultation for your home/i)
    ).toBeInTheDocument()
  })

  it('renders CTA buttons', () => {
    render(<HeroSection />)
    expect(screen.getByRole('button', { name: /Get Vastu Report/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Ask a Question/i })).toBeInTheDocument()
  })

  it('renders trust indicators', () => {
    render(<HeroSection />)
    expect(screen.getByText(/Certified Consultants/i)).toBeInTheDocument()
    expect(screen.getByText(/1000\+ Happy Clients/i)).toBeInTheDocument()
    expect(screen.getByText(/24\/7 Support/i)).toBeInTheDocument()
  })

  it('renders badge with emoji', () => {
    render(<HeroSection />)
    expect(
      screen.getByText(/Transform Your Space with Ancient Wisdom/i)
    ).toBeInTheDocument()
  })
})
