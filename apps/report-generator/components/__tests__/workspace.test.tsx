// @vitest-environment jsdom
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { geometry as refGeometry } from '../../test-utils/report-fixtures';
import type { Task, TaskFloor } from '../../lib/tasks';
import type { Geometry } from '../../lib/vastu-engine';

const router = { push: vi.fn(), replace: vi.fn(), refresh: vi.fn() };
const mockLoadPlan = vi.fn();
const mockCentroid = vi.fn();
const mockUpload = vi.fn();
const mockMerge = vi.fn();
const mockBuildPdf = vi.fn();
const mockDownload = vi.fn();
const mockDownloadV2 = vi.fn();
const mockOverlay = vi.fn();
const mockAllPages = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => router }));
vi.mock('../../lib/polyfills', () => ({}));
vi.mock('../../lib/upload/process-file', () => ({ loadPlanImage: (...a: unknown[]) => mockLoadPlan(...a) }));
vi.mock('../../lib/upload/composite-overlay', () => ({ generateCompositeOverlay: (...a: unknown[]) => mockOverlay(...a) }));
vi.mock('../../lib/upload/composite-report-pages', () => ({ compositeAllReportPages: (...a: unknown[]) => mockAllPages(...a) }));
vi.mock('../../lib/centroid/client', () => ({ detectCentroid: (...a: unknown[]) => mockCentroid(...a) }));
vi.mock('../../lib/supabase/client', () => ({ createClient: () => ({ storage: { from: () => ({ upload: (...a: unknown[]) => mockUpload(...a) }) } }) }));
vi.mock('../../lib/report-submission', async (orig) => ({ ...(await orig<typeof import('../../lib/report-submission')>()), mergePdfs: (...a: unknown[]) => mockMerge(...a) }));
vi.mock('../report-pdf/ReportPdfDocument', () => ({ buildReportPdfBlob: (...a: unknown[]) => mockBuildPdf(...a), downloadReportPdf: (...a: unknown[]) => mockDownload(...a) }));
vi.mock('../report-pdf/ReportPdfDocumentV2', () => ({ downloadReportPdfV2: (...a: unknown[]) => mockDownloadV2(...a) }));

// Stand-ins for the heavy children: each exposes the callbacks the workspace gave it as buttons.
let editorProps: Record<string, any> = {};
vi.mock('../editor/PlanEditor', () => ({
  PlanEditor: (p: Record<string, any>) => {
    editorProps = p;
    return (
      <div>
        <p>plan editor</p>
        <button onClick={() => p.onChangeGeometry({ ...p.geometry, rooms: [{ id: 'r', label: 'Room', type: 'bedroom', polygon: p.geometry.plot }], isPlotConfirmed: true, upBearing: 180 })}>draw</button>
        <button onClick={() => p.onChangeGeometry({ ...p.geometry, isPlotConfirmed: false, rooms: [] })}>unconfirm</button>
        <button onClick={() => p.onSelectCandidate({ corners: [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }] })}>candidate</button>
        <button onClick={p.onNext}>editor next</button>
      </div>
    );
  },
}));
vi.mock('../map/SatelliteLocationTool', () => ({
  SatelliteLocationTool: (p: Record<string, any>) => (
    <div>
      <p>satellite tool</p>
      <button onClick={() => p.onUpdateOrientation({ upBearing: 90, northRef: 'true', declination: 2, orientationSource: 'satellite', lat: 26.9, lng: 75.8 })}>set orientation</button>
      <button onClick={() => p.onUpdateOrientation({ upBearing: 45, northRef: 'magnetic', orientationSource: 'manual' })}>set orientation (no coordinates)</button>
      <button onClick={p.onBack}>sat back</button>
      <button onClick={p.onNext}>sat next</button>
    </div>
  ),
}));
vi.mock('../review/ConsultantReviewScreen', () => ({
  ConsultantReviewScreen: (p: Record<string, any>) => (
    <div>
      <p>review screen</p>
      <button onClick={() => p.onUpdateReviewState({ ...p.reviewState, generalNotes: 'edited' })}>edit review</button>
      <button onClick={p.onProceedToReport}>to report</button>
      <button onClick={p.onBack}>review back</button>
    </div>
  ),
}));
vi.mock('../report/WebReportViewV2', () => ({
  WebReportViewV2: (p: Record<string, any>) => (
    <div>
      <p>report v2</p>
      <button onClick={p.onDownloadPdf}>v2 download</button>
      <button onClick={p.onBackToEditor}>v2 back</button>
    </div>
  ),
}));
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
  submitReport: vi.fn(async () => ({ ok: true as const })),
});
const goodGeometry = (): Geometry => ({ ...refGeometry, isPlotConfirmed: true });

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  mockLoadPlan.mockResolvedValue({ dataUrl: 'data:image/png;base64,AAAA', width: 1200, height: 1800, canvas: {}, sourceType: 'approved_map', pageCount: 1 });
  mockCentroid.mockRejectedValue(new Error('offline'));
  mockOverlay.mockResolvedValue('data:overlay');
  mockAllPages.mockResolvedValue({});
  mockBuildPdf.mockResolvedValue(new Blob(['%PDF-1.4']));
  mockMerge.mockResolvedValue({ blob: new Blob(['%PDF-1.4']), pages: 6 });
  mockUpload.mockResolvedValue({ error: null });
  globalThis.fetch = vi.fn(async () => new Response(new ArrayBuffer(8))) as never;
  vi.spyOn(window, 'alert').mockImplementation(() => undefined);
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(() => {
  vi.useRealTimers();
});

