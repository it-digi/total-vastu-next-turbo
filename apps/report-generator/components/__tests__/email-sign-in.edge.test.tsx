// @vitest-environment jsdom
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockSignIn = vi.fn();
const router = { push: vi.fn(), replace: vi.fn(), refresh: vi.fn() };
let search = new URLSearchParams();
vi.mock('../../app/actions/auth', () => ({ signIn: (...a: unknown[]) => mockSignIn(...a), signOut: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => router, useSearchParams: () => search }));

import { EmailSignIn } from '../auth/email-sign-in';

function deferred<T>() {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((r) => (resolve = r));
  return { promise, resolve };
}

beforeEach(() => {
  search = new URLSearchParams();
  mockSignIn.mockReset();
});

const email = () => screen.getByLabelText('Email') as HTMLInputElement;
const password = () => screen.getByLabelText('Password') as HTMLInputElement;
const submit = () => screen.getByRole('button', { name: /^Sign in$|^Signing in…$/ });
const eye = () => screen.getByRole('button', { name: /(Show|Hide) password/ });
const fill = async (e = 'a@b.com', p = 'secret') => {
  await userEvent.type(email(), e);
  await userEvent.type(password(), p);
};

describe('EmailSignIn: structure and attributes', () => {
  it('has a single h1 heading', () => {
    render(<EmailSignIn />);
    expect(screen.getByRole('heading', { level: 1, name: 'Report generator sign in' })).toBeInTheDocument();
  });
  it('the email field is a required email input that password managers treat as the username', () => {
    render(<EmailSignIn />);
    expect(email()).toHaveAttribute('type', 'email');
    expect(email()).toBeRequired();
    expect(email()).toHaveAttribute('autocomplete', 'username');
    expect(email()).toHaveAttribute('placeholder', 'Enter email');
  });
  it('the password field is required and uses current-password autocomplete', () => {
    render(<EmailSignIn />);
    expect(password()).toBeRequired();
    expect(password()).toHaveAttribute('autocomplete', 'current-password');
    expect(password()).toHaveAttribute('placeholder', 'Enter password');
  });
  it('shows the privacy notice', () => {
    render(<EmailSignIn />);
    expect(screen.getByText(/encrypted and used only for authentication/)).toBeInTheDocument();
  });
  it('shows no alert before anything is submitted', () => {
    render(<EmailSignIn />);
    expect(screen.queryByRole('alert')).toBeNull();
  });
  it('focus order is email, password, eye toggle, then Sign in (when enabled)', async () => {
    render(<EmailSignIn />);
    await fill();
    email().focus();
    await userEvent.tab();
    expect(password()).toHaveFocus();
    await userEvent.tab();
    expect(eye()).toHaveFocus();
    await userEvent.tab();
    expect(submit()).toHaveFocus();
  });
});

describe('EmailSignIn: button enabling and empty fields', () => {
  it('starts disabled', () => {
    render(<EmailSignIn />);
    expect(submit()).toBeDisabled();
  });
  it('stays disabled with only an email', async () => {
    render(<EmailSignIn />);
    await userEvent.type(email(), 'a@b.com');
    expect(submit()).toBeDisabled();
  });
  it('stays disabled with only a password', async () => {
    render(<EmailSignIn />);
    await userEvent.type(password(), 'secret');
    expect(submit()).toBeDisabled();
  });
  it('is enabled once both are filled and disabled again when one is cleared', async () => {
    render(<EmailSignIn />);
    await fill();
    expect(submit()).toBeEnabled();
    await userEvent.clear(password());
    expect(submit()).toBeDisabled();
    await userEvent.type(password(), 'x');
    await userEvent.clear(email());
    expect(submit()).toBeDisabled();
  });
  it('Enter in an empty form calls nothing', async () => {
    render(<EmailSignIn />);
    await userEvent.type(email(), '{Enter}');
    await userEvent.type(password(), '{Enter}');
    expect(mockSignIn).not.toHaveBeenCalled();
  });
  it('Enter with only the email filled calls nothing', async () => {
    render(<EmailSignIn />);
    await userEvent.type(email(), 'a@b.com{Enter}');
    expect(mockSignIn).not.toHaveBeenCalled();
  });
  it('a whitespace-only email never reaches the server (the browser strips it, so the form stays disabled)', async () => {
    render(<EmailSignIn />);
    await userEvent.type(email(), '   ');
    await userEvent.type(password(), 'secret{Enter}');
    expect(submit()).toBeDisabled();
    expect(mockSignIn).not.toHaveBeenCalled();
  });
  it('an email without an @ is blocked by built-in validation', async () => {
    render(<EmailSignIn />);
    await fill('not-an-email', 'secret');
    await userEvent.click(submit());
    expect(mockSignIn).not.toHaveBeenCalled();
    expect(email().validity.valid).toBe(false);
  });
  it('surrounding spaces typed around a valid email do not change what is sent to the server', async () => {
    mockSignIn.mockResolvedValue({ ok: false, error: 'invalid' });
    render(<EmailSignIn />);
    await fill('  a@b.com  ', 'secret');
    await userEvent.click(submit());
    await waitFor(() => expect(mockSignIn).toHaveBeenCalled());
    expect((mockSignIn.mock.calls[0]![0] as string).trim()).toBe('a@b.com');
  });
});

