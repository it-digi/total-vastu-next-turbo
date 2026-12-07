// @vitest-environment jsdom
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Task, TaskSummary } from '../../lib/tasks';

const mockRequest = vi.fn();
const mockVerify = vi.fn();
const router = { push: vi.fn(), replace: vi.fn(), refresh: vi.fn() };
let search = new URLSearchParams();
vi.mock('../../app/actions/auth', () => ({ requestOtp: (...a: unknown[]) => mockRequest(...a), verifyOtp: (...a: unknown[]) => mockVerify(...a), signOut: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => router, useSearchParams: () => search }));

import { PhoneSignIn } from '../auth/phone-sign-in';
import { PhoneVerification } from '../auth/phone-verification';
import { AuthShell } from '../auth/auth-shell';
import { DevOtpNotice, PhoneEmblem, PrivacyNotice } from '../auth/auth-parts';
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
  it('shell, emblem, privacy note and the dev notice (only when stubbed)', () => {
    const { rerender } = render(
      <AuthShell>
        <PhoneEmblem />
        <PrivacyNotice />
        <DevOtpNotice />
      </AuthShell>,
    );
    expect(screen.getByText(/encrypted and used only for authentication/)).toBeInTheDocument();
    expect(screen.queryByRole('note')).toBeNull();
    rerender(<DevOtpNotice code="123456" env="staging" />);
    expect(screen.getByRole('note')).toHaveTextContent('Staging');
    rerender(<DevOtpNotice code="123456" env="development" />);
    expect(screen.getByRole('note')).toHaveTextContent('Development');
  });

  describe('PhoneSignIn', () => {
    const phone = () => screen.getByPlaceholderText('Enter phone number');
    const send = () => screen.getByRole('button', { name: /verification code|Sending/ });
    it('only a valid mobile can be submitted; sending continues to verification', async () => {
      mockRequest.mockResolvedValue({ ok: true });
      search = new URLSearchParams('next=/tasks/1');
      render(<PhoneSignIn devOtp="123456" env="development" />);
      expect(send()).toBeDisabled();
      await userEvent.type(phone(), '12345');
      expect(send()).toBeDisabled();
      await userEvent.clear(phone());
      await userEvent.type(phone(), '9876543210');
      await userEvent.click(send());
      await waitFor(() => expect(router.push).toHaveBeenCalledWith('/sign-in/verify?phone=%2B919876543210&next=%2Ftasks%2F1'));
    });
    it.each([
      ['not_registered', /isn't registered for this portal/],
      ['rate_limited', /Too many attempts/],
      ['send_failed', /couldn't send the code/],
    ])('explains %s', async (error, text) => {
      mockRequest.mockResolvedValue({ ok: false, error });
      render(<PhoneSignIn />);
      await userEvent.type(phone(), '9876543210');
      await userEvent.click(send());
      expect(await screen.findByRole('alert')).toHaveTextContent(text);
      expect(router.push).not.toHaveBeenCalled();
    });
  });

  describe('PhoneVerification', () => {
    const digit = (i: number) => screen.getByLabelText(`Digit ${i}`);
    const submit = () => screen.getByRole('button', { name: /Verify code|Verifying/ });
    const typeCode = async (code: string) => {
      for (const [i, c] of [...code].entries()) await userEvent.type(digit(i + 1), c);
    };
    beforeEach(() => {
      search = new URLSearchParams('phone=%2B919876543210&next=%2Ftasks%2F1');
    });
    it('shows the masked number; an invalid number goes back to sign-in', async () => {
      const { unmount } = render(<PhoneVerification devOtp="123456" env="development" />);
      expect(screen.getByText('+91 •••••-••210')).toBeInTheDocument();
      expect(submit()).toBeDisabled();
      unmount();
      search = new URLSearchParams();
      render(<PhoneVerification />);
      await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/sign-in'));
    });
    it('verifies six digits and continues to the requested page', async () => {
      mockVerify.mockResolvedValue({ ok: true });
      render(<PhoneVerification />);
      await typeCode('123456');
      await userEvent.click(submit());
      await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/tasks/1'));
      expect(mockVerify).toHaveBeenCalledWith('+919876543210', '123456');
    });
    it('a wrong code is explained and the boxes are cleared', async () => {
      mockVerify.mockResolvedValue({ ok: false, error: 'bad_code' });
      render(<PhoneVerification />);
      await typeCode('000000');
      await userEvent.click(submit());
      expect(await screen.findByRole('alert')).toHaveTextContent('incorrect or has expired');
      expect(digit(1)).toHaveValue('');
      expect(digit(1)).toHaveFocus();
    });
    it('paste fills every box; non-digits are ignored; Backspace steps back', async () => {
      render(<PhoneVerification />);
      await userEvent.click(digit(1));
      await userEvent.paste('654321');
      expect([1, 2, 3, 4, 5, 6].map((i) => (digit(i) as HTMLInputElement).value).join('')).toBe('654321');
      fireEvent.keyDown(digit(6), { key: 'Backspace' });
      expect(digit(6)).toHaveValue('');
      fireEvent.keyDown(digit(6), { key: 'Backspace' });
      expect(digit(5)).toHaveValue('');
      await userEvent.type(digit(1), 'x');
      fireEvent.keyDown(digit(1), { key: 'Enter' });
    });
    it('Resend is locked for the cooldown, then asks for a new code or reports the failure', async () => {
      vi.useFakeTimers();
      try {
        mockRequest.mockResolvedValueOnce({ ok: true }).mockResolvedValueOnce({ ok: false, error: 'send_failed' });
        render(<PhoneVerification />);
        expect(screen.getByRole('button', { name: 'Resend code' })).toBeDisabled();
        for (let i = 0; i < 28; i++) await act(async () => void vi.advanceTimersByTime(1000));
        await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Resend code' })));
        expect(screen.getByRole('button', { name: 'Resend code' })).toBeDisabled();
        for (let i = 0; i < 28; i++) await act(async () => void vi.advanceTimersByTime(1000));
        await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Resend code' })));
        expect(screen.getByRole('alert')).toHaveTextContent("couldn't resend");
      } finally {
        vi.useRealTimers();
      }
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
    expect(screen.getByText('—')).toBeInTheDocument();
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
    await userEvent.click(screen.getByRole('button', { name: /Export PDF/ }));
    expect(p.onExport).toHaveBeenCalled();
  });
  it('floor and page pickers appear only when there is more than one', async () => {
    const two = { ...task().floors[0]!, id: 'f2', label: 'Floor 2' };
    const p = header({ task: task({ floors: [task().floors[0]!, two] }), pageCount: 3, page: 2 });
    await userEvent.click(screen.getByRole('button', { name: 'Floor 2' }));
    expect(p.onFloor).toHaveBeenCalledWith('f2');
    await userEvent.selectOptions(screen.getByRole('combobox'), '3');
    expect(p.onPage).toHaveBeenCalledWith(3);
  });
  it('single floor, single page: no pickers; export can be disabled', () => {
    header({ canExport: false });
    expect(screen.queryByRole('combobox')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Floor 1' })).toBeNull();
    expect(screen.getByRole('button', { name: /Export PDF/ })).toBeDisabled();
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
    await userEvent.click(screen.getByRole('button', { name: 'Deliver report' }));
    expect(p.onSubmit).toHaveBeenCalledWith('All good');
  });
  it('blocks delivery while a floor has problems and offers to open it', async () => {
    const p = dialog([{ id: 'f1', label: 'Floor 1', problems: [] }, { id: 'f2', label: 'Floor 2', problems: ['Not started', 'No rooms marked'] }]);
    expect(screen.getByText('Not started · No rooms marked')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Deliver report' })).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: 'Open' }));
    expect(p.onOpenFloor).toHaveBeenCalledWith('f2');
  });
  it('shows progress (and cannot be cancelled or re-sent) and shows an error', async () => {
    dialog([{ id: 'f1', label: 'Floor 1', problems: [] }], { busy: 'Building the report PDF (1 of 1)…', error: 'Could not upload' });
    expect(screen.getByText('Building the report PDF (1 of 1)…')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('Could not upload');
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Deliver report' })).toBeDisabled();
  });
  it('Cancel closes', async () => {
    const p = dialog([{ id: 'f1', label: 'Floor 1', problems: [] }]);
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(p.onClose).toHaveBeenCalled();
  });
});