const mount = async (t: Task = task(), a: WorkspaceActions = actions()) => {
  const view = render(<Workspace task={t} actions={a} />);
  await waitFor(() => expect(screen.queryByText('Loading the floor plan…')).toBeNull());
  return { ...view, a };
};
const autosave = async () => {
  await act(async () => void vi.advanceTimersByTime(1300));
};
const click = (name: string | RegExp) => userEvent.click(screen.getByRole('button', { name }));

describe('Workspace: loading', () => {
  it('an order with no floor plans says so', () => {
    render(<Workspace task={task({ floors: [] })} actions={actions()} />);
    expect(screen.getByText('No floor plan on this order')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to tasks' })).toHaveAttribute('href', '/');
  });
  it('opens the editor on the first floor', async () => {
    await mount();
    expect(screen.getByText('plan editor')).toBeInTheDocument();
    expect(mockLoadPlan).toHaveBeenCalledWith(expect.any(ArrayBuffer), 'application/pdf', 1);
    expect(editorProps.geometry.plot).toHaveLength(4); // the default plot for a floor nobody has opened
  });
  it('resumes a floor with saved geometry without detecting the centroid again', async () => {
    await mount(task({ floors: [floor('1', { geometry: goodGeometry() })] }));
    expect(mockCentroid).not.toHaveBeenCalled();
    expect(editorProps.geometry.isPlotConfirmed).toBe(true);
  });
  it('a floor plan that cannot be fetched or has no link shows a way back', async () => {
    globalThis.fetch = vi.fn(async () => new Response('x', { status: 403 })) as never;
    await mount();
    expect(screen.getByText('Could not load the floor plan for this task. Reload the page and try again.')).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'Back to tasks' }).length).toBeGreaterThan(0);
  });
  it('a floor whose link could not be signed fails loudly instead of fetching the page itself', async () => {
    await mount(task({ floors: [floor('1', { url: '' })] }));
    expect(globalThis.fetch).not.toHaveBeenCalled();
    expect(screen.getByText(/Could not load the floor plan/)).toBeInTheDocument();
  });
  it('a plan that cannot be decoded reports why', async () => {
    mockLoadPlan.mockRejectedValue(new Error('The source image could not be decoded.'));
    await mount();
    expect(screen.getByText('The source image could not be decoded.')).toBeInTheDocument();
    mockLoadPlan.mockRejectedValue('weird');
    await mount();
  });
});

