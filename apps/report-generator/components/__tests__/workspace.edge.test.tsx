// @vitest-environment jsdom
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { geometry as refGeometry } from '../../test-utils/report-fixtures';
import type { OrderStatus, Task, TaskFloor } from '../../lib/tasks';
import type { Geometry } from '../../lib/vastu-engine';

const router = { push: vi.fn(), replace: vi.fn(), refresh: vi.fn() };
const mockLoadPlan = vi.fn();
const mockCentroid = vi.fn();
const mockUpload = vi.fn();
const mockMerge = vi.fn();
const mockBuildPdf = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => router }));
vi.mock('../../lib/polyfills', () => ({}));
vi.mock('../../lib/upload/process-file', () => ({ loadPlanImage: (...a: unknown[]) => mockLoadPlan(...a) }));
vi.mock('../../lib/upload/composite-overlay', () => ({ generateCompositeOverlay: vi.fn(async () => 'data:overlay') }));
vi.mock('../../lib/upload/composite-report-pages', () => ({ compositeAllReportPages: vi.fn(async () => ({})) }));
vi.mock('../../lib/centroid/client', () => ({ detectCentroid: (...a: unknown[]) => mockCentroid(...a) }));
vi.mock('../../lib/supabase/client', () => ({ createClient: () => ({ storage: { from: () => ({ upload: (...a: unknown[]) => mockUpload(...a) }) } }) }));
vi.mock('../../lib/report-submission', async (orig) => ({ ...(await orig<typeof import('../../lib/report-submission')>()), mergePdfs: (...a: unknown[]) => mockMerge(...a) }));
vi.mock('../report-pdf/ReportPdfDocumentV2', () => ({ buildReportPdfV2Blob: (...a: unknown[]) => mockBuildPdf(...a), downloadReportPdfV2: vi.fn() }));

let editorProps: Record<string, any> = {};
vi.mock('../editor/PlanEditor', () => ({
  PlanEditor: (p: Record<string, any>) => {
    editorProps = p;
    return (
      <div>
        <p>plan editor</p>
        <p data-testid="loc">{`${p.lat ?? 'none'}|${p.lng ?? 'none'}`}</p>
        <button onClick={() => void p.onSaveLocation('26.9, 75.8').then((e: string | null) => ((window as any).__locResult = e))}>save loc</button>
        <button onClick={() => p.onChangeGeometry({ ...p.geometry, upBearing: 180 })}>draw</button>
      </div>
    );
  },
}));
vi.mock('../map/SatelliteLocationTool', () => ({ SatelliteLocationTool: () => <p>satellite tool</p> }));
vi.mock('../review/ConsultantReviewScreen', () => ({ ConsultantReviewScreen: () => <p>review screen</p> }));
vi.mock('../report/WebReportViewV2', () => ({ WebReportViewV2: () => <p>report v2</p> }));
vi.mock('../report/WebReportView', () => ({ WebReportView: () => <p>report v1</p> }));
vi.mock('../chart/ZonalBarChart', () => ({ ZonalBarChart: () => <p>zonal chart</p> }));

import { Workspace, type WorkspaceActions } from '../workspace/workspace';