describe('EmailSignIn: credentials are forwarded as typed', () => {
  it.each([
    ['padded password (spaces are legal)', ' pass word ', ' pass word '],
    ['unicode password', 'pässwörd-🔑-密码', 'pässwörd-🔑-密码'],
    ['password with quotes and backslashes', `"';\\--`, `"';\\--`],
    ['single character password', 'x', 'x'],
  ])('%s', async (_n, typed, sent) => {
    mockSignIn.mockResolvedValue({ ok: false, error: 'invalid' });
    render(<EmailSignIn />);
    await userEvent.type(email(), 'a@b.com');
    await userEvent.click(password());
    await userEvent.paste(typed);
    await userEvent.click(submit());
    await waitFor(() => expect(mockSignIn).toHaveBeenCalledWith('a@b.com', sent));
  });
  it('a 300-character email local part is forwarded whole', async () => {
    mockSignIn.mockResolvedValue({ ok: false, error: 'invalid' });
    const long = `${'a'.repeat(300)}@example.com`;
    render(<EmailSignIn />);
    await userEvent.click(email());
    await userEvent.paste(long);
    await userEvent.type(password(), 'secret');
    await userEvent.click(submit());
    await waitFor(() => expect(mockSignIn).toHaveBeenCalledWith(long, 'secret'));
  });
  it('Enter in the password field submits', async () => {
    mockSignIn.mockResolvedValue({ ok: true });
    render(<EmailSignIn />);
    await userEvent.type(email(), 'a@b.com');
    await userEvent.type(password(), 'secret{Enter}');
    await waitFor(() => expect(mockSignIn).toHaveBeenCalledWith('a@b.com', 'secret'));
  });
  it('Enter in the email field submits when the password is already there', async () => {
    mockSignIn.mockResolvedValue({ ok: true });
    render(<EmailSignIn />);
    await userEvent.type(password(), 'secret');
    await userEvent.type(email(), 'a@b.com{Enter}');
    await waitFor(() => expect(mockSignIn).toHaveBeenCalledWith('a@b.com', 'secret'));
  });
});

describe('EmailSignIn: errors', () => {
  it('wrong credentials say so, keep what was typed and re-enable the button', async () => {
    mockSignIn.mockResolvedValue({ ok: false, error: 'invalid' });
    render(<EmailSignIn />);
    await fill();
    await userEvent.click(submit());
    expect(await screen.findByRole('alert')).toHaveTextContent('Wrong email or password.');
    expect(email()).toHaveValue('a@b.com');
    expect(password()).toHaveValue('secret');
    expect(submit()).toBeEnabled();
    expect(submit()).toHaveTextContent('Sign in');
    expect(router.replace).not.toHaveBeenCalled();
  });
  it('rate limiting asks the user to wait, and does not blame the password', async () => {
    mockSignIn.mockResolvedValue({ ok: false, error: 'rate_limited' });
    render(<EmailSignIn />);
    await fill();
    await userEvent.click(submit());
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Too many attempts. Please wait a minute and try again.');
    expect(alert).not.toHaveTextContent('Wrong email or password');
  });
  it('an unrecognised failure code falls back to the generic wrong-credentials message', async () => {
    mockSignIn.mockResolvedValue({ ok: false, error: 'server_exploded' });
    render(<EmailSignIn />);
    await fill();
    await userEvent.click(submit());
    expect(await screen.findByRole('alert')).toHaveTextContent('Wrong email or password.');
  });
  it('the error is replaced, not stacked, by the next failure', async () => {
    mockSignIn.mockResolvedValueOnce({ ok: false, error: 'invalid' }).mockResolvedValueOnce({ ok: false, error: 'rate_limited' });
    render(<EmailSignIn />);
    await fill();
    await userEvent.click(submit());
    await screen.findByText('Wrong email or password.');
    await userEvent.click(submit());
    await screen.findByText(/Too many attempts/);
    expect(screen.getAllByRole('alert')).toHaveLength(1);
    expect(screen.queryByText('Wrong email or password.')).toBeNull();
  });
  it('the old error disappears while the retry is in flight', async () => {
    const d = deferred<{ ok: boolean; error?: string }>();
    mockSignIn.mockResolvedValueOnce({ ok: false, error: 'invalid' }).mockReturnValueOnce(d.promise);
    render(<EmailSignIn />);
    await fill();
    await userEvent.click(submit());
    await screen.findByRole('alert');
    await userEvent.click(submit());
    expect(screen.queryByRole('alert')).toBeNull();
    d.resolve({ ok: false, error: 'invalid' });
    expect(await screen.findByRole('alert')).toBeInTheDocument();
  });
  it('editing a field after an error does not trigger a request by itself', async () => {
    mockSignIn.mockResolvedValue({ ok: false, error: 'invalid' });
    render(<EmailSignIn />);
    await fill();
    await userEvent.click(submit());
    await screen.findByRole('alert');
    await userEvent.type(password(), 'more');
    expect(mockSignIn).toHaveBeenCalledTimes(1);
  });
  // BUG: email-sign-in.tsx:~28 `await signIn(...)` has no try/catch: when the server action throws
  // (network down / 500) the button stays on "Signing in…" and disabled forever with no message.
  // Fix: try { ... } catch { setBusy(false); setError("Could not reach the server. Try again.") }.
  // Skipped because the rejection is unhandled and would abort the whole test run.
  it.skip('a thrown server action re-enables the form with a message', async () => {
    mockSignIn.mockRejectedValue(new Error('network'));
    render(<EmailSignIn />);
    await fill();
    await userEvent.click(submit());
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(submit()).toBeEnabled();
  });
});

