import React from 'react'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { UIButton, buttonVariants } from '../ui-button'
import { UIInput } from '../ui-input'
import { UIBadge, badgeVariants } from '../ui-badge'
import { UIContainer } from '../ui-container'
import { UILabel } from '../ui-label'
import { UICard, UICardTitle } from '../ui-card'
import { cn } from '../lib/utils'

describe('cn (class merging)', () => {
  it('lets the later Tailwind utility win over the earlier conflicting one', () => {
    expect(cn('px-2 px-4')).toBe('px-4')
    expect(cn('text-sm', 'text-lg')).toBe('text-lg')
  })

  it('drops falsy values and keeps conditional classes', () => {
    expect(cn('a', null, undefined, { d: true, e: false }, ['f'], [false, '', 0])).toBe('a d f')
  })

  it('returns an empty string when nothing is passed', () => {
    expect(cn()).toBe('')
  })
})

describe('UIButton edge cases', () => {
  it('does not fire onClick while disabled', async () => {
    const onClick = jest.fn()
    render(<UIButton disabled onClick={onClick}>Save</UIButton>)
    await userEvent.setup().click(screen.getByRole('button', { name: 'Save' }))
    expect(onClick).not.toHaveBeenCalled()
    expect(screen.getByRole('button')).toBeDisabled()
  })

  it('renders its child element instead of a button with asChild, and keeps the styles and the href', () => {
    render(<UIButton asChild variant="link"><a href="/reports">Reports</a></UIButton>)
    const link = screen.getByRole('link', { name: 'Reports' })
    expect(link).toHaveAttribute('href', '/reports')
    expect(link).toHaveClass('text-primary')
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  it('lets a caller class override a variant class instead of stacking both', () => {
    render(<UIButton size="lg" className="h-20">Tall</UIButton>)
    const btn = screen.getByRole('button')
    expect(btn).toHaveClass('h-20')
    expect(btn).not.toHaveClass('h-11')
  })

  it.each([
    ['default', 'bg-primary'],
    ['destructive', 'bg-destructive'],
    ['outline', 'border-input'],
    ['secondary', 'bg-secondary'],
    ['ghost', 'hover:bg-accent'],
    ['link', 'underline-offset-4'],
  ] as const)('the %s variant carries %s', (variant, cls) => {
    expect(buttonVariants({ variant })).toContain(cls)
  })

  it.each([
    ['default', 'h-10'],
    ['sm', 'h-9'],
    ['lg', 'h-11'],
    ['icon', 'w-10'],
  ] as const)('the %s size carries %s', (size, cls) => {
    expect(buttonVariants({ size })).toContain(cls)
  })

  it('forwards the ref, type and aria attributes to the DOM button', () => {
    const ref = React.createRef<HTMLButtonElement>()
    render(<UIButton ref={ref} type="submit" aria-label="Send">x</UIButton>)
    expect(ref.current).toBeInstanceOf(HTMLButtonElement)
    expect(ref.current).toHaveAttribute('type', 'submit')
    expect(screen.getByLabelText('Send')).toBe(ref.current)
  })

  it('activates with the keyboard (Enter and Space)', async () => {
    const onClick = jest.fn()
    const user = userEvent.setup()
    render(<UIButton onClick={onClick}>Go</UIButton>)
    await user.tab()
    await user.keyboard('{Enter}')
    await user.keyboard(' ')
    expect(onClick).toHaveBeenCalledTimes(2)
  })
})

describe('UIInput edge cases', () => {
  it('shows the typed value, including whitespace, unchanged', async () => {
    render(<UIInput aria-label="Name" />)
    const input = screen.getByLabelText('Name')
    await userEvent.setup().type(input, '  a b  ')
    expect(input).toHaveValue('  a b  ')
  })

  it('ignores typing while disabled or read-only', async () => {
    const user = userEvent.setup()
    render(<><UIInput aria-label="Off" disabled /><UIInput aria-label="Ro" readOnly defaultValue="fixed" /></>)
    await user.type(screen.getByLabelText('Off'), 'abc')
    await user.type(screen.getByLabelText('Ro'), 'abc')
    expect(screen.getByLabelText('Off')).toHaveValue('')
    expect(screen.getByLabelText('Ro')).toHaveValue('fixed')
  })

  it('hides a password and keeps the type attribute for the others', () => {
    render(<><UIInput aria-label="Secret" type="password" /><UIInput aria-label="Mail" type="email" /></>)
    expect(screen.getByLabelText('Secret')).toHaveAttribute('type', 'password')
    expect(screen.getByLabelText('Mail')).toHaveAttribute('type', 'email')
  })

  it('passes constraint attributes through (required, maxLength, placeholder)', async () => {
    render(<UIInput aria-label="Code" required maxLength={4} placeholder="0000" />)
    const input = screen.getByLabelText('Code')
    await userEvent.setup().type(input, '123456')
    expect(input).toHaveValue('1234')
    expect(input).toBeRequired()
    expect(input).toHaveAttribute('placeholder', '0000')
  })

  it('calls onChange once per keystroke', async () => {
    const onChange = jest.fn()
    render(<UIInput aria-label="X" onChange={onChange} />)
    await userEvent.setup().type(screen.getByLabelText('X'), 'abc')
    expect(onChange).toHaveBeenCalledTimes(3)
  })
})

describe('UILabel, UIBadge, UIContainer and UICard edge cases', () => {
  it('a UILabel focuses its input when clicked', async () => {
    render(<><UILabel htmlFor="email">Email</UILabel><UIInput id="email" /></>)
    await userEvent.setup().click(screen.getByText('Email'))
    expect(screen.getByLabelText('Email')).toHaveFocus()
  })

  it.each([
    ['default', 'bg-primary'],
    ['secondary', 'bg-secondary'],
    ['destructive', 'bg-destructive'],
    ['outline', 'text-foreground'],
    ['success', 'bg-green-100'],
  ] as const)('the %s badge carries %s', (variant, cls) => {
    expect(badgeVariants({ variant })).toContain(cls)
    render(<UIBadge variant={variant}>x</UIBadge>)
    expect(screen.getByText('x')).toHaveClass(cls)
  })

  it('a badge falls back to the default variant when none is given', () => {
    render(<UIBadge>Plain</UIBadge>)
    expect(screen.getByText('Plain')).toHaveClass('bg-primary')
  })

  it.each([
    ['sm', 'max-w-screen-sm'],
    ['md', 'max-w-screen-md'],
    ['lg', 'max-w-screen-lg'],
    ['xl', 'max-w-screen-xl'],
    ['2xl', 'max-w-screen-2xl'],
    ['full', 'max-w-full'],
  ] as const)('a container of maxWidth %s is limited with %s', (maxWidth, cls) => {
    render(<UIContainer maxWidth={maxWidth} data-testid="c">in</UIContainer>)
    expect(screen.getByTestId('c')).toHaveClass(cls)
  })

  it('a container defaults to xl and renders nothing inside when it has no children', () => {
    render(<UIContainer data-testid="c" />)
    expect(screen.getByTestId('c')).toHaveClass('max-w-screen-xl')
    expect(screen.getByTestId('c')).toBeEmptyDOMElement()
  })

  it('a card keeps a caller class next to its own and forwards data attributes', () => {
    render(<UICard className="bg-red-500 extra" data-testid="card"><UICardTitle>Title</UICardTitle></UICard>)
    const card = screen.getByTestId('card')
    expect(card).toHaveClass('extra', 'rounded-lg')
    expect(card).toHaveClass('bg-red-500')
    expect(card).not.toHaveClass('bg-card')
    expect(screen.getByText('Title')).toHaveClass('text-2xl')
  })
})
