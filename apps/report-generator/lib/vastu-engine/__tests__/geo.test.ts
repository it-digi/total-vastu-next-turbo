import { describe, expect, it } from 'vitest';
import { geoBearing, parseLatLng, upBearingFromEdge } from '../../geo';

describe('Geographic Calculations & Parser (TP §5.4, §8)', () => {
  describe('Geo Bearing for known pairs (TP §8: ±0.1°)', () => {
    it('calculates due cardinal bearings correctly', () => {
      // Due North along equator/meridian
      expect(geoBearing({ lat: 0, lng: 0 }, { lat: 10, lng: 0 })).toBeCloseTo(0, 1);

      // Due East along equator
      expect(geoBearing({ lat: 0, lng: 0 }, { lat: 0, lng: 10 })).toBeCloseTo(90, 1);

      // Due South along meridian
      expect(geoBearing({ lat: 10, lng: 0 }, { lat: 0, lng: 0 })).toBeCloseTo(180, 1);

      // Due West along equator
      expect(geoBearing({ lat: 0, lng: 10 }, { lat: 0, lng: 0 })).toBeCloseTo(270, 1);
    });

    it('calculates known city pair bearing: London to Paris (TP §8: ±0.1°)', () => {
      const london = { lat: 51.5074, lng: -0.1278 };
      const paris = { lat: 48.8566, lng: 2.3522 };
      // Standard great-circle initial bearing London -> Paris is 148.12°
      const bearing = geoBearing(london, paris);
      expect(bearing).toBeCloseTo(148.12, 1);
    });

    it('calculates known city pair bearing: JFK (NYC) to LHR (London) (TP §8: ±0.1°)', () => {
      const jfk = { lat: 40.6413, lng: -73.7781 };
      const lhr = { lat: 51.47, lng: -0.4543 };
      // Standard great-circle initial bearing JFK -> LHR is 51.35°
      const bearing = geoBearing(jfk, lhr);
      expect(bearing).toBeCloseTo(51.35, 1);
    });
  });

  describe('upBearingFromEdge (TP §5.4)', () => {
    it('resolves upBearing = 270 when front edge faces East (90°) and runs downwards on plan', () => {
      const mapBearing = 90; // satellite edge heading due East
      const P = { x: 100, y: 100 };
      const Q = { x: 100, y: 300 }; // edge goes downwards (+y in image space)

      const upBearing = upBearingFromEdge(mapBearing, P, Q);
      expect(upBearing).toBeCloseTo(270, 2);
    });

    it('resolves upBearing = 0 when front edge faces North (0°) and runs upwards on plan', () => {
      const mapBearing = 0;
      const P = { x: 100, y: 300 };
      const Q = { x: 100, y: 100 }; // edge goes upwards (-y in image space)

      const upBearing = upBearingFromEdge(mapBearing, P, Q);
      expect(upBearing).toBeCloseTo(0, 2);
    });
  });

  describe('parseLatLng coordinate parser', () => {
    it('parses DMS coordinate format from reference PDF p.8', () => {
      // Reference PDF p.8: 29°55'11.1"N 73°52'53.2"E
      const dms = '29°55\'11.1"N 73°52\'53.2"E';
      const parsed = parseLatLng(dms);
      expect(parsed).not.toBeNull();
      expect(parsed!.lat).toBeCloseTo(29.91975, 4);
      expect(parsed!.lng).toBeCloseTo(73.88144, 4);
    });

    it('parses decimal lat/lng strings', () => {
      const dec = '29.91975, 73.881444';
      const parsed = parseLatLng(dec);
      expect(parsed).not.toBeNull();
      expect(parsed!.lat).toBeCloseTo(29.91975, 5);
      expect(parsed!.lng).toBeCloseTo(73.881444, 5);
    });

    it('parses Google Maps URLs', () => {
      const url1 = 'https://www.google.com/maps/@29.91975,73.881444,19z';
      const parsed1 = parseLatLng(url1);
      expect(parsed1).not.toBeNull();
      expect(parsed1!.lat).toBeCloseTo(29.91975, 5);
      expect(parsed1!.lng).toBeCloseTo(73.881444, 5);

      const url2 = 'https://maps.google.com/?q=29.91975,73.881444';
      const parsed2 = parseLatLng(url2);
      expect(parsed2).not.toBeNull();
      expect(parsed2!.lat).toBeCloseTo(29.91975, 5);
      expect(parsed2!.lng).toBeCloseTo(73.881444, 5);
    });

    it('parses OpenStreetMap URLs', () => {
      const osmUrl1 = 'https://www.openstreetmap.org/#map=19/28.61390/77.20900';
      const parsed1 = parseLatLng(osmUrl1);
      expect(parsed1).not.toBeNull();
      expect(parsed1!.lat).toBeCloseTo(28.6139, 4);
      expect(parsed1!.lng).toBeCloseTo(77.209, 4);

      const osmUrl2 = 'https://www.openstreetmap.org/?mlat=28.61390&mlon=77.20900';
      const parsed2 = parseLatLng(osmUrl2);
      expect(parsed2).not.toBeNull();
      expect(parsed2!.lat).toBeCloseTo(28.6139, 4);
      expect(parsed2!.lng).toBeCloseTo(77.209, 4);
    });

    it('returns null on invalid input', () => {
      expect(parseLatLng('')).toBeNull();
      expect(parseLatLng('invalid coordinate string')).toBeNull();
    });
  });
});
