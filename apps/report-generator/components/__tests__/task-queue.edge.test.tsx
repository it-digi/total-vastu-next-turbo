// @vitest-environment jsdom
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { STATUS_LABEL, stageOf, isEditable, type OrderStatus, type Task, type TaskSummary } from '../../lib/tasks';

vi.mock('../../app/actions/auth', () => ({ signIn: vi.fn(), signOut: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }), useSearchParams: () => new URLSearchParams() }));

import { AppHeader } from '../tasks/app-header';
import { TaskList } from '../tasks/task-list';
import { CustomerPanel } from '../workspace/customer-panel';
import { WorkspaceHeader } from '../workspace/header';
import { Alert, EmptyState } from '../workspace/parts';
import { SubmitDialog } from '../workspace/submit-dialog';

const summary = (over: Partial<TaskSummary> = {}): TaskSummary => ({
  id: 'o1', orderNumber: 'VST-1', status: 'paid', mine: false, property: 'Villa', propertyType: 'residential', address: 'Jaipur', client: 'Anil', due: '2026-03-05T10:00:00Z', floorCount: 1, ...over,
});
const task = (over: Partial<Task> = {}): Task => ({
  id: 'o1', orderNumber: 'VST-1', status: 'data_verification', client: 'Anil Verma', property: 'Villa', propertyType: 'residential', address: 'Jaipur', lat: null, lng: null, due: null,
  floors: [{ id: 'f1', label: 'Floor 1', fileName: 'a.pdf', mime: 'application/pdf', url: 'https://x/a.pdf', page: 1, geometry: null, review: null }],
  photos: [], compassCenterDeg: null, compassCenterCardinal: null, compassEntranceDeg: null, compassEntranceCardinal: null, compassLastWallDeg: null, compassLastWallCardinal: null, ...over,
});
const list = (tasks: TaskSummary[], claim = vi.fn()) => render(<TaskList tasks={tasks} claimAction={claim} />);
const cardOf = (property: string) => screen.getByRole('heading', { level: 2, name: property }).closest('li')!;

describe('status helpers', () => {
  it.each([
    ['paid', 'Ready to start'],
    ['data_verification', 'Verifying data'],
    ['report_preparation', 'Preparing report'],
    ['delivered', 'Delivered'],
  ] as const)('%s has the human label %s', (status, label) => {
    expect(STATUS_LABEL[status]).toBe(label);
  });
  it.each([
    ['draft', false], ['awaiting_payment', false], ['paid', false], ['data_verification', true], ['report_preparation', true],
    ['in_review', false], ['delivered', false], ['cancelled', false], ['refunded', false],
  ] as [OrderStatus, boolean][])('isEditable(%s) = %s', (status, expected) => {
    expect(isEditable(status)).toBe(expected);
  });
  it.each([
    ['paid', false, 'available'], ['paid', true, 'preparing'], ['data_verification', true, 'preparing'], ['report_preparation', true, 'preparing'],
    ['delivered', true, 'done'], ['delivered', false, 'available'], ['cancelled', true, 'preparing'], ['in_review', true, 'preparing'],
  ] as [OrderStatus, boolean, string][])('stageOf(%s, mine=%s) = %s', (status, mine, stage) => {
    expect(stageOf(status, mine)).toBe(stage);
  });
});

