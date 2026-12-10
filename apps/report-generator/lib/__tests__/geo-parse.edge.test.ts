// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import { geoBearing, parseDMSCoordinate, parseLatLng, upBearingFromEdge } from '../geo';
import { parseDimensionString, parseSingleDimensionFeet } from '../dimensions/parse';
import { applyCentroid } from '../centroid/apply';
import { assertCentroid, detectCentroid } from '../centroid/client';
import { safeNext, signInUrl } from '../auth/redirect';
import { isUuid } from '../uuid';
import { EMPTY_GEOMETRY } from '../seed-geometry';

describe('parseLatLng: decimal input', () => {
  it.each([
    ['29.91975, 73.881444', 29.91975, 73.881444],
    ['29.91975 73.881444', 29.91975, 73.881444],
    ['  28.6139,77.2090  ', 28.6139, 77.209],
    ['-33.8688, 151.2093', -33.8688, 151.2093],
    ['28, 77', 28, 77],
    ['0, 0', 0, 0],
    ['90, 180', 90, 180],
    ['-90, -180', -90, -180],
    ['28.6\t77.2', 28.6, 77.2],
    ['28.6,    77.2', 28.6, 77.2],
  ])('reads %j', (input, lat, lng) => {
    expect(parseLatLng(input)).toEqual({ lat, lng });
  });
  it.each([
    [''], ['   '], ['\n\t'], ['hello'], ['28.6'], ['28.6,'], [',77.2'], ['28.6, 77.2, 19'], ['28.6;77.2'],
    ['NaN, NaN'], ['Infinity, 1'], ['1e2, 5'], ['+28.6, +77.2'], ['--28.6, 77.2'], ['28.6.1, 77.2'],
    ['90.0001, 0'], ['-90.1, 0'], ['0, 180.01'], ['0, -180.01'], ['95.5, 10.5'], ['10.5, 190'], ['1000, 1000'],
  ])('rejects %j', (input) => {
    expect(parseLatLng(input)).toBeNull();
  });
  it.each([
    ['comma decimal separator (29,5, 73,8)', '29,5, 73,8'],
    ['unicode minus sign', '−29.5, 73.8'],
    ['fullwidth digits', '２８.６, ７７.２'],
  ])('does not guess at %s', (_n, input) => {
    expect(parseLatLng(input)).toBeNull();
  });
  it('negative zero reads as zero', () => {
    expect(parseLatLng('-0, -0')).toEqual({ lat: -0, lng: -0 });
  });
  it('swapped lat/lng that stay in range are accepted as given (no heuristics)', () => {
    expect(parseLatLng('77.2, 28.6')).toEqual({ lat: 77.2, lng: 28.6 });
  });
  it('swapped lat/lng that fall out of range (lat 77.2 ok, lng 91 ok, but lat 120) are refused', () => {
    expect(parseLatLng('120.5, 28.6')).toBeNull();
  });
});

describe('parseLatLng: DMS input', () => {
  it.each([
    ['29°55\'11.1"N 73°52\'53.2"E', 29.91975, 73.88144444],
    ['29°55\'11.1"N, 73°52\'53.2"E', 29.91975, 73.88144444],
    ['29 55 11 N 73 52 53 E', 29.91972222, 73.88138889],
    ['33°52\'7.7"S 151°12\'33.5"E', -33.86880556, 151.20930556],
    ['40°42\'46"N 74°0\'21"W', 40.71277778, -74.00583333],
    ['29°55′11.1″n 73°52′53.2″e', 29.91975, 73.88144444],
    ['0°0\'0"N 0°0\'0"E', 0, 0],
  ])('reads %j', (input, lat, lng) => {
    const r = parseLatLng(input)!;
    expect(r.lat).toBeCloseTo(lat, 6);
    expect(r.lng).toBeCloseTo(lng, 6);
  });
  it.each([
    ['29°55\'11.1"E 73°52\'53.2"N'], // hemispheres the wrong way round
    ['29°55\'N 73°52\'E'], // seconds missing
    ['N 29.5 E 73.8'],
    ['29.5°N 73.8°E'],
    ['29°55\'11.1" 73°52\'53.2"'],
  ])('rejects %j', (input) => {
    expect(parseLatLng(input)).toBeNull();
  });
  it('parseDMSCoordinate reads one coordinate and flips S/W negative', () => {
    expect(parseDMSCoordinate('29°55\'11.1"N')).toBeCloseTo(29.91975, 6);
    expect(parseDMSCoordinate('29°55\'11.1"S')).toBeCloseTo(-29.91975, 6);
    expect(parseDMSCoordinate('73°52\'53.2"W')).toBeCloseTo(-73.88144, 4);
    expect(parseDMSCoordinate('')).toBeNull();
    expect(parseDMSCoordinate('garbage')).toBeNull();
  });
  // BUG: lib/geo/index.ts:37-57 and :90-95. DMS values are not range checked: 95 degrees, or 70 minutes, are happily
  // converted, and the decimal branch's -90..90 / -180..180 guard is skipped. Suggested fix: validate
  // minutes/seconds < 60 and the final lat/lng range before returning.
  it.fails('DMS latitude beyond 90 degrees is rejected', () => {
    expect(parseLatLng('95°0\'0"N 73°52\'53.2"E')).toBeNull();
  });
  it.fails('DMS minutes of 70 are rejected', () => {
    expect(parseDMSCoordinate('29°70\'0"N')).toBeNull();
  });
});

