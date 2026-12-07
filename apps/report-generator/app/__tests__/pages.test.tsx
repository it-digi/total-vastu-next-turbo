// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockRequire = vi.fn();
const mockIsGenerator = vi.fn();
const mockList = vi.fn();
const mockGetTask = vi.fn();
vi.mock('../../lib/auth/user', () => ({ requireGenerator: (...a: unknown[]) => mockRequire(...a), isGenerator: (...a: unknown[]) => mockIsGenerator(...a) }));
vi.mock('../../lib/queries/tasks', () => ({ listTasks: (...a: unknown[]) => mockList(...a), getTask: (...a: unknown[]) => mockGetTask(...a) }));
vi.mock('../actions/auth', () => ({ signOut: vi.fn() }));
vi.mock('../actions/tasks', () => ({ claimTask: vi.fn(), saveWorkspace: vi.fn(), startPreparation: vi.fn(), submitReport: vi.fn() }));
vi.mock('../../components/auth/phone-sign-in', () => ({ PhoneSignIn: () => <p>sign in form</p> }));
vi.mock('../../components/auth/phone-verification', () => ({ PhoneVerification: () => <p>verify form</p> }));
vi.mock('../../components/workspace/workspace', () => ({ Workspace: ({ task }: { task: { id: string } }) => <p>{`workspace ${task.id}`}</p> }));
vi.mock('next/font/google', () => ({ Inter: () => ({ variable: 'inter' }), Plus_Jakarta_Sans: () => ({ variable: 'jakarta' }) }));
vi.mock('next/navigation', () => ({
  redirect: vi.fn((url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`);
  }),
  notFound: vi.fn(() => {
    throw new Error('NEXT_NOT_FOUND');
  }),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

import RootLayout from '../layout';
import Home from '../page';
import NoAccessPage from '../no-access/page';
import SignInPage from '../sign-in/page';
import VerifyPage from '../sign-in/verify/page';
import TaskPage from '../tasks/[id]/page';

beforeEach(() => {
  mockRequire.mockResolvedValue({ id: 'g1', phoneLabel: '+91 •••••-••210' });
});
const show = async (p: Promise<React.ReactNode> | React.ReactNode) => render(<>{await p}</>);

describe('pages', () => {
  it('the queue lists tasks and shows a claim error from the URL', async () => {
    mockList.mockResolvedValue([]);
    await show(Home({ searchParams: Promise.resolve({ error: 'Another report generator already took this order.' }) }));
    expect(screen.getByRole('heading', { name: 'Tasks' })).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('already took this order');
    expect(screen.getByText('+91 •••••-••210')).toBeInTheDocument();
  });
  it('the queue without an error shows no alert', async () => {
    mockList.mockResolvedValue([]);
    await show(Home({ searchParams: Promise.resolve({}) }));
    expect(screen.queryByRole('alert')).toBeNull();
  });
  it('sign-in and verify pages render their forms', async () => {
    await show(SignInPage());
    expect(screen.getByText('sign in form')).toBeInTheDocument();
    await show(VerifyPage());
    expect(screen.getByText('verify form')).toBeInTheDocument();
  });
  it('/no-access explains, but a real generator is bounced home', async () => {
    mockIsGenerator.mockResolvedValue(false);
    await show(NoAccessPage());
    expect(screen.getByText('No report generator account')).toBeInTheDocument();
    mockIsGenerator.mockResolvedValue(true);
    await expect(NoAccessPage()).rejects.toThrow('NEXT_REDIRECT:/');
  });
  it('a task opens the workspace; one that is not yours is a 404', async () => {
    mockGetTask.mockResolvedValue({ id: 'o1' });
    await show(TaskPage({ params: Promise.resolve({ id: 'o1' }) }));
    expect(screen.getByText('workspace o1')).toBeInTheDocument();
    expect(mockRequire).toHaveBeenCalledWith('/tasks/o1');
    mockGetTask.mockResolvedValue(null);
    await expect(TaskPage({ params: Promise.resolve({ id: 'o2' }) })).rejects.toThrow('NEXT_NOT_FOUND');
  });
  it('the root layout sets the language and fonts', () => {
    const html = RootLayout({ children: <p>app</p> });
    expect(html.props.lang).toBe('en');
  });
});