describe('TaskList: empty, counts and filters', () => {
  it('an empty queue shows zero counts everywhere and the empty message', () => {
    list([]);
    for (const tab of screen.getAllByRole('tab')) expect(tab).toHaveTextContent(/0$/);
    expect(screen.getByText('No tasks here yet.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Claim/ })).toBeNull();
    expect(screen.queryByRole('link')).toBeNull();
  });
  it('lists the four filters in order with "All tasks" selected first', () => {
    list([]);
    expect(screen.getAllByRole('tab').map((t) => t.textContent?.replace(/\d+$/, '').trim())).toEqual(['All tasks', 'Available', 'In progress', 'Delivered']);
    expect(screen.getByRole('tab', { name: /All tasks/ })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tablist', { name: 'Filter tasks' })).toBeInTheDocument();
  });
  it('exactly one tab is selected at a time', async () => {
    list([summary()]);
    await userEvent.click(screen.getByRole('tab', { name: /Delivered/ }));
    expect(screen.getAllByRole('tab').filter((t) => t.getAttribute('aria-selected') === 'true')).toHaveLength(1);
    expect(screen.getByRole('tab', { name: /Delivered/ })).toHaveAttribute('aria-selected', 'true');
  });
  it('counts add up: available + in progress + delivered = all', () => {
    list([
      summary({ id: 'a' }), summary({ id: 'b' }),
      summary({ id: 'c', mine: true, status: 'data_verification' }),
      summary({ id: 'd', mine: true, status: 'report_preparation' }),
      summary({ id: 'e', mine: true, status: 'delivered' }),
    ]);
    const n = (name: RegExp) => Number(screen.getByRole('tab', { name }).textContent!.match(/(\d+)$/)![1]);
    expect(n(/All tasks/)).toBe(5);
    expect(n(/Available/)).toBe(2);
    expect(n(/In progress/)).toBe(2);
    expect(n(/Delivered/)).toBe(1);
  });
  it('the summary cards show the same numbers as the tabs', () => {
    list([summary(), summary({ id: 'b', mine: true, status: 'delivered' })]);
    const card = (label: string) => screen.getAllByText(label).map((e) => e.parentElement!).find((p) => p.tagName === 'DIV' && p.querySelector('p.text-3xl'))!;
    expect(within(card('Available')).getByText('1')).toBeInTheDocument();
    expect(within(card('In progress')).getByText('0')).toBeInTheDocument();
    expect(within(card('Delivered')).getByText('1')).toBeInTheDocument();
  });
  it.each([
    [/In progress/, ['Mill'], ['Villa', 'Fort']],
    [/Delivered/, ['Fort'], ['Villa', 'Mill']],
    [/Available/, ['Villa'], ['Mill', 'Fort']],
    [/All tasks/, ['Villa', 'Mill', 'Fort'], []],
  ])('filter %s shows only the right tasks', async (tab, visible, hidden) => {
    list([summary({ property: 'Villa' }), summary({ id: 'm', property: 'Mill', mine: true, status: 'report_preparation' }), summary({ id: 'f', property: 'Fort', mine: true, status: 'delivered' })]);
    await userEvent.click(screen.getByRole('tab', { name: tab }));
    for (const p of visible) expect(screen.getByRole('heading', { level: 2, name: p })).toBeInTheDocument();
    for (const p of hidden) expect(screen.queryByRole('heading', { level: 2, name: p })).toBeNull();
  });
  it('a filter with no matches shows the empty message but keeps the other counts', async () => {
    list([summary()]);
    await userEvent.click(screen.getByRole('tab', { name: /In progress/ }));
    expect(screen.getByText('No tasks here yet.')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Available/ })).toHaveTextContent('1');
  });
  it('the empty message is not shown next to real tasks', () => {
    list([summary()]);
    expect(screen.queryByText('No tasks here yet.')).toBeNull();
  });
  it('keeps the selected filter and refreshes the counts when new tasks arrive', async () => {
    const { rerender } = list([summary()]);
    await userEvent.click(screen.getByRole('tab', { name: /In progress/ }));
    rerender(<TaskList claimAction={vi.fn()} tasks={[summary(), summary({ id: 'm', property: 'Mill', mine: true, status: 'data_verification' })]} />);
    expect(screen.getByRole('tab', { name: /In progress/ })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tab', { name: /In progress/ })).toHaveTextContent('1');
    expect(screen.getByText('Mill')).toBeInTheDocument();
  });
  it('tabs are keyboard operable with Enter and Space', async () => {
    list([summary()]);
    screen.getByRole('tab', { name: /Delivered/ }).focus();
    await userEvent.keyboard('{Enter}');
    expect(screen.getByRole('tab', { name: /Delivered/ })).toHaveAttribute('aria-selected', 'true');
    screen.getByRole('tab', { name: /Available/ }).focus();
    await userEvent.keyboard(' ');
    expect(screen.getByRole('tab', { name: /Available/ })).toHaveAttribute('aria-selected', 'true');
  });
  // BUG (minor a11y): task-list.tsx:~65 role="tablist" without arrow-key handling or roving tabindex,
  // so keyboard users must Tab through every tab. Fix: onKeyDown ArrowLeft/Right + tabIndex={selected ? 0 : -1}.
  it.fails('ArrowRight moves the selection to the next tab (ARIA tabs pattern)', async () => {
    list([summary()]);
    screen.getByRole('tab', { name: /All tasks/ }).focus();
    await userEvent.keyboard('{ArrowRight}');
    expect(screen.getByRole('tab', { name: /Available/ })).toHaveFocus();
  });
});

describe('TaskList: each card', () => {
  it.each([
    ['paid', 'Ready to start'],
    ['data_verification', 'Verifying data'],
    ['report_preparation', 'Preparing report'],
    ['delivered', 'Delivered'],
  ] as const)('a %s task carries the badge "%s"', (status, label) => {
    list([summary({ status, mine: true })]);
    expect(within(cardOf('Villa')).getByText(label)).toBeInTheDocument();
  });
  it.each(['draft', 'awaiting_payment', 'in_review', 'cancelled', 'refunded'] as const)('a %s task (no friendly label) falls back to the raw status instead of crashing', (status) => {
    list([summary({ status })]);
    expect(within(cardOf('Villa')).getByText(status)).toBeInTheDocument();
  });
  it.each([
    ['paid', 'Continue'], ['data_verification', 'Continue'], ['report_preparation', 'Continue'], ['delivered', 'View'],
  ] as const)('my %s task offers "%s" linking to its workspace', (status, text) => {
    list([summary({ id: 'abc', status, mine: true })]);
    const link = within(cardOf('Villa')).getByRole('link');
    expect(link).toHaveTextContent(text);
    expect(link).toHaveAttribute('href', '/tasks/abc');
  });
  it.each(['paid', 'data_verification'] as const)('a %s task that is not mine offers Claim, never a link', (status) => {
    list([summary({ status, mine: false })]);
    const card = cardOf('Villa');
    expect(within(card).getByRole('button', { name: /Claim & start/ })).toBeInTheDocument();
    expect(within(card).queryByRole('link')).toBeNull();
  });
  it('the claim form carries the order id and submits it to the action', async () => {
    const claim = vi.fn(async (_f: FormData) => undefined);
    list([summary({ id: 'order-77' })], claim as never);
    const card = cardOf('Villa');
    expect((card.querySelector('input[name="orderId"]') as HTMLInputElement).value).toBe('order-77');
    await userEvent.click(within(card).getByRole('button', { name: /Claim/ }));
    expect(claim).toHaveBeenCalledTimes(1);
    expect(claim.mock.calls[0]![0].get('orderId')).toBe('order-77');
  });
  it('each claim button claims its own order', async () => {
    const claim = vi.fn(async (_f: FormData) => undefined);
    list([summary({ id: 'a', property: 'A' }), summary({ id: 'b', property: 'B' })], claim as never);
    await userEvent.click(within(cardOf('B')).getByRole('button', { name: /Claim/ }));
    expect(claim.mock.calls[0]![0].get('orderId')).toBe('b');
  });
  it('my task has no claim form at all', () => {
    list([summary({ mine: true })]);
    expect(cardOf('Villa').querySelector('form, input[name="orderId"]')).toBeNull();
  });
  it.each([
    [0, '0 floor plans'],
    [1, '1 floor plan'],
    [2, '2 floor plans'],
    [10, '10 floor plans'],
  ])('floorCount %i reads "%s"', (floorCount, text) => {
    list([summary({ floorCount })]);
    expect(within(cardOf('Villa')).getByText(new RegExp(`${text}$`))).toBeInTheDocument();
  });
  it('shows the client and order number', () => {
    list([summary({ client: 'Sunita Rao', orderNumber: 'VST-999' })]);
    expect(within(cardOf('Villa')).getByText('VST-999')).toBeInTheDocument();
    expect(within(cardOf('Villa')).getByText(/Sunita Rao ·/)).toBeInTheDocument();
  });
  it('no address and no due date: neither line is rendered', () => {
    list([summary({ address: '', due: null })]);
    expect(within(cardOf('Villa')).queryByText(/Due /)).toBeNull();
    expect(within(cardOf('Villa')).queryByText('Jaipur')).toBeNull();
  });
  it.each([
    ['2026-03-05T10:00:00Z', 'Due 5 Mar 2026'],
    ['2026-03-05T20:00:00Z', 'Due 6 Mar 2026'], // 01:30 IST the next day
    ['2026-12-31T18:29:59Z', 'Due 31 Dec 2026'],
    ['2026-12-31T18:30:00Z', 'Due 1 Jan 2027'],
    ['2028-02-29T00:00:00Z', 'Due 29 Feb 2028'],
  ])('due %s is shown in India time as "%s"', (due, text) => {
    list([summary({ due })]);
    expect(within(cardOf('Villa')).getByText(text)).toBeInTheDocument();
  });
  it('markup in names and addresses is shown as text', () => {
    const { container } = list([summary({ property: '<script>alert(1)</script>', client: '<b>Anil</b>', address: '"><img src=x>' })]);
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('<script>alert(1)</script>');
    expect(container.querySelector('script, b, img[src="x"]')).toBeNull();
  });
  it('very long names do not drop the claim button', () => {
    list([summary({ property: 'P'.repeat(400), client: 'C'.repeat(400), address: 'A'.repeat(800) })]);
    expect(screen.getByRole('button', { name: /Claim/ })).toBeInTheDocument();
  });
  it('keeps the order it was given', () => {
    list([summary({ id: '1', property: 'Zed' }), summary({ id: '2', property: 'Alpha' }), summary({ id: '3', property: 'Mid' })]);
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual(['Zed', 'Alpha', 'Mid']);
  });
  it('renders a long queue (150 tasks) with a claim button for each', () => {
    list(Array.from({ length: 150 }, (_, i) => summary({ id: `o${i}`, property: `P${i}` })));
    expect(screen.getAllByRole('button', { name: /Claim/ })).toHaveLength(150);
    expect(screen.getByRole('tab', { name: /All tasks/ })).toHaveTextContent('150');
  });
});

describe('AppHeader', () => {
  it.each(['', '+91 •••••-••210', 'someone.very.long.address@example-company-name.co.in'])('renders with label %j and keeps sign out', (label) => {
    render(<AppHeader phoneLabel={label} />);
    expect(screen.getByRole('button', { name: /Sign out/ })).toHaveAttribute('type', 'submit');
  });
  it('the home link has a name and the logo has alt text', () => {
    render(<AppHeader phoneLabel="x" />);
    expect(screen.getByRole('link', { name: 'Total Vastu report generator home' })).toHaveAttribute('href', '/');
    expect(screen.getByAltText('Total Vastu')).toBeInTheDocument();
  });
  it('sign out is inside a form so it works without JavaScript', () => {
    render(<AppHeader phoneLabel="x" />);
    expect(screen.getByRole('button', { name: /Sign out/ }).closest('form')).not.toBeNull();
  });
});

describe('workspace parts', () => {
  it.each([
    ['error', 'alert'], ['warn', 'status'], ['info', 'status'], ['success', 'status'],
  ] as const)('an Alert with tone %s has role %s', (tone, role) => {
    render(<Alert tone={tone}>message</Alert>);
    expect(screen.getByRole(role)).toHaveTextContent('message');
  });
  it('an Alert without an action renders no extra buttons', () => {
    render(<Alert tone="warn">m</Alert>);
    expect(screen.queryByRole('button')).toBeNull();
  });
  it('an EmptyState renders its title as a heading', () => {
    render(<EmptyState icon={<i />} title="Nothing here" body="Add something" />);
    expect(screen.getByRole('heading', { name: 'Nothing here' })).toBeInTheDocument();
    expect(screen.getByText('Add something')).toBeInTheDocument();
  });
});

describe('CustomerPanel: unusual data', () => {
  it('an order with no floor plans says "Floor plans (0)" and lists nothing', () => {
    render(<CustomerPanel onClose={vi.fn()} task={task({ floors: [] })} />);
    expect(screen.getByText('Floor plans (0)')).toBeInTheDocument();
    expect(screen.queryByRole('link')).toBeNull();
  });
  it('lists every plan of a 12-floor order', () => {
    const floors = Array.from({ length: 12 }, (_, i) => ({ ...task().floors[0]!, id: `f${i}`, label: `Floor ${i + 1}` }));
    render(<CustomerPanel onClose={vi.fn()} task={task({ floors })} />);
    expect(screen.getByText('Floor plans (12)')).toBeInTheDocument();
    expect(screen.getAllByRole('link')).toHaveLength(12);
  });
  it.each([
    ['0 degrees is a valid reading, not "missing"', 0, '0°'],
    ['359.9', 359.9, '359.9°'],
  ])('compass %s', (_n, deg, text) => {
    render(<CustomerPanel onClose={vi.fn()} task={task({ compassCenterDeg: deg, compassCenterCardinal: null })} />);
    expect(screen.getByText('Center (Reference)').parentElement).toHaveTextContent(text);
    expect(screen.queryByText('The customer did not record compass readings.')).toBeNull();
  });
  it('is a labelled complementary landmark with a Close button', () => {
    render(<CustomerPanel onClose={vi.fn()} task={task()} />);
    expect(screen.getByRole('complementary', { name: 'Customer submission' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Close' })).toBeInTheDocument();
  });
  it.each(['residential', 'commercial', 'industrial', 'something-new'])('property type %s renders without throwing', (propertyType) => {
    render(<CustomerPanel onClose={vi.fn()} task={task({ propertyType })} />);
    expect(screen.getByRole('complementary')).toBeInTheDocument();
  });
});

describe('WorkspaceHeader: edge states', () => {
  const header = (over: Partial<React.ComponentProps<typeof WorkspaceHeader>> = {}) => {
    const props = {
      task: task(), step: 'editor' as const, onStep: vi.fn(), activeFloorId: 'f1', onFloor: vi.fn(), page: 1, pageCount: 1, onPage: vi.fn(), saveState: 'idle' as const,
      onRetrySave: vi.fn(), canExport: true, onExport: vi.fn(), onToggleCustomer: vi.fn(), workflow: null, signOutAction: vi.fn(), ...over,
    };
    render(<WorkspaceHeader {...props} />);
    return props;
  };
  it('idle save state renders no status at all', () => {
    header({ saveState: 'idle' });
    expect(screen.queryByRole('status')).toBeNull();
    expect(screen.queryByRole('button', { name: /retry/ })).toBeNull();
  });
  it.each([
    ['editor', '1. Geometry & Rooms'], ['location', '2. Maps & Orientation'], ['analysis', '3. Zones & Balance'], ['review', '4. Review & Remedies'], ['report', '5. Report'],
  ] as const)('on step %s only "%s" is the current step', (step, current) => {
    header({ step });
    const marked = screen.getAllByRole('button', { name: /^\d\. / }).filter((b) => b.hasAttribute('aria-current'));
    expect(marked).toHaveLength(1);
    expect(marked[0]).toHaveAccessibleName(current);
  });
  it.each(['paid', 'data_verification', 'report_preparation', 'delivered'] as const)('shows the friendly status for %s in the subtitle', (status) => {
    header({ task: task({ status }) });
    expect(screen.getByText(new RegExp(STATUS_LABEL[status]!))).toBeInTheDocument();
  });
  it('an unknown status is shown raw in the subtitle', () => {
    header({ task: task({ status: 'cancelled' }) });
    expect(screen.getByText(/· cancelled$/)).toBeInTheDocument();
  });
  it('the active floor can be re-clicked and the page picker reports numbers, not strings', async () => {
    const floors = [task().floors[0]!, { ...task().floors[0]!, id: 'f2', label: 'Floor 2' }];
    const p = header({ task: task({ floors }), pageCount: 12, page: 12 });
    expect(screen.getByRole('combobox')).toHaveValue('12');
    await userEvent.selectOptions(screen.getByRole('combobox'), '1');
    expect(p.onPage).toHaveBeenCalledWith(1);
    await userEvent.click(screen.getByRole('button', { name: 'Floor 2' }));
    expect(p.onFloor).toHaveBeenCalledWith('f2');
  });
  it('a floor button exposes the file name as its title', () => {
    const floors = [task().floors[0]!, { ...task().floors[0]!, id: 'f2', label: 'Floor 2', fileName: 'upper-plan.pdf' }];
    header({ task: task({ floors }) });
    expect(screen.getByRole('button', { name: 'Floor 2' })).toHaveAttribute('title', 'upper-plan.pdf');
  });
  it('page picker offers exactly pageCount options', () => {
    header({ pageCount: 5 });
    expect(within(screen.getByRole('combobox')).getAllByRole('option')).toHaveLength(5);
  });
  it('renders the workflow slot, sign out and back link', () => {
    header({ workflow: <button>flow slot</button> });
    expect(screen.getByRole('button', { name: 'flow slot' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sign out' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to tasks' })).toHaveAttribute('href', '/');
  });
  it('step buttons are real buttons reachable by Tab', async () => {
    header();
    await userEvent.tab();
    expect(screen.getByRole('link', { name: 'Back to tasks' })).toHaveFocus();
    await userEvent.tab();
    expect(screen.getByRole('button', { name: '1. Geometry & Rooms' })).toHaveFocus();
  });
});

describe('SubmitDialog: edge states', () => {
  const dialog = (floors: { id: string; label: string; problems: string[] }[], extra: { busy?: string | null; error?: string | null } = {}) => {
    const p = { onSubmit: vi.fn(), onClose: vi.fn(), onOpenFloor: vi.fn() };
    render(<SubmitDialog floors={floors} busy={extra.busy ?? null} error={extra.error ?? null} {...p} />);
    return p;
  };
  it('is a named dialog', () => {
    dialog([{ id: 'f1', label: 'Floor 1', problems: [] }]);
    expect(screen.getByRole('dialog', { name: 'Deliver report' })).toBeInTheDocument();
  });
  it('with no floors at all there is nothing to block delivery', () => {
    dialog([]);
    expect(screen.getByRole('button', { name: 'Generate report' })).toBeEnabled();
  });
  it('one problem floor among many blocks the whole delivery and offers one Open', () => {
    dialog([{ id: 'a', label: 'A', problems: [] }, { id: 'b', label: 'B', problems: ['No rooms marked'] }, { id: 'c', label: 'C', problems: [] }]);
    expect(screen.getByRole('button', { name: 'Generate report' })).toBeDisabled();
    expect(screen.getAllByRole('button', { name: 'Open' })).toHaveLength(1);
  });
  it('every problem floor gets its own Open that opens that floor', async () => {
    const p = dialog([{ id: 'a', label: 'A', problems: ['x'] }, { id: 'b', label: 'B', problems: ['y'] }]);
    const opens = screen.getAllByRole('button', { name: 'Open' });
    expect(opens).toHaveLength(2);
    await userEvent.click(opens[1]!);
    expect(p.onOpenFloor).toHaveBeenCalledWith('b');
  });
  it('blocked delivery never submits, even from the keyboard', async () => {
    const p = dialog([{ id: 'a', label: 'A', problems: ['x'] }]);
    screen.getByRole('button', { name: 'Generate report' }).focus();
    await userEvent.keyboard('{Enter}');
    expect(p.onSubmit).not.toHaveBeenCalled();
  });
  it('submits an empty note as an empty string', async () => {
    const p = dialog([{ id: 'a', label: 'A', problems: [] }]);
    await userEvent.click(screen.getByRole('button', { name: 'Generate report' }));
    expect(p.onSubmit).toHaveBeenCalledWith('');
  });
  it('multi-line notes are passed along untouched, and the note is capped at 1000 characters', async () => {
    const p = dialog([{ id: 'a', label: 'A', problems: [] }]);
    expect(screen.getByRole('textbox')).toHaveAttribute('maxlength', '1000');
    await userEvent.click(screen.getByRole('textbox'));
    await userEvent.paste(`line one\nline two ${'z'.repeat(3000)}`);
    await userEvent.click(screen.getByRole('button', { name: 'Generate report' }));
    const note = p.onSubmit.mock.calls[0]![0] as string;
    expect(note.startsWith('line one\nline two')).toBe(true);
    expect(note).toHaveLength(1000);
  });
  it('while busy the progress text is shown and the textbox cannot be used to resubmit', () => {
    dialog([{ id: 'a', label: 'A', problems: [] }], { busy: 'Uploading…' });
    expect(screen.getByText('Uploading…')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Generate report' })).toBeDisabled();
  });
  it('an error without busy re-enables the buttons so the reviewer can retry', () => {
    dialog([{ id: 'a', label: 'A', problems: [] }], { error: 'Upload failed' });
    expect(screen.getByRole('alert')).toHaveTextContent('Upload failed');
    expect(screen.getByRole('button', { name: 'Generate report' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeEnabled();
  });
});