describe('parseLatLng: map links', () => {
  it.each([
    ['https://www.openstreetmap.org/#map=19/28.61390/77.20900', 28.6139, 77.209],
    ['https://www.openstreetmap.org/?mlat=28.6139&mlon=77.2090', 28.6139, 77.209],
    ['https://www.openstreetmap.org/?mlat=-33.8&mlon=-70.5&zoom=5', -33.8, -70.5],
    ['https://www.openstreetmap.org/way/12345#map=18/-12.5/-45.25', -12.5, -45.25],
    ['https://www.google.com/maps/@28.6139,77.2090,19z', 28.6139, 77.209],
    ['https://www.google.com/maps/@-33.8688,151.2093,15z', -33.8688, 151.2093],
    ['https://maps.google.com/?q=28.6139,77.2090', 28.6139, 77.209],
    ['https://www.google.com/maps?q=28.6139,77.2090&z=17', 28.6139, 77.209],
    ['https://www.google.com/maps/search/?api=1&query=1&q=28.6139,77.2090', 28.6139, 77.209],
  ])('reads %j', (input, lat, lng) => {
    expect(parseLatLng(input)).toEqual({ lat, lng });
  });
  it.each([
    ['a share short link', 'https://maps.app.goo.gl/AD7qVj17CoLo6PkKA'],
    ['a goo.gl short link', 'https://goo.gl/maps/abcDEF123'],
    ['a javascript: URL', 'javascript:alert(1)'],
    ['a data: URL', 'data:text/html,<script>alert(1)</script>'],
    ['a file: URL', 'file:///etc/passwd'],
    ['a geo: URI', 'geo:28.6139,77.2090'],
    ['an ftp URL with no coordinates', 'ftp://example.com/maps'],
    ['a place URL with only the !3d/!4d data pin', 'https://www.google.com/maps/place/X/data=!3d28.6139!4d77.2090'],
    ['a ll= parameter', 'https://maps.google.com/?ll=28.6139,77.2090'],
    ['an OSM URL missing mlon', 'https://www.openstreetmap.org/?mlat=28.6139'],
    ['an OSM URL with integer-only #map', 'https://www.openstreetmap.org/#map=19'],
  ])('does not read coordinates from %s', (_n, input) => {
    expect(parseLatLng(input)).toBeNull();
  });
  // BUG: lib/geo/index.ts:67-72. OSM share links look like ?mlat=..&mlon=..#map=z/lat/lng; the regex alternation takes
  // the #map view centre (where the user happened to pan) over the marker. Suggested fix: try mlat/mlon first.
  it.fails('an OSM link with both a marker and a view centre uses the marker', () => {
    expect(parseLatLng('https://www.openstreetmap.org/?mlat=28.6139&mlon=77.2090#map=15/1.0/2.0')).toEqual({ lat: 28.6139, lng: 77.209 });
  });
  it('picks the first @lat,lng pair when a URL contains several', () => {
    expect(parseLatLng('https://www.google.com/maps/@1.5,2.5,10z/data=@3.5,4.5')).toEqual({ lat: 1.5, lng: 2.5 });
  });
  it('a 2048+ character URL still parses its coordinates', () => {
    const url = `https://www.google.com/maps/@28.6139,77.2090,19z?x=${'a'.repeat(3000)}`;
    expect(url.length).toBeGreaterThan(2048);
    expect(parseLatLng(url)).toEqual({ lat: 28.6139, lng: 77.209 });
  });
  it('a 10 000 character non-matching string is rejected quickly (no catastrophic backtracking)', () => {
    const started = Date.now();
    expect(parseLatLng('1 '.repeat(5000))).toBeNull();
    expect(parseLatLng(`${'9'.repeat(10000)}!`)).toBeNull();
    expect(Date.now() - started).toBeLessThan(1000);
  });
  it.each([
    ["' OR 1=1; --"], ['<script>alert(1)</script>'], ['${process.env.SECRET}'], ['../../etc/passwd'], ['28.6139,77.2090; DROP TABLE orders'],
  ])('injection-style text %j yields no location', (input) => {
    expect(parseLatLng(input)).toBeNull();
  });
  // BUG: lib/geo/index.ts:70-85. Only the plain decimal branch checks -90..90 / -180..180; map URLs and OSM links return
  // whatever number they contain. components/map/SatelliteLocationTool.tsx:432 uses the result without a range check
  // (the server action does re-check). Suggested fix: run the shared range guard on every branch.
  it.fails.each([
    ['https://www.google.com/maps/@95.0,10.0,19z'],
    ['https://www.openstreetmap.org/?mlat=95&mlon=10'],
    ['https://www.openstreetmap.org/#map=19/95.5/10.5'],
    ['https://maps.google.com/?q=10.0,190.0'],
  ])('rejects an out-of-range coordinate inside a map link: %s', (url) => {
    expect(parseLatLng(url)).toBeNull();
  });
});

