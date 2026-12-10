// @vitest-environment jsdom
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Task, TaskSummary } from '../../lib/tasks';

const mockSignIn = vi.fn();
const router = { push: vi.fn(), replace: vi.fn(), refresh: vi.fn() };
let search = new URLSearchParams();
vi.mock('../../app/actions/auth', () => ({ signIn: (...a: unknown[]) => mockSignIn(...a), signOut: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => router, useSearchParams: () => search }));

import { EmailSignIn } from '../auth/email-sign-in';
import { AuthShell } from '../auth/auth-shell';
import { PrivacyNotice } from '../auth/auth-parts';
import { CustomerPanel } from '../workspace/customer-panel';
import { WorkspaceHeader, STEPS } from '../workspace/header';
import { Alert, EmptyState, PrimaryButton, SecondaryButton } from '../workspace/parts';
import { SubmitDialog } from '../workspace/submit-dialog';
import { AppHeader } from '../tasks/app-header';
import { TaskList } from '../tasks/task-list';

beforeEach(() => {
  search = new URLSearchParams();
});

describe('auth pieces', () => {
  it('shell and privacy note', () => {
    render(
      <AuthShell>
        <PrivacyNotice />
      </AuthShell>,
    );
    expect(screen.getByText(/encrypted and used only for authentication/)).toBeInTheDocument();
  });

  describe('EmailSignIn', () => {
    const submit = () => screen.getByRole('button', { name: /Sign in|Signing in/ });
    const fill = async () => {
      await userEvent.type(screen.getByLabelText('Email'), 'a@b.com');
      await userEvent.type(screen.getByLabelText('Password'), 'secret');
    };
    it('needs both fields, then continues to the requested page', async () => {
      mockSignIn.mockResolvedValue({ ok: true });
      search = new URLSearchParams('next=/tasks/1');
      render(<EmailSignIn />);
      expect(submit()).toBeDisabled();
      await fill();
      await userEvent.click(submit());
      await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/tasks/1'));
      expect(mockSignIn).toHaveBeenCalledWith('a@b.com', 'secret');
    });
    it('the eye button shows and hides the password', async () => {
      render(<EmailSignIn />);
      const input = screen.getByLabelText('Password');
      expect(input).toHaveAttribute('type', 'password');
      await userEvent.click(screen.getByRole('button', { name: 'Show password' }));
      expect(input).toHaveAttribute('type', 'text');
      await userEvent.click(screen.getByRole('button', { name: 'Hide password' }));
      expect(input).toHaveAttribute('type', 'password');
    });
    it.each([
      ['invalid', /Wrong email or password/],
      ['rate_limited', /Too many attempts/],
    ])('explains %s', async (error, text) => {
      router.replace.mockClear();
      mockSignIn.mockResolvedValue({ ok: false, error });
      render(<EmailSignIn />);
      await fill();
      await userEvent.click(submit());
      expect(await screen.findByRole('alert')).toHaveTextContent(text);
      expect(router.replace).not.toHaveBeenCalled();
    });
  });
});

const summary = (over: Partial<TaskSummary> = {}): TaskSummary => ({ id: 'o1', orderNumber: 'VST-1', status: 'paid', mine: false, property: 'Villa', propertyType: 'residential', address: 'Jaipur', client: 'Anil', due: '2026-03-05T10:00:00Z', floorCount: 1, ...over });

describe('task queue', () => {
  it('AppHeader shows who is signed in and offers sign-out', () => {
    render(<AppHeader phoneLabel="+91 •••••-••210" />);
    expect(screen.getByText('+91 •••••-••210')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Sign out/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /home/ })).toHaveAttribute('href', '/');
  });
  it('TaskList counts and filters by stage, and gives each task the right action', async () => {
    const claim = vi.fn();
    render(
      <TaskList
        claimAction={claim}
        tasks={[
          summary(),
          summary({ id: 'o2', property: 'Mill', mine: true, status: 'data_verification', floorCount: 2, due: null, address: '' }),
          summary({ id: 'o3', property: 'Fort', mine: true, status: 'delivered' }),
        ]}
      />,
    );
    expect(screen.getByText('Villa')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Claim/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Continue/ })).toHaveAttribute('href', '/tasks/o2');
    expect(screen.getByRole('link', { name: /View/ })).toHaveAttribute('href', '/tasks/o3');
    expect(screen.getByText(/· 2 floor plans/)).toBeInTheDocument();
    expect(screen.getAllByText(/· 1 floor plan$/).length).toBeGreaterThan(0);
    await userEvent.click(screen.getByRole('tab', { name: /In progress/ }));
    expect(screen.queryByText('Villa')).toBeNull();
    expect(screen.getByText('Mill')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('tab', { name: /Delivered/ }));
    expect(screen.getByText('Fort')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('tab', { name: /Available/ }));
    expect(screen.getByText('Villa')).toBeInTheDocument();
  });
  it('an empty filter says so', async () => {
    render(<TaskList claimAction={vi.fn()} tasks={[summary()]} />);
    await userEvent.click(screen.getByRole('tab', { name: /Delivered/ }));
    expect(screen.getByText('No tasks here yet.')).toBeInTheDocument();
  });
});

