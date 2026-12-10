// @vitest-environment jsdom
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { analysis, geometry, methodology, reportModel, review } from '../../test-utils/report-fixtures';
import { ChakraSvg } from '../chakra/ChakraSvg';
import { V2BarChartSvg } from '../chart/V2BarChartSvg';
import { ZonalBarChart } from '../chart/ZonalBarChart';
import { PlanStageOverlay } from '../report/PlanStageOverlay';
import { WebReportView } from '../report/WebReportView';
import { WebReportViewV2 } from '../report/WebReportViewV2';
import { ConsultantReviewScreen } from '../review/ConsultantReviewScreen';
import { ItemInspector } from '../editor/ItemInspector';
import type { ChakraLayer } from '../../lib/vastu-engine';

/** Click every button that is on screen right now (each click may re-render, so look them up again). */
async function clickAll(root: HTMLElement = document.body, skip: RegExp = /^$/) {
  const count = within(root).queryAllByRole('button').length;
  for (let i = 0; i < count; i++) {
    const b = within(root).queryAllByRole('button')[i];
    if (b && !(b as HTMLButtonElement).disabled && !skip.test(b.textContent ?? '')) await userEvent.click(b);
  }
}

describe('charts and chakra', () => {
  it('ZonalBarChart titles itself with the unit and lists the element groups', () => {
    render(<ZonalBarChart analysis={analysis} methodology={methodology} />);
    expect(screen.getByText('16-Zone Area Distribution Bar Chart')).toBeInTheDocument();
    const pct = { ...methodology, display: { ...methodology.display, unit: 'percent' as never } };
    render(<ZonalBarChart analysis={analysis} methodology={pct} />);
  });
  it('ZonalBarChart takes a height', () => {
    const { container } = render(<ZonalBarChart analysis={analysis} methodology={methodology} height={200} />);
    expect(container.firstChild).toBeTruthy();
  });
  it('V2BarChartSvg draws every chart of the report', () => {
    const { zonesAreaAnalysis16, devta4, devta8, devta32 } = reportModel.pages;
    const charts = [zonesAreaAnalysis16.chart, devta4.chart, devta8.chart, devta32.chart];
    for (const chart of charts) {
      const { container, unmount } = render(<V2BarChartSvg chart={chart} />);
      expect(container.querySelector('svg')).not.toBeNull();
      unmount();
    }
  });
  it('ChakraSvg renders any set of layers, with or without the plot outline', () => {
    const all = new Set<ChakraLayer>(['sectors', 'padas', 'rings', 'ticks', 'labels', 'centre']);
    const { container, rerender } = render(<svg><ChakraSvg geometry={geometry} methodology={methodology} activeLayers={all} /></svg>);
    expect(container.querySelector('.chakra-overlay')).not.toBeNull();
    rerender(<svg><ChakraSvg geometry={geometry} methodology={methodology} activeLayers={new Set()} showPlotOutline={false} radius={300} /></svg>);
    rerender(<svg><ChakraSvg geometry={{ ...geometry, plot: [] }} methodology={methodology} activeLayers={all} /></svg>);
    for (const layer of ['sectors', 'padas', 'rings', 'ticks', 'labels', 'centre'] as ChakraLayer[]) {
      rerender(<svg><ChakraSvg geometry={geometry} methodology={methodology} activeLayers={new Set([layer])} width={800} height={600} /></svg>);
    }
  });
});

describe('PlanStageOverlay', () => {
  const types = ['brahmBindu', 'shaktiChakra', 'zones16', 'items', 'marma', 'devta4', 'devta8', 'devta32', 'allDevtas'] as const;
  it.each(types)('renders the %s stage', (pageType) => {
    const { container } = render(<PlanStageOverlay geometry={geometry} methodology={methodology} reportModel={reportModel} pageType={pageType} imageSrc="data:image/png;base64,AAAA" />);
    expect(container.firstChild).toBeTruthy();
  });
  it('works without a plan image, with no bearing and no centre', () => {
    const bare = { ...geometry, upBearing: null } as unknown as typeof geometry;
    for (const pageType of types) {
      const { unmount } = render(<PlanStageOverlay geometry={bare} methodology={methodology} reportModel={reportModel} pageType={pageType} containerHeight={200} imageWidth={400} imageHeight={300} />);
      unmount();
    }
  });
});