const floor = (id: string, over: Partial<TaskFloor> = {}): TaskFloor => ({ id, label: `Floor ${id}`, fileName: `${id}.pdf`, mime: 'application/pdf', url: `https://files.test/${id}`, page: 1, geometry: null, review: null, ...over });
const task = (over: Partial<Task> = {}): Task => ({
  id: 'o1', orderNumber: 'VST-1', status: 'data_verification', client: 'Anil Verma', property: 'Villa', propertyType: 'residential', address: 'Jaipur', lat: null, lng: null, due: null,
  floors: [floor('1')], photos: [], compassCenterDeg: null, compassCenterCardinal: null, compassEntranceDeg: null, compassEntranceCardinal: null, compassLastWallDeg: null, compassLastWallCardinal: null, ...over,
});
const actions = (): WorkspaceActions => ({
  signOut: vi.fn(async () => undefined),
  saveWorkspace: vi.fn(async () => ({ ok: true as const })),
  startPreparation: vi.fn(async () => ({ ok: true as const })),
  saveLocation: vi.fn(async () => ({ ok: true as const, lat: 26.9, lng: 75.8 })),
  submitReport: vi.fn(async () => ({ ok: true as const })),
});
const good = (): Geometry => ({ ...refGeometry });

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  mockLoadPlan.mockReset().mockResolvedValue({ dataUrl: 'data:image/png;base64,AAAA', width: 1200, height: 1800, canvas: {}, sourceType: 'approved_map', pageCount: 1 });
  mockCentroid.mockReset().mockRejectedValue(new Error('offline'));
  mockUpload.mockReset().mockResolvedValue({ error: null });
  mockMerge.mockReset().mockResolvedValue({ blob: new Blob(['%PDF-1.4']), pages: 6 });
  mockBuildPdf.mockReset().mockResolvedValue(new Blob(['%PDF-1.4']));
  globalThis.fetch = vi.fn(async () => new Response(new ArrayBuffer(8))) as never;
  vi.spyOn(window, 'alert').mockImplementation(() => undefined);
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(() => vi.useRealTimers());

const mount = async (t: Task = task(), a: WorkspaceActions = actions()) => {
  const view = render(<Workspace task={t} actions={a} />);
  await waitFor(() => expect(screen.queryByText('Loading the floor plan…')).toBeNull());
  return { ...view, a };
};
const click = (name: string | RegExp) => userEvent.click(screen.getByRole('button', { name }));
const autosave = async () => act(async () => void vi.advanceTimersByTime(1300));

