import React from 'react'
import { render, screen } from '@testing-library/react'
import { LandingPage } from '../landing-page'

jest.mock('next/image', () => ({
  __esModule: true,
  // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text
  default: ({ fill, priority, ...props }: Record<string, unknown>) => <img {...props} />,
}))

describe('LandingPage', () => {
  it('renders the hero heading and subtitle', () => {
    render(<LandingPage />)
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      /Harmonious Spaces\s*Brighter Lives/i
    )
    expect(screen.getByText(/Get expert Vastu analysis for your home/i)).toBeInTheDocument()
  })

  it('links the Get Started button to the report order flow', () => {
    render(<LandingPage />)
    expect(screen.getByRole('link', { name: /Get Started/i })).toHaveAttribute(
      'href',
      '/order/property-type'
    )
  })

  it('links the sign-in options to the sign-in page', () => {
    render(<LandingPage />)
    for (const name of [/^Sign in$/i, /Log in with Google/i, /Log in with Phone Number/i]) {
      const links = screen.getAllByRole('link', { name })
      expect(links.length).toBeGreaterThan(0)
      links.forEach((link) => expect(link).toHaveAttribute('href', '/sign-in'))
    }
  })

  it('renders the trust badge text', () => {
    render(<LandingPage />)
    expect(
      screen.getByText(/Over 10,000\+ certified Vastu audits completed/i)
    ).toBeInTheDocument()
  })
})