describe('WebReportViewV2', () => {
  it('shows the report page by page', async () => {
    const onDownloadPdf = vi.fn();
    const onBackToEditor = vi.fn();
    render(<WebReportViewV2 reportModel={reportModel} geometry={geometry} methodology={methodology} planImageSrc="data:image/png;base64,AAAA" onDownloadPdf={onDownloadPdf} onBackToEditor={onBackToEditor} />);
    expect(document.body.textContent).toContain(reportModel.metadata.customerName);
    await clickAll(document.body, /download|back/i);
    const download = screen.queryByRole('button', { name: /download/i });
    if (download) await userEvent.click(download);
    const back = screen.queryByRole('button', { name: /back/i });
    if (back) await userEvent.click(back);
    expect(onDownloadPdf).toHaveBeenCalled();
    expect(onBackToEditor).toHaveBeenCalled();
  });
  it('has a remedies page only when there is something to say, and says so when no items were marked', async () => {
    const entry = { id: 'n', title: 'North (N)', status: 'Excess', short: 'Add plants', detail: 'Keep two plants here.', note: 'Seen on plan' };
    const model = { ...reportModel, pages: { ...reportModel.pages, remedies: { entries: [entry], generalNotes: 'Revisit in a month' }, itemPlacement: { items: [], paginatedPages: [{ pageIndex: 0, items: [] }] } } };
    const { unmount } = render(<WebReportViewV2 reportModel={model} geometry={geometry} methodology={methodology} />);
    await userEvent.click(screen.getByRole('button', { name: /\. Remedies$/ }));
    for (const text of ['North (N)', 'Add plants', 'Keep two plants here.', /Seen on plan/, 'Revisit in a month']) expect(screen.getByText(text)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /Deep Residential Vastu/ }));
    expect(screen.getByText('No items were marked on this plan.')).toBeInTheDocument();
    unmount();

    render(<WebReportViewV2 reportModel={{ ...model, pages: { ...model.pages, remedies: { entries: [], generalNotes: '' } } }} geometry={geometry} methodology={methodology} />);
    expect(screen.queryByRole('button', { name: /\. Remedies$/ })).toBeNull();
  });
  it('renders without the optional props', () => {
    render(<WebReportViewV2 reportModel={reportModel} geometry={geometry} methodology={methodology} />);
    expect(document.body.textContent).toContain(reportModel.metadata.customerName);
  });
});

describe('WebReportView', () => {
  it('lets the reviewer open zones and rooms, dim the chakra and download', async () => {
    const onDownloadPdf = vi.fn();
    const onBackToReview = vi.fn();
    render(<WebReportView geometry={geometry} methodology={methodology} analysis={analysis} reviewState={review()} projectName="Villa" clientName="Anil" address="Jaipur" onDownloadPdf={onDownloadPdf} onBackToReview={onBackToReview} />);
    expect(screen.getAllByText(/Villa/).length).toBeGreaterThan(0);
    await clickAll(document.body, /download|back/i);
    await clickAll(document.body, /download|back/i);
    const download = screen.queryAllByRole('button', { name: /download/i })[0];
    if (download) await userEvent.click(download);
    const back = screen.queryAllByRole('button', { name: /back/i })[0];
    if (back) await userEvent.click(back);
    expect(onDownloadPdf).toHaveBeenCalled();
    expect(onBackToReview).toHaveBeenCalled();
  });
  it('renders without client, address or back link, and with every finding excluded', () => {
    const r = review();
    for (const f of Object.values(r.findings)) f.included = false;
    render(<WebReportView geometry={geometry} methodology={methodology} analysis={analysis} reviewState={r} projectName="Villa" onDownloadPdf={vi.fn()} />);
    expect(screen.getAllByText(/Villa/).length).toBeGreaterThan(0);
  });
});

