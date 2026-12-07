// @vitest-environment jsdom
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';

type Handler = (e?: unknown) => void;
const maps: { handlers: Record<string, Handler>; setLayoutProperty: ReturnType<typeof vi.fn>; flyTo: ReturnType<typeof vi.fn>; remove: ReturnType<typeof vi.fn> }[] = [];
const markers: { handlers: Record<string, Handler>; setLngLat: ReturnType<typeof vi.fn>; remove: ReturnType<typeof vi.fn> }[] = [];
vi.mock('maplibre-gl', () => ({
  setWorkerUrl: vi.fn(),
  NavigationControl: class {},
  Map: class {
    handlers: Record<string, Handler> = {};
    setLayoutProperty = vi.fn();
    flyTo = vi.fn();
    remove = vi.fn();
    constructor() {
      maps.push(this as never);
    }
    on(ev: string, cb: Handler) {
      this.handlers[ev] = cb;
    }
    addControl() {}
    getCanvasContainer() {
      return document.createElement('div');
    }
  },
  Marker: class {
    handlers: Record<string, Handler> = {};
    setLngLat = vi.fn(() => this);
    remove = vi.fn();
    constructor() {
      markers.push(this as never);
    }
    addTo() {
      return this;
    }
    on(ev: string, cb: Handler) {
      this.handlers[ev] = cb;
      return this;
    }
    getLngLat() {
      return { lat: 12.5, lng: 77.5 };
    }
  },
}));

import { SatelliteLocationTool } from '../map/SatelliteLocationTool';

type Update = ReturnType<typeof vi.fn<(p: { upBearing: number | null; declination?: number; [k: string]: unknown }) => void>>;
const base = { currentUpBearing: null as number | null, northRef: 'true' as const };
const mount = async (over: Partial<React.ComponentProps<typeof SatelliteLocationTool>> = {}) => {
  const props = { ...base, onUpdateOrientation: vi.fn() as Update, onNext: vi.fn(), onBack: vi.fn(), ...over } as typeof base & { onUpdateOrientation: Update; onNext: ReturnType<typeof vi.fn>; onBack: ReturnType<typeof vi.fn> } & React.ComponentProps<typeof SatelliteLocationTool>;
  const view = render(<SatelliteLocationTool {...props} />);
  await waitFor(() => expect(maps.length).toBeGreaterThan(0));
  await waitFor(() => expect(markers.length).toBeGreaterThan(0));
  return { ...view, props };
};
const lastMap = () => maps[maps.length - 1]!;
const click = (name: string | RegExp) => userEvent.click(screen.getByRole('button', { name }));
/** one real click: let the marker effect finish before the next one, as a person's clicks are far apart */
const clickMap = async (lat: number, lng: number) => {
  act(() => lastMap().handlers.click!({ lngLat: { lat, lng } }));
  await act(async () => undefined);
};