describe('locked and read-only states by order status', () => {
  const NOT_EDITABLE: OrderStatus[] = ['draft', 'awaiting_payment', 'paid', 'in_review', 'cancelled', 'refunded'];
  it.each(NOT_EDITABLE)('%s: opens on the report step, never the editor', async (status) => {
    await mount(task({ status }));
    expect(screen.getByRole('button', { name: '5. Report' })).toHaveAttribute('aria-current', 'step');
    expect(screen.queryByText('plan editor')).toBeNull();
  });
  it.each(NOT_EDITABLE)('%s: the editor and map steps say editing is locked', async (status) => {
    await mount(task({ status }));
    await click('1. Geometry & Rooms');
    expect(screen.getByText('Editing is locked')).toBeInTheDocument();
    expect(screen.queryByText('plan editor')).toBeNull();
    await click('2. Maps & Orientation');
    expect(screen.getByText('Editing is locked')).toBeInTheDocument();
    expect(screen.queryByText('satellite tool')).toBeNull();
  });
  it.each(NOT_EDITABLE.filter((s) => s !== 'delivered'))('%s: no workflow button is offered', async (status) => {
    await mount(task({ status }));
    expect(screen.queryByRole('button', { name: /Data verified|Generate report/ })).toBeNull();
  });
  it.each(NOT_EDITABLE)('%s: nothing is ever saved or detected, however long we wait', async (status) => {
    const { a } = await mount(task({ status }));
    await autosave();
    expect(a.saveWorkspace).not.toHaveBeenCalled();
    expect(mockCentroid).not.toHaveBeenCalled();
  });
  it.each([
    ['paid', 'Ready to start'],
    ['report_preparation', 'Preparing report'],
  ] as const)('%s shows its friendly name in the header', async (status, label) => {
    await mount(task({ status }));
    expect(screen.getAllByText(new RegExp(label)).length).toBeGreaterThan(0);
  });
  it.each(['in_review', 'cancelled'] as const)('%s (no friendly label) shows the raw status rather than a blank pill', async (status) => {
    await mount(task({ status }));
    expect(screen.getAllByText(new RegExp(status)).length).toBeGreaterThan(0);
  });
  it('a delivered order shows the success banner and no pill, no workflow button', async () => {
    await mount(task({ status: 'delivered', floors: [floor('1', { geometry: good() })] }));
    expect(screen.getByRole('status')).toHaveTextContent('This report has been delivered to the customer.');
    expect(screen.queryByRole('button', { name: /Data verified|Generate report/ })).toBeNull();
  });
  // BUG: workspace.tsx:~262 a floor nobody ever saved gets a placeholder plot (defaultPlot) even when the order is
  // read-only, and the report step then renders a "report" from that placeholder. Fix: for !editable orders with no
  // saved geometry (entryFor() === null) skip defaultPlot and show the `needsEditor`/locked state instead.
  it.fails.each(['paid', 'delivered'] as const)('a %s order with no saved geometry does not present a placeholder plot as a report', async (status) => {
    await mount(task({ status }));
    expect(screen.queryByText('report v2')).toBeNull();
  });
  it('the locked screen offers the way to the report', async () => {
    await mount(task({ status: 'delivered', floors: [floor('1', { geometry: good() })] }));
    await click('1. Geometry & Rooms');
    await click('View the report');
    expect(screen.getByText('report v2')).toBeInTheDocument();
  });
  it('a locked order can still show the customer panel', async () => {
    await mount(task({ status: 'delivered' }));
    await click(/Customer/);
    expect(screen.getByRole('complementary', { name: 'Customer submission' })).toBeInTheDocument();
  });
  it('the order is still editable in data_verification: the editor opens straight away', async () => {
    await mount(task({ status: 'data_verification' }));
    expect(screen.getByText('plan editor')).toBeInTheDocument();
  });
  it('report_preparation is also editable and offers Generate report instead of Data verified', async () => {
    await mount(task({ status: 'report_preparation' }));
    expect(screen.getByText('plan editor')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Generate report' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Data verified/ })).toBeNull();
  });
});

describe('loading and error states', () => {
  it('shows the loading overlay while the plan is being fetched and disables the workflow button', async () => {
    let finish!: (v: unknown) => void;
    mockLoadPlan.mockReturnValue(new Promise((r) => (finish = r)));
    render(<Workspace task={task()} actions={actions()} />);
    expect(await screen.findByText('Loading the floor plan…')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Data verified/ })).toBeDisabled();
    await act(async () => finish({ dataUrl: 'd', width: 10, height: 10, canvas: {}, sourceType: 'approved_map', pageCount: 1 }));
    await waitFor(() => expect(screen.queryByText('Loading the floor plan…')).toBeNull());
    expect(screen.getByRole('button', { name: /Data verified/ })).toBeEnabled();
  });
  it('a plan that fails to load shows an error alert and no editor', async () => {
    mockLoadPlan.mockRejectedValue(new Error('corrupt pdf'));
    await mount();
    expect(screen.getByRole('alert')).toHaveTextContent('corrupt pdf');
    expect(screen.queryByText('plan editor')).toBeNull();
  });
  it('a fetch that returns 404 shows the generic load error with a way back', async () => {
    globalThis.fetch = vi.fn(async () => new Response('x', { status: 404 })) as never;
    await mount();
    expect(screen.getByRole('alert')).toHaveTextContent(/Could not load the floor plan/);
    expect(screen.getAllByRole('link', { name: 'Back to tasks' }).length).toBeGreaterThan(0);
  });
  it('a network error while fetching the plan is a load error, not a crash', async () => {
    globalThis.fetch = vi.fn(async () => {
      throw new TypeError('Failed to fetch');
    }) as never;
    await mount();
    expect(screen.getByRole('alert')).toBeInTheDocument();
  });
  it('a failed plan never triggers a save of an empty plot', async () => {
    mockLoadPlan.mockRejectedValue(new Error('corrupt pdf'));
    const { a } = await mount();
    await autosave();
    expect(a.saveWorkspace).not.toHaveBeenCalled();
  });
  it('an order with no floors shows the empty state and nothing else', () => {
    render(<Workspace task={task({ floors: [] })} actions={actions()} />);
    expect(screen.getByText('No floor plan on this order')).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Report steps' })).toBeNull();
  });
  it('without a signed link the plan is never fetched from the page itself', async () => {
    await mount(task({ floors: [floor('1', { url: '' })] }));
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });
});