describe('EmailSignIn: pending and success', () => {
  it('shows "Signing in…" and a disabled button while pending', async () => {
    const d = deferred<{ ok: boolean }>();
    mockSignIn.mockReturnValue(d.promise);
    render(<EmailSignIn />);
    await fill();
    await userEvent.click(submit());
    expect(screen.getByRole('button', { name: 'Signing in…' })).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Sign in' })).toBeNull();
    d.resolve({ ok: true });
    await waitFor(() => expect(router.replace).toHaveBeenCalled());
  });
  it('double click and repeated Enter send a single request', async () => {
    const d = deferred<{ ok: boolean }>();
    mockSignIn.mockReturnValue(d.promise);
    render(<EmailSignIn />);
    await fill();
    await userEvent.dblClick(submit());
    await userEvent.type(password(), '{Enter}{Enter}');
    expect(mockSignIn).toHaveBeenCalledTimes(1);
    d.resolve({ ok: true });
    await waitFor(() => expect(router.replace).toHaveBeenCalledTimes(1));
  });
  it('after success the button stays locked (no second submit while the redirect loads)', async () => {
    mockSignIn.mockResolvedValue({ ok: true });
    render(<EmailSignIn />);
    await fill();
    await userEvent.click(submit());
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/'));
    expect(screen.getByRole('button', { name: 'Signing in…' })).toBeDisabled();
    expect(screen.queryByRole('alert')).toBeNull();
  });
  it('does not use push (so Back does not return to the sign-in form)', async () => {
    mockSignIn.mockResolvedValue({ ok: true });
    render(<EmailSignIn />);
    await fill();
    await userEvent.click(submit());
    await waitFor(() => expect(router.replace).toHaveBeenCalled());
    expect(router.push).not.toHaveBeenCalled();
  });
  it('a failure after a failure can still succeed on the third try', async () => {
    mockSignIn.mockResolvedValueOnce({ ok: false, error: 'invalid' }).mockResolvedValueOnce({ ok: false, error: 'rate_limited' }).mockResolvedValueOnce({ ok: true });
    render(<EmailSignIn />);
    await fill();
    await userEvent.click(submit());
    await screen.findByText(/Wrong email/);
    await userEvent.click(submit());
    await screen.findByText(/Too many/);
    await userEvent.click(submit());
    await waitFor(() => expect(router.replace).toHaveBeenCalledTimes(1));
  });
});