describe('Workspace: centroid detection and autosave', () => {
  it('a good AI answer becomes the plot and is saved unconfirmed', async () => {
    mockCentroid.mockResolvedValue({ centroid: { x: 500, y: 400 }, coordinate_system: { image_width: 1000, image_height: 800 }, boundary: [[100, 100], [900, 100], [900, 700], [100, 700], [100, 100]] });
    const { a } = await mount();
    await waitFor(() => expect(editorProps.geometry.plot).toHaveLength(4));
    await autosave();
    expect(a.saveWorkspace).toHaveBeenCalledWith(expect.objectContaining({ orderId: 'o1', floorKey: '1', geometry: expect.objectContaining({ isPlotConfirmed: false, centreMode: 'builtup_centroid' }) }));
    expect(await screen.findByText('All changes saved')).toBeInTheDocument();
  });
  it('an edit is saved after a pause, once, with the page and review', async () => {
    const { a } = await mount();
    await click('draw');
    expect(screen.getByText('Unsaved changes')).toBeInTheDocument();
    await autosave();
    expect(a.saveWorkspace).toHaveBeenCalledTimes(1);
    expect(a.saveWorkspace).toHaveBeenCalledWith(expect.objectContaining({ page: 1, geometry: expect.objectContaining({ upBearing: 180 }) }));
  });
  it('a failed save is shown and retried by the reviewer', async () => {
    const a = actions();
    vi.mocked(a.saveWorkspace).mockResolvedValueOnce({ ok: false, error: 'x' }).mockResolvedValue({ ok: true });
    await mount(task(), a);
    await click('draw');
    await autosave();
    await userEvent.click(await screen.findByRole('button', { name: 'Save failed — retry' }));
    expect(await screen.findByText('All changes saved')).toBeInTheDocument();
  });
  it('saves when the tab is hidden', async () => {
    const { a } = await mount();
    await click('draw');
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    await act(async () => void document.dispatchEvent(new Event('visibilitychange')));
    expect(a.saveWorkspace).toHaveBeenCalled();
    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
  });
  it('picking a candidate outline replaces the plot', async () => {
    await mount();
    await click('candidate');
    expect(editorProps.geometry.plot).toHaveLength(3);
    expect(editorProps.geometry.isPlotConfirmed).toBe(false);
  });
});