describe('geoBearing / upBearingFromEdge', () => {
  it.each([
    [{ lat: 0, lng: 0 }, { lat: 10, lng: 0 }, 0],
    [{ lat: 0, lng: 0 }, { lat: 0, lng: 10 }, 90],
    [{ lat: 10, lng: 0 }, { lat: 0, lng: 0 }, 180],
    [{ lat: 0, lng: 10 }, { lat: 0, lng: 0 }, 270],
    [{ lat: 0, lng: 179 }, { lat: 0, lng: -179 }, 90], // across the antimeridian
    [{ lat: 0, lng: -179 }, { lat: 0, lng: 179 }, 270],
  ])('bearing %j -> %j is %s', (a, b, out) => {
    expect(geoBearing(a, b)).toBeCloseTo(out, 6);
  });
  it('identical points give a stable 0 rather than NaN', () => {
    expect(geoBearing({ lat: 10, lng: 10 }, { lat: 10, lng: 10 })).toBe(0);
  });
  it('starting exactly at a pole never yields NaN', () => {
    expect(Number.isFinite(geoBearing({ lat: 90, lng: 0 }, { lat: 45, lng: 120 }))).toBe(true);
    expect(Number.isFinite(geoBearing({ lat: -90, lng: 0 }, { lat: 45, lng: 120 }))).toBe(true);
  });
  it('always lands in [0, 360)', () => {
    for (let la = -80; la <= 80; la += 40) for (let lo = -170; lo <= 170; lo += 85) {
      const b = geoBearing({ lat: la, lng: lo }, { lat: -la / 2, lng: lo + 200 });
      expect(b).toBeGreaterThanOrEqual(0);
      expect(b).toBeLessThan(360);
    }
  });
  it.each([
    [90, { x: 0, y: 0 }, { x: 0, y: -10 }, 90], // edge points up -> plan up equals map bearing
    [90, { x: 0, y: 0 }, { x: 10, y: 0 }, 0], // edge points right (90 deg from up)
    [0, { x: 0, y: 0 }, { x: 0, y: 10 }, 180],
    [370, { x: 0, y: 0 }, { x: 0, y: -10 }, 10],
    [-10, { x: 0, y: 0 }, { x: 0, y: -10 }, 350],
    [45, { x: 5, y: 5 }, { x: 5, y: 5 }, 45], // zero-length edge keeps the map bearing
  ])('upBearingFromEdge(%s, %j, %j) = %s', (mb, p, q, out) => {
    expect(upBearingFromEdge(mb, p, q)).toBeCloseTo(out, 6);
  });
});

