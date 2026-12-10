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
vi.mock('../actions/tasks', () => ({ claimTask: vi.fn(), saveLocation: vi.fn(), saveWorkspace: vi.fn(), startPreparation: vi.fn(), submitReport: vi.fn() }));
vi.mock('../../components/auth/email-sign-in', () => ({ EmailSignIn: () => <p>sign in form</p> }));
vi.mock('../../components/workspace/workspace', () => ({ Workspace: ({ task, actions }: { task: { id: string }; actions: Record<string, unknown> }) => <p>{`workspace ${task.id} ${Object.keys(actions).sort().join(',')}`}</p> }));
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

import RootLayout, { metadata } from '../layout';
import Home from '../page';
import NoAccessPage from '../no-access/page';
import SignInPage from '../sign-in/page';
import TaskPage from '../tasks/[id]/page';

beforeEach(() => {
  mockRequire.mockReset().mockResolvedValue({ id: 'g1', phoneLabel: 'gen@example.com' });
  mockIsGenerator.mockReset();
  mockList.mockReset().mockResolvedValue([]);
  mockGetTask.mockReset();
});
const show = async (p: Promise<React.ReactNode> | React.ReactNode) => render(<>{await p}</>);
const home = (sp: { error?: string } = {}) => Home({ searchParams: Promise.resolve(sp) });
const mine = { id: 't1', orderNumber: 'V-1', status: 'paid', mine: false, property: 'Villa', propertyType: 'residential', address: '', client: 'A', due: null, floorCount: 1 };