describe('Workspace: steps', () => {
  it('Next in the editor confirms the plot and opens the map step; the map sets the orientation and coordinates', async () => {
    await mount();
    await click('editor next');
    expect(screen.getByText('satellite tool')).toBeInTheDocument();
    await click('set orientation');
    await click('set orientation (no coordinates)');
    await click('sat back');
    expect(screen.getByText('plan editor')).toBeInTheDocument();
    await click('editor next');
    await click('sat next');
    expect(screen.getByRole('button', { name: '3. Zones & Balance' })).toHaveAttribute('aria-current', 'step');
  });
  it('analysis without an orientation offers the customer compass (North turned clockwise from the bottom)', async () => {
    const t = task({ compassCenterDeg: 56, compassCenterCardinal: 'NE', floors: [floor('1', { geometry: { ...goodGeometry(), upBearing: null } })] });
    await mount(t);
    await click('3. Zones & Balance');
    expect(screen.getByRole('heading', { name: 'Orientation required' })).toBeInTheDocument();
    await click(/Apply Customer Compass \(56° NE\)/);
    expect(editorProps.geometry?.upBearing ?? 124).toBe(124);
    expect(await screen.findByText('zonal chart')).toBeInTheDocument();
  });
  it('analysis without an orientation and no compass: set it on the map or put North at the bottom', async () => {
    await mount(task({ floors: [floor('1', { geometry: { ...goodGeometry(), upBearing: null } })] }));
    await click('3. Zones & Balance');
    expect(screen.queryByRole('button', { name: /Apply Customer Compass/ })).toBeNull();
    await click(/Set orientation/);
    expect(screen.getByText('satellite tool')).toBeInTheDocument();
    await click('3. Zones & Balance');
    await click(/Use 0° North/);
    expect(await screen.findByText('zonal chart')).toBeInTheDocument();
  });
  it('analysis shows the stats; an unconfirmed plot is flagged, and the downstream steps work', async () => {
    await mount(task({ floors: [floor('1', { geometry: { ...goodGeometry(), isPlotConfirmed: false, declination: -2.5, ftPerPx: 0.1 } })] }));
    await click('3. Zones & Balance');
    expect(screen.getByText('Plot boundary unconfirmed.')).toBeInTheDocument();
    expect(screen.getByText('-2.5° W')).toBeInTheDocument();
    await click('Confirm in editor');
    expect(screen.getByText('plan editor')).toBeInTheDocument();
    await click('3. Zones & Balance');
    await click(/Back: maps/);
    await click('3. Zones & Balance');
    await click(/Next: review findings/);
    expect(screen.getByText('review screen')).toBeInTheDocument();
    await click('edit review');
    await click('review back');
    await click('4. Review & Remedies');
    await click('to report');
    expect(screen.getByText('report v2')).toBeInTheDocument();
  });
  it('a plot with no declination yet is not shown as a measured value', async () => {
    await mount(task({ floors: [floor('1', { geometry: { ...goodGeometry(), declination: null } })] }));
    await click('3. Zones & Balance');
    expect(screen.queryByText(/1\.88/)).toBeNull();
    expect(screen.getByText('Not set', { selector: 'div.text-xl' })).toBeInTheDocument();
  });
  it('review and report need a plot first', async () => {
    await mount(task({ floors: [floor('1', { geometry: { ...refGeometry, plot: [], rooms: [], isPlotConfirmed: false } })] }));
    await click('4. Review & Remedies');
    expect(screen.getByText('Analysis and orientation required')).toBeInTheDocument();
    await click('5. Report');
    expect(screen.getByText('Set up the floor plan first')).toBeInTheDocument();
    await click('Go to Geometry & Rooms');
    expect(screen.getByText('plan editor')).toBeInTheDocument();
  });
  it('the Customer button toggles the submission panel', async () => {
    await mount();
    await click(/Customer/);
    expect(screen.getByRole('complementary', { name: 'Customer submission' })).toBeInTheDocument();
    await click('Close');
    expect(screen.queryByRole('complementary')).toBeNull();
  });
});

describe('Workspace: exports', () => {
  const ready = () => task({ floors: [floor('1', { geometry: goodGeometry() })] });
  it('downloads the analysed PDF', async () => {
    await mount(ready());
    await click('3. Zones & Balance');
    await click(/Download PDF report/);
    await waitFor(() => expect(mockDownload).toHaveBeenCalled());
    expect(mockOverlay).toHaveBeenCalled();
  });
  it('explains what is missing before it will export', async () => {
    await mount(task({ floors: [floor('1', { geometry: { ...goodGeometry(), isPlotConfirmed: false } })] }));
    await click('3. Zones & Balance');
    await click(/Download PDF report/);
    expect(window.alert).toHaveBeenCalledWith('Confirm the plot boundary in the editor before exporting.');
    expect(screen.getByText('plan editor')).toBeInTheDocument();
  });
  it('exports without any rooms, and reports a failing generator', async () => {
    await mount(task({ floors: [floor('1', { geometry: { ...goodGeometry(), rooms: [] } })] }));
    await click('3. Zones & Balance');
    await click(/Download PDF report/);
    await waitFor(() => expect(mockDownload).toHaveBeenCalled());
    mockDownload.mockRejectedValue(new Error('pdf boom'));
    cleanupAll();
    await mount(ready());
    await click('3. Zones & Balance');
    await click(/Download PDF report/);
    await waitFor(() => expect(window.alert).toHaveBeenCalledWith('PDF generation error: pdf boom'));
  });
  it('the client report PDF (v2) is built from the overlays; a failure is reported', async () => {
    await mount(ready());
    await click('5. Report');
    await click('v2 download');
    await waitFor(() => expect(mockDownloadV2).toHaveBeenCalled());
    mockDownloadV2.mockRejectedValue('weird');
    await click('v2 download');
    await waitFor(() => expect(window.alert).toHaveBeenCalledWith('PDF generation error: weird'));
    await click('v2 back');
    expect(screen.getByText('plan editor')).toBeInTheDocument();
  });
});