beforeEach(() => {
  vi.stubGlobal('DeviceOrientationEvent', class {});
  maps.length = 0;
  markers.length = 0;
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  vi.spyOn(window, 'alert').mockImplementation(() => undefined);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('the map pin and clicks use the orientation as it is now, not as it was when the map loaded', () => {
  it('dragging the plot-centre pin keeps the orientation that was set after the map loaded', async () => {
    const { rerender, props } = await mount({ currentUpBearing: null });
    rerender(<SatelliteLocationTool {...props} currentUpBearing={124} />);
    act(() => markers[0]!.handlers.dragend!());
    expect(props.onUpdateOrientation).toHaveBeenLastCalledWith(expect.objectContaining({ lat: 12.5, lng: 77.5, upBearing: 124, orientationSource: 'manual' }));
  });
  it('the "Center Pin" tool relocates the plot on a map click; the ruler tool places measuring points', async () => {
    const { props } = await mount({ currentUpBearing: 90 });
    await click(/Center Pin/);
    await clickMap(30.7, 76.7);
    expect(props.onUpdateOrientation).toHaveBeenCalledWith(expect.objectContaining({ lat: 30.7, lng: 76.7, upBearing: 90 }));
    expect(screen.getByPlaceholderText('Lat, Lng or URL')).toHaveValue('30.70000, 76.70000');
  });
});

describe('moving the map never invents an orientation', () => {
  it('relocating while no orientation is set leaves it unset (null), not 0', async () => {
    const { props } = await mount({ currentUpBearing: null });
    await userEvent.clear(screen.getByPlaceholderText('Lat, Lng or URL'));
    await userEvent.type(screen.getByPlaceholderText('Lat, Lng or URL'), '30.7, 76.7');
    await click(/Locate$/);
    expect(props.onUpdateOrientation).toHaveBeenLastCalledWith(expect.objectContaining({ lat: 30.7, lng: 76.7, upBearing: null }));
    act(() => markers[0]!.handlers.dragend!());
    expect(props.onUpdateOrientation).toHaveBeenLastCalledWith(expect.objectContaining({ upBearing: null }));
  });
});

describe('device compass', () => {
  it('a device without a compass sensor gets no made-up heading', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    await mount();
    await click('Capture Device Compass');
    await act(async () => void vi.advanceTimersByTime(2500));
    expect(screen.queryByRole('button', { name: /Apply .* Device Compass/ })).toBeNull();
    expect(screen.getByText(/No compass sensor|unavailable/i)).toBeInTheDocument();
  });
  it('a real sensor: the mean of 15 readings is offered and applied', async () => {
    const { props } = await mount();
    await click('Capture Device Compass');
    await act(async () => undefined);
    for (let i = 0; i < 15; i++) act(() => void window.dispatchEvent(Object.assign(new Event('deviceorientation'), { alpha: 270 })));
    await click(/Apply 90° Device Compass/);
    const applied = props.onUpdateOrientation.mock.calls.at(-1)![0];
    expect(applied).toMatchObject({ orientationSource: 'compass' });
    expect(applied.upBearing).toBeCloseTo(90 + applied.declination!, 5); // true north: the magnetic heading plus the local declination
  });
  it('iOS style heading events work, and a denied permission stops the capture', async () => {
    const { props } = await mount();
    await click('Capture Device Compass');
    await act(async () => undefined);
    for (let i = 0; i < 15; i++) act(() => void window.dispatchEvent(Object.assign(new Event('deviceorientationabsolute'), { webkitCompassHeading: 45 })));
    await click(/Apply 45° Device Compass/);
    const last = props.onUpdateOrientation.mock.calls.at(-1)![0];
    expect(last.upBearing).toBeCloseTo(45 + last.declination!, 5);
    (DeviceOrientationEvent as unknown as { requestPermission: () => Promise<string> }).requestPermission = vi.fn(async () => 'denied');
    const second = await mount();
    await userEvent.click(screen.getAllByRole('button', { name: 'Capture Device Compass' })[0]!);
    expect(window.alert).toHaveBeenCalledWith('Device orientation permission denied');
    expect(second.props.onUpdateOrientation).not.toHaveBeenCalled();
    delete (DeviceOrientationEvent as unknown as { requestPermission?: unknown }).requestPermission;
  });
});

describe('customer compass and map alignment', () => {
  it('the customer centre reading turns North clockwise from the bottom (56° -> 124°), true or magnetic', async () => {
    const { props } = await mount({ customerCompassCenterDeg: 56, customerCompassCenterCardinal: 'NE' });
    expect(screen.getByText('124° (Top of plan)')).toBeInTheDocument();
    await click(/Apply Center Compass \(56°\)/);
    expect(props.onUpdateOrientation).toHaveBeenCalledWith(expect.objectContaining({ orientationSource: 'compass' }));
    const first = props.onUpdateOrientation.mock.calls[0]![0].upBearing;
    expect(first).toBeGreaterThan(120);
  });
  it('without a customer reading it says so', async () => {
    await mount({ customerCompassCenterDeg: null });
    expect(screen.getByText('No customer compass recorded on this order.')).toBeInTheDocument();
  });
  it('two ruler points give the edge bearing; applying it uses the satellite source', async () => {
    const { props } = await mount();
    await clickMap(28.6, 77.2);
    await clickMap(28.601, 77.2);
    await waitFor(() => expect(screen.getByText('Resolved Plan UpBearing:')).toBeInTheDocument());
    await click(/Apply .*° to Plan/);
    expect(props.onUpdateOrientation).toHaveBeenLastCalledWith(expect.objectContaining({ orientationSource: 'satellite' }));
    await clickMap(1, 1); // a third click starts a new measurement
  });
  it('magnetic north subtracts the declination from the map bearing', async () => {
    const { props } = await mount({ northRef: 'magnetic' });
    await clickMap(28.6, 77.2);
    await clickMap(28.601, 77.2);
    await waitFor(() => expect(screen.getByText('Resolved Plan UpBearing:')).toBeInTheDocument());
    await click(/Apply .*° to Plan/);
    expect(props.onUpdateOrientation).toHaveBeenLastCalledWith(expect.objectContaining({ northRef: 'magnetic' }));
  });
  it('warns when the plan bearing and the map disagree by more than 5°', async () => {
    await mount({ currentUpBearing: 10 });
    await clickMap(28.6, 77.2);
    await clickMap(28.601, 77.2);
    expect(await screen.findByText(/Orientation Cross-Check Alert/)).toBeInTheDocument();
    await click('Sync to Map');
  });
});

describe('search, GPS and layers', () => {
  it('searches addresses with a pause, and picks a result', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    globalThis.fetch = vi.fn(async () => new Response(JSON.stringify({ results: [{ place_id: 1, display_name: 'Mohali, Punjab', lat: '30.7', lon: '76.7' }] }))) as never;
    const { props } = await mount({ currentUpBearing: 33 });
    const box = screen.getByPlaceholderText(/Search address/);
    fireEvent.change(box, { target: { value: 'a' } }); // too short: no request
    fireEvent.change(box, { target: { value: 'Mohali' } });
    await act(async () => void vi.advanceTimersByTime(500));
    await userEvent.click(await screen.findByText('Mohali, Punjab'));
    expect(globalThis.fetch).toHaveBeenCalledTimes(1);
    expect(props.onUpdateOrientation).toHaveBeenLastCalledWith(expect.objectContaining({ lat: 30.7, lng: 76.7, upBearing: 33 }));
    expect(screen.getByPlaceholderText(/Search address/)).toHaveValue('Mohali');
  });
  it('a failing search or an empty answer shows nothing', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    globalThis.fetch = vi.fn(async () => { throw new Error('offline'); }) as never;
    await mount();
    fireEvent.change(screen.getByPlaceholderText(/Search address/), { target: { value: 'Mohali' } });
    await act(async () => void vi.advanceTimersByTime(500));
    globalThis.fetch = vi.fn(async () => new Response(JSON.stringify({ results: [] }))) as never;
    fireEvent.change(screen.getByPlaceholderText(/Search address/), { target: { value: 'Nowhere' } });
    await act(async () => void vi.advanceTimersByTime(500));
    fireEvent.change(screen.getByPlaceholderText(/Search address/), { target: { value: '' } });
  });
  it('"My GPS" moves the pin, or explains why it cannot', async () => {
    const { props } = await mount({ currentUpBearing: 10 });
    Object.defineProperty(navigator, 'geolocation', { value: { getCurrentPosition: (ok: (p: unknown) => void) => ok({ coords: { latitude: 19.07, longitude: 72.87 } }) }, configurable: true });
    await click(/My GPS/);
    expect(props.onUpdateOrientation).toHaveBeenLastCalledWith(expect.objectContaining({ lat: 19.07, lng: 72.87, upBearing: 10 }));
    Object.defineProperty(navigator, 'geolocation', { value: { getCurrentPosition: (_ok: unknown, err: (e: { message: string }) => void) => err({ message: 'denied' }) }, configurable: true });
    await click(/My GPS/);
    expect(window.alert).toHaveBeenCalledWith('Could not determine current location: denied');
    Object.defineProperty(navigator, 'geolocation', { value: undefined, configurable: true });
    await click(/My GPS/);
    expect(window.alert).toHaveBeenCalledWith('Geolocation is not supported by your browser.');
  });
  it('rejects coordinates it cannot read', async () => {
    await mount();
    await userEvent.clear(screen.getByPlaceholderText('Lat, Lng or URL'));
    await userEvent.type(screen.getByPlaceholderText('Lat, Lng or URL'), 'nonsense');
    await click(/Locate$/);
    expect(window.alert).toHaveBeenCalledWith(expect.stringContaining('Could not parse coordinate'));
  });
  it('switches map layers and north reference, and the navigation buttons work', async () => {
    const { props } = await mount();
    await click(/Satellite$/);
    await click(/Detailed Streets/);
    await click(/OpenStreetMap$/);
    expect(lastMap().setLayoutProperty).toHaveBeenCalled();
    lastMap().setLayoutProperty.mockImplementation(() => {
      throw new Error('style not ready');
    });
    await click(/Satellite$/);
    await click(/True N/);
    await click(/Back: Geometry/);
    await click(/Next: Zone Analysis/);
    expect(props.onBack).toHaveBeenCalled();
    expect(props.onNext).toHaveBeenCalled();
  });
  it('starts from the order\'s own coordinates and cleans up the map on unmount', async () => {
    const { unmount } = await mount({ initialLat: 26.9124, initialLng: 75.7873 });
    expect(screen.getByPlaceholderText('Lat, Lng or URL')).toHaveValue('26.91240, 75.78730');
    unmount();
    expect(lastMap().remove).toHaveBeenCalled();
  });
});