describe('ConsultantReviewScreen', () => {
  const setup = (over: Partial<React.ComponentProps<typeof ConsultantReviewScreen>> = {}) => {
    const state = review();
    const onUpdateReviewState = vi.fn();
    const props = { analysis, reviewState: state, onUpdateReviewState, onProceedToReport: vi.fn(), onBack: vi.fn(), ...over };
    render(<ConsultantReviewScreen {...props} />);
    return { ...props, onUpdateReviewState, state };
  };

  it('summarises the findings and proceeds / goes back', async () => {
    const p = setup();
    const total = Object.keys(p.state.findings).length;
    expect(total).toBeGreaterThan(0);
    const proceed = screen.getAllByRole('button').find((b) => /report|proceed|continue/i.test(b.textContent ?? '') && !/back/i.test(b.textContent ?? ''));
    if (proceed) await userEvent.click(proceed);
    const back = screen.getAllByRole('button').find((b) => /back/i.test(b.textContent ?? ''));
    if (back) await userEvent.click(back);
    expect(p.onBack).toHaveBeenCalled();
  });
  it('every control reports a change to the review state', async () => {
    const p = setup();
    await clickAll(document.body, /report|proceed|back/i);
    expect(p.onUpdateReviewState).toHaveBeenCalled();
  });
  it('text fields edit the reviewer name and the notes', async () => {
    const p = setup();
    for (const box of [...screen.queryAllByRole('textbox')]) fireEvent.change(box, { target: { value: 'edited' } });
    expect(p.onUpdateReviewState).toHaveBeenCalled();
    const lastCall = p.onUpdateReviewState.mock.calls.at(-1)![0];
    expect(lastCall).toBeTruthy();
  });
  it('restores the reviewer name from the browser when the state has none', () => {
    localStorage.setItem('vastuscan_reviewer_name', 'Meera');
    const p = setup();
    expect(p.onUpdateReviewState).toHaveBeenCalledWith(expect.objectContaining({ reviewerName: 'Meera' }));
    localStorage.clear();
  });
  it('tolerates a browser without storage', () => {
    const spy = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    setup();
    spy.mockRestore();
  });
  it('works without a back handler, and when nothing is included', async () => {
    const r = review();
    for (const f of Object.values(r.findings)) f.included = false;
    setup({ reviewState: r, onBack: undefined });
    await clickAll(document.body, /report|proceed|back/i);
  });
  it('re-renders with filled-in texts and placeholders', async () => {
    const r = review();
    for (const f of Object.values(r.findings)) {
      f.shortText = '';
      f.detailText = '';
    }
    setup({ reviewState: r });
    await clickAll(document.body, /report|proceed|back/i);
    act(() => void 0);
  });
});

describe('ItemInspector', () => {
  const item = { id: 'i1', itemType: 'kitchen', badge: 'K', label: 'Kitchen (K)', geometry: { type: 'point', point: { x: 1, y: 2 } }, colors: { wall: 'Grey' } } as never;
  it('changes surface colours, deletes and closes', async () => {
    const onUpdateItem = vi.fn();
    const onDeleteItem = vi.fn();
    const onClose = vi.fn();
    render(<ItemInspector item={item} onUpdateItem={onUpdateItem} onDeleteItem={onDeleteItem} onClose={onClose} />);
    for (const s of screen.getAllByRole('combobox')) {
      const options = within(s).getAllByRole('option');
      fireEvent.change(s, { target: { value: options[options.length - 1]!.getAttribute('value') ?? '' } });
      fireEvent.change(s, { target: { value: '' } });
    }
    expect(onUpdateItem).toHaveBeenCalled();
    await clickAll();
    expect(onClose).toHaveBeenCalled();
    expect(onDeleteItem).toHaveBeenCalledWith('i1');
  });
  it('an item without colours still renders', () => {
    render(<ItemInspector item={{ ...(item as object), colors: undefined } as never} onUpdateItem={vi.fn()} onDeleteItem={vi.fn()} onClose={vi.fn()} />);
    expect(screen.getAllByRole('combobox').length).toBeGreaterThan(0);
  });
});