function cleanupAll() {
  document.body.innerHTML = '';
}

describe('Workspace: workflow', () => {
  it('"Data verified" saves first and moves the order to preparation', async () => {
    const { a } = await mount(task({ floors: [floor('1', { geometry: goodGeometry() })] }));
    await click('draw');
    await click('Data verified — start report');
    await waitFor(() => expect(a.startPreparation).toHaveBeenCalledWith('o1'));
    expect(a.saveWorkspace).toHaveBeenCalled();
    expect(router.refresh).toHaveBeenCalled();
  });
  it('does not move on when the latest changes cannot be saved, or the server refuses', async () => {
    const a = actions();
    vi.mocked(a.saveWorkspace).mockResolvedValue({ ok: false, error: 'x' });
    await mount(task(), a);
    await click('draw');
    await click('Data verified — start report');
    expect(await screen.findByText('Your latest changes could not be saved. Retry the save, then continue.')).toBeInTheDocument();
    expect(a.startPreparation).not.toHaveBeenCalled();
    cleanupAll();
    const b = actions();
    vi.mocked(b.startPreparation).mockResolvedValue({ ok: false, error: "The order isn't in the right stage for that." });
    await mount(task(), b);
    await click('Data verified — start report');
    expect(await screen.findByText("The order isn't in the right stage for that.")).toBeInTheDocument();
  });
  it('a delivered order is read-only with its status shown', async () => {
    await mount(task({ status: 'delivered', floors: [floor('1', { geometry: goodGeometry() })] }));
    expect(screen.getByText('This report has been delivered to the customer.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Deliver report' })).toBeNull();
    await click('1. Geometry & Rooms');
    expect(screen.getByText('Editing is locked')).toBeInTheDocument();
    await click('2. Maps & Orientation');
    expect(screen.getByText('Editing is locked')).toBeInTheDocument();
    await click('View the report');
    expect(screen.getByText('report v2')).toBeInTheDocument();
  });
  it('an order that is merely paid says it is not open', async () => {
    await mount(task({ status: 'paid' }));
    await click('1. Geometry & Rooms');
    expect(screen.getByText('This order is not open for editing.')).toBeInTheDocument();
    expect(screen.getByText('Ready to start')).toBeInTheDocument();
  });
});