describe('EmailSignIn: the "next" parameter', () => {
  const run = async (query: string) => {
    mockSignIn.mockResolvedValue({ ok: true });
    search = new URLSearchParams(query);
    render(<EmailSignIn />);
    await fill();
    await userEvent.click(submit());
    await waitFor(() => expect(router.replace).toHaveBeenCalled());
    return router.replace.mock.calls[0]![0] as string;
  };
  it.each([
    ['none given', '', '/'],
    ['an empty value', 'next=', '/'],
    ['a task page', 'next=%2Ftasks%2F42', '/tasks/42'],
    ['a path with query and hash', 'next=%2Ftasks%2F42%3Fa%3D1%23top', '/tasks/42?a=1#top'],
    ['the first of several', 'next=%2Fa&next=%2Fb', '/a'],
    ['a protocol-relative URL', 'next=%2F%2Fevil.example', '/'],
    ['a backslash trick', 'next=%2F%5Cevil.example', '/'],
    ['an absolute URL', 'next=https%3A%2F%2Fevil.example', '/'],
    ['a javascript: URL', 'next=javascript%3Aalert(1)', '/'],
    ['a relative path without a leading slash', 'next=tasks%2F1', '/'],
    ['the sign-in page itself (redirect loop)', 'next=%2Fsign-in', '/'],
    ['the sign-in page with its own next', 'next=%2Fsign-in%3Fnext%3D%2Ftasks%2F1', '/'],
    ['an unrelated query key', 'redirect=%2Ftasks%2F1', '/'],
  ])('%s', async (_n, query, expected) => {
    expect(await run(query)).toBe(expected);
  });
  // BUG: lib/auth/redirect.ts:3 safeNext lets "/\t/evil.example" through. Browsers delete tab/newline
  // when parsing a URL, so the router ends up at "//evil.example" (protocol-relative open redirect).
  // Fix: reject any value containing control characters (/[\u0000-\u001f]/) before the prefix checks.
  it.fails.each([
    ['a tab hidden after the slash', 'next=%2F%09%2Fevil.example'],
    ['a newline hidden after the slash', 'next=%2F%0A%2Fevil.example'],
  ])('does not redirect to %s', async (_n, query) => {
    const target = await run(query);
    expect(target.replace(/[\t\n\r]/g, '').startsWith('//')).toBe(false);
  });
});

describe('EmailSignIn: the password eye toggle', () => {
  it('starts hidden with a "Show password" label', () => {
    render(<EmailSignIn />);
    expect(password()).toHaveAttribute('type', 'password');
    expect(eye()).toHaveAccessibleName('Show password');
  });
  it('toggles type and label back and forth, many times', async () => {
    render(<EmailSignIn />);
    for (let i = 0; i < 4; i++) {
      await userEvent.click(screen.getByRole('button', { name: 'Show password' }));
      expect(password()).toHaveAttribute('type', 'text');
      await userEvent.click(screen.getByRole('button', { name: 'Hide password' }));
      expect(password()).toHaveAttribute('type', 'password');
    }
  });
  it('is a plain button: clicking it never submits the form', async () => {
    render(<EmailSignIn />);
    await fill();
    await userEvent.click(eye());
    expect(mockSignIn).not.toHaveBeenCalled();
    expect(eye()).toHaveAttribute('type', 'button');
  });
  it('keeps what was typed across toggles', async () => {
    render(<EmailSignIn />);
    await userEvent.type(password(), 'sec ret');
    await userEvent.click(eye());
    expect(password()).toHaveValue('sec ret');
    await userEvent.click(eye());
    expect(password()).toHaveValue('sec ret');
  });
  it('works from the keyboard (Enter and Space)', async () => {
    render(<EmailSignIn />);
    eye().focus();
    await userEvent.keyboard('{Enter}');
    expect(password()).toHaveAttribute('type', 'text');
    await userEvent.keyboard(' ');
    expect(password()).toHaveAttribute('type', 'password');
  });
  it('never changes the email field type', async () => {
    render(<EmailSignIn />);
    await userEvent.click(eye());
    expect(email()).toHaveAttribute('type', 'email');
  });
  it('the toggle does not steal the typed email', async () => {
    render(<EmailSignIn />);
    await userEvent.type(email(), 'a@b.com');
    await userEvent.click(eye());
    expect(email()).toHaveValue('a@b.com');
  });
  it('the icon is hidden from assistive tech so the label is the only name', () => {
    render(<EmailSignIn />);
    expect(eye().querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
    expect(eye()).toHaveTextContent('');
  });
  it('a revealed password stays revealed after a failed attempt', async () => {
    mockSignIn.mockResolvedValue({ ok: false, error: 'invalid' });
    render(<EmailSignIn />);
    await fill();
    await userEvent.click(eye());
    await userEvent.click(submit());
    await screen.findByRole('alert');
    expect(password()).toHaveAttribute('type', 'text');
    expect(eye()).toHaveAccessibleName('Hide password');
  });
  it('can be used while a sign-in is pending', async () => {
    const d = deferred<{ ok: boolean }>();
    mockSignIn.mockReturnValue(d.promise);
    render(<EmailSignIn />);
    await fill();
    await userEvent.click(submit());
    await userEvent.click(eye());
    expect(password()).toHaveAttribute('type', 'text');
    d.resolve({ ok: true });
    await waitFor(() => expect(router.replace).toHaveBeenCalled());
  });
});
