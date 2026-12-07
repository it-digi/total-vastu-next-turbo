// @vitest-environment jsdom
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { methodology, geometry as reference } from '../../test-utils/report-fixtures';
import type { Geometry } from '../../lib/vastu-engine';

const mockCentroid = vi.fn();
const mockOverlay = vi.fn();
vi.mock('../../lib/centroid/client', () => ({ detectCentroid: (...a: unknown[]) => mockCentroid(...a) }));
vi.mock('../../lib/upload/composite-overlay', () => ({ generateCompositeOverlay: (...a: unknown[]) => mockOverlay(...a) }));

import { PlanEditor } from '../editor/PlanEditor';

const square = (x: number, y: number, s = 400) => [{ x, y }, { x: x + s, y }, { x: x + s, y: y + s }, { x, y: y + s }];
const plain = (over: Partial<Geometry> = {}): Geometry => ({
  plot: square(100, 100, 600), centre: { x: 400, y: 400 }, centreMode: 'plot_centroid', ftPerPx: null, upBearing: null, northRef: 'true', declination: null, entrances: [], isPlotConfirmed: false, ...over,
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
const mode = (name: RegExp) => userEvent.click(screen.getByRole('button', { name }));

beforeEach(() => {
  changes.length = 0;
  mockOverlay.mockResolvedValue('data:overlay');
  // a 1000x800 stage at the page origin, so the first fit gives a stable scale/offset
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, value: 1040 });
  Object.defineProperty(HTMLElement.prototype, 'clientHeight', { configurable: true, value: 840 });
  Element.prototype.getBoundingClientRect = () => ({ left: 0, top: 0, right: 1040, bottom: 840, width: 1040, height: 840, x: 0, y: 0, toJSON: () => ({}) });
  Element.prototype.setPointerCapture = vi.fn();
  Element.prototype.releasePointerCapture = vi.fn();
  vi.spyOn(window, 'alert').mockImplementation(() => undefined);
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});
// with a 1040x840 stage the editor fits the 1000x800 plan at scale 1, offset (20, 20): plan (x, y) <-> client (x + 20, y + 20)
const at = (x: number, y: number) => [x + 20, y + 20] as const;

describe('plot polygon', () => {
  it('is the only editor tool offered', () => {
    mount();
    expect(screen.getByRole('button', { name: 'Plot Polygon' })).toBeInTheDocument();
    for (const name of [/Scale Calibrate/, /Set Centre/, /Mark Entrance/, /Mark Rooms/, /Mark Items/]) expect(screen.queryByRole('button', { name })).toBeNull();
  });
  it('dragging a corner moves it, and the centre follows while it is the plot centroid', () => {
    const { container } = mount();
    const s = stage(container);
    down(s, ...at(100, 100));
    move(s, ...at(150, 130));
    up(s);
    expect(latest.plot[0]).toEqual({ x: 150, y: 130 });
    expect(latest.centre).not.toEqual({ x: 400, y: 400 });
  });
  it('a manually placed centre stays put when a corner moves', () => {
    const { container } = mount(plain({ centreMode: 'builtup_centroid' }));
    const s = stage(container);
    down(s, ...at(100, 100));
    move(s, ...at(150, 130));
    up(s);
    expect(latest.centre).toEqual({ x: 400, y: 400 });
  });
  it('dragging the centre marker moves the centre', () => {
    const { container } = mount();
    const s = stage(container);
    down(s, ...at(400, 400));
    move(s, ...at(420, 410));
    up(s);
    expect(latest.centre).toEqual({ x: 420, y: 410 });
    expect(latest.centreMode).toBe('builtup_centroid');
  });
  it('empty space pans the view, as does alt-click or the middle button', () => {
    const { container } = mount();
    const s = stage(container);
    down(s, 5, 5);
    move(s, 40, 60);
    up(s);
    down(s, 300, 300, { altKey: true });
    move(s, 320, 310);
    up(s);
    down(s, 300, 300, { button: 1 });
    move(s, 310, 310);
    up(s);
    expect(changes).toHaveLength(0); // panning never edits the plan
  });
  it('a selected corner can be deleted while more than three remain', async () => {
    const { container } = mount(plain({ plot: [...square(100, 100, 300), { x: 250, y: 50 }], isPlotConfirmed: true }));
    const s = stage(container);
    down(s, ...at(250, 50));
    up(s);
    await userEvent.click(await screen.findByRole('button', { name: /Delete/i }));
    expect(latest.plot).toHaveLength(4);
  });
  it('confirming the boundary is one click; a candidate outline can be picked', async () => {
    const onSelectCandidate = vi.fn();
    mount(plain(), { cornerCandidates: [{ corners: square(0, 0, 100), area: 1, rectangularity: 1, score: 1, label: 'A' }, { corners: square(5, 5, 100), area: 1, rectangularity: 1, score: 1 }], onSelectCandidate });
    await userEvent.click(screen.getByRole('button', { name: 'Opt 2' }));
    expect(onSelectCandidate).toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: /Confirm Plot Boundary/ }));
    expect(latest.isPlotConfirmed).toBe(true);
    expect(screen.getByText(/Boundary Confirmed/)).toBeInTheDocument();
  });
  it('a candidate picked without a handler replaces the plot directly', async () => {
    mount(plain(), { cornerCandidates: [{ corners: square(0, 0, 100), area: 1, rectangularity: 1, score: 1 }, { corners: square(5, 5, 100), area: 1, rectangularity: 1, score: 1 }] });
    await userEvent.click(screen.getByRole('button', { name: 'Opt 1' }));
    expect(latest.plot[0]).toEqual({ x: 0, y: 0 });
  });
});