describe('queue page', () => {
  it('requires a generator for "/" before touching the data', async () => {
    mockRequire.mockRejectedValue(new Error('NEXT_REDIRECT:/sign-in?next=%2F'));
    await expect(home()).rejects.toThrow('NEXT_REDIRECT:/sign-in');
    expect(mockRequire).toHaveBeenCalledWith('/');
    expect(mockList).not.toHaveBeenCalled();
  });
  it('an empty queue still shows the title, subtitle, filters and empty message', async () => {
    await show(home());
    expect(screen.getByRole('heading', { level: 1, name: 'Tasks' })).toBeInTheDocument();
    expect(screen.getByText(/Paid orders waiting for a report/)).toBeInTheDocument();
    expect(screen.getByRole('tablist', { name: 'Filter tasks' })).toBeInTheDocument();
    expect(screen.getByText('No tasks here yet.')).toBeInTheDocument();
  });
  it('a failing query surfaces as an error rather than an empty queue', async () => {
    mockList.mockRejectedValue(new Error('db down'));
    await expect(home()).rejects.toThrow('db down');
  });
  it('lists the tasks it was given', async () => {
    mockList.mockResolvedValue([mine, { ...mine, id: 't2', property: 'Mill' }]);
    await show(home());
    expect(screen.getAllByRole('button', { name: /Claim/ })).toHaveLength(2);
  });
  it('shows the signed-in label from the session in the header', async () => {
    await show(home());
    expect(screen.getByText('gen@example.com')).toBeInTheDocument();
  });
  it.each([
    ['plain text', 'Another report generator already took this order.'],
    ['markup', '<img src=x onerror=alert(1)>'],
    ['very long', 'x'.repeat(3000)],
    ['unicode', 'ऑर्डर पहले से लिया गया ✓'],
  ])('an error query (%s) is shown as text in one alert', async (_n, error) => {
    const { container } = await show(home({ error }));
    expect(screen.getAllByRole('alert')).toHaveLength(1);
    expect(screen.getByRole('alert')).toHaveTextContent(error);
    expect(container.querySelector('img[src="x"]')).toBeNull();
  });
  it('an empty error query shows no alert', async () => {
    await show(home({ error: '' }));
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

describe('sign-in and no-access pages', () => {
  it('sign-in renders the form inside the auth shell with the logo', async () => {
    await show(SignInPage());
    expect(screen.getByText('sign in form')).toBeInTheDocument();
    expect(screen.getByAltText('Total Vastu')).toBeInTheDocument();
  });
  it('no-access shows the explanation and a sign-out button in a form', async () => {
    mockIsGenerator.mockResolvedValue(false);
    await show(NoAccessPage());
    expect(screen.getByRole('heading', { level: 1, name: 'No report generator account' })).toBeInTheDocument();
    expect(screen.getByText(/Ask an admin to grant the role/)).toBeInTheDocument();
    const out = screen.getByRole('button', { name: 'Sign out' });
    expect(out).toHaveAttribute('type', 'submit');
    expect(out.closest('form')).not.toBeNull();
  });
  it('no-access never exposes tasks or a link into the app', async () => {
    mockIsGenerator.mockResolvedValue(false);
    await show(NoAccessPage());
    expect(screen.queryByRole('link')).toBeNull();
    expect(screen.queryByRole('tablist')).toBeNull();
  });
  it('a signed-in generator is redirected away from no-access', async () => {
    mockIsGenerator.mockResolvedValue(true);
    await expect(NoAccessPage()).rejects.toThrow('NEXT_REDIRECT:/');
  });
  it('no-access does not leak a thrown auth check as a "has access" answer', async () => {
    mockIsGenerator.mockRejectedValue(new Error('auth backend down'));
    await expect(NoAccessPage()).rejects.toThrow('auth backend down');
  });
});

describe('task page', () => {
  it('asks for the signed-in generator with the task path as the return address', async () => {
    mockGetTask.mockResolvedValue({ id: 'o9' });
    await show(TaskPage({ params: Promise.resolve({ id: 'o9' }) }));
    expect(mockRequire).toHaveBeenCalledWith('/tasks/o9');
  });
  it('loads the task for this generator only', async () => {
    mockGetTask.mockResolvedValue({ id: 'o9' });
    await show(TaskPage({ params: Promise.resolve({ id: 'o9' }) }));
    expect(mockGetTask).toHaveBeenCalledWith('o9', 'g1');
  });
  it('hands the workspace every server action it needs', async () => {
    mockGetTask.mockResolvedValue({ id: 'o9' });
    await show(TaskPage({ params: Promise.resolve({ id: 'o9' }) }));
    expect(screen.getByText('workspace o9 saveLocation,saveWorkspace,signOut,startPreparation,submitReport')).toBeInTheDocument();
  });
  it('does not look the task up when the user is not allowed in', async () => {
    mockRequire.mockRejectedValue(new Error('NEXT_REDIRECT:/no-access'));
    await expect(TaskPage({ params: Promise.resolve({ id: 'o9' }) })).rejects.toThrow('NEXT_REDIRECT:/no-access');
    expect(mockGetTask).not.toHaveBeenCalled();
  });
  it.each([
    ['unknown id', 'nope'],
    ['someone else\'s id', 'other-persons-order'],
    ['an empty id', ''],
    ['an injection attempt', "1' or '1'='1"],
  ])('%s is a 404, not a crash', async (_n, id) => {
    mockGetTask.mockResolvedValue(null);
    await expect(TaskPage({ params: Promise.resolve({ id }) })).rejects.toThrow('NEXT_NOT_FOUND');
  });
  it('a query error is not mistaken for "not found"', async () => {
    mockGetTask.mockRejectedValue(new Error('db down'));
    await expect(TaskPage({ params: Promise.resolve({ id: 'o9' }) })).rejects.toThrow('db down');
  });
});

describe('root layout', () => {
  it('sets language, font variables and a body class', () => {
    const html = RootLayout({ children: <p>app</p> });
    expect(html.props.lang).toBe('en');
    expect(html.props.className).toContain('jakarta');
    expect(html.props.className).toContain('inter');
    expect(html.props.children.props.className).toContain('font-sans');
  });
  it('wraps its children', () => {
    const html = RootLayout({ children: <p>app</p> });
    expect(html.props.children.props.children.props.children).toBe('app');
  });
  it('has a title and description for previews', () => {
    expect(metadata.title).toBe('Total Vastu Report Generator');
    expect(metadata.description).toBeTruthy();
    expect(metadata.twitter).toMatchObject({ card: 'summary_large_image' });
  });
});