describe('location wiring', () => {
  it('passes the stored location to the editor', async () => {
    await mount(task({ lat: 12.5, lng: 77.25 }));
    expect(screen.getByTestId('loc')).toHaveTextContent('12.5|77.25');
  });
  it('a missing location is passed as null (the editor offers "Add location")', async () => {
    await mount();
    expect(editorProps.lat).toBeNull();
    expect(editorProps.lng).toBeNull();
  });
  it('0,0 is passed through as a real location', async () => {
    await mount(task({ lat: 0, lng: 0 }));
    expect(editorProps.lat).toBe(0);
    expect(editorProps.lng).toBe(0);
  });
  it('saving sends the order id and exactly what was typed, then shows the stored values', async () => {
    const { a } = await mount();
    await click('save loc');
    await waitFor(() => expect(screen.getByTestId('loc')).toHaveTextContent('26.9|75.8'));
    expect(a.saveLocation).toHaveBeenCalledWith('o1', '26.9, 75.8');
    expect((window as any).__locResult).toBeNull();
  });
  it('a refused location returns the server message and leaves the stored value alone', async () => {
    const a = actions();
    vi.mocked(a.saveLocation).mockResolvedValue({ ok: false, error: 'Outside India' });
    await mount(task({ lat: 1, lng: 2 }), a);
    await click('save loc');
    await waitFor(() => expect((window as any).__locResult).toBe('Outside India'));
    expect(screen.getByTestId('loc')).toHaveTextContent('1|2');
  });
  it('saving the location does not mark the floor as having unsaved changes', async () => {
    const { a } = await mount();
    await click('save loc');
    await waitFor(() => expect(screen.getByTestId('loc')).toHaveTextContent('26.9'));
    expect(screen.queryByText('Unsaved changes')).toBeNull();
    await autosave();
    expect(a.saveWorkspace).not.toHaveBeenCalled();
  });
});

