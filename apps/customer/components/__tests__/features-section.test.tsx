import React from 'react'
import { render, screen } from '@testing-library/react'
import { FeaturesSection } from '../features-section'

describe('FeaturesSection', () => {
  it('renders section heading', () => {
    render(<FeaturesSection />)
    expect(screen.getByText('Our Services')).toBeInTheDocument()
  })

  it('renders all 6 feature cards', () => {
    render(<FeaturesSection />)
    expect(screen.getByText('Residential Vastu')).toBeInTheDocument()
    expect(screen.getByText('Commercial Vastu')).toBeInTheDocument()
    expect(screen.getByText('Floor Plan Analysis')).toBeInTheDocument()
    expect(screen.getByText('Expert Consultation')).toBeInTheDocument()
    expect(screen.getByText('Detailed Reports')).toBeInTheDocument()
    expect(screen.getByText('Follow-up Support')).toBeInTheDocument()
  })

  it('renders feature descriptions', () => {
    render(<FeaturesSection />)
    expect(
      screen.getByText(/Comprehensive Vastu analysis for homes and apartments/i)
    ).toBeInTheDocument()
    expect(
      screen.getByText(/Expert guidance for offices, shops/i)
    ).toBeInTheDocument()
  })

  it('renders feature icons', () => {
    render(<FeaturesSection />)
    expect(screen.getByText('🏡')).toBeInTheDocument()
    expect(screen.getByText('🏢')).toBeInTheDocument()
    expect(screen.getByText('📐')).toBeInTheDocument()
  })
})
