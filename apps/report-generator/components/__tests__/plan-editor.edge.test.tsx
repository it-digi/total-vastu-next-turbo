// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { methodology, geometry as reference } from '../../test-utils/report-fixtures';
import type { Geometry } from '../../lib/vastu-engine';

const mockCentroid = vi.fn();
vi.mock('../../lib/centroid/client', () => ({ detectCentroid: (...a: unknown[]) => mockCentroid(...a) }));
vi.mock('../../lib/upload/composite-overlay', () => ({ generateCompositeOverlay: vi.fn(async () => 'data:overlay') }));

import { PlanEditor } from '../editor/PlanEditor';

const square = (x: number, y: number, s = 400) => [{ x, y }, { x: x + s, y }, { x: x + s, y: y + s }, { x, y: y + s }];
const plain = (over: Partial<Geometry> = {}): Geometry => ({
  plot: square(100, 100, 600), centre: { x: 400, y: 400 }, centreMode: 'plot_centroid', ftPerPx: null, upBearing: null, northRef: 'true', declination: null, entrances: [], ...over,
});

let latest: Geometry;
const changes: Geometry[] = [];
function Harness({ initial, ...rest }: { initial: Geometry } & Partial<React.ComponentProps<typeof PlanEditor>>) {
  const [g, setG] = useState(initial);
  // eslint-disable-next-line react-hooks/globals -- the harness exposes the live geometry to assertions
  latest = g;
  return <PlanEditor imageSrc="data:image/png;base64,AAAA" imageWidth={1000} imageHeight={800} geometry={g} methodology={methodology} onChangeGeometry={(n) => { changes.push(n); setG(n); }} {...rest} />;
}
const mount = (initial: Geometry = plain(), props: Partial<React.ComponentProps<typeof PlanEditor>> = {}) => render(<Harness initial={initial} {...props} />);
const stage = (c: HTMLElement) => c.querySelector<HTMLElement>('div.cursor-crosshair')!;
const down = (el: HTMLElement, x: number, y: number, extra: object = {}) => fireEvent.pointerDown(el, { clientX: x, clientY: y, button: 0, pointerId: 1, ...extra });
const move = (el: HTMLElement, x: number, y: number) => fireEvent.pointerMove(el, { clientX: x, clientY: y, pointerId: 1 });
const up = (el: HTMLElement) => fireEvent.pointerUp(el, { pointerId: 1 });
const at = (x: number, y: number) => {
  const { transform } = document.querySelector<HTMLElement>('div.cursor-crosshair > div')!.style;
  const [, ox, oy, k] = /translate\((.+)px, (.+)px\) scale\((.+)\)/.exec(transform)!.map(Number);
  return [ox! + x * k!, oy! + y * k!] as const;
};
const percent = () => Number(screen.getByText(/^\d+%$/).textContent!.replace('%', ''));
const plus = () => screen.getByRole('button', { name: '+' });
const minus = () => screen.getByRole('button', { name: '-' });
const setClient = (w: number, h: number) => {
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, value: w });
  Object.defineProperty(HTMLElement.prototype, 'clientHeight', { configurable: true, value: h });
};