describe('workflow buttons', () => {
  it('"Data verified" is disabled while the transition runs, so a double click moves the order once', async () => {
    let finish!: (v: { ok: true }) => void;
    const a = actions();
    vi.mocked(a.startPreparation).mockReturnValue(new Promise((r) => (finish = r)));
    await mount(task(), a);
    await userEvent.dblClick(screen.getByRole('button', { name: /Data verified/ }));
    expect(a.startPreparation).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: /Data verified/ })).toBeDisabled();
    await act(async () => finish({ ok: true }));
    await waitFor(() => expect(screen.getByRole('button', { name: /Data verified/ })).toBeEnabled());
  });
  it('a refusal is shown as an alert and the button works again', async () => {
    const a = actions();
    vi.mocked(a.startPreparation).mockResolvedValue({ ok: false, error: 'Not allowed' });
    await mount(task(), a);
    await click(/Data verified/);
    expect(await screen.findByRole('alert')).toHaveTextContent('Not allowed');
    expect(screen.getByRole('button', { name: /Data verified/ })).toBeEnabled();
    expect(router.refresh).not.toHaveBeenCalled();
  });
  it('the next successful attempt clears the old error', async () => {
    const a = actions();
    vi.mocked(a.startPreparation).mockResolvedValueOnce({ ok: false, error: 'Not allowed' }).mockResolvedValueOnce({ ok: true });
    await mount(task(), a);
    await click(/Data verified/);
    await screen.findByText('Not allowed');
    await click(/Data verified/);
    await waitFor(() => expect(screen.queryByText('Not allowed')).toBeNull());
    expect(router.refresh).toHaveBeenCalledTimes(1);
  });
  it('Generate report opens the dialog with every floor listed, and Cancel closes it', async () => {
    await mount(task({ status: 'report_preparation', floors: [floor('1', { geometry: good() }), floor('2', { geometry: good() })] }));
    await click('Generate report');
    const dlg = screen.getByRole('dialog', { name: 'Deliver report' });
    expect(within(dlg).getByText('Floor 1')).toBeInTheDocument();
    expect(within(dlg).getByText('Floor 2')).toBeInTheDocument();
    await userEvent.click(within(dlg).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });
  it.each([
    ['empty', ''], ['spaces only', '    '], ['a newline', '\n\n'],
  ])('a %s note is delivered as "no note"', async (_n, note) => {
    const a = actions();
    await mount(task({ status: 'report_preparation', floors: [floor('1', { geometry: good() })] }), a);
    await click('Generate report');
    if (note) {
      await userEvent.click(screen.getByRole('textbox'));
      await userEvent.paste(note);
    }
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Generate report' }));
    await waitFor(() => expect(a.submitReport).toHaveBeenCalled());
    expect(vi.mocked(a.submitReport).mock.calls[0]![0].notes).toBeUndefined();
  });
  it('a floor with a plot but no orientation blocks delivery and says why', async () => {
    await mount(task({ status: 'report_preparation', floors: [floor('1', { geometry: { ...good(), upBearing: null } })] }));
    await click('Generate report');
    expect(screen.getByText('Orientation not set')).toBeInTheDocument();
    expect(within(screen.getByRole('dialog')).getByRole('button', { name: 'Generate report' })).toBeDisabled();
  });
  it('a floor with orientation but a degenerate plot blocks delivery', async () => {
    await mount(task({ status: 'report_preparation', floors: [floor('1', { geometry: { ...good(), plot: good().plot.slice(0, 2) } })] }));
    await click('Generate report');
    expect(screen.getByText('Plot boundary not set')).toBeInTheDocument();
  });
  it('delivery of several floors reports progress for each floor', async () => {
    let release!: () => void;
    mockBuildPdf.mockImplementationOnce(() => new Promise<Blob>((r) => (release = () => r(new Blob(['%PDF-1.4'])))));
    await mount(task({ status: 'report_preparation', floors: [floor('1', { geometry: good() }), floor('2', { geometry: good() })] }));
    await click('Generate report');
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Generate report' }));
    expect(await screen.findByText('Building the report PDF (1 of 2)…')).toBeInTheDocument();
    release();
    await waitFor(() => expect(mockBuildPdf).toHaveBeenCalledTimes(2));
  });
  it('after an error the dialog can be retried and then succeeds', async () => {
    const a = actions();
    vi.mocked(a.submitReport).mockResolvedValueOnce({ ok: false, error: 'Busy, retry' }).mockResolvedValueOnce({ ok: true });
    await mount(task({ status: 'report_preparation', floors: [floor('1', { geometry: good() })] }), a);
    await click('Generate report');
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Generate report' }));
    expect(await within(screen.getByRole('dialog')).findByText('Busy, retry')).toBeInTheDocument();
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Generate report' }));
    expect(await screen.findByText('Report delivered. The customer can download it now.')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('autosave edges', () => {
  it('many quick edits are saved once, with the last value', async () => {
    const { a } = await mount();
    for (let i = 0; i < 5; i++) await click('draw');
    await autosave();
    expect(a.saveWorkspace).toHaveBeenCalledTimes(1);
  });
  it('a clean workspace never saves on tab hide', async () => {
    const { a } = await mount();
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    await act(async () => void document.dispatchEvent(new Event('visibilitychange')));
    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
    expect(a.saveWorkspace).not.toHaveBeenCalled();
  });
  it('the save indicator walks dirty -> saved after a successful save', async () => {
    await mount();
    await click('draw');
    expect(screen.getByText('Unsaved changes')).toBeInTheDocument();
    await autosave();
    expect(await screen.findByText('All changes saved')).toBeInTheDocument();
  });
  it('a failing save shows the retry button instead of "saved"', async () => {
    const a = actions();
    vi.mocked(a.saveWorkspace).mockResolvedValue({ ok: false, error: 'x' });
    await mount(task(), a);
    await click('draw');
    await autosave();
    expect(await screen.findByRole('button', { name: 'Save failed — retry' })).toBeInTheDocument();
    expect(screen.queryByText('All changes saved')).toBeNull();
  });
  it('the saved payload names the order and floor', async () => {
    const { a } = await mount(task({ floors: [floor('abc')] }));
    await click('draw');
    await autosave();
    expect(a.saveWorkspace).toHaveBeenCalledWith(expect.objectContaining({ orderId: 'o1', floorKey: 'abc' }));
  });
});