describe('orientation controls: North rotation, 0 = North at the bottom, clockwise', () => {
  it('shows "Not Set" with the customer compass shortcut (56° -> up-bearing 124)', async () => {
    mount(plain(), { customerCompassCenterDeg: 56 });
    expect(screen.getByText('Not Set')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /Apply Center Compass \(56°\)/ }));
    expect(latest.upBearing).toBe(124);
  });
  it('without a customer reading, North can be put at the bottom', async () => {
    mount();
    await userEvent.click(screen.getByRole('button', { name: /Set 0° North \(Bottom\)/ }));
    expect(latest.upBearing).toBe(180);
  });
  it('the number field, the ±1° buttons and the shortcuts all work on the same scale', async () => {
    mount(plain({ upBearing: 124 }), { customerCompassCenterDeg: 56 });
    const field = screen.getByRole('spinbutton');
    expect(field).toHaveValue(56);
    await userEvent.click(screen.getByRole('button', { name: '+1°' }));
    expect(latest.upBearing).toBe(123);
    await userEvent.click(screen.getByRole('button', { name: '-1°' }));
    expect(latest.upBearing).toBe(124);
    fireEvent.change(field, { target: { value: '725' } });
    expect(latest.upBearing).toBe(175);
    fireEvent.change(field, { target: { value: '' } });
    expect(latest.upBearing).toBe(180);
    await userEvent.click(screen.getByRole('button', { name: /Center \(56°\)/ }));
    expect(latest.upBearing).toBe(124);
    await userEvent.click(screen.getByRole('button', { name: /0° North \(Bottom\)/ }));
    expect(latest.upBearing).toBe(180);
  });
});

