import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach, vi } from 'vitest';

// The Supabase config is read at import time; tests never reach a real project.
process.env.NEXT_PUBLIC_SUPABASE_URL ||= 'http://supabase.test';
process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||= 'publishable-test-key';

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});