describe('parseDimensionString / parseSingleDimensionFeet', () => {
  it.each([
    ["37'-6\"", 37.5], ["17'", 17], ['17 ft', 17], ['17feet', 17], ['6"', 0.5], ['6in', 0.5], ['37.5', 37.5], ["13'6\"", 13.5],
    ["13' 5\"", 13 + 5 / 12], ["13ft 5in", 13 + 5 / 12], ["13'-5 1/2\"", 13 + 5.5 / 12], ["13-5", 13 + 5 / 12], ['  12  ', 12], ['0', 0], ['0.5ft', 0.5],
  ])('single %j = %s ft', (input, ft) => {
    expect(parseSingleDimensionFeet(input)).toBeCloseTo(ft, 9);
  });
  it.each([[''], ['   '], ['abc'], ['ft'], ["'"], ['""']])('single %j is null', (input) => {
    expect(parseSingleDimensionFeet(input)).toBeNull();
  });
  it.each([
    ["13'-5\"X15'-0\"", [13 + 5 / 12, 15]], ['10 x 20', [10, 20]], ['10X20', [10, 20]], ['10*20', [10, 20]], ['10 by 20', [10, 20]],
    ["10'x20'", [10, 20]], ['0x0', [0, 0]],
  ] as [string, [number, number]][])('compound %j', (input, out) => {
    const r = parseDimensionString(input) as [number, number];
    expect(r).toHaveLength(2);
    expect(r[0]).toBeCloseTo(out[0], 9);
    expect(r[1]).toBeCloseTo(out[1], 9);
  });
  it('"BY" in capitals is not a separator', () => {
    expect(parseDimensionString("10' BY 20'")).not.toEqual([10, 20]);
  });
  it.each([[''], ['   '], ['x'], ['abc x def']])('compound %j is null', (input) => {
    expect(parseDimensionString(input)).toBeNull();
  });
  // BUG: lib/dimensions/parse.ts:73-77 (the "plain number" fallback uses parseFloat). It accepts any numeric prefix and
  // the literal "Infinity", so junk like "10x20x30" becomes 10 and "Infinity" becomes Infinity ft. Suggested fix: require
  // /^\d+(\.\d+)?$/ for the plain-number case and reject non-finite results.
  it.fails.each([['10x20x30'], ['Infinity'], ["5' 3 1/0\""], ['12abc']])('rejects junk %j', (input) => {
    expect(parseDimensionString(input)).toBeNull();
  });
  it.fails('inches of 13 or more are not folded in silently', () => {
    expect(parseSingleDimensionFeet("12'-13\"")).toBeNull();
  });
});

describe('centroid: assertCentroid / applyCentroid / detectCentroid', () => {
  const ok = () => ({
    centroid: { x: 10, y: 10 },
    coordinate_system: { image_width: 100, image_height: 50 },
    boundary: [[0, 0], [100, 0], [100, 50], [0, 50]] as [number, number][],
  });
  it('accepts a well-formed response and returns it untouched', () => {
    const r = ok();
    expect(assertCentroid(r)).toBe(r);
  });
  it.each([
    ['null', null],
    ['undefined', undefined],
    ['an empty object', {}],
    ['a boundary of two points', { ...ok(), boundary: [[0, 0], [1, 1]] }],
    ['a boundary that is not an array', { ...ok(), boundary: 'x' }],
    ['a boundary point with NaN', { ...ok(), boundary: [[0, 0], [1, NaN], [2, 2]] }],
    ['a boundary point with Infinity', { ...ok(), boundary: [[0, 0], [1, Infinity], [2, 2]] }],
    ['a boundary point given as a string', { ...ok(), boundary: [[0, 0], ['1', '2'], [2, 2]] }],
    ['a boundary point that is not a pair', { ...ok(), boundary: [[0, 0], 5, [2, 2]] }],
    ['a zero image width', { ...ok(), coordinate_system: { image_width: 0, image_height: 50 } }],
    ['a negative image height', { ...ok(), coordinate_system: { image_width: 100, image_height: -1 } }],
    ['a NaN image width', { ...ok(), coordinate_system: { image_width: NaN, image_height: 50 } }],
    ['no coordinate_system', { ...ok(), coordinate_system: undefined }],
    ['a NaN centroid', { ...ok(), centroid: { x: NaN, y: 1 } }],
    ['a missing centroid', { ...ok(), centroid: undefined }],
    ['a string centroid', { ...ok(), centroid: { x: '1', y: '2' } }],
  ])('refuses %s', (_n, r) => {
    expect(() => assertCentroid(r as never)).toThrow('The floor-plan analysis returned unusable data.');
  });
  it('applyCentroid rescales to the plan size and drops the repeated closing vertex', () => {
    const res = { ...ok(), boundary: [[0, 0], [100, 0], [100, 50], [0, 50], [0, 0]] as [number, number][] };
    const g = applyCentroid({ ...EMPTY_GEOMETRY }, res, 200, 200);
    expect(g.plot).toEqual([{ x: 0, y: 0 }, { x: 200, y: 0 }, { x: 200, y: 200 }, { x: 0, y: 200 }]);
    expect(g.centre).toEqual({ x: 20, y: 40 });
    expect(g.centreMode).toBe('builtup_centroid');
  });
  it('applyCentroid keeps the rest of the geometry', () => {
    const g = applyCentroid({ ...EMPTY_GEOMETRY, upBearing: 90, ftPerPx: 2 }, ok(), 100, 50);
    expect(g.upBearing).toBe(90);
    expect(g.ftPerPx).toBe(2);
  });
  it('applyCentroid on an empty boundary gives an empty plot', () => {
    expect(applyCentroid({ ...EMPTY_GEOMETRY }, { ...ok(), boundary: [] }, 100, 50).plot).toEqual([]);
  });
  it('applyCentroid with a zero-width plan collapses x (no NaN)', () => {
    const g = applyCentroid({ ...EMPTY_GEOMETRY }, ok(), 0, 50);
    expect(g.plot.every((p) => p.x === 0)).toBe(true);
  });
  it('detectCentroid surfaces the server error text, HTTP status, or a bad payload', async () => {
    const real = globalThis.fetch;
    vi.spyOn(console, 'log').mockImplementation(() => undefined);
    try {
      const respond = (...answers: Response[]) => {
        let i = 0;
        globalThis.fetch = vi.fn(async () => (i++ === 0 ? new Response(new Blob(['x'])) : answers[0])) as never;
      };
      respond(new Response(JSON.stringify({ error: 'Image too large' }), { status: 413 }));
      await expect(detectCentroid('blob:x')).rejects.toThrow('Image too large');
      respond(new Response('<html>', { status: 502 }));
      await expect(detectCentroid('blob:x')).rejects.toThrow('HTTP 502');
      respond(new Response(JSON.stringify({ boundary: [] }), { status: 200 }));
      await expect(detectCentroid('blob:x')).rejects.toThrow('unusable data');
      respond(new Response(JSON.stringify(ok()), { status: 200 }));
      await expect(detectCentroid('blob:x')).resolves.toMatchObject({ centroid: { x: 10, y: 10 } });
    } finally {
      globalThis.fetch = real;
    }
  });
});