// tool is commented out in PlanEditor: re-enable with it
describe.skip('scale calibration', () => {
  it('two points and a known length give feet per pixel', async () => {
    const { container } = mount();
    await mode(/Scale Calibrate/);
    down(stage(container), ...at(100, 100));
    down(stage(container), ...at(500, 100));
    const box = await screen.findByDisplayValue(`37'-6"`);
    await userEvent.clear(box);
    await userEvent.type(box, `40'`);
    await userEvent.click(screen.getByRole('button', { name: 'Apply Scale' }));
    expect(latest.ftPerPx).toBeCloseTo(40 / 400, 4);
    expect(screen.queryByRole('button', { name: 'Apply Scale' })).toBeNull();
  });
  it('a length that cannot be read keeps the dialog open and says why', async () => {
    const { container } = mount();
    await mode(/Scale Calibrate/);
    down(stage(container), ...at(100, 100));
    down(stage(container), ...at(500, 100));
    const box = await screen.findByDisplayValue(`37'-6"`);
    await userEvent.clear(box);
    await userEvent.type(box, 'nonsense');
    await userEvent.click(screen.getByRole('button', { name: 'Apply Scale' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Enter the length between the two points');
    expect(latest.ftPerPx).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('alert')).toBeNull();
  });
  it('two points that are practically the same spot are refused', async () => {
    const { container } = mount();
    await mode(/Scale Calibrate/);
    down(stage(container), ...at(100, 100));
    down(stage(container), ...at(102, 101));
    await screen.findByDisplayValue(`37'-6"`);
    await userEvent.click(screen.getByRole('button', { name: 'Apply Scale' }));
    expect(screen.getByRole('alert')).toHaveTextContent('too close together');
    expect(latest.ftPerPx).toBeNull();
  });
  it('the modal can be cancelled', async () => {
    const { container } = mount();
    await mode(/Scale Calibrate/);
    down(stage(container), ...at(100, 100));
    down(stage(container), ...at(300, 100));
    await userEvent.click(await screen.findByRole('button', { name: /Cancel/i }));
    expect(screen.queryByDisplayValue(`37'-6"`)).toBeNull();
  });
});

// tool is commented out in PlanEditor: re-enable with it
describe.skip('entrance, centre and rooms', () => {
  it('Mark Entrance adds an entrance where you click', async () => {
    const { container } = mount();
    await mode(/Mark Entrance/);
    down(stage(container), ...at(300, 700));
    expect(latest.entrances).toEqual([{ x: 300, y: 700 }]);
  });
  it('Set Centre places the centre and drags it', async () => {
    const { container } = mount();
    await mode(/Set Centre/);
    down(stage(container), ...at(350, 380));
    move(stage(container), ...at(360, 390));
    up(stage(container));
    expect(latest.centre).toEqual({ x: 360, y: 390 });
  });
  it('rooms: add by type, preload the standard set, drag a room corner, delete', async () => {
    const { container } = mount();
    await mode(/Mark Rooms/);
    await userEvent.click(screen.getByRole('button', { name: /Preset Standard Rooms/ }));
    const preset = latest.rooms!.length;
    expect(preset).toBeGreaterThanOrEqual(4);
    const corner = latest.rooms![0]!.polygon[0]!;
    const s = stage(container);
    down(s, ...at(corner.x, corner.y));
    move(s, ...at(corner.x + 10, corner.y + 10));
    up(s);
    expect(latest.rooms![0]!.polygon[0]).toEqual({ x: corner.x + 10, y: corner.y + 10 });
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Study' } });
    await userEvent.click(screen.getByRole('button', { name: /Add Room Box/ }));
    expect(latest.rooms!.length).toBe(preset + 1);
    await userEvent.click(screen.getAllByTitle('Delete Room')[0]!);
    expect(latest.rooms!.length).toBe(preset);
  });
  it('changing the room type updates the suggested label', async () => {
    mount();
    await mode(/Mark Rooms/);
    const select = screen.getAllByRole('combobox')[0]!;
    fireEvent.change(select, { target: { value: select.querySelectorAll('option')[2]!.getAttribute('value') } });
    fireEvent.change(select, { target: { value: 'kitchen' } });
  });
});

// tool is commented out in PlanEditor: re-enable with it
describe.skip('items (report v2)', () => {
  const addVia = async (kind: 'point' | 'line' | 'area') => {
    const radios = screen.getAllByRole('button').filter((b) => new RegExp(kind, 'i').test(b.textContent ?? ''));
    if (radios[0]) await userEvent.click(radios[0]);
  };
  it('places point, line and area items, drags them and removes them', async () => {
    const { container } = mount();
    await mode(/Items/);
    const s = stage(container);
    await addVia('point');
    down(s, ...at(300, 300));
    expect(latest.items).toHaveLength(1);
    const id = latest.items![0]!.id;
    down(s, ...at(300, 300)); // select + drag the same marker
    move(s, ...at(320, 330));
    up(s);
    expect(latest.items!.find((i) => i.id === id)!.geometry).toMatchObject({ type: 'point', point: { x: 320, y: 330 } });

    await addVia('line');
    down(s, ...at(500, 500));
    down(s, ...at(600, 500));
    expect(latest.items!.some((i) => i.geometry.type === 'line')).toBe(true);
    const line = latest.items!.find((i) => i.geometry.type === 'line')!;
    if (line.geometry.type === 'line') {
      down(s, ...at(line.geometry.start.x, line.geometry.start.y));
      move(s, ...at(510, 520));
      up(s);
      down(s, ...at(line.geometry.end.x, line.geometry.end.y));
      move(s, ...at(610, 520));
      up(s);
    }

    await addVia('area');
    down(s, ...at(200, 600));
    const area = latest.items!.find((i) => i.geometry.type === 'area');
    if (area && area.geometry.type === 'area') {
      const v = area.geometry.polygon[0]!;
      down(s, ...at(v.x, v.y));
      move(s, ...at(v.x + 5, v.y + 5));
      up(s);
    }
    expect(latest.items!.length).toBeGreaterThanOrEqual(3);
  });
  it('selecting an item opens its inspector; colours can be set and the item deleted', async () => {
    const withItem = plain({ items: [{ id: 'i1', itemType: 'kitchen', badge: 'K', label: 'Kitchen (K)', geometry: { type: 'point', point: { x: 300, y: 300 } }, colors: {} }] as never });
    mount(withItem);
    await mode(/Items/);
    await userEvent.click(screen.getByRole('button', { name: /Kitchen \(K\)/ }));
    const inspector = await screen.findAllByRole('combobox');
    expect(inspector.length).toBeGreaterThan(0);
    const colourSelect = inspector[inspector.length - 1]!;
    fireEvent.change(colourSelect, { target: { value: colourSelect.querySelectorAll('option')[1]!.getAttribute('value') } });
    expect(latest.items![0]!.colors).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: /Delete Item/ }));
    expect(latest.items).toHaveLength(0); // and pressing the inspector did not drop a stray marker on the plan underneath
  });
  it('choosing the item type', async () => {
    mount();
    await mode(/Items/);
    const select = screen.getAllByRole('combobox')[0]!;
    fireEvent.change(select, { target: { value: select.querySelectorAll('option')[3]!.getAttribute('value') } });
  });
});

