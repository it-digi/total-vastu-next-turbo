require('@testing-library/jest-dom')

// The Supabase config is read at import time; tests never reach a real project.
process.env.NEXT_PUBLIC_SUPABASE_URL ||= 'http://supabase.test'
process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||= 'publishable-test-key'

// next/navigation without a running app: tests steer it through `require('next/navigation').__router` etc.
jest.mock('next/navigation', () => {
  const router = { push: jest.fn(), replace: jest.fn(), refresh: jest.fn(), back: jest.fn(), prefetch: jest.fn() }
  return {
    __esModule: true,
    __router: router,
    useRouter: () => router,
    usePathname: jest.fn(() => '/'),
    useSearchParams: jest.fn(() => new URLSearchParams()),
    redirect: jest.fn((url) => {
      throw new Error(`NEXT_REDIRECT:${url}`)
    }),
    notFound: jest.fn(() => {
      throw new Error('NEXT_NOT_FOUND')
    }),
  }
})

// jsdom has no crypto.randomUUID; Node's webcrypto does.
if (!global.crypto?.randomUUID) Object.defineProperty(global, 'crypto', { value: require('node:crypto').webcrypto, configurable: true })