const task = (over: Partial<Task> = {}): Task => ({
  id: 'o1', orderNumber: 'VST-1', status: 'data_verification', client: 'Anil Verma', property: 'Villa', propertyType: 'residential', address: 'Jaipur', lat: null, lng: null, due: null,
  floors: [{ id: 'f1', label: 'Floor 1', fileName: 'a.pdf', mime: 'application/pdf', url: 'https://x/a.pdf', page: 1, geometry: null, review: null }],
  photos: [], compassCenterDeg: null, compassCenterCardinal: null, compassEntranceDeg: null, compassEntranceCardinal: null, compassLastWallDeg: null, compassLastWallCardinal: null, ...over,
});

describe('CustomerPanel', () => {
  it('lists the plans, with a link only when its address could be signed', () => {
    render(<CustomerPanel onClose={vi.fn()} task={task({ floors: [{ ...task().floors[0]!, id: 'f1' }, { ...task().floors[0]!, id: 'f2', label: 'Floor 2', url: '' }] })} />);
    expect(screen.getByRole('link', { name: 'Floor 1' })).toHaveAttribute('href', 'https://x/a.pdf');
    expect(screen.getByText('Floor 2')).not.toHaveAttribute('href');
    expect(screen.getByText('Floor plans (2)')).toBeInTheDocument();
  });
  it('shows the readings and the property; says so when nothing was recorded', () => {
    const { unmount } = render(<CustomerPanel onClose={vi.fn()} task={task({ compassCenterDeg: 56, compassCenterCardinal: 'NE', compassEntranceDeg: 180, compassEntranceCardinal: null, compassLastWallDeg: 270, compassLastWallCardinal: 'W', address: '' })} />);
    expect(screen.getByText('Center (Reference)').parentElement).toHaveTextContent('56° NE');
    expect(screen.getByText('Entrance').parentElement).toHaveTextContent('180°');
    expect(screen.getByText('Last Wall').parentElement).toHaveTextContent('270° W');
    expect(screen.getAllByText('—').length).toBeGreaterThan(0);
    expect(screen.getByText('Residential')).toBeInTheDocument();
    unmount();
    render(<CustomerPanel onClose={vi.fn()} task={task()} />);
    expect(screen.getByText('The customer did not record compass readings.')).toBeInTheDocument();
  });
  it('old orders show their compass photos', () => {
    render(<CustomerPanel onClose={vi.fn()} task={task({ photos: [{ kind: 'compass_center', label: 'Compass at the centre', url: 'https://x/c.png' }] })} />);
    expect(screen.getByRole('img', { name: 'Compass at the centre' })).toHaveAttribute('src', 'https://x/c.png');
    expect(screen.queryByText('The customer did not record compass readings.')).toBeNull();
  });
  it('closes', async () => {
    const onClose = vi.fn();
    render(<CustomerPanel onClose={onClose} task={task()} />);
    await userEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalled();
  });
});