describe('safeNext / signInUrl / isUuid', () => {
  it.each([
    ['/tasks/1', '/tasks/1'], ['/', '/'], ['/a?b=c#d', '/a?b=c#d'],
    ['//evil.com', '/'], ['///evil.com', '/'], ['/\\evil.com', '/'], ['https://evil.com', '/'], ['javascript:alert(1)', '/'],
    ['', '/'], [null, '/'], [undefined, '/'], ['tasks/1', '/'], [' /tasks/1', '/'],
    ['/sign-in', '/'], ['/sign-in?next=/x', '/'], ['/sign-in/extra', '/'], ['/sign-inx', '/'],
    ['/\t/evil.com', '/\t/evil.com'],
  ])('safeNext(%j) = %j', (input, out) => {
    expect(safeNext(input as never)).toBe(out);
  });
  it('safeNext honours a custom fallback', () => {
    expect(safeNext('//x', '/home')).toBe('/home');
    expect(safeNext(null, '/home')).toBe('/home');
  });
  it('signInUrl encodes every reserved character so the target cannot break out', () => {
    const url = signInUrl('/tasks?a=1&b=2#frag /x');
    expect(url).toBe('/sign-in?next=%2Ftasks%3Fa%3D1%26b%3D2%23frag%20%2Fx');
    expect(new URL(url, 'http://x').searchParams.get('next')).toBe('/tasks?a=1&b=2#frag /x');
  });
  it.each([
    ['00000000-0000-4000-8000-000000000000', true],
    ['ABCDEF01-2345-6789-ABCD-EF0123456789', true],
    ['abcdef01-2345-6789-abcd-ef0123456789', true],
    ['', false], ['x', false], ['00000000-0000-4000-8000-00000000000', false], ['00000000-0000-4000-8000-0000000000000', false],
    ['0000000000004000800000000000000000', false], ['00000000-0000-4000-8000-00000000000g', false],
    [' 00000000-0000-4000-8000-000000000000', false], ['00000000-0000-4000-8000-000000000000\n', false],
    ["00000000-0000-4000-8000-000000000000'; DROP TABLE", false], ['{00000000-0000-4000-8000-000000000000}', false],
  ])('isUuid(%j) = %s', (v, out) => {
    expect(isUuid(v)).toBe(out);
  });
});