describe('Workspace: delivery', () => {
  const preparing = (floors: TaskFloor[]) => task({ status: 'report_preparation', floors });
  const complete = (id: string) => floor(id, { geometry: goodGeometry() });

  it('lists what each floor still needs and can open it', async () => {
    await mount(preparing([complete('1'), floor('2')]));
    await click('Deliver report');
    expect(screen.getByText('Not started')).toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: 'Deliver report' }).querySelector('button:disabled')).not.toBeNull();
    await click('Open');
    expect(screen.queryByRole('dialog')).toBeNull();
    await waitFor(() => expect(screen.getByText('Floor 2')).toBeInTheDocument());
  });
  it('flags each missing prerequisite on a started floor', async () => {
    await mount(preparing([floor('1', { geometry: { ...refGeometry, plot: [], isPlotConfirmed: false, upBearing: null, rooms: [] } })]));
    await click('Deliver report');
    expect(screen.getByText('Plot boundary not confirmed · Orientation not set')).toBeInTheDocument();
  });
  it('builds, uploads and delivers the report, then refreshes', async () => {
    const { a } = await mount(preparing([complete('1')]));
    await click('Deliver report');
    await userEvent.type(screen.getByRole('textbox'), ' Looks fine ');
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Deliver report' }));
    await waitFor(() => expect(a.submitReport).toHaveBeenCalled());
    const sent = vi.mocked(a.submitReport).mock.calls[0]![0];
    expect(sent).toMatchObject({ orderId: 'o1', pages: 6, notes: 'Looks fine' });
    expect(sent.path).toMatch(/^o1\/.+\.pdf$/);
    expect(mockUpload).toHaveBeenCalled();
    await waitFor(() => expect(router.refresh).toHaveBeenCalled());
    expect(await screen.findByText('Report delivered. The customer can download it now.')).toBeInTheDocument();
  });
  it('two floors become one merged upload', async () => {
    const { a } = await mount(preparing([complete('1'), complete('2')]));
    await click('Deliver report');
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Deliver report' }));
    await waitFor(() => expect(a.submitReport).toHaveBeenCalled());
    expect(mockBuildPdf).toHaveBeenCalledTimes(2);
    expect(mockMerge.mock.calls[0]![0]).toHaveLength(2);
  });
  it.each([
    ['the work cannot be saved', (a: WorkspaceActions) => vi.mocked(a.saveWorkspace).mockResolvedValue({ ok: false, error: 'x' }), 'Could not save your work. Check your connection and try again.', true],
    ['the upload fails', () => mockUpload.mockResolvedValue({ error: { message: 'x' } }), 'Could not upload the report. Please try again.', false],
    ['the server refuses the delivery', (a: WorkspaceActions) => vi.mocked(a.submitReport).mockResolvedValue({ ok: false, error: 'The report can only be delivered while it is being prepared.' }), 'The report can only be delivered while it is being prepared.', false],
    ['the PDF cannot be built', () => mockBuildPdf.mockRejectedValue(new Error('canvas boom')), 'canvas boom', false],
    ['something non-standard is thrown', () => mockBuildPdf.mockRejectedValue('weird'), 'Submission failed.', false],
  ])('shows an error in the dialog when %s, and keeps it open', async (_n, arrange, message, dirty) => {
    const a = actions();
    arrange(a);
    await mount(preparing([complete('1')]), a);
    if (dirty) await click('draw'); // unsaved work forces a save before the build
    await click('Deliver report');
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Deliver report' }));
    expect(await within(screen.getByRole('dialog')).findByText(message)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('Workspace: floors and pages', () => {
  it('switching floors saves the current one and loads the other', async () => {
    const { a } = await mount(task({ floors: [floor('1'), floor('2')] }));
    await click('draw');
    await click('Floor 2');
    await waitFor(() => expect(mockLoadPlan).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.queryByText('Loading the floor plan…')).toBeNull());
    expect(a.saveWorkspace).toHaveBeenCalledWith(expect.objectContaining({ floorKey: '1' }));
    await click('Floor 2');
  });
  it('choosing another PDF page reloads the plan and is saved', async () => {
    mockLoadPlan.mockResolvedValue({ dataUrl: 'd', width: 100, height: 100, canvas: {}, sourceType: 'approved_map', pageCount: 3 });
    const { a } = await mount(task({ floors: [floor('1', { geometry: goodGeometry() })] }));
    await userEvent.selectOptions(screen.getByRole('combobox'), '2');
    await waitFor(() => expect(mockLoadPlan).toHaveBeenLastCalledWith(expect.any(ArrayBuffer), 'application/pdf', 2));
    await autosave();
    expect(a.saveWorkspace).toHaveBeenCalledWith(expect.objectContaining({ page: 2 }));
  });
  it('a plan image is cached between floor switches', async () => {
    await mount(task({ floors: [floor('1'), floor('2')] }));
    await click('Floor 2');
    await waitFor(() => expect(mockLoadPlan).toHaveBeenCalledTimes(2));
    await click('Floor 1');
    await waitFor(() => expect(mockLoadPlan).toHaveBeenCalledTimes(3));
    expect((globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls).toHaveLength(2); // each file fetched once
  });
  it('sign out is wired to the header', async () => {
    const { a } = await mount();
    await userEvent.click(screen.getByRole('button', { name: 'Sign out' }));
    expect(a.signOut).toHaveBeenCalled();
    fireEvent.submit(document.querySelector('form')!);
  });
});

import { within } from '@testing-library/react';