describe('WorkspaceHeader', () => {
  const header = (over: Partial<React.ComponentProps<typeof WorkspaceHeader>> = {}) => {
    const props = {
      task: task(), step: 'editor' as const, onStep: vi.fn(), activeFloorId: 'f1', onFloor: vi.fn(), page: 1, pageCount: 1, onPage: vi.fn(), saveState: 'idle' as const,
      onRetrySave: vi.fn(), canExport: true, onExport: vi.fn(), onToggleCustomer: vi.fn(), workflow: <button>flow</button>, signOutAction: vi.fn(), ...over,
    };
    render(<WorkspaceHeader {...props} />);
    return props;
  };
  it('shows the order and navigates the five steps', async () => {
    const p = header();
    expect(screen.getByText('Anil Verma · VST-1 · Verifying data')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /^\d\. / })).toHaveLength(STEPS.length);
    expect(screen.getByRole('button', { name: '1. Geometry & Rooms' })).toHaveAttribute('aria-current', 'step');
    await userEvent.click(screen.getByRole('button', { name: '3. Zones & Balance' }));
    expect(p.onStep).toHaveBeenCalledWith('analysis');
    await userEvent.click(screen.getByRole('button', { name: /Customer/ }));
    expect(p.onToggleCustomer).toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: /Export PDF/ })).toBeNull();
  });
  it('floor and page pickers appear only when there is more than one', async () => {
    const two = { ...task().floors[0]!, id: 'f2', label: 'Floor 2' };
    const p = header({ task: task({ floors: [task().floors[0]!, two] }), pageCount: 3, page: 2 });
    await userEvent.click(screen.getByRole('button', { name: 'Floor 2' }));
    expect(p.onFloor).toHaveBeenCalledWith('f2');
    await userEvent.selectOptions(screen.getByRole('combobox'), '3');
    expect(p.onPage).toHaveBeenCalledWith(3);
  });
  it('single floor, single page: no pickers', () => {
    header();
    expect(screen.queryByRole('combobox')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Floor 1' })).toBeNull();
  });
  it.each([
    ['dirty', 'Unsaved changes'],
    ['saving', 'Saving…'],
    ['saved', 'All changes saved'],
  ] as const)('save state %s is announced', (saveState, label) => {
    header({ saveState });
    expect(screen.getByRole('status')).toHaveTextContent(label);
  });
  it('a failed save is a retry button', async () => {
    const p = header({ saveState: 'error' });
    await userEvent.click(screen.getByRole('button', { name: 'Save failed — retry' }));
    expect(p.onRetrySave).toHaveBeenCalled();
  });
});

describe('workspace parts', () => {
  it('buttons pass through props', async () => {
    const a = vi.fn();
    render(
      <>
        <PrimaryButton onClick={a}>go</PrimaryButton>
        <SecondaryButton disabled>no</SecondaryButton>
      </>,
    );
    await userEvent.click(screen.getByRole('button', { name: 'go' }));
    expect(a).toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'no' })).toBeDisabled();
  });
  it('errors are alerts, everything else a status; an action is shown', () => {
    render(
      <>
        <Alert tone="error" action={<button>retry</button>}>bad</Alert>
        <Alert tone="success">good</Alert>
      </>,
    );
    expect(screen.getByRole('alert')).toHaveTextContent('bad');
    expect(screen.getByRole('status')).toHaveTextContent('good');
    expect(screen.getByRole('button', { name: 'retry' })).toBeInTheDocument();
  });
  it('EmptyState shows title, body and an optional action', () => {
    const { rerender } = render(<EmptyState icon={<i />} title="T" body="B" action={<button>act</button>} />);
    expect(screen.getByRole('button', { name: 'act' })).toBeInTheDocument();
    rerender(<EmptyState icon={<i />} title="T" body="B" />);
    expect(screen.queryByRole('button')).toBeNull();
  });
});

describe('SubmitDialog', () => {
  const dialog = (floors: { id: string; label: string; problems: string[] }[], extra: { busy?: string | null; error?: string | null } = {}) => {
    const p = { onSubmit: vi.fn(), onClose: vi.fn(), onOpenFloor: vi.fn() };
    render(<SubmitDialog floors={floors} busy={extra.busy ?? null} error={extra.error ?? null} {...p} />);
    return p;
  };
  it('delivers with the note once every floor is ready', async () => {
    const p = dialog([{ id: 'f1', label: 'Floor 1', problems: [] }]);
    await userEvent.type(screen.getByRole('textbox'), 'All good');
    await userEvent.click(screen.getByRole('button', { name: 'Generate report' }));
    expect(p.onSubmit).toHaveBeenCalledWith('All good');
  });
  it('blocks delivery while a floor has problems and offers to open it', async () => {
    const p = dialog([{ id: 'f1', label: 'Floor 1', problems: [] }, { id: 'f2', label: 'Floor 2', problems: ['Not started', 'No rooms marked'] }]);
    expect(screen.getByText('Not started · No rooms marked')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Generate report' })).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: 'Open' }));
    expect(p.onOpenFloor).toHaveBeenCalledWith('f2');
  });
  it('shows progress (and cannot be cancelled or re-sent) and shows an error', async () => {
    dialog([{ id: 'f1', label: 'Floor 1', problems: [] }], { busy: 'Building the report PDF (1 of 1)…', error: 'Could not upload' });
    expect(screen.getByText('Building the report PDF (1 of 1)…')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('Could not upload');
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Generate report' })).toBeDisabled();
  });
  it('Cancel closes', async () => {
    const p = dialog([{ id: 'f1', label: 'Floor 1', problems: [] }]);
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(p.onClose).toHaveBeenCalled();
  });
});