describe('layers, zoom and the AI centre', () => {
  it('layers toggle and zoom buttons respond', async () => {
    mount();
    for (const b of screen.getAllByRole('button').filter((x) => /sectors|padas|rings|ticks|labels|rooms/i.test(x.textContent ?? ''))) await userEvent.click(b);
    const zoom = screen.getAllByRole('button').filter((b) => /^[+−-]$|zoom/i.test((b.textContent ?? '') + (b.getAttribute('title') ?? '') + (b.getAttribute('aria-label') ?? '')));
    for (const z of zoom) await userEvent.click(z);
  });
  it('re-centres on the plot centroid', async () => {
    mount(plain({ centre: { x: 1, y: 1 }, centreMode: 'builtup_centroid' }));
    await userEvent.click(screen.getByRole('button', { name: 'Centroid' }));
    expect(latest.centreMode).toBe('plot_centroid');
    expect(latest.centre).toEqual({ x: 400, y: 400 });
  });
  it('the AI centre fills in the plot and warns when the service wants a manual check', async () => {
    mockCentroid.mockResolvedValue({ centroid: { x: 500, y: 400 }, coordinate_system: { image_width: 1000, image_height: 800 }, boundary: [[100, 100], [900, 100], [900, 700], [100, 700], [100, 100]], requires_manual_review: true });
    mount();
    await userEvent.click(screen.getByRole('button', { name: /Auto/i }));
    await waitFor(() => expect(latest.plot).toHaveLength(4));
    expect(window.alert).toHaveBeenCalledWith(expect.stringContaining('manual review'));
  });
  it('a failing AI centre says why', async () => {
    mockCentroid.mockRejectedValue(new Error('down'));
    mount();
    await userEvent.click(screen.getByRole('button', { name: /Auto/i }));
    await waitFor(() => expect(window.alert).toHaveBeenCalledWith('Auto Centroid failed: down'));
    mockCentroid.mockRejectedValue('weird');
    await userEvent.click(screen.getByRole('button', { name: /Auto/i }));
    await waitFor(() => expect(window.alert).toHaveBeenCalledWith('Auto Centroid failed: unknown error'));
  });
  it('exports the plan with the chakra as one PNG; an unloadable plan is reported', async () => {
    let fail = false;
    class FakeImage {
      onload: () => void = () => undefined;
      onerror: () => void = () => undefined;
      crossOrigin = '';
      set src(_v: string) {
        queueMicrotask(() => (fail ? this.onerror() : this.onload()));
      }
    }
    vi.stubGlobal('Image', FakeImage);
    URL.createObjectURL = vi.fn(() => 'blob:x');
    URL.revokeObjectURL = vi.fn();
    vi.spyOn(CanvasRenderingContext2D.prototype, 'drawImage').mockImplementation(() => undefined);
    const toPng = vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL');
    mount(plain({ upBearing: 180 }));
    await userEvent.click(screen.getByRole('button', { name: /Export PNG/ }));
    await waitFor(() => expect(toPng).toHaveBeenCalledWith('image/png')); // the download link is built from this
    fail = true;
    await userEvent.click(screen.getByRole('button', { name: /Export PNG/ }));
    await waitFor(() => expect(window.alert).toHaveBeenCalled());
    vi.unstubAllGlobals();
  });
  it('back and next buttons call through', async () => {
    const onBack = vi.fn();
    const onNext = vi.fn();
    mount(plain(), { onBack, onNext });
    for (const b of screen.getAllByRole('button').filter((x) => /back/i.test(x.textContent ?? ''))) await userEvent.click(b);
    for (const b of screen.getAllByRole('button').filter((x) => /next/i.test(x.textContent ?? ''))) await userEvent.click(b);
    expect(onBack).toHaveBeenCalled();
    expect(onNext).toHaveBeenCalled();
  });
  it('a fully analysed plan renders the overlays without errors', () => {
    const { container } = mount({ ...reference, isPlotConfirmed: true });
    expect(container.querySelector('svg')).not.toBeNull();
    act(() => void 0);
  });
});