beforeEach(() => {
  changes.length = 0;
  mockCentroid.mockReset();
  setClient(1040, 840);
  Element.prototype.getBoundingClientRect = () => ({ left: 0, top: 0, right: 1040, bottom: 840, width: 1040, height: 840, x: 0, y: 0, toJSON: () => ({}) });
  Element.prototype.setPointerCapture = vi.fn();
  Element.prototype.releasePointerCapture = vi.fn();
  vi.spyOn(window, 'alert').mockImplementation(() => undefined);
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

describe('zoom limits and initial fit', () => {
  it('fits the plan on first render (a sensible, positive percentage)', () => {
    mount();
    expect(percent()).toBeGreaterThan(10);
    expect(percent()).toBeLessThanOrEqual(120);
  });
  it('never fits larger than 120% however big the viewport is', () => {
    setClient(8000, 6000);
    mount();
    expect(percent()).toBe(120);
  });
  it('never fits smaller than 10% however tiny the viewport is', () => {
    setClient(0, 0);
    mount();
    expect(percent()).toBe(10);
  });
  it.each([
    ['narrower than its margin', 30, 800],
    ['shorter than its margin', 1000, 30],
    ['negative size', -50, -50],
  ])('a viewport %s still fits at the 10%% floor, not at zero or negative', (_n, w, h) => {
    setClient(w, h);
    mount();
    expect(percent()).toBe(10);
  });
  it('a zero-sized image is not fitted (stays at 100%)', () => {
    mount(plain(), { imageWidth: 0, imageHeight: 0 });
    expect(percent()).toBe(100);
  });
  it('zooming in repeatedly stops at exactly 400%', async () => {
    mount();
    for (let i = 0; i < 30; i++) await userEvent.click(plus());
    expect(percent()).toBe(400);
    await userEvent.click(plus());
    expect(percent()).toBe(400);
  });
  it('zooming out repeatedly stops at exactly 10%', async () => {
    mount();
    for (let i = 0; i < 30; i++) await userEvent.click(minus());
    expect(percent()).toBe(10);
    await userEvent.click(minus());
    expect(percent()).toBe(10);
  });
  it('+ then - returns to the same zoom (unless a limit was hit)', async () => {
    mount();
    const before = percent();
    await userEvent.click(plus());
    await userEvent.click(minus());
    expect(percent()).toBe(before);
  });
  it('each zoom step is x1.25', async () => {
    setClient(0, 0);
    mount();
    await userEvent.click(plus()); // 10% * 1.25 = 12.5 -> 13 (rounded half up)
    expect(percent()).toBe(13);
    await userEvent.click(plus());
    expect(percent()).toBe(16);
  });
  it('zooming never edits the plan', async () => {
    mount();
    await userEvent.click(plus());
    await userEvent.click(minus());
    expect(changes).toHaveLength(0);
  });
  it('the displayed percentage and the stage transform agree', async () => {
    mount();
    await userEvent.click(plus());
    const k = Number(/scale\((.+)\)/.exec(document.querySelector<HTMLElement>('div.cursor-crosshair > div')!.style.transform)![1]);
    expect(Math.round(k * 100)).toBe(percent());
  });
  it('plotting a vertex still lands correctly after zooming (coordinates follow the zoom)', async () => {
    const { container } = mount();
    await userEvent.click(plus());
    await userEvent.click(plus());
    const s = stage(container);
    down(s, ...at(100, 100));
    move(s, ...at(120, 140));
    up(s);
    expect(latest.plot[0]).toEqual({ x: expect.closeTo(120, 2), y: expect.closeTo(140, 2) });
  });
  it('re-fits when a different plan image is supplied', () => {
    const { rerender } = render(<PlanEditor imageSrc="a" imageWidth={1000} imageHeight={800} geometry={plain()} methodology={methodology} onChangeGeometry={vi.fn()} />);
    const first = percent();
    setClient(300, 300);
    rerender(<PlanEditor imageSrc="b" imageWidth={1000} imageHeight={800} geometry={plain()} methodology={methodology} onChangeGeometry={vi.fn()} />);
    expect(percent()).toBeLessThan(first);
  });
  // BUG (minor a11y): PlanEditor.tsx:~1653 the zoom buttons are named only "+" and "-", which screen readers
  // announce as "plus"/"minus" with no context. Fix: aria-label="Zoom in" / "Zoom out".
  it.fails('zoom buttons have descriptive accessible names', () => {
    mount();
    expect(screen.getByRole('button', { name: /zoom in/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /zoom out/i })).toBeInTheDocument();
  });
});

describe('orientation field with unusual values', () => {
  const field = () => screen.getByRole('spinbutton') as HTMLInputElement;
  it.each([
    ['0', 0], ['360', 0], ['-10', 350], ['725', 5], ['90.5', 90.5], ['359.99', 360], ['1e2', 100],
  ])('typing %s shows a normalised rotation of %s', (typed, shown) => {
    mount(plain({ upBearing: 124 }));
    fireEvent.change(field(), { target: { value: typed } });
    expect(Number(field().value)).toBe(shown);
  });
  it('clearing the field means 0 (North at the bottom), not NaN', () => {
    mount(plain({ upBearing: 124 }));
    fireEvent.change(field(), { target: { value: '' } });
    expect(latest.upBearing).toBe(180);
    expect(Number.isNaN(latest.upBearing)).toBe(false);
  });
  it('the number field never emits a non-finite bearing', () => {
    mount(plain({ upBearing: 124 }));
    for (const v of ['1e999', '-1e999', 'abc', '.', '-']) fireEvent.change(field(), { target: { value: v } });
    for (const g of changes) expect(Number.isFinite(g.upBearing)).toBe(true);
  });
  it.each([
    [0], [90], [179.5], [359],
  ])('±1° buttons keep the bearing in [0, 360) from rotation %s', async (rot) => {
    mount(plain({ upBearing: (180 - rot + 360) % 360 }));
    await userEvent.click(screen.getByRole('button', { name: '+1°' }));
    expect(latest.upBearing).toBeGreaterThanOrEqual(0);
    expect(latest.upBearing!).toBeLessThan(360);
    await userEvent.click(screen.getByRole('button', { name: '-1°' }));
    await userEvent.click(screen.getByRole('button', { name: '-1°' }));
    expect(latest.upBearing).toBeGreaterThanOrEqual(0);
    expect(latest.upBearing!).toBeLessThan(360);
  });
  it('rotating wraps through 0/360: 359° + 1° = 0°', async () => {
    mount(plain({ upBearing: 181 })); // rotation 359
    await userEvent.click(screen.getByRole('button', { name: '+1°' }));
    expect(Number(field().value)).toBe(0);
  });
  it('rotating wraps the other way: 0° - 1° = 359°', async () => {
    mount(plain({ upBearing: 180 }));
    await userEvent.click(screen.getByRole('button', { name: '-1°' }));
    expect(Number(field().value)).toBe(359);
  });
  it.each([
    [0, '0°'], [180, '180°'], [359, '359°'], [56, '56°'],
  ])('customer compass %s° offers "Apply Center Compass" when orientation is not set', (deg, label) => {
    mount(plain(), { customerCompassCenterDeg: deg });
    expect(screen.getByRole('button', { name: new RegExp(`Apply Center Compass \\(${label}\\)`) })).toBeInTheDocument();
  });
  it('0° compass is a real reading: it offers the compass button, not the generic one', () => {
    mount(plain(), { customerCompassCenterDeg: 0 });
    expect(screen.queryByRole('button', { name: /Set 0° North/ })).toBeNull();
  });
  it('applying a 0° compass sets North to the bottom-rotated-0 bearing 180', async () => {
    mount(plain(), { customerCompassCenterDeg: 0 });
    await userEvent.click(screen.getByRole('button', { name: /Apply Center Compass/ }));
    expect(latest.upBearing).toBe(180);
  });
  it('once orientation is set the "Not Set" warning is gone', () => {
    mount(plain({ upBearing: 90 }));
    expect(screen.queryByText('Not Set')).toBeNull();
    expect(screen.getByText('North rotation:')).toBeInTheDocument();
  });
  it('changing the bearing keeps the plot untouched', async () => {
    mount(plain({ upBearing: 90 }));
    await userEvent.click(screen.getByRole('button', { name: '+1°' }));
    expect(latest.plot).toEqual(plain().plot);
  });
  // BUG (minor a11y): PlanEditor.tsx:~880 the rotation <input type="number"> has no label / aria-label, so it is
  // announced as just "spin button". Fix: aria-label="North rotation (degrees)".
  it.fails('the rotation field has an accessible name', () => {
    mount(plain({ upBearing: 90 }));
    expect(screen.getByRole('spinbutton', { name: /rotation/i })).toBeInTheDocument();
  });
});

describe('plot editing edges', () => {
  it('with only three corners there is no delete button, even when one is selected', () => {
    const { container } = mount(plain({ plot: [{ x: 100, y: 100 }, { x: 700, y: 100 }, { x: 400, y: 700 }], centre: { x: 400, y: 300 } }));
    const s = stage(container);
    down(s, ...at(100, 100));
    up(s);
    expect(screen.queryByRole('button', { name: /^Delete$/ })).toBeNull();
    expect(latest.plot).toHaveLength(3);
  });
  it('selecting a corner of a four-corner plot says which one and offers Delete', () => {
    const { container } = mount(plain({ plot: [...square(100, 100, 300), { x: 250, y: 50 }] }));
    const s = stage(container);
    down(s, ...at(250, 50));
    up(s);
    expect(screen.getByText(/Vertex #\d selected/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Delete/ })).toBeInTheDocument();
  });
  it('deleting a corner clears the selection (no stale "Vertex selected" panel)', async () => {
    const { container } = mount(plain({ plot: [...square(100, 100, 300), { x: 250, y: 50 }] }));
    const s = stage(container);
    down(s, ...at(250, 50));
    up(s);
    await userEvent.click(screen.getByRole('button', { name: /Delete/ }));
    expect(screen.queryByText(/Vertex #\d selected/)).toBeNull();
  });
  it('the delete panel, like the zoom panel, does not drop a stray vertex when pressed', async () => {
    const { container } = mount(plain({ plot: [...square(100, 100, 300), { x: 250, y: 50 }] }));
    const s = stage(container);
    down(s, ...at(250, 50));
    up(s);
    const before = latest.plot.length;
    fireEvent.pointerDown(screen.getByRole('button', { name: /Delete/ }), { button: 0, pointerId: 1, clientX: 5, clientY: 5 });
    expect(latest.plot.length).toBeLessThanOrEqual(before);
  });
  it('pressing the zoom buttons is not a click on the plan', () => {
    mount();
    fireEvent.pointerDown(plus(), { button: 0, pointerId: 1, clientX: 50, clientY: 50 });
    expect(changes).toHaveLength(0);
  });
  it('a move without a button down changes nothing', () => {
    const { container } = mount();
    move(stage(container), 300, 300);
    expect(changes).toHaveLength(0);
  });
  it('a pointer-up without a prior down is harmless', () => {
    const { container } = mount();
    up(stage(container));
    expect(changes).toHaveLength(0);
  });
  it('the centre does not follow a dragged corner once a manual centre was placed', () => {
    const { container } = mount(plain({ centreMode: 'builtup_centroid', centre: { x: 333, y: 444 } }));
    const s = stage(container);
    down(s, ...at(700, 700));
    move(s, ...at(720, 720));
    up(s);
    expect(latest.centre).toEqual({ x: 333, y: 444 });
  });
  it('re-centre button does nothing for a degenerate plot (fewer than 3 corners)', async () => {
    mount(plain({ plot: [{ x: 1, y: 1 }, { x: 2, y: 2 }], centre: { x: 9, y: 9 }, centreMode: 'builtup_centroid' }));
    await userEvent.click(screen.getByRole('button', { name: 'Centroid' }));
    expect(latest.centre).toEqual({ x: 9, y: 9 });
  });
  it('an empty plot renders without throwing', () => {
    const { container } = mount(plain({ plot: [], centre: { x: 500, y: 400 } }));
    expect(container.querySelector('svg')).not.toBeNull();
  });
  it('a plot far outside the image still renders', () => {
    const { container } = mount(plain({ plot: square(-5000, -5000, 100000), centre: { x: 0, y: 0 } }));
    expect(container.querySelector('svg')).not.toBeNull();
  });
  it('a one-corner-per-pixel degenerate plot (all points equal) does not crash', () => {
    const p = { x: 10, y: 10 };
    const { container } = mount(plain({ plot: [p, p, p, p], centre: p }));
    expect(container.querySelector('svg')).not.toBeNull();
  });
});

describe('toolbar, candidates and layers', () => {
  it('only the plot tool is offered', () => {
    mount();
    for (const name of [/Scale/, /Entrance/, /Rooms/, /Items/, /Export/]) expect(screen.queryByRole('button', { name })).toBeNull();
  });
  it('the polygon hint is shown in the status strip', () => {
    mount();
    expect(screen.getByText(/Drag vertices · Click edge to add · Drag background to pan/)).toBeInTheDocument();
  });
  it('a single candidate is not worth a picker; two or more are', () => {
    const c = (n: number) => ({ corners: square(n, n, 100), area: 1, rectangularity: 1, score: 1 });
    const { unmount } = mount(plain(), { cornerCandidates: [c(0)] });
    expect(screen.queryByText('Boundary:')).toBeNull();
    unmount();
    mount(plain(), { cornerCandidates: [c(0), c(1), c(2)] });
    expect(screen.getAllByRole('button', { name: /^Opt \d$/ })).toHaveLength(3);
  });
  it('an empty candidate list shows no picker', () => {
    mount(plain(), { cornerCandidates: [] });
    expect(screen.queryByText('Boundary:')).toBeNull();
  });
  it('candidates are hidden while the plot has fewer than three corners', () => {
    const c = (n: number) => ({ corners: square(n, n, 100), area: 1, rectangularity: 1, score: 1 });
    mount(plain({ plot: [{ x: 1, y: 1 }, { x: 2, y: 2 }] }), { cornerCandidates: [c(0), c(1)] });
    expect(screen.queryByText('Boundary:')).toBeNull();
  });
  it('the Next/Back controls appear only when a handler is supplied', () => {
    const { unmount } = mount();
    expect(screen.queryByRole('button', { name: /Next/ })).toBeNull();
    unmount();
    mount(plain(), { onNext: vi.fn() });
    expect(screen.getByRole('button', { name: /Next: Satellite/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Back/ })).toBeNull();
  });
  it('Back shows up only together with Next', () => {
    mount(plain(), { onNext: vi.fn(), onBack: vi.fn() });
    expect(screen.getAllByRole('button', { name: /Back/ }).length).toBeGreaterThan(0);
  });
  it('the layer pills toggle the chakra on and off without editing the plan', async () => {
    mount(plain({ upBearing: 90 }));
    const pill = screen.getByRole('button', { name: 'Shakti Chakra' });
    await userEvent.click(pill);
    await userEvent.click(pill);
    await userEvent.click(screen.getByRole('button', { name: 'Centre Point' }));
    expect(changes).toHaveLength(0);
  });
  // BUG (minor a11y): PlanEditor.tsx:~993 layer pills show on/off only through colour; they have no aria-pressed.
  // Fix: add aria-pressed={activeLayers.has(layer.id)}.
  it.fails('layer pills expose their on/off state', () => {
    mount();
    expect(screen.getByRole('button', { name: 'Shakti Chakra' })).toHaveAttribute('aria-pressed');
  });
  it('shows the entrance pada chip only when an entrance is marked', () => {
    const { unmount } = mount(plain({ upBearing: 90, entrances: [] }));
    expect(screen.queryByText('Entrance pada:')).toBeNull();
    unmount();
    mount({ ...reference });
    // the reference plan may or may not mark an entrance; the chip count must match the label presence
    const chip = screen.queryByText('Entrance pada:');
    if (chip) expect(chip.parentElement!.querySelectorAll('span').length).toBeGreaterThan(1);
  });
  it('the location field is shown in the toolbar and wired to its save handler', async () => {
    const onSaveLocation = vi.fn(async () => null);
    mount(plain(), { lat: null, lng: null, onSaveLocation });
    await userEvent.click(screen.getByRole('button', { name: 'Add location' }));
    await userEvent.type(screen.getByRole('textbox', { name: 'Property location' }), '1, 2{Enter}');
    expect(onSaveLocation).toHaveBeenCalledWith('1, 2');
  });
  it('without a save handler a known location is shown but not editable', () => {
    mount(plain(), { lat: 1.5, lng: 2.5 });
    expect(screen.getByText('Lat 1.500000, Long 2.500000')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /location/i })).toBeNull();
  });
  it('a location error does not touch the geometry', async () => {
    mount(plain(), { onSaveLocation: async () => 'nope' });
    await userEvent.click(screen.getByRole('button', { name: 'Add location' }));
    await userEvent.type(screen.getByRole('textbox', { name: 'Property location' }), 'x{Enter}');
    expect(await screen.findByRole('alert')).toHaveTextContent('nope');
    expect(changes).toHaveLength(0);
  });
});

describe('Auto Centroid edge cases', () => {
  const data = { centroid: { x: 500, y: 400 }, coordinate_system: { image_width: 1000, image_height: 800 }, boundary: [[100, 100], [900, 100], [900, 700], [100, 700], [100, 100]] };
  const auto = () => screen.getByRole('button', { name: /Auto Centroid|Detecting…/ });
  it('shows "Detecting…" and is disabled while the request is in flight', async () => {
    let resolve!: (v: unknown) => void;
    mockCentroid.mockReturnValue(new Promise((r) => (resolve = r)));
    mount();
    await userEvent.click(auto());
    expect(auto()).toHaveTextContent('Detecting…');
    expect(auto()).toBeDisabled();
    resolve(data);
    await waitFor(() => expect(auto()).toHaveTextContent('Auto Centroid'));
    expect(auto()).toBeEnabled();
  });
  it('a double click asks the service only once', async () => {
    mockCentroid.mockReturnValue(new Promise(() => undefined));
    mount();
    await userEvent.dblClick(auto());
    expect(mockCentroid).toHaveBeenCalledTimes(1);
  });
  it('a failure re-enables the button so it can be retried', async () => {
    mockCentroid.mockRejectedValueOnce(new Error('timeout')).mockResolvedValueOnce(data);
    mount();
    await userEvent.click(auto());
    await waitFor(() => expect(window.alert).toHaveBeenCalledWith('Auto Centroid failed: timeout'));
    expect(auto()).toBeEnabled();
    await userEvent.click(auto());
    await waitFor(() => expect(latest.plot).toHaveLength(4));
  });
  it('a failed detection leaves the plan exactly as it was', async () => {
    mockCentroid.mockRejectedValue(new Error('x'));
    mount();
    await userEvent.click(auto());
    await waitFor(() => expect(window.alert).toHaveBeenCalled());
    expect(changes).toHaveLength(0);
  });
  it('detection is asked about the plan image that is on screen', async () => {
    mockCentroid.mockResolvedValue(data);
    mount(plain(), { imageSrc: 'data:image/png;base64,ZZZ' });
    await userEvent.click(auto());
    expect(mockCentroid).toHaveBeenCalledWith('data:image/png;base64,ZZZ');
  });
  // BUG: PlanEditor.tsx:~175 handleAutoCentre applies the result to the `geometry` captured when the button was
  // clicked, so anything the reviewer changes while the service is thinking (e.g. the orientation) is silently
  // overwritten when the answer arrives. Fix: apply the centroid to the latest geometry (keep it in a ref).
  it.fails('an orientation change made while detection is running survives the answer', async () => {
    let resolve!: (v: unknown) => void;
    mockCentroid.mockReturnValue(new Promise((r) => (resolve = r)));
    mount(plain({ upBearing: 124 }));
    await userEvent.click(auto());
    await userEvent.click(screen.getByRole('button', { name: '+1°' }));
    expect(latest.upBearing).toBe(123);
    resolve(data);
    await waitFor(() => expect(latest.plot).toHaveLength(4));
    expect(latest.upBearing).toBe(123);
  });
});
